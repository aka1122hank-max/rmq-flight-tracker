import json
import os
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
import requests

SERPAPI_API_KEY = os.environ["SERPAPI_API_KEY"].strip()
LINE_ACCESS_TOKEN = os.environ["LINE_ACCESS_TOKEN"].strip()
LINE_USER_ID = os.environ["LINE_USER_ID"].strip()  # 支援個人 ID (U開頭) 或群組 ID (C開頭)
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").strip().lower() == "true"

# ==========================================
# 1. 核心策略設定（方案 B：本月清艙 + 下月規劃）
# ==========================================
HISTORY_FILE = "sent_history.json"
COOLDOWN_HOURS = 48
FB_SEEN_DAYS = 14               # 已推播過的 FB 貼文保留 14 天不重複推播
PRICE_DROP_OVERRIDE = 500       # 48小時內再降價達 NT$ 500 破例重發
LOW_QUOTA_THRESHOLD = 10        # SerpApi 剩餘額度低於此值時發送提醒

TRAVEL_DURATION = 2             # 1 = 週末, 2 = 1週 (約 5~7 天), 3 = 2週
MIN_TRIP_DAYS = 5               # 最少幾天（5天4夜）
MAX_TRIP_DAYS = 7               # 最多幾天（7天6夜）
MIN_DAYS_AHEAD = 14             # 14 天內出發自動標記 ⚡即期清艙
EXCLUDE_LAST_MINUTE = False     # 保留即期清艙票，說走就走
ENABLE_FB_CLEARANCE = True      # 是否啟用飛趣 FB 台中清艙貼文監控（每日多扣 1 次額度）

# "overview" = 每日推播 8 條航線行情總覽 + 清艙傳送門 (+ 有新貼文時附飛趣 FB 卡)
# "alert"    = 僅推播跌破目標價、破歷史新低，或有新的飛趣台中清艙貼文
PUSH_MODE = os.environ.get("PUSH_MODE", "overview").strip().lower()

TW_TZ = timezone(timedelta(hours=8))
WEEKDAYS_ZH = ["一", "二", "三", "四", "五", "六", "日"]

# 2027 台灣主要國定連假區間（可視需求自行增修）
TW_HOLIDAYS = [
    ("2027-01-01", "2027-01-03", "元旦連假"),
    ("2027-02-05", "2027-02-11", "春節"),
    ("2027-02-27", "2027-03-01", "228連假"),
    ("2027-04-03", "2027-04-06", "清明連假"),
    ("2027-05-01", "2027-05-03", "勞動連假"),
    ("2027-06-09", "2027-06-09", "端午節"),
    ("2027-09-15", "2027-09-15", "中秋節"),
    ("2027-10-09", "2027-10-11", "國慶連假"),
]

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

# 固定卡片：台中出發旅行社清艙傳送門（零額度消耗，可自由增修）
CLEARANCE_PORTALS = [
    {
        "label": "🦁 雄獅旅遊｜台中出發日本",
        "uri": "https://www.liontravel.com/category/zh-tw/fromtaichung/northeastasia",
    },
    {
        "label": "🥤 可樂旅遊｜台中出發總站",
        "uri": "https://txg.colatour.com.tw/",
    },
    {
        "label": "✈️ 易遊網｜台中出發專區",
        "uri": "https://www.eztravel.com.tw/taichung/",
    },
    {
        "label": "⛰️ 山富旅遊｜台中出發專區",
        "uri": "https://www.travel4u.com.tw/group/area/106/default/",
    },
    {
        "label": "⚡ 飛趣旅遊｜FB 清艙粉專",
        "uri": "https://www.facebook.com/share/1McPQb4qAS/",
    },

]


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
    """將 YYYY-MM-DD 轉為 01/01(五) ~ 01/06(三)（6天5夜）"""
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        nights = (d2 - d1).days
        days = nights + 1
        w1 = WEEKDAYS_ZH[d1.weekday()]
        w2 = WEEKDAYS_ZH[d2.weekday()]
        return f"{d1.strftime('%m/%d')}({w1}) ~ {d2.strftime('%m/%d')}({w2})（{days}天{nights}夜）"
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


def detect_holiday(dep_str, ret_str):
    """檢查去回區間是否涵蓋台灣國定連假"""
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        for h_start, h_end, h_name in TW_HOLIDAYS:
            hs = datetime.strptime(h_start, "%Y-%m-%d")
            he = datetime.strptime(h_end, "%Y-%m-%d")
            if d1 <= he and d2 >= hs:
                return h_name
    except Exception:
        pass
    return None


