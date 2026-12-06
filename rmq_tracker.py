import json
import os
import requests
from datetime import date, datetime, timedelta, timezone

# ==========================================
# 1. 金鑰與執行模式設定
# ==========================================
SERPAPI_API_KEY = os.getenv("SERPAPI_API_KEY", "你的_SERPAPI_KEY")
LINE_ACCESS_TOKEN = os.getenv("LINE_ACCESS_TOKEN", "你的_LINE_CHANNEL_ACCESS_TOKEN")
LINE_USER_ID = os.getenv("LINE_USER_ID", "你的_LINE_USER_ID")
FORCE_SCAN_ALL = os.getenv("FORCE_SCAN_ALL", "false").lower() == "true"

# ==========================================
# 2. 台中機場 5 條日本航線與冷卻設定
# days: 0=週一, 1=週二, 2=週三, 3=週四, 4=週五, 5=週六, 6=週日
# ==========================================
ORIGIN = "RMQ"
TRIP_DAYS = 5
SCAN_START_DAYS = 7
SCAN_END_DAYS = 90
MAX_VERIFY_PER_ROUTE = 2  # 每條航線最多即時驗證前 N 筆最便宜日期

HISTORY_FILE = "sent_history.json"
COOLDOWN_DAYS = 3         # 同一組日期推播後，3 天內不重複驗證與通知
PRICE_DROP_OVERRIDE = 300 # 若冷卻期內又再降價超過 300 元，則破例重新驗證

WATCHLIST = [
    # 主力航點：週一、三、五、日掃描
    {"dest": "NGO", "name": "台中 → 名古屋", "target_price": 55000, "days": [0, 2, 4, 6]},
    {"dest": "NRT", "name": "台中 → 東京成田", "target_price": 8000, "days": [0, 2, 4, 6]},
    # 次要航點：週二、四、六掃描
    {"dest": "OKA", "name": "台中 → 沖繩", "target_price": 6000, "days": [1, 3, 5]},
    {"dest": "TAK", "name": "台中 → 高松", "target_price": 8000, "days": [1, 3, 5]},
    {"dest": "KMJ", "name": "台中 → 熊本", "target_price": 8000, "days": [1, 3, 5]},
]


def load_history() -> dict:
    """讀取歷史推播紀錄檔"""
    if not os.path.exists(HISTORY_FILE):
        return {}
    try:
        with open(HISTORY_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"[紀錄檔讀取失敗，將重新建立] {e}")
        return {}


def save_history(history: dict, today_date: date):
    """清理超過冷卻天數的舊紀錄並存檔"""
    cleaned = {}
    for key, record in history.items():
        try:
            sent_date = date.fromisoformat(record["sent_at"])
            if (today_date - sent_date).days < COOLDOWN_DAYS:
                cleaned[key] = record
        except Exception:
            continue

    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(cleaned, f, ensure_ascii=False, indent=2)


def is_in_cooldown(history: dict, key: str, today_date: date, current_price: int) -> bool:
    """判斷該組日期是否在冷卻期內（若又大幅降價則破例放行）"""
    record = history.get(key)
    if not record:
        return False
    try:
        sent_date = date.fromisoformat(record["sent_at"])
        if (today_date - sent_date).days < COOLDOWN_DAYS:
            if current_price <= record["price"] - PRICE_DROP_OVERRIDE:
                print(f"  💡 {key} 雖在冷卻期但再降價（上次 NT${record['price']:,} → 本次 NT${current_price:,}），破例驗證！")
                return False
            return True
    except Exception:
        return False
    return False


def get_remaining_quota() -> int:
    """查詢 SerpApi 當月剩餘額度（免費，不扣額度）"""
    try:
        resp = requests.get(
            "https://serpapi.com/account",
            params={"api_key": SERPAPI_API_KEY},
            timeout=10,
        )
        resp.raise_for_status()
        return int(resp.json().get("plan_searches_left", 0))
    except Exception as e:
        print(f"[額度查詢失敗] {e}")
        return -1


