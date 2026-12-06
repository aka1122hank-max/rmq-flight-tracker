import json
import os
from datetime import datetime, timedelta, timezone
import requests

SERPAPI_API_KEY = os.environ["SERPAPI_API_KEY"].strip()
LINE_ACCESS_TOKEN = os.environ["LINE_ACCESS_TOKEN"].strip()
LINE_USER_ID = os.environ["LINE_USER_ID"].strip()
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").strip().lower() == "true"

# ==========================================
# 1. 核心策略設定（方案 B：本月清艙 + 下月規劃）
# ==========================================
HISTORY_FILE = "sent_history.json"
COOLDOWN_HOURS = 48
PRICE_DROP_OVERRIDE = 500       # 48小時內再降價達 NT$ 500 破例重發

TRAVEL_DURATION = 2             # 1 = 週末, 2 = 1週 (約 5~7 天), 3 = 2週
MIN_DAYS_AHEAD = 14             # 14 天內出發自動標記 ⚡即期清艙
EXCLUDE_LAST_MINUTE = False     # 保留即期清艙票，說走就走

# "overview" = 每日推播 8 條航線行情總覽輪播（扣 1 則 LINE 額度）
# "alert"    = 僅推播跌破目標價且未冷卻的航線
PUSH_MODE = os.environ.get("PUSH_MODE", "overview").strip().lower()

TW_TZ = timezone(timedelta(hours=8))
WEEKDAYS_ZH = ["一", "二", "三", "四", "五", "六", "日"]

ROUTES = {
    "OKA": {"dest": "OKA", "name": "沖繩", "target": 6500, "market": 7500},
    "NGO": {"dest": "NGO", "name": "名古屋", "target": 7500, "market": 8500},
    "TAK": {"dest": "TAK", "name": "高松", "target": 9500, "market": 10500},
    "KMJ": {"dest": "KMJ", "name": "熊本", "target": 10500, "market": 11800},
    "NRT": {"dest": "NRT", "name": "東京成田", "target": 11500, "market": 13000},
    "CTS": {"dest": "CTS", "name": "札幌", "target": 13500, "market": 15500},
    "ICN": {"dest": "ICN", "name": "首爾仁川", "target": 6500, "market": 7500},
    "HAN": {"dest": "HAN", "name": "河內", "target": 5500, "market": 6500},
}


# ==========================================
# 2. 輔助與額度查詢函式
# ==========================================
def get_serpapi_remaining_quota():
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
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        days = (d2 - d1).days
        w1 = WEEKDAYS_ZH[d1.weekday()]
        w2 = WEEKDAYS_ZH[d2.weekday()]
        return f"{d1.strftime('%m/%d')}({w1}) ~ {d2.strftime('%m/%d')}({w2})（{days}天）"
    except Exception:
        return f"{dep_str} ~ {ret_str}"


def format_short_date(dep_str, ret_str):
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        return f"{d1.strftime('%m/%d')}~{d2.strftime('%m/%d')}"
    except Exception:
        return f"{dep_str}~{ret_str}"


