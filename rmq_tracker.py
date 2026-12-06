import json
import os
from datetime import datetime, timedelta, timezone
import requests

SERPAPI_API_KEY = os.environ["SERPAPI_API_KEY"]
LINE_ACCESS_TOKEN = os.environ["LINE_ACCESS_TOKEN"]
LINE_USER_ID = os.environ["LINE_USER_ID"]
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").lower() == "true"

HISTORY_FILE = "sent_history.json"
COOLDOWN_HOURS = 48
PRICE_DROP_OVERRIDE = 500  # 48小時內若再降價達 NT$ 500 以上，破例重發

# 預設掃描：30 天後出發，玩 5 天 4 夜（可依需求調整）
DAYS_AHEAD = 1
TRIP_DAYS = 5

ROUTES = [
    # 日本線 (6 條)
    {"dest": "OKA", "name": "沖繩", "target": 6500, "direct_only": True},
    {"dest": "NGO", "name": "名古屋", "target": 7500, "direct_only": True, "dep_weekday": 0, "trip_days": 4},  # 鎖定週一去、週五回（必抓虎航）
    {"dest": "TAK", "name": "高松", "target": 9500, "direct_only": True, "dep_weekday": 2, "trip_days": 4},   # 鎖定週三去、週日回（避開無航班日）
    {"dest": "KMJ", "name": "熊本", "target": 10500, "direct_only": True},
    {"dest": "NRT", "name": "東京成田", "target": 11500, "direct_only": True},
    {"dest": "CTS", "name": "札幌", "target": 13500, "direct_only": True},
    # 韓國 / 越南線 (2 條)
    {"dest": "ICN", "name": "首爾仁川", "target": 6500, "direct_only": True},
    {"dest": "HAN", "name": "河內", "target": 5500, "direct_only": True},
]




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
        print("  ↳ 手動模式：強制忽略冷卻限制")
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


def fetch_cheapest_flight(route):
    tw_tz = timezone(timedelta(hours=8))
    base_date = datetime.now(tw_tz) + timedelta(days=DAYS_AHEAD)

    # 若該航線有指定出發星期幾，自動往後對齊到最近的有飛日
    if "dep_weekday" in route:
        days_ahead = (route["dep_weekday"] - base_date.weekday()) % 7
        base_date += timedelta(days=days_ahead)

    trip_days = route.get("trip_days", TRIP_DAYS)
    dep_date = base_date.strftime("%Y-%m-%d")
    ret_date = (base_date + timedelta(days=trip_days)).strftime("%Y-%m-%d")

    url = "https://serpapi.com/search.json"
    params = {
        "engine": "google_flights",
        "departure_id": "RMQ",
        "arrival_id": route["dest"],
        "outbound_date": dep_date,
        "return_date": ret_date,
        "currency": "TWD",
        "hl": "zh-tw",
        "gl": "tw",
        "type": "1",
        "deep_search": "true",  # 強制完整載入虎航等廉航報價
        "api_key": SERPAPI_API_KEY,
    }
    if route["direct_only"]:
        params["stops"] = "1"

    resp = requests.get(url, params=params, timeout=30)  # deep_search 較花時間，timeout 放寬至 30 秒
    resp.raise_for_status()
    data = resp.json()

    candidates = (data.get("best_flights") or []) + (data.get("other_flights") or [])
    candidates = [f for f in candidates if f.get("price")]
    if not candidates:
        return None

    cheapest = min(candidates, key=lambda x: x["price"])
    airline = cheapest.get("flights", [{}])[0].get("airline", "N/A")
    google_url = data.get("search_metadata", {}).get(
        "google_flights_url", "https://www.google.com/travel/flights"
    )

    return {
        "price": int(cheapest["price"]),
        "dep_date": dep_date,
        "ret_date": ret_date,
        "airline": airline,
        "link": google_url,
    }

def build_flight_bubble(route, flight):
    price = flight["price"]
    diff = route["target"] - price

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#1A73E8",
            "paddingAll": "12px",
            "contents": [
                {
                    "type": "text",
                    "text": f"台中 ✈ {route['name']}",
                    "color": "#FFFFFF",
                    "weight": "bold",
                    "size": "md",
                    "flex": 1,
                },
                {
                    "type": "text",
                    "text": flight["airline"],
                    "color": "#E8F0FE",
                    "size": "sm",
                    "align": "end",
                    "flex": 0,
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
                    "color": "#D93025",
                    "adjustMode": "shrink-to-fit",
                },
                {
                    "type": "text",
                    "text": f"低於目標價 NT$ {diff:,}（門檻 {route['target']:,}）",
                    "size": "xs",
                    "color": "#188038",
                    "weight": "bold",
                    "adjustMode": "shrink-to-fit",
                },
                {"type": "separator", "margin": "md"},
                {
                    "type": "box",
                    "layout": "vertical",
                    "margin": "md",
                    "spacing": "xs",
                    "contents": [
                        {"type": "text", "text": f"去程：{flight['dep_date']}", "size": "sm", "color": "#555555"},
                        {"type": "text", "text": f"回程：{flight['ret_date']}", "size": "sm", "color": "#555555"},
                    ],
                },
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "contents": [
                {
                    "type": "button",
                    "style": "primary",
                    "color": "#1A73E8",
                    "height": "sm",
                    "action": {"type": "uri", "label": "前往 Google Flights 查看", "uri": flight["link"]},
                }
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
                "altText": f"發現 {len(bubbles)} 條台中飛日本特價機票！",
                "contents": {"type": "carousel", "contents": bubbles[:12]},
            }
        ],
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=15)
    resp.raise_for_status()


def main():
    history = load_history()
    bubbles = []
    pending_updates = {}

    for route in ROUTES:
        try:
            flight = fetch_cheapest_flight(route)
            if not flight:
                print(f"[{route['name']}] 該日期無直飛航班")
                continue

            price = flight["price"]
            flight_key = f"{route['dest']}_{flight['dep_date']}_{flight['ret_date']}"

            print(
                f"[{route['name']}] {flight['dep_date']}~{flight['ret_date']} "
                f"| {flight['airline']} | NT$ {price:,} / 目標 {route['target']:,}"
            )

            if price <= route["target"]:
                if should_notify(history, flight_key, price):
                    bubbles.append(build_flight_bubble(route, flight))
                    pending_updates[flight_key] = {
                        "price": price,
                        "sent_at": datetime.now(timezone.utc).isoformat(),
                    }
                else:
                    print(f"  ↳ 48 小時冷卻中，略過重複推播 ({flight_key})")
        except Exception as e:
            print(f"[{route['name']}] 掃描失敗：{e}")

    if bubbles:
        send_line_carousel(bubbles)
        history.update(pending_updates)
        print(f"已推播 {len(bubbles)} 張特價卡片")
    else:
        print("今日無新的達標特價機票，不發送推播。")

    save_history(history)


if __name__ == "__main__":
    main()