def fetch_calendar_prices(origin: str, dest: str) -> list:
    """第一階段：呼叫月曆 API 掃描區間最低價"""
    start_date = (date.today() + timedelta(days=SCAN_START_DAYS)).isoformat()
    end_date = (date.today() + timedelta(days=SCAN_END_DAYS)).isoformat()

    params = {
        "engine": "google_flights_calendar",
        "departure_id": origin,
        "arrival_id": dest,
        "type": "1",
        "round_trip_days": TRIP_DAYS,
        "stops": "1",
        "currency": "TWD",
        "hl": "zh-tw",
        "gl": "tw",
        "date_range_start": start_date,
        "date_range_end": end_date,
        "api_key": SERPAPI_API_KEY,
    }

    try:
        resp = requests.get("https://serpapi.com/search", params=params, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        if "error" in data:
            print(f"[月曆 API 錯誤] {origin}->{dest}: {data['error']}")
            return []
        return data.get("prices", [])
    except Exception as e:
        print(f"[月曆請求失敗] {origin}->{dest}: {e}")
        return []


def verify_realtime_flight(origin: str, dest: str, outbound: str, ret: str) -> dict | None:
    """第二階段：呼叫即時查價 API，取得精確票價、航空公司與去程起降時間"""
    params = {
        "engine": "google_flights",
        "departure_id": origin,
        "arrival_id": dest,
        "outbound_date": outbound,
        "return_date": ret,
        "type": "1",
        "stops": "1",
        "currency": "TWD",
        "hl": "zh-tw",
        "gl": "tw",
        "api_key": SERPAPI_API_KEY,
    }

    try:
        resp = requests.get("https://serpapi.com/search", params=params, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        if "error" in data:
            print(f"[即時查價錯誤] {outbound}~{ret}: {data['error']}")
            return None

        all_options = data.get("best_flights", []) + data.get("other_flights", [])
        valid_options = [
            opt for opt in all_options
            if isinstance(opt.get("price"), (int, float)) and opt.get("flights")
        ]
        if not valid_options:
            return None

        cheapest = min(valid_options, key=lambda x: x["price"])
        first_leg = cheapest["flights"][0]

        dep_time = first_leg.get("departure_airport", {}).get("time", "")[-5:]
        arr_time = first_leg.get("arrival_airport", {}).get("time", "")[-5:]

        return {
            "outbound_date": outbound,
            "return_date": ret,
            "price": int(cheapest["price"]),
            "airline": first_leg.get("airline", "未知航空"),
            "flight_number": first_leg.get("flight_number", ""),
            "time_range": f"{dep_time} → {arr_time}" if dep_time and arr_time else "時間請點擊確認",
        }
    except Exception as e:
        print(f"[即時查價失敗] {outbound}~{ret}: {e}")
        return None


def build_google_flights_url(origin: str, dest: str, outbound: str, ret: str) -> str:
    return (
        f"https://www.google.com/travel/flights?"
        f"q=Flights%20to%20{dest}%20from%20{origin}%20on%20{outbound}%20through%20{ret}%20nonstop"
    )


def build_route_bubble(route_name: str, dest: str, target_price: int, verified_hits: list, footer_text: str) -> dict:
    """為單一航線建立 LINE Flex Message Bubble"""
    rows = []
    for idx, item in enumerate(verified_hits):
        outbound = item["outbound_date"]
        ret = item["return_date"]
        short_date = f"{outbound[5:].replace('-', '/')} ~ {ret[5:].replace('-', '/')}"
        price = item["price"]
        airline_info = f"{item['airline']} {item['flight_number']}".strip()
        time_info = f"去程 {item['time_range']}"
        link = build_google_flights_url(ORIGIN, dest, outbound, ret)

        if idx > 0:
            rows.append({"type": "separator", "margin": "md", "color": "#E5E7EB"})

        rows.append(
            {
                "type": "box",
                "layout": "horizontal",
                "margin": "md" if idx > 0 else "none",
                "alignItems": "center",
                "contents": [
                    {
                        "type": "box",
                        "layout": "vertical",
                        "flex": 5,
                        "contents": [
                            {
                                "type": "text",
                                "text": f"{short_date}｜NT$ {price:,}",
                                "size": "sm",
                                "color": "#DC2626",
                                "weight": "bold",
                            },
                            {
                                "type": "text",
                                "text": airline_info,
                                "size": "xs",
                                "color": "#1F2937",
                                "weight": "bold",
                                "margin": "xs",
                            },
                            {
                                "type": "text",
                                "text": time_info,
                                "size": "xxs",
                                "color": "#6B7280",
                                "margin": "xs",
                            },
                        ],
                    },
                    {
                        "type": "button",
                        "flex": 2,
                        "style": "primary",
                        "color": "#1D4ED8",
                        "height": "sm",
                        "action": {
                            "type": "uri",
                            "label": "比價",
                            "uri": link,
                        },
                    },
                ],
            }
        )

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#1E3A8A",
            "paddingAll": "lg",
            "contents": [
                {
                    "type": "text",
                    "text": f"✈️ {route_name}",
                    "color": "#FFFFFF",
                    "weight": "bold",
                    "size": "lg",
                },
                {
                    "type": "text",
                    "text": f"直飛 {TRIP_DAYS} 天｜已即時驗證低於 NT$ {target_price:,}",
                    "color": "#BFDBFE",
                    "size": "xs",
                    "margin": "xs",
                },
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "paddingAll": "lg",
            "contents": rows,
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#F9FAFB",
            "paddingAll": "sm",
            "contents": [
                {
                    "type": "text",
                    "text": footer_text,
                    "size": "xxs",
                    "color": "#6B7280",
                    "align": "center",
                }
            ],
        },
    }


def send_line_flex(alt_text: str, bubbles: list) -> bool:
    url = "https://api.line.me/v2/bot/message/push"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {LINE_ACCESS_TOKEN}",
    }
    flex_contents = bubbles[0] if len(bubbles) == 1 else {"type": "carousel", "contents": bubbles[:12]}
    payload = {
        "to": LINE_USER_ID,
        "messages": [{"type": "flex", "altText": alt_text[:400], "contents": flex_contents}],
    }

    resp = requests.post(url, headers=headers, json=payload, timeout=10)
    if resp.status_code == 200:
        print("✅ LINE Flex Message 發送成功")
        return True
    else:
        print(f"❌ LINE Flex Message 發送失敗 ({resp.status_code}): {resp.text}")
        return False