def build_hotel_search_url(city_name, dep_str, ret_str):
    """零額度組合 Google Hotels 同日期查房連結（已 URL 編碼）"""
    clean_city = city_name.replace("成田", "").replace("仁川", "")
    if dep_str and ret_str and dep_str != "彈性日期" and ret_str != "彈性日期":
        q = quote(f"{clean_city} 飯店 {dep_str} to {ret_str}")
    else:
        q = quote(f"{clean_city} 飯店")
    return f"https://www.google.com/travel/hotels?q={q}"


def evaluate_price_status(price, target, market, is_last_minute, is_record_low, holiday_name):
    pct_diff = round((market - price) / market * 100)

    if price <= target or price <= market * 0.9:
        badge_text = "🟢 偏低甜價"
        badge_bg = "#E6F4EA"
        badge_color = "#137333"
        level = "green"
    elif price <= market * 1.1:
        badge_text = "🟡 合理行情"
        badge_bg = "#FEF7E0"
        badge_color = "#B06000"
        level = "yellow"
    else:
        badge_text = "🔴 偏高觀望"
        badge_bg = "#FCE8E6"
        badge_color = "#C5221F"
        level = "red"

    if is_record_low:
        advice = f"🔥 創下系統監控以來新低價！低於行情 {max(pct_diff, 0)}%，非常值得優先鎖定！"
    elif level == "green":
        if holiday_name:
            advice = f"🎉 涵蓋{holiday_name}且低於行情 {max(pct_diff, 0)}%，連假甜價建議直接入手！"
        elif is_last_minute:
            advice = f"⚡ 即期清艙票！低於行情 {max(pct_diff, 0)}%，適合說走就走！"
        else:
            advice = f"💡 低於近季行情 {max(pct_diff, 0)}%，直飛甜價，建議直接入手！"
    elif level == "yellow":
        if holiday_name:
            advice = f"🎉 涵蓋{holiday_name}且落在合理行情，連假檔期可考慮提早卡位。"
        elif is_last_minute:
            advice = "⚡ 即期出發落在合理區間，臨時想出國可考慮。"
        else:
            advice = "💡 落在近季合理區間，若有確定旅遊檔期可考慮下手。"
    else:
        advice = f"💡 高於近季行情 {abs(pct_diff)}%，目前偏貴建議繼續觀望。"

    return {
        "level": level,
        "badge_text": badge_text,
        "badge_bg": badge_bg,
        "badge_color": badge_color,
        "pct_diff": pct_diff,
        "advice": advice,
    }


# ==========================================
# 3. 歷史紀錄（48 小時冷卻 + 永久最低價 + FB 去重）
# ==========================================
def load_history():
    default_data = {"sent": {}, "stats": {}, "fb_seen": {}}
    if not os.path.exists(HISTORY_FILE):
        return default_data
    try:
        with open(HISTORY_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if "sent" not in data and "stats" not in data:
            return {"sent": data, "stats": {}, "fb_seen": {}}
        data.setdefault("sent", {})
        data.setdefault("stats", {})
        data.setdefault("fb_seen", {})
        return data
    except (json.JSONDecodeError, OSError):
        return default_data


def save_history(history):
    now = datetime.now(timezone.utc)
    cleaned_sent = {}
    for key, record in history.get("sent", {}).items():
        try:
            sent_at = datetime.fromisoformat(record["sent_at"])
            if (now - sent_at).total_seconds() < COOLDOWN_HOURS * 3600:
                cleaned_sent[key] = record
        except Exception:
            continue

    cleaned_fb = {}
    for url, seen_at_str in history.get("fb_seen", {}).items():
        try:
            seen_at = datetime.fromisoformat(seen_at_str)
            if (now - seen_at).total_seconds() < FB_SEEN_DAYS * 86400:
                cleaned_fb[url] = seen_at_str
        except Exception:
            continue

    payload = {
        "sent": cleaned_sent,
        "stats": history.get("stats", {}),
        "fb_seen": cleaned_fb,
    }
    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)


def should_notify(sent_records, flight_key, current_price):
    if IGNORE_COOLDOWN:
        return True
    if flight_key not in sent_records:
        return True

    record = sent_records[flight_key]
    sent_at = datetime.fromisoformat(record["sent_at"])
    hours_passed = (datetime.now(timezone.utc) - sent_at).total_seconds() / 3600

    if hours_passed >= COOLDOWN_HOURS:
        return True
    if current_price <= record["price"] - PRICE_DROP_OVERRIDE:
        print(f"  ↳ 冷卻中但再降價 NT$ {record['price'] - current_price:,}，破例通知！")
        return True

    return False


