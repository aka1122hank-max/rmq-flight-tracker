import json
import os
from datetime import datetime, timedelta, timezone
import requests

SERPAPI_API_KEY = os.environ["SERPAPI_API_KEY"]
LINE_ACCESS_TOKEN = os.environ["LINE_ACCESS_TOKEN"]
LINE_USER_ID = os.environ["LINE_USER_ID"]
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").lower() == "true"

# ==========================================
# 1. 核心策略設定
# ==========================================
HISTORY_FILE = "sent_history.json"
COOLDOWN_HOURS = 48
PRICE_DROP_OVERRIDE = 500       # 48小時內再降價達 NT$ 500 破例重發

TARGET_MONTH = 0                # 0 = 未來 6 個月最佳票價；1~12 = 指定月份
TRAVEL_DURATION = 2             # 1 = 週末, 2 = 1週 (約 5~7 天), 3 = 2週

MIN_DAYS_AHEAD = 14             # 前置天數門檻（過濾 14 天內即期清艙票）
EXCLUDE_LAST_MINUTE = True      # True = 直接排除即期票；False = 保留並標註 ⚡即期清艙

# 推播模式：
# "alert"    = 僅推播達目標價（🟢 偏低甜價）且未冷卻的航線
# "overview" = 每次皆推播全部航線的行情總覽輪播卡（扣 1 則 LINE 額度）
PUSH_MODE = os.environ.get("PUSH_MODE", "alert").lower()

TW_TZ = timezone(timedelta(hours=8))
WEEKDAYS_ZH = ["一", "二", "三", "四", "五", "六", "日"]

# 8 條航線設定（新增 market 近季行情價，用於計算燈號與省幅）
ROUTES = [
    {"dest": "OKA", "name": "沖繩", "target": 6500, "market": 7500, "direct_only": True},
    {"dest": "NGO", "name": "名古屋", "target": 7500, "market": 8500, "direct_only": True},
    {"dest": "TAK", "name": "高松", "target": 9500, "market": 10500, "direct_only": True},
    {"dest": "KMJ", "name": "熊本", "target": 10500, "market": 11800, "direct_only": True},
    {"dest": "NRT", "name": "東京成田", "target": 11500, "market": 13000, "direct_only": True},
    {"dest": "CTS", "name": "札幌", "target": 13500, "market": 15500, "direct_only": True},
    {"dest": "ICN", "name": "首爾仁川", "target": 6500, "market": 7500, "direct_only": True},
    {"dest": "HAN", "name": "河內", "target": 5500, "market": 6500, "direct_only": True},
]


# ==========================================
# 2. 輔助與額度查詢函式
# ==========================================
def get_serpapi_remaining_quota():
    """查詢 SerpApi 本月剩餘額度（呼叫 /account 端點完全免費，不扣次數）"""
    try:
        resp = requests.get(
            "https://serpapi.com/account.json",
            params={"api_key": SERPAPI_API_KEY},
            timeout=10,
        )
        resp.raise_for_status()
        return resp.json().get("plan_searches_left", "N/A")
    except Exception:
        return "N/A"


def format_date_range(dep_str, ret_str):
    """將 YYYY-MM-DD 轉為 01/01(四) ~ 01/06(二)（5天）"""
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        days = (d2 - d1).days
        w1 = WEEKDAYS_ZH[d1.weekday()]
        w2 = WEEKDAYS_ZH[d2.weekday()]
        return f"{d1.strftime('%m/%d')}({w1}) ~ {d2.strftime('%m/%d')}({w2})（{days}天）"
    except Exception:
        return f"{dep_str} ~ {ret_str}"