def days_until_departure(dep_str):
    try:
        dep = datetime.strptime(dep_str, "%Y-%m-%d").replace(tzinfo=TW_TZ)
        now = datetime.now(TW_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
        return (dep - now).days
    except Exception:
        return 999


def evaluate_price_status(price, target, market, is_last_minute):
    pct_diff = round((market - price) / market * 100)

    if price <= target or price <= market * 0.9:
        badge_text = "🟢 偏低甜價"
        badge_bg = "#E6F4EA"
        badge_color = "#137333"
        advice = (
            f"⚡ 即期清艙票！低於行情 {max(pct_diff, 0)}%，適合說走就走！"
            if is_last_minute
            else f"💡 低於近季行情 {max(pct_diff, 0)}%，直飛甜價，建議直接入手！"
        )
        level = "green"
    elif price <= market * 1.1:
        badge_text = "🟡 合理行情"
        badge_bg = "#FEF7E0"
        badge_color = "#B06000"
        advice = (
            "⚡ 即期出發落在合理區間，臨時想出國可考慮。"
            if is_last_minute
            else "💡 落在近季合理區間，若有確定旅遊檔期可考慮下手。"
        )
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
# 4. SerpApi 雙區間查詢（本月 + 下月，共扣 4 次額度）
# ==========================================
def fetch_dual_month_explore():
    url = "https://serpapi.com/search.json"
    now_tw = datetime.now(TW_TZ)
    this_month = now_tw.month
    next_month = (this_month % 12) + 1

    month_configs = [
        {"key": "this_month", "month": this_month, "label": f"{this_month}月清艙"},
        {"key": "next_month", "month": next_month, "label": f"{next_month}月規劃"},
    ]
    area_queries = ["/m/03_3d", None]  # 日本專區 + 一般亞洲

    # 結構: results[code] = {"this_month": {...}, "next_month": {...}}
    results = {code: {} for code in ROUTES}

    for m_cfg in month_configs:
        for area_id in area_queries:
            params = {
                "engine": "google_travel_explore",
                "departure_id": "RMQ",
                "month": str(m_cfg["month"]),
                "travel_duration": str(TRAVEL_DURATION),
                "stops": "1",
                "currency": "TWD",
                "hl": "zh-tw",
                "gl": "tw",
                "type": "1",
                "api_key": SERPAPI_API_KEY,
            }
            if area_id:
                params["arrival_area_id"] = area_id

            resp = requests.get(url, params=params, timeout=30)
            resp.raise_for_status()
            data = resp.json()

            explore_url = data.get("search_metadata", {}).get(
                "google_travel_explore_url", "https://www.google.com/travel/explore"
            )

            for dest in data.get("destinations") or []:
                code = dest.get("destination_airport", {}).get("code")
                price = dest.get("flight_price")
                if not code or not price or code not in ROUTES:
                    continue

                dep_date = dest.get("start_date", "")
                ret_date = dest.get("end_date", "")
                lead_days = days_until_departure(dep_date)
                is_last_minute = lead_days < MIN_DAYS_AHEAD

                if is_last_minute and EXCLUDE_LAST_MINUTE:
                    continue

                m_key = m_cfg["key"]
                existing = results[code].get(m_key)
                if existing and int(price) >= existing["price"]:
                    continue

                direct_link = (
                    f"https://www.google.com/travel/flights?q=Flights%20to%20{code}%20from%20RMQ"
                    f"%20on%20{dep_date}%20through%20{ret_date}"
                    if dep_date and ret_date
                    else explore_url
                )

                results[code][m_key] = {
                    "label": m_cfg["label"],
                    "price": int(price),
                    "dep_date": dep_date or "彈性日期",
                    "ret_date": ret_date or "彈性日期",
                    "airline": dest.get("airline", "直飛航空"),
                    "is_last_minute": is_last_minute,
                    "link": direct_link,
                }

    return results


# ==========================================
# 5. 標準化雙區間 LINE Flex Message 卡片
# ==========================================
def build_flight_bubble(route, primary, secondary, updated_at, quota_left):
    price = primary["price"]
    target = route["target"]
    market = route["market"]
    status = evaluate_price_status(price, target, market, primary["is_last_minute"])

    diff_target = target - price
    target_str = f"低於目標 {diff_target:,}" if diff_target >= 0 else f"高於目標 {abs(diff_target):,}"
    pct_str = f"省 {status['pct_diff']}%" if status["pct_diff"] > 0 else f"高 {abs(status['pct_diff'])}%"
    compare_text = f"行情約 NT$ {market:,}（{pct_str}｜{target_str}）"

    date_line = f"📅 【{primary['label']}】{format_date_range(primary['dep_date'], primary['ret_date'])}"
    if primary["is_last_minute"]:
        date_line += " ⚡即期"

    airline_line = f"✈️ {primary['airline']}｜直飛來回"

    detail_contents = [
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
    ]

    # 若另一月份也有票價，補上一行對照
    if secondary:
        sec_date = format_short_date(secondary["dep_date"], secondary["ret_date"])
        detail_contents.append(
            {
                "type": "text",
                "text": f"🗓️ {secondary['label']}：NT$ {secondary['price']:,}（{sec_date}）",
                "size": "xs",
                "color": "#1A73E8",
                "margin": "xs",
                "wrap": True,
            }
        )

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
                {
                    "type": "box",
                    "layout": "vertical",
                    "margin": "md",
                    "spacing": "xs",
                    "contents": detail_contents,
                },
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
                        "label": f"🔍 查看 {primary['label']} 機票",
                        "uri": primary["link"],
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
                "altText": f"台中機票雷達：本月清艙＋下月規劃 {len(bubbles)} 條航線最新行情！",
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

    try:
        dual_results = fetch_dual_month_explore()
    except Exception as e:
        print(f"SerpApi 雙區間查詢失敗：{e}")
        return

    for code, route in ROUTES.items():
        month_map = dual_results.get(code, {})
        candidates = list(month_map.values())
        if not candidates:
            print(f"[{route['name']}] 本月與下月皆無直飛票價")
            continue

        # 依價格排序：較便宜的當主角 (primary)，另一月份當對照 (secondary)
        candidates.sort(key=lambda x: x["price"])
        primary = candidates[0]
        secondary = candidates[1] if len(candidates) > 1 else None

        sec_log = (
            f" | {secondary['label']} NT$ {secondary['price']:,}"
            if secondary
            else ""
        )
        print(
            f"[{route['name']}] 主推 {primary['label']} {primary['dep_date']}~{primary['ret_date']} "
            f"NT$ {primary['price']:,} ({primary['airline']}){sec_log}"
        )

        flight_key = f"{code}_{primary['dep_date']}_{primary['ret_date']}"
        is_deal = primary["price"] <= route["target"]

        if PUSH_MODE == "overview" or is_deal:
            if PUSH_MODE == "overview" or should_notify(history, flight_key, primary["price"]):
                matched_flights.append((route, primary, secondary))
                if is_deal:
                    pending_updates[flight_key] = {
                        "price": primary["price"],
                        "sent_at": datetime.now(timezone.utc).isoformat(),
                    }
            else:
                print(f"  ↳ 48 小時冷卻中，略過重複推播 ({flight_key})")

    if matched_flights:
        quota_left = get_serpapi_remaining_quota()
        updated_at = datetime.now(TW_TZ).strftime("%m/%d %H:%M")

        bubbles = [
            build_flight_bubble(route, primary, secondary, updated_at, quota_left)
            for route, primary, secondary in matched_flights
        ]
        send_line_carousel(bubbles)
        history.update(pending_updates)
        print(f"已推播 {len(bubbles)} 張雙區間行情卡片（剩餘額度：{quota_left}）")
    else:
        print("今日無新的達標特價機票，不發送推播。")

    save_history(history)


if __name__ == "__main__":
    main()