# ==========================================
# 4. SerpApi 查詢（機票雙區間 4 次 + 飛趣 FB 搜尋 1 次）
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
                # 過濾天數：只保留 5~7 天（4~6 晚）
                if dep_date and ret_date:
                    try:
                        d1 = datetime.strptime(dep_date, "%Y-%m-%d")
                        d2 = datetime.strptime(ret_date, "%Y-%m-%d")
                        trip_days = (d2 - d1).days + 1
                        if not (MIN_TRIP_DAYS <= trip_days <= MAX_TRIP_DAYS):
                            continue
                    except Exception:
                        pass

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
                    "holiday": detect_holiday(dep_date, ret_date),
                    "link": direct_link,
                }

    return results


def fetch_fb_clearance_posts(fb_seen):
    """借道 SerpApi Google Search 抓取近一週「飛趣旅遊 台中出發」新貼文（扣 1 次額度）"""
    params = {
        "engine": "google",
        "q": 'site:facebook.com ("飛趣旅遊" OR "Go Fly Trip") "台中出發"',
        "tbs": "qdr:w",  # 只抓過去一週內收錄的新貼文
        "hl": "zh-tw",
        "gl": "tw",
        "num": "5",
        "api_key": SERPAPI_API_KEY,
    }
    resp = requests.get("https://serpapi.com/search.json", params=params, timeout=20)
    resp.raise_for_status()
    data = resp.json()

    new_posts = []
    for item in data.get("organic_results") or []:
        link = (item.get("link") or "").split("?")[0]
        if not link or "facebook.com" not in link:
            continue
        if not IGNORE_COOLDOWN and link in fb_seen:
            continue

        snippet = (item.get("snippet") or item.get("title") or "").strip()
        # 簡潔截斷避免卡片過長
        if len(snippet) > 75:
            snippet = snippet[:75] + "…"

        new_posts.append(
            {
                "title": (item.get("title") or "飛趣旅遊 台中出發清艙")[:40],
                "snippet": snippet or "點擊查看最新台中出發清艙機票貼文",
                "date": item.get("date", "近期"),
                "link": link,
            }
        )
        if len(new_posts) >= 3:
            break

    return new_posts


# ==========================================
# 5. LINE 推播卡片（機票卡 + 清艙傳送門 + 飛趣 FB 卡）
# ==========================================
def build_flight_bubble(route, primary, secondary, is_record_low, prev_min, updated_at, quota_left):
    price = primary["price"]
    target = route["target"]
    market = route["market"]
    holiday_name = primary.get("holiday")
    status = evaluate_price_status(
        price, target, market, primary["is_last_minute"], is_record_low, holiday_name
    )

    diff_target = target - price
    target_str = f"低於目標 {diff_target:,}" if diff_target >= 0 else f"高於目標 {abs(diff_target):,}"
    pct_str = f"省 {status['pct_diff']}%" if status["pct_diff"] > 0 else f"高 {abs(status['pct_diff'])}%"
    compare_text = f"行情約 NT$ {market:,}（{pct_str}｜{target_str}）"

    tags = []
    if primary["is_last_minute"]:
        tags.append("⚡即期")
    if holiday_name:
        tags.append(f"🎉含{holiday_name}")
    tag_suffix = f" {' '.join(tags)}" if tags else ""

    date_line = f"📅 【{primary['label']}】{format_date_range(primary['dep_date'], primary['ret_date'])}{tag_suffix}"
    airline_line = f"✈️ {primary['airline']}｜直飛來回"

    price_block = [
        {
            "type": "text",
            "text": f"NT$ {price:,}",
            "weight": "bold",
            "size": "xxl",
            "color": "#D93025" if status["level"] == "green" or is_record_low else "#202124",
            "adjustMode": "shrink-to-fit",
        },
        {
            "type": "text",
            "text": compare_text,
            "size": "xs",
            "color": "#5F6368",
            "adjustMode": "shrink-to-fit",
        },
    ]

    if is_record_low:
        price_block.insert(
            0,
            {
                "type": "text",
                "text": f"🔥 破近期新低（原紀錄 NT$ {prev_min:,}）",
                "size": "xs",
                "color": "#D93025",
                "weight": "bold",
            },
        )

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

    if secondary:
        sec_date = format_short_date(secondary["dep_date"], secondary["ret_date"])
        sec_holiday = f" 🎉{secondary['holiday']}" if secondary.get("holiday") else ""
        detail_contents.append(
            {
                "type": "text",
                "text": f"🗓️ {secondary['label']}：NT$ {secondary['price']:,}（{sec_date}{sec_holiday}）",
                "size": "xs",
                "color": "#1A73E8",
                "margin": "xs",
                "wrap": True,
            }
        )

    hotel_url = build_hotel_search_url(route["name"], primary["dep_date"], primary["ret_date"])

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
                *price_block,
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
                    "type": "button",
                    "style": "secondary",
                    "height": "sm",
                    "action": {
                        "type": "uri",
                        "label": "🏨 查同日期飯店",
                        "uri": hotel_url,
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


def build_clearance_portal_bubble():
    """固定卡片：⚡ 說走就走｜旅行社清艙傳送門（5 家台中出發）"""
    portal_buttons = [
        {
            "type": "button",
            "style": "secondary",
            "height": "sm",
            "action": {
                "type": "uri",
                "label": p["label"],
                "uri": p["uri"],
            },
        }
        for p in CLEARANCE_PORTALS
    ]

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#B45309",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "text",
                    "text": "⚡ 說走就走｜旅行社清艙傳送門",
                    "color": "#FFFFFF",
                    "weight": "bold",
                    "size": "sm",
                    "flex": 1,
                    "adjustMode": "shrink-to-fit",
                }
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "14px",
            "contents": [
                {
                    "type": "text",
                    "text": "臨時請假撿便宜？直達 5 家台中出發清艙與計畫機票專區：",
                    "size": "xs",
                    "color": "#5F6368",
                    "wrap": True,
                },
                {"type": "separator", "margin": "sm"},
                {
                    "type": "box",
                    "layout": "vertical",
                    "spacing": "xs",
                    "margin": "sm",
                    "contents": portal_buttons,
                },
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "paddingTop": "0px",
            "contents": [
                {
                    "type": "text",
                    "text": "💡 飛趣即時流血票可同步鎖定 LINE 清艙社群",
                    "size": "xxs",
                    "color": "#9AA0A6",
                    "align": "center",
                    "wrap": True,
                }
            ],
        },
    }