def days_until_departure(dep_str):
    try:
        dep = datetime.strptime(dep_str, "%Y-%m-%d").replace(tzinfo=TW_TZ)
        now = datetime.now(TW_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
        return (dep - now).days
    except Exception:
        return 999


def evaluate_price_status(price, target, market, is_last_minute):
    """計算 3 級行情燈號、配色與白話建議"""
    pct_diff = round((market - price) / market * 100)

    if price <= target or price <= market * 0.9:
        badge_text = "🟢 偏低甜價"
        badge_bg = "#E6F4EA"
        badge_color = "#137333"
        advice = (
            f"⚡ 即期清艙票！低於行情 {max(pct_diff, 0)}%，適合說走就走。"
            if is_last_minute
            else f"💡 低於近季行情 {max(pct_diff, 0)}%，直飛甜價，建議直接入手！"
        )
        level = "green"
    elif price <= market * 1.1:
        badge_text = "🟡 合理行情"
        badge_bg = "#FEF7E0"
        badge_color = "#B06000"
        advice = "💡 落在近季合理區間，若有確定旅遊檔期可考慮下手。"
        level = "yellow"
    else:
        badge_text = "🔴 偏高觀望"
        badge_bg = "#FCE8E6"
        badge_color = "#C5221F"
        advice = f"💡 高於近季行情 {abs(pct_diff)}%，目前偏貴建議繼續觀望。"
        level = "red"

    return {
        "level": level,
        "badge_text": badge_text,
        "badge_bg": badge_bg,
        "badge_color": badge_color,
        "pct_diff": pct_diff,
        "advice": advice,
    }


# ==========================================
# 3. 歷史紀錄與 48 小時冷卻機制
# ==========================================
def load_history():
    if not os.path.exists(HISTORY_FILE):
        return {}
    try:
        with open(HISTORY_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (json.JSONDecodeError, OSError):
        return {}


def save_history(history):
    now = datetime.now(timezone.utc)
    cleaned = {}
    for key, record in history.items():
        sent_at = datetime.fromisoformat(record["sent_at"])
        if (now - sent_at).total_seconds() < COOLDOWN_HOURS * 3600:
            cleaned[key] = record

    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(cleaned, f, ensure_ascii=False, indent=2)


def should_notify(history, flight_key, current_price):
    if IGNORE_COOLDOWN:
        return True
    if flight_key not in history:
        return True

    record = history[flight_key]
    sent_at = datetime.fromisoformat(record["sent_at"])
    hours_passed = (datetime.now(timezone.utc) - sent_at).total_seconds() / 3600

    if hours_passed >= COOLDOWN_HOURS:
        return True
    if current_price <= record["price"] - PRICE_DROP_OVERRIDE:
        print(f"  ↳ 冷卻中但再降價 NT$ {record['price'] - current_price:,}，破例通知！")
        return True

    return False


# ==========================================
# 4. SerpApi 查詢（全月份區間 + 前置天數濾網）
# ==========================================
def fetch_cheapest_flight(route):
    url = "https://serpapi.com/search.json"
    params = {
        "engine": "google_travel_explore",
        "departure_id": "RMQ",
        "arrival_id": route["dest"],
        "month": str(TARGET_MONTH),
        "travel_duration": str(TRAVEL_DURATION),
        "currency": "TWD",
        "hl": "zh-tw",
        "gl": "tw",
        "type": "1",
        "api_key": SERPAPI_API_KEY,
    }
    if route["direct_only"]:
        params["stops"] = "1"

    resp = requests.get(url, params=params, timeout=30)
    resp.raise_for_status()
    data = resp.json()

    flights = [f for f in (data.get("flights") or []) if f.get("price")]
    if not flights:
        return None

    # 依價格由低到高排序，套用前置天數濾網
    flights.sort(key=lambda x: x["price"])
    selected = None
    is_last_minute = False

    for f in flights:
        dep = f.get("start_date") or data.get("search_parameters", {}).get("outbound_date", "")
        lead_days = days_until_departure(dep)
        if lead_days < MIN_DAYS_AHEAD:
            if EXCLUDE_LAST_MINUTE:
                continue
            is_last_minute = True
        selected = f
        break

    if not selected:
        return None

    dep_date = selected.get("start_date") or data.get("search_parameters", {}).get("outbound_date", "彈性日期")
    ret_date = selected.get("end_date") or data.get("search_parameters", {}).get("return_date", "彈性日期")
    airline = selected.get("airline", "直飛航空")
    flight_num = selected.get("flight_number", "")
    dep_time = selected.get("departure_time", "")
    arr_time = selected.get("arrival_time", "")

    google_url = data.get("search_metadata", {}).get(
        "google_travel_explore_url", "https://www.google.com/travel/explore"
    )

    return {
        "price": int(selected["price"]),
        "dep_date": dep_date,
        "ret_date": ret_date,
        "airline": airline,
        "flight_num": flight_num,
        "dep_time": dep_time,
        "arr_time": arr_time,
        "is_last_minute": is_last_minute,
        "link": google_url,
    }


# ==========================================
# 5. 標準化 LINE Flex Message 卡片
# ==========================================
def build_flight_bubble(route, flight, updated_at, quota_left):
    price = flight["price"]
    target = route["target"]
    market = route["market"]
    status = evaluate_price_status(price, target, market, flight["is_last_minute"])

    # 價格對照副標
    diff_target = target - price
    target_str = f"低於目標 {diff_target:,}" if diff_target >= 0 else f"高於目標 {abs(diff_target):,}"
    pct_str = f"省 {status['pct_diff']}%" if status["pct_diff"] > 0 else f"高 {abs(status['pct_diff'])}%"
    compare_text = f"行情約 NT$ {market:,}（{pct_str}｜{target_str}）"

    # 航班明細字串
    date_line = f"📅 {format_date_range(flight['dep_date'], flight['ret_date'])}"
    if flight["is_last_minute"]:
        date_line += " ⚡即期清艙"

    airline_line = f"✈️ {flight['airline']}"
    if flight["flight_num"]:
        airline_line += f" {flight['flight_num']}"
    if flight["dep_time"] and flight["arr_time"]:
        airline_line += f"｜去 {flight['dep_time']} ➔ {flight['arr_time']}"
    else:
        airline_line += "｜直飛來回"

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#1A365D",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "text",
                    "text": f"✈️ 台中 ➔ {route['name']}",
                    "color": "#FFFFFF",
                    "weight": "bold",
                    "size": "md",
                    "flex": 1,
                    "adjustMode": "shrink-to-fit",
                },
                {
                    "type": "box",
                    "layout": "vertical",
                    "backgroundColor": status["badge_bg"],
                    "cornerRadius": "12px",
                    "paddingStart": "8px",
                    "paddingEnd": "8px",
                    "paddingTop": "3px",
                    "paddingBottom": "3px",
                    "flex": 0,
                    "contents": [
                        {
                            "type": "text",
                            "text": status["badge_text"],
                            "color": status["badge_color"],
                            "size": "xxs",
                            "weight": "bold",
                        }
                    ],
                },
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "sm",
            "paddingAll": "14px",
            "contents": [
                # 核心價格區（獨立成行，絕不截斷）
                {
                    "type": "text",
                    "text": f"NT$ {price:,}",
                    "weight": "bold",
                    "size": "xxl",
                    "color": "#D93025" if status["level"] == "green" else "#202124",
                    "adjustMode": "shrink-to-fit",
                },
                {
                    "type": "text",
                    "text": compare_text,
                    "size": "xs",
                    "color": "#5F6368",
                    "adjustMode": "shrink-to-fit",
                },
                {"type": "separator", "margin": "md"},
                # 航班明細區
                {
                    "type": "box",
                    "layout": "vertical",
                    "margin": "md",
                    "spacing": "xs",
                    "contents": [
                        {
                            "type": "text",
                            "text": date_line,
                            "size": "xs",
                            "color": "#3C4043",
                            "weight": "bold",
                            "wrap": True,
                        },
                        {
                            "type": "text",
                            "text": airline_line,
                            "size": "xs",
                            "color": "#5F6368",
                            "wrap": True,
                        },
                    ],
                },
                # 暖色底框：一句話決策建議
                {
                    "type": "box",
                    "layout": "vertical",
                    "backgroundColor": "#FFF8E1",
                    "cornerRadius": "8px",
                    "paddingAll": "10px",
                    "margin": "md",
                    "contents": [
                        {
                            "type": "text",
                            "text": status["advice"],
                            "size": "xs",
                            "color": "#7A4F01",
                            "wrap": True,
                        }
                    ],
                },
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "sm",
            "paddingTop": "0px",
            "contents": [
                {
                    "type": "button",
                    "style": "primary",
                    "color": "#1A73E8",
                    "height": "sm",
                    "action": {
                        "type": "uri",
                        "label": "🔍 前往 Google Flights 查看",
                        "uri": flight["link"],
                    },
                },
                {
                    "type": "text",
                    "text": f"更新 {updated_at} ｜ 本月剩餘查詢 {quota_left} 次",
                    "size": "xxs",
                    "color": "#9AA0A6",
                    "align": "center",
                    "adjustMode": "shrink-to-fit",
                },
            ],
        },
    }


