import json
import os
from datetime import datetime, timezone
import requests

TRAVELPAYOUTS_TOKEN = os.environ["TRAVELPAYOUTS_TOKEN"]
# 相容兩種常見命名，避免 Secret 名稱不一致導致報錯
LINE_ACCESS_TOKEN = os.environ.get("LINE_ACCESS_TOKEN") or os.environ["LINE_CHANNEL_ACCESS_TOKEN"]
LINE_USER_ID = os.environ["LINE_USER_ID"]
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").lower() == "true"

HISTORY_FILE = "sent_history.json"
COOLDOWN_HOURS = 48
PRICE_DROP_OVERRIDE = 500  # 48小時內若再降價達 NT$ 500 以上，破例重發

AIRLINE_NAMES = {
    "IT": "台灣虎航",
    "JX": "星宇航空",
    "CI": "中華航空",
    "BR": "長榮航空",
    "MM": "樂桃航空",
    "GK": "捷星日本",
}

ROUTES = [
    {"dest": "OKA", "name": "沖繩", "target": 6500, "direct_only": True},
    {"dest": "NGO", "name": "名古屋", "target": 7500, "direct_only": True},
    {"dest": "TAK", "name": "高松", "target": 9500, "direct_only": True},
    {"dest": "KMJ", "name": "熊本", "target": 10500, "direct_only": True},
    {"dest": "NRT", "name": "東京成田", "target": 11500, "direct_only": True},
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
    url = "https://api.travelpayouts.com/aviasales/v3/prices_for_dates"
    params = {
        "origin": "RMQ",
        "destination": route["dest"],
        "currency": "twd",
        "one_way": "false",  # 強制只查來回票，避免誤抓單程票
        "sorting": "price",
        "direct": str(route["direct_only"]).lower(),
        "limit": 1,
        "token": TRAVELPAYOUTS_TOKEN,
    }
    resp = requests.get(url, params=params, timeout=15)
    resp.raise_for_status()
    data = resp.json().get("data", [])
    return data[0] if data else None


def build_flight_bubble(route, flight):
    price = int(flight["price"])
    diff = route["target"] - price
    dep_date = flight.get("departure_at", "")[:10]
    ret_date = flight.get("return_at", "")[:10]
    airline_code = flight.get("airline", "N/A")
    airline_display = AIRLINE_NAMES.get(airline_code, airline_code)
    link = f"https://www.aviasales.com{flight.get('link', '')}"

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
                    "text": airline_display,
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
                        {"type": "text", "text": f"去程：{dep_date}", "size": "sm", "color": "#555555"},
                        {"type": "text", "text": f"回程：{ret_date or '待確認'}", "size": "sm", "color": "#555555"},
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
                    "action": {"type": "uri", "label": "立即查看機票", "uri": link},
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
                print(f"[{route['name']}] 無符合條件航班")
                continue

            price = int(flight["price"])
            dep_date = flight.get("departure_at", "")[:10]
            ret_date = flight.get("return_at", "")[:10]
            flight_key = f"{route['dest']}_{dep_date}_{ret_date}"

            print(f"[{route['name']}] {dep_date}~{ret_date} | NT$ {price:,} / 目標 {route['target']:,}")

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