def build_fb_clearance_bubble(posts):
    """條件卡片：偵測到飛趣旅遊 FB 台中出發新貼文時顯示"""
    post_blocks = []
    for idx, p in enumerate(posts):
        if idx > 0:
            post_blocks.append({"type": "separator", "margin": "sm"})
        post_blocks.append(
            {
                "type": "box",
                "layout": "vertical",
                "spacing": "xs",
                "margin": "sm" if idx > 0 else "none",
                "contents": [
                    {
                        "type": "text",
                        "text": f"📌 {p['date']}",
                        "size": "xxs",
                        "color": "#B91C1C",
                        "weight": "bold",
                    },
                    {
                        "type": "text",
                        "text": p["snippet"],
                        "size": "xs",
                        "color": "#3C4043",
                        "wrap": True,
                    },
                    {
                        "type": "button",
                        "style": "secondary",
                        "height": "sm",
                        "margin": "xs",
                        "action": {
                            "type": "uri",
                            "label": f"👉 查看 FB 貼文 #{idx + 1}",
                            "uri": p["link"],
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
            "layout": "horizontal",
            "backgroundColor": "#991B1B",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "text",
                    "text": "🔥 飛趣 FB｜台中清艙新貼文",
                    "color": "#FFFFFF",
                    "weight": "bold",
                    "size": "sm",
                    "flex": 1,
                    "adjustMode": "shrink-to-fit",
                }
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "14px",
            "contents": post_blocks,
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "paddingTop": "0px",
            "contents": [
                {
                    "type": "text",
                    "text": "⚠️ 清艙名額極少，請私訊確認成團與開票日期",
                    "size": "xxs",
                    "color": "#9AA0A6",
                    "align": "center",
                    "wrap": True,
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
                "altText": "台中機票雷達：最新雙區間行情 ＋ 旅行社清艙情報！",
                "contents": {"type": "carousel", "contents": bubbles[:12]},
            }
        ],
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=15)
    resp.raise_for_status()


def send_line_text(message):
    """系統異常或低額度防呆提醒"""
    try:
        url = "https://api.line.me/v2/bot/message/push"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {LINE_ACCESS_TOKEN}",
        }
        payload = {
            "to": LINE_USER_ID,
            "messages": [{"type": "text", "text": message}],
        }
        requests.post(url, headers=headers, json=payload, timeout=10)
    except Exception as e:
        print(f"發送系統提醒失敗：{e}")


# ==========================================
# 6. 主流程
# ==========================================
def main():
    history = load_history()
    sent_records = history["sent"]
    stats = history["stats"]
    fb_seen = history["fb_seen"]

    matched_items = []
    pending_sent_updates = {}
    today_str = datetime.now(TW_TZ).strftime("%Y-%m-%d")

    # 1. 查詢 8 條航線雙區間機票（4 次 SerpApi）
    try:
        dual_results = fetch_dual_month_explore()
    except Exception as e:
        err_msg = f"⚠️ 台中機票雷達查詢異常：{e}\n請檢查 GitHub Actions Log 或 SerpApi 額度狀態。"
        print(err_msg)
        send_line_text(err_msg)
        return

    for code, route in ROUTES.items():
        month_map = dual_results.get(code, {})
        candidates = list(month_map.values())
        if not candidates:
            print(f"[{route['name']}] 本月與下月皆無直飛票價")
            continue

        candidates.sort(key=lambda x: x["price"])
        primary = candidates[0]
        secondary = candidates[1] if len(candidates) > 1 else None
        price = primary["price"]

        prev_stat = stats.get(code)
        prev_min = prev_stat["min_price"] if prev_stat else None
        is_record_low = prev_min is not None and price < prev_min

        if prev_min is None or price < prev_min:
            stats[code] = {
                "min_price": price,
                "dep_date": primary["dep_date"],
                "ret_date": primary["ret_date"],
                "recorded_at": today_str,
            }

        sec_log = f" | {secondary['label']} NT$ {secondary['price']:,}" if secondary else ""
        low_tag = " [🔥破新低]" if is_record_low else ""
        print(
            f"[{route['name']}] 主推 {primary['label']} {primary['dep_date']}~{primary['ret_date']} "
            f"NT$ {price:,} ({primary['airline']}){low_tag}{sec_log}"
        )

        flight_key = f"{code}_{primary['dep_date']}_{primary['ret_date']}"
        is_deal = price <= route["target"]

        if PUSH_MODE == "overview" or is_deal or is_record_low:
            if PUSH_MODE == "overview" or should_notify(sent_records, flight_key, price):
                deal_score = (route["market"] - price) / route["market"]
                matched_items.append(
                    {
                        "score": deal_score,
                        "route": route,
                        "primary": primary,
                        "secondary": secondary,
                        "is_record_low": is_record_low,
                        "prev_min": prev_min,
                    }
                )
                if is_deal or is_record_low:
                    pending_sent_updates[flight_key] = {
                        "price": price,
                        "sent_at": datetime.now(timezone.utc).isoformat(),
                    }
            else:
                print(f"  ↳ 48 小時冷卻中，略過重複推播 ({flight_key})")

    # 2. 查詢飛趣旅遊 FB 台中出發清艙新貼文（1 次 SerpApi，失敗不影響主流程）
    fb_new_posts = []
    if ENABLE_FB_CLEARANCE:
        try:
            fb_new_posts = fetch_fb_clearance_posts(fb_seen)
            print(f"[飛趣 FB 清艙] 偵測到 {len(fb_new_posts)} 篇新貼文")
        except Exception as e:
            print(f"[飛趣 FB 清艙] 查詢略過（不影響機票推播）：{e}")

    quota_left = get_serpapi_remaining_quota()

    # 3. 組裝並推播輪播卡片
    if matched_items or fb_new_posts:
        matched_items.sort(key=lambda x: x["score"], reverse=True)
        updated_at = datetime.now(TW_TZ).strftime("%m/%d %H:%M")

        bubbles = [
            build_flight_bubble(
                item["route"],
                item["primary"],
                item["secondary"],
                item["is_record_low"],
                item["prev_min"],
                updated_at,
                quota_left,
            )
            for item in matched_items
        ]

        if fb_new_posts:
            bubbles.append(build_fb_clearance_bubble(fb_new_posts))
            now_iso = datetime.now(timezone.utc).isoformat()
            for p in fb_new_posts:
                fb_seen[p["link"]] = now_iso

        if matched_items:
            bubbles.append(build_clearance_portal_bubble())

        send_line_carousel(bubbles)
        sent_records.update(pending_sent_updates)
        print(f"已推播 {len(bubbles)} 張卡片（剩餘額度：{quota_left}）")
    else:
        print("今日無新的達標特價機票或清艙貼文，不發送推播。")

    if isinstance(quota_left, int) and quota_left <= LOW_QUOTA_THRESHOLD:
        send_line_text(f"⚠️ 台中機票雷達提醒：SerpApi 本月剩餘查詢額度僅剩 {quota_left} 次。")

    save_history(history)


if __name__ == "__main__":
    main()