def send_line_carousel(bubbles):
    url = "https://api.line.me/v2/bot/message/push"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {LINE_ACCESS_TOKEN}",
    }
    payload = {
        "to": LINE_USER_ID,
        "messages": [
            {
                "type": "flex",
                "altText": f"台中機票雷達：發現 {len(bubbles)} 條航線最新行情！",
                "contents": {"type": "carousel", "contents": bubbles[:12]},
            }
        ],
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=15)
    resp.raise_for_status()


# ==========================================
# 6. 主流程
# ==========================================
def main():
    history = load_history()
    matched_flights = []
    pending_updates = {}

    for route in ROUTES:
        try:
            flight = fetch_cheapest_flight(route)
            if not flight:
                print(f"[{route['name']}] 無符合條件直飛航班（已過濾 {MIN_DAYS_AHEAD} 天內即期票）")
                continue

            price = flight["price"]
            flight_key = f"{route['dest']}_{flight['dep_date']}_{flight['ret_date']}"
            print(
                f"[{route['name']}] {flight['dep_date']}~{flight['ret_date']} "
                f"| {flight['airline']} | NT$ {price:,} / 目標 {route['target']:,} (行情 {route['market']:,})"
            )

            is_deal = price <= route["target"]
            if PUSH_MODE == "overview" or is_deal:
                if PUSH_MODE == "overview" or should_notify(history, flight_key, price):
                    matched_flights.append((route, flight))
                    if is_deal:
                        pending_updates[flight_key] = {
                            "price": price,
                            "sent_at": datetime.now(timezone.utc).isoformat(),
                        }
                else:
                    print(f"  ↳ 48 小時冷卻中，略過重複推播 ({flight_key})")
        except Exception as e:
            print(f"[{route['name']}] 掃描失敗：{e}")

    if matched_flights:
        # 全部掃描完畢後再查一次剩餘額度，數字最準確
        quota_left = get_serpapi_remaining_quota()
        updated_at = datetime.now(TW_TZ).strftime("%m/%d %H:%M")

        bubbles = [
            build_flight_bubble(route, flight, updated_at, quota_left)
            for route, flight in matched_flights
        ]
        send_line_carousel(bubbles)
        history.update(pending_updates)
        print(f"已推播 {len(bubbles)} 張卡片（剩餘額度：{quota_left}）")
    else:
        print("今日無新的達標特價機票，不發送推播。")

    save_history(history)


if __name__ == "__main__":
    main()