def main():
    tw_now = datetime.now(timezone(timedelta(hours=8)))
    today_date = tw_now.date()
    today_weekday = tw_now.weekday()

    if FORCE_SCAN_ALL:
        print("🚀 已啟用強制模式：將掃描全部 5 個日本航點。")
        today_routes = WATCHLIST
    else:
        today_routes = [r for r in WATCHLIST if today_weekday in r["days"]]

    if not today_routes:
        print("今天沒有排定要掃描的航線。")
        return

    quota_left = get_remaining_quota()
    print(f"目前 SerpApi 剩餘額度：{quota_left} 次（第一階段需消耗 {len(today_routes)} 次）")
    if 0 <= quota_left < len(today_routes):
        print("⚠️ 本月額度不足，暫停本次掃描。")
        return

    history = load_history()
    api_calls_used = 0
    bubbles = []
    hit_route_names = []
    newly_sent_records = {}

    for route in today_routes:
        dest = route["dest"]
        target = route["target_price"]
        print(f"\n[第一階段] 掃描 {route['name']}（目標低於 NT${target:,}）...")

        prices = fetch_calendar_prices(ORIGIN, dest)
        api_calls_used += 1

        # 先過濾出低於目標價的候選日期
        raw_candidates = [
            p for p in prices
            if isinstance(p.get("price"), (int, float)) and p["price"] < target
        ]
        raw_candidates.sort(key=lambda x: x["price"])

        # 在進入第二階段驗證前，先剔除冷卻期內的日期（省驗證額度）
        candidates = []
        for cand in raw_candidates:
            outbound = cand.get("outbound_date", "")
            ret = cand.get("return_date", "")
            key = f"{dest}_{outbound}_{ret}"
            if is_in_cooldown(history, key, today_date, int(cand["price"])):
                print(f"  ⏭️ 略過冷卻中日期：{outbound} ~ {ret}（NT${int(cand['price']):,}）")
                continue
            candidates.append(cand)

        if not candidates:
            print("  → 無需要驗證的新低價日期。")
            continue

        verified_hits = []
        for cand in candidates[:MAX_VERIFY_PER_ROUTE]:
            if quota_left >= 0 and (quota_left - api_calls_used) <= 0:
                print("  ⚠️ 剩餘額度不足，略過後續即時驗證。")
                break

            outbound = cand.get("outbound_date", "")
            ret = cand.get("return_date", "")
            print(f"  [第二階段] 即時驗證 {outbound} ~ {ret}（月曆預估 NT${int(cand['price']):,}）...")

            detail = verify_realtime_flight(ORIGIN, dest, outbound, ret)
            api_calls_used += 1

            if detail and detail["price"] < target:
                print(f"    ✅ 驗證通過：{detail['airline']} {detail['flight_number']}｜NT${detail['price']:,}")
                verified_hits.append(detail)
                key = f"{dest}_{outbound}_{ret}"
                newly_sent_records[key] = {
                    "price": detail["price"],
                    "sent_at": today_date.isoformat(),
                }
            else:
                actual = f"NT${detail['price']:,}" if detail else "查無直飛票"
                print(f"    ❌ 驗證未達標（即時價：{actual}），已過濾。")

        if verified_hits:
            verified_hits.sort(key=lambda x: x["price"])
            hit_route_names.append(route["name"].replace("台中 → ", ""))
            bubbles.append((route["name"], dest, target, verified_hits))

    if bubbles:
        now_str = tw_now.strftime("%m/%d %H:%M")
        remaining_after = (quota_left - api_calls_used) if quota_left >= 0 else "未知"
        footer_text = f"驗證時間 {now_str}｜本月剩餘額度約 {remaining_after} 次"

        final_bubbles = [
            build_route_bubble(name, dest, target, hits, footer_text)
            for name, dest, target, hits in bubbles
        ]
        mode_tag = "【全航點】" if FORCE_SCAN_ALL else ""
        alt_text = f"🔥 台中即時低價{mode_tag}：{'、'.join(hit_route_names)} 已驗證低於目標價！"

        # 確認 LINE 推播成功後，才將本次日期寫入冷卻紀錄
        if send_line_flex(alt_text, final_bubbles):
            history.update(newly_sent_records)
    else:
        print("\n本次掃描與即時驗證後，無新的低價直飛機票，不發送通知。")

    # 無論有無推播皆執行一次存檔，自動清理超過 3 天的過期紀錄
    save_history(history, today_date)


if __name__ == "__main__":
    main()
