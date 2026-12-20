import argparse
import calendar
import json
import os
import statistics
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
import requests

# ==========================================
# 0. 環境變數與基礎憑證
# ==========================================
SERPAPI_API_KEY = os.environ.get("SERPAPI_API_KEY", "").strip()
LINE_ACCESS_TOKEN = os.environ.get("LINE_ACCESS_TOKEN", "").strip()
LINE_USER_ID = os.environ.get("LINE_USER_ID", "").strip()
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").strip().lower() == "true"
PUSH_MODE = os.environ.get("PUSH_MODE", "auto").strip().lower()  # auto / overview / alert
TRAVELERS = max(1, int(os.environ.get("TRAVELERS", "2") or "2"))  # 預設雙人快閃總計參考

# 自動偵測 GitHub Repo 與戰情室 / 圖表網址（相容 Cloudflare Pages 與 GitHub Pages）
GITHUB_REPOSITORY = os.environ.get("GITHUB_REPOSITORY", "").strip()
DASHBOARD_URL_ENV = (
    os.environ.get("DASHBOARD_URL", "").strip()
    or os.environ.get("CLOUDFLARE_PAGES_URL", "").strip()
)
CHART_BASE_URL_ENV = os.environ.get("CHART_BASE_URL", "").strip()

# ==========================================
# 1. 旗艦 v3.1 核心策略與真實落地成本參數
# ==========================================
LEDGER_FILE = "price_ledger.json"
LEGACY_HISTORY_FILE = "sent_history.json"
HEALTH_FILE = "run_health.json"
DASHBOARD_DATA_FILE = "dashboard_data.json"
CHART_FILE = "weekly_chart.png"
PENDING_PAYLOAD_FILE = ".pending_line_payload.json"

COOLDOWN_HOURS = 48
PRICE_DROP_OVERRIDE = 500          # 冷卻期內真實成本再降 >= $500 破例重推
LOW_QUOTA_THRESHOLD = 15           # SerpApi 剩餘低於此值發警告
HEALTH_COVERAGE_FLOOR = 55         # 主動掃描覆蓋率低於 55% 發出健康異常警報
MAX_SNIPER_CALLS_PER_RUN = 2       # 每日精準補狙上限（~60 次/月）
HISTORY_RETENTION_DAYS = 60        # 每條航線保留 60 天報價時序
MAX_FLEX_CAROUSEL_BYTES = 46000    # LINE 單組 Carousel 上限 50 KB，留 4 KB 緩衝

# 真實落地成本加權基準（台中人視角）
LCC_BAGGAGE_COST = 2200            # 廉航來回 20kg 託運行李還原費
TPE_TRANSFER_COST = 1400           # 台中↔桃園高鐵/停車/油資接駁費
TPE_TIME_PENALTY = 800             # 台中↔桃園往返 ~4 小時時間與體力成本
TPE_TOTAL_PENALTY = TPE_TRANSFER_COST + TPE_TIME_PENALTY  # 合計 +$2,200

# 住宿偏高警示門檻（每晚/雙人房 TWD）
HOTEL_HIGH_THRESHOLD = {"jp": 4800, "sea": 3600, "kr": 4200}

# 檔期與紅眼規則
MONTH_ROLLOVER_DAY = 19            # 每月 19 號起自動滾動掃 [下月, 下下月]
MAX_PREFERRED_DAYS = 7             # 超過 7 天標記 ⚠️偏長 並扣評分
MIN_DAYS_AHEAD = 14                # 14 天內出發標記 ⚡即期
OVERVIEW_WEEKDAYS = [5]            # auto 模式下週六推播完整戰情大盤 (0=週一..5=週六)

TW_TZ = timezone(timedelta(hours=8))
WEEKDAYS_ZH = ["一", "二", "三", "四", "五", "六", "日"]

# 傳統航空＆含託運行李航空識別（免加計 LCC_BAGGAGE_COST；含星悅航空 KKJ）
FSC_KEYWORDS = [
    "長榮", "中華", "華航", "星宇", "日本航空", "全日空", "國泰",
    "泰航", "泰國國際", "越航", "越南航空", "大韓", "韓亞", "星悅",
    "eva", "china airlines", "starlux", "jal", "ana",
    "japan airlines", "all nippon", "cathay", "thai airways",
    "vietnam airlines", "korean air", "asiana", "starflyer",
]

# 台中出發固定班表參考對照（零成本補齊 Explore 缺少的時刻）
RMQ_TIMETABLE_MAP = [
    ("RMQ", "TAK", ("星宇", "starlux"), "約08:50去/13:20回"),
    ("RMQ", "KMJ", ("星宇", "starlux"), "約15:05去/19:15回"),
    ("RMQ", "NRT", ("星宇", "starlux"), "約08:40去/14:00回"),
    ("RMQ", "CTS", ("星宇", "starlux"), "約09:00去/15:00回"),
    ("RMQ", "OKA", ("星宇", "starlux"), "約13:15去/16:45回"),
    ("RMQ", "DAD", ("星宇", "starlux"), "約07:50去/10:40回"),
    ("RMQ", "PQC", ("星宇", "starlux"), "約07:45去/11:45回"),
    ("RMQ", "NGO", ("虎航", "tigerair"), "約12:00去/16:45回"),
    ("RMQ", "OKA", ("虎航", "tigerair"), "約08:30去/11:55回"),
    ("RMQ", "ICN", ("德威", "t'way"), "約18:00去/22:40回"),
    ("RMQ", "ICN", ("大韓", "korean"), "約12:30去/16:50回"),
    ("RMQ", "HAN", ("越捷", "vietjet"), "約16:00去/20:30回"),
]

# 2027 台灣國定連假
TW_HOLIDAYS = [
    ("2027-01-01", "2027-01-03", "元旦連假"),
    ("2027-02-05", "2027-02-11", "春節"),
    ("2027-02-27", "2027-03-01", "228連假"),
    ("2027-04-03", "2027-04-06", "清明連假"),
    ("2027-04-30", "2027-05-02", "勞動連假"),
    ("2027-06-09", "2027-06-09", "端午節"),
    ("2027-09-15", "2027-09-15", "中秋節"),
    ("2027-10-09", "2027-10-11", "國慶連假"),
]

# 目的地旺季／公休避雷針
DEST_PEAK_CALENDAR = [
    ((12, 29), (1, 3), "日年末公休", {"jp"}),
    ((3, 25), (4, 10), "日櫻花旺季", {"jp"}),
    ((4, 29), (5, 5), "日黃金週", {"jp"}),
    ((8, 12), (8, 16), "日盂蘭盆節", {"jp"}),
    ((11, 15), (11, 30), "日賞楓旺季", {"jp"}),
    ((4, 12), (4, 16), "泰潑水節", {"sea"}),
    ((2, 5), (2, 12), "越南春節", {"sea"}),
    ((2, 5), (2, 9), "韓春節", {"kr"}),
    ((9, 14), (9, 17), "韓秋夕", {"kr"}),
]

# ==========================================
# 2. 航線監控清單（台中 11 線 + 桃園日泰 24 線，共 35 線）
# ==========================================
ROUTES = {
    # --- 台中出發・日本 (RMQ) ---
    "OKA": {"origin": "RMQ", "origin_name": "台中", "dest": "OKA", "name": "沖繩", "region": "jp", "base_type": "lcc", "target": 6500, "market": 7500, "sniper_tier": 0},
    "NGO": {"origin": "RMQ", "origin_name": "台中", "dest": "NGO", "name": "名古屋", "region": "jp", "base_type": "lcc", "target": 7500, "market": 8500, "sniper_tier": 1, "sniper_wd": [4, 6, 1]},
    "TAK": {"origin": "RMQ", "origin_name": "台中", "dest": "TAK", "name": "高松", "region": "jp", "base_type": "fsc", "target": 9500, "market": 10800, "sniper_tier": 1, "sniper_wd": [4, 6, 1]},
    "KMJ": {"origin": "RMQ", "origin_name": "台中", "dest": "KMJ", "name": "熊本", "region": "jp", "base_type": "fsc", "target": 10500, "market": 12000, "sniper_tier": 1, "sniper_wd": [4, 6, 1]},
    "NRT": {"origin": "RMQ", "origin_name": "台中", "dest": "NRT", "name": "東京成田", "region": "jp", "base_type": "fsc", "target": 11500, "market": 13200, "sniper_tier": 0},
    "CTS": {"origin": "RMQ", "origin_name": "台中", "dest": "CTS", "name": "札幌", "region": "jp", "base_type": "fsc", "target": 13500, "market": 15800, "sniper_tier": 0},

    # --- 台中出發・越泰韓 (RMQ) ---
    "DAD": {"origin": "RMQ", "origin_name": "台中", "dest": "DAD", "name": "峴港", "region": "sea", "base_type": "fsc", "target": 7200, "market": 9000, "sniper_tier": 1, "sniper_wd": [4, 5, 2]},
    "HAN": {"origin": "RMQ", "origin_name": "台中", "dest": "HAN", "name": "河內", "region": "sea", "base_type": "lcc", "target": 5500, "market": 6800, "sniper_tier": 1, "sniper_wd": [4, 6, 2]},
    "PQC": {"origin": "RMQ", "origin_name": "台中", "dest": "PQC", "name": "富國島", "region": "sea", "base_type": "fsc", "target": 8500, "market": 10500, "sniper_tier": 1, "sniper_wd": [4, 6, 2]},
    "CNX": {"origin": "RMQ", "origin_name": "台中", "dest": "CNX", "name": "清邁", "region": "sea", "base_type": "lcc", "target": 7200, "market": 9200, "sniper_tier": 0},
    "ICN": {"origin": "RMQ", "origin_name": "台中", "dest": "ICN", "name": "首爾仁川", "region": "kr", "base_type": "lcc", "target": 6500, "market": 7800, "sniper_tier": 0},

    # --- 桃園出發・VIP 優先關注（北九州 / 大分 / 小松）---
    "TPE_KKJ": {"origin": "TPE", "origin_name": "桃園", "dest": "KKJ", "name": "北九州", "region": "jp", "base_type": "fsc", "target": 7500, "market": 9200, "priority": True, "sniper_tier": 3, "sniper_wd": [3, 5, 0]},
    "TPE_OIT": {"origin": "TPE", "origin_name": "桃園", "dest": "OIT", "name": "大分", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "priority": True, "sniper_tier": 3, "sniper_wd": [2, 5]},
    "TPE_KMQ": {"origin": "TPE", "origin_name": "桃園", "dest": "KMQ", "name": "小松", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8500, "priority": True, "sniper_tier": 3, "sniper_wd": [3, 6]},

    # --- 桃園出發・泰國主力 (TPE) ---
    "TPE_BKK": {"origin": "TPE", "origin_name": "桃園", "dest": "BKK", "alt_dests": ["DMK"], "sniper_dest": "BKK,DMK", "name": "曼谷", "region": "sea", "base_type": "lcc", "target": 6200, "market": 8000, "sniper_tier": 2, "sniper_wd": [4, 5, 1]},
    "TPE_CNX": {"origin": "TPE", "origin_name": "桃園", "dest": "CNX", "name": "清邁", "region": "sea", "base_type": "lcc", "target": 6500, "market": 8500, "sniper_tier": 2, "sniper_wd": [4, 6, 1]},

    # --- 桃園出發・日本全線（保留 TPE_FUK）---
    "TPE_CTS": {"origin": "TPE", "origin_name": "桃園", "dest": "CTS", "name": "札幌", "region": "jp", "base_type": "lcc", "target": 8500, "market": 11000, "sniper_tier": 0},
    "TPE_HKD": {"origin": "TPE", "origin_name": "桃園", "dest": "HKD", "name": "函館", "region": "jp", "base_type": "lcc", "target": 7500, "market": 9500, "sniper_tier": 0},
    "TPE_AKJ": {"origin": "TPE", "origin_name": "桃園", "dest": "AKJ", "name": "旭川", "region": "jp", "base_type": "lcc", "target": 7500, "market": 9500, "sniper_tier": 0},
    "TPE_SDJ": {"origin": "TPE", "origin_name": "桃園", "dest": "SDJ", "name": "仙台", "region": "jp", "base_type": "lcc", "target": 7000, "market": 9000, "sniper_tier": 0},
    "TPE_HNA": {"origin": "TPE", "origin_name": "桃園", "dest": "HNA", "name": "花卷", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "sniper_tier": 0},
    "TPE_AXT": {"origin": "TPE", "origin_name": "桃園", "dest": "AXT", "name": "秋田", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "sniper_tier": 0},
    "TPE_FKS": {"origin": "TPE", "origin_name": "桃園", "dest": "FKS", "name": "福島", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "sniper_tier": 0},
    "TPE_KIJ": {"origin": "TPE", "origin_name": "桃園", "dest": "KIJ", "name": "新潟", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "sniper_tier": 0},
    "TPE_IBR": {"origin": "TPE", "origin_name": "桃園", "dest": "IBR", "name": "茨城", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "sniper_tier": 0},
    "TPE_NRT": {"origin": "TPE", "origin_name": "桃園", "dest": "NRT", "name": "東京成田", "region": "jp", "base_type": "lcc", "target": 7000, "market": 9000, "sniper_tier": 0},
    "TPE_HND": {"origin": "TPE", "origin_name": "桃園", "dest": "HND", "name": "東京羽田", "region": "jp", "base_type": "lcc", "target": 7500, "market": 9500, "sniper_tier": 0},
    "TPE_KIX": {"origin": "TPE", "origin_name": "桃園", "dest": "KIX", "name": "大阪關西", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8500, "sniper_tier": 0},
    "TPE_OKJ": {"origin": "TPE", "origin_name": "桃園", "dest": "OKJ", "name": "岡山", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "sniper_tier": 0},
    "TPE_YGJ": {"origin": "TPE", "origin_name": "桃園", "dest": "YGJ", "name": "米子", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "sniper_tier": 0},
    "TPE_KCZ": {"origin": "TPE", "origin_name": "桃園", "dest": "KCZ", "name": "高知", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "sniper_tier": 0},
    "TPE_FUK": {"origin": "TPE", "origin_name": "桃園", "dest": "FUK", "name": "福岡", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8500, "sniper_tier": 0},
    "TPE_HSG": {"origin": "TPE", "origin_name": "桃園", "dest": "HSG", "name": "佐賀", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "sniper_tier": 0},
    "TPE_KMI": {"origin": "TPE", "origin_name": "桃園", "dest": "KMI", "name": "宮崎", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "sniper_tier": 0},
    "TPE_ISG": {"origin": "TPE", "origin_name": "桃園", "dest": "ISG", "name": "石垣島", "region": "jp", "base_type": "lcc", "target": 5000, "market": 6500, "sniper_tier": 0},
}

VIP_KEYS = [k for k, r in ROUTES.items() if r.get("priority")]


# ==========================================
# 3. 動態憑證、網址解析、即時匯率與基礎工具
# ==========================================
def get_line_credentials():
    token = (os.environ.get("LINE_ACCESS_TOKEN") or LINE_ACCESS_TOKEN or "").strip()
    user_id = (os.environ.get("LINE_USER_ID") or LINE_USER_ID or "").strip()
    return token, user_id


def resolve_public_urls(now_tw):
    """優先使用 DASHBOARD_URL / CHART_BASE_URL；自動相容 Cloudflare Pages 與 GitHub Pages"""
    dashboard_url = (
        os.environ.get("DASHBOARD_URL", "").strip()
        or os.environ.get("CLOUDFLARE_PAGES_URL", "").strip()
        or DASHBOARD_URL_ENV
    )
    if not dashboard_url and GITHUB_REPOSITORY and "/" in GITHUB_REPOSITORY:
        owner, repo = GITHUB_REPOSITORY.split("/", 1)
        dashboard_url = f"https://{owner}.github.io/{repo}/"

    chart_base = os.environ.get("CHART_BASE_URL", "").strip() or CHART_BASE_URL_ENV
    ts = int(now_tw.timestamp())
    chart_url = ""

    if chart_base:
        chart_url = f"{chart_base.rstrip('/')}/{CHART_FILE}?v={ts}"
    elif dashboard_url and ".pages.dev" in dashboard_url:
        chart_url = f"{dashboard_url.rstrip('/')}/{CHART_FILE}?v={ts}"
    elif GITHUB_REPOSITORY and "/" in GITHUB_REPOSITORY:
        owner, repo = GITHUB_REPOSITORY.split("/", 1)
        chart_url = f"https://raw.githubusercontent.com/{owner}/{repo}/main/{CHART_FILE}?v={ts}"
    elif dashboard_url:
        chart_url = f"{dashboard_url.rstrip('/')}/{CHART_FILE}?v={ts}"

    if dashboard_url and not dashboard_url.endswith("/"):
        dashboard_url = dashboard_url + "/"
    return dashboard_url, chart_url


def fetch_fx_rates():
    """免費免金鑰抓取即時匯率（TWD 兌 JPY / THB / VND / KRW）"""
    try:
        resp = requests.get("https://open.er-api.com/v6/latest/TWD", timeout=10)
        resp.raise_for_status()
        rates = resp.json().get("rates", {})
        out = {}
        if rates.get("JPY"):
            out["JPY"] = round(1.0 / rates["JPY"], 4)
        if rates.get("THB"):
            out["THB"] = round(1.0 / rates["THB"], 3)
        if rates.get("VND"):
            out["VND_1K"] = round(1000.0 / rates["VND"], 2)
        if rates.get("KRW"):
            out["KRW_1K"] = round(1000.0 / rates["KRW"], 2)
        return out
    except Exception:
        return {}


def format_fx_banner(fx):
    if not fx:
        return ""
    parts = []
    if "JPY" in fx:
        tag = "低檔" if fx["JPY"] <= 0.215 else ("偏高" if fx["JPY"] >= 0.230 else "")
        parts.append(f"💴JPY {fx['JPY']:.3f}{f'({tag})' if tag else ''}")
    if "THB" in fx:
        parts.append(f"🇹🇭THB {fx['THB']:.2f}")
    if "VND_1K" in fx:
        parts.append(f"🇻🇳千盾 {fx['VND_1K']:.2f}")
    return " ｜ ".join(parts)


def is_fsc_airline(airline_name):
    if not airline_name:
        return False
    low = airline_name.lower()
    return any(kw in low for kw in FSC_KEYWORDS)


def lookup_ref_timetable(origin, dest, airline_name):
    if not airline_name:
        return ""
    low = airline_name.lower()
    for o, d, kws, slot in RMQ_TIMETABLE_MAP:
        if o == origin and d == dest and any(k in low for k in kws):
            return slot
    return ""


def calc_route_benchmarks(route):
    base_bag = 0 if route.get("base_type") == "fsc" else LCC_BAGGAGE_COST
    base_tpe = TPE_TOTAL_PENALTY if route["origin"] == "TPE" else 0
    return {
        "real_target": route["target"] + base_bag + base_tpe,
        "real_market": route["market"] + base_bag + base_tpe,
    }


def calc_real_cost(route, price, airline_name):
    fsc = is_fsc_airline(airline_name)
    bag_cost = 0 if fsc else LCC_BAGGAGE_COST
    tpe_cost = TPE_TOTAL_PENALTY if route["origin"] == "TPE" else 0
    real_cost = int(price) + bag_cost + tpe_cost
    is_fsc_inversion = (
        route.get("base_type") == "lcc"
        and fsc
        and real_cost <= calc_route_benchmarks(route)["real_target"] + 500
    )
    return {
        "is_fsc": fsc,
        "bag_cost": bag_cost,
        "tpe_cost": tpe_cost,
        "real_cost": real_cost,
        "is_fsc_inversion": is_fsc_inversion,
    }


def format_duration(minutes):
    try:
        m = int(minutes)
        if m <= 0:
            return ""
        h, rem = divmod(m, 60)
        if h and rem:
            return f"{h}小時{rem}分"
        return f"{h}小時" if h else f"{rem}分"
    except Exception:
        return ""


def calc_trip_days(dep_str, ret_str):
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        return max((d2 - d1).days + 1, 1)
    except Exception:
        return 0


def is_tw_holiday(date_obj):
    for h_start, h_end, _ in TW_HOLIDAYS:
        if datetime.strptime(h_start, "%Y-%m-%d") <= date_obj <= datetime.strptime(h_end, "%Y-%m-%d"):
            return True
    return False


def calc_leave_days(dep_str, ret_str):
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        leave = 0
        cur = d1
        while cur <= d2:
            if cur.weekday() < 5 and not is_tw_holiday(cur):
                leave += 1
            cur += timedelta(days=1)
        return leave
    except Exception:
        return None


def detect_holiday(dep_str, ret_str):
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        for h_start, h_end, h_name in TW_HOLIDAYS:
            if d1 <= datetime.strptime(h_end, "%Y-%m-%d") and d2 >= datetime.strptime(h_start, "%Y-%m-%d"):
                return h_name
    except Exception:
        pass
    return None


def detect_dest_peak(dep_str, ret_str, region):
    """檢查出發～回程是否重疊當地旺季或連假公休"""
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
    except Exception:
        return None

    cur = d1
    while cur <= d2:
        md = (cur.month, cur.day)
        for start_md, end_md, label, regions in DEST_PEAK_CALENDAR:
            if region not in regions:
                continue
            if start_md <= end_md:
                if start_md <= md <= end_md:
                    return label
            else:
                if md >= start_md or md <= end_md:
                    return label
        cur += timedelta(days=1)
    return None


def days_until_departure(dep_str):
    try:
        dep = datetime.strptime(dep_str, "%Y-%m-%d").replace(tzinfo=TW_TZ)
        now = datetime.now(TW_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
        return (dep - now).days
    except Exception:
        return 999


def format_date_range(dep_str, ret_str):
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        nights = (d2 - d1).days
        days = nights + 1
        return f"{d1.strftime('%m/%d')}({WEEKDAYS_ZH[d1.weekday()]})~{d2.strftime('%m/%d')}({WEEKDAYS_ZH[d2.weekday()]})（{days}天{nights}夜）"
    except Exception:
        return f"{dep_str} ~ {ret_str}"


def format_short_date(dep_str, ret_str):
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        return f"{d1.strftime('%m/%d')}~{d2.strftime('%m/%d')}"
    except Exception:
        return f"{dep_str}~{ret_str}"


def build_hotel_search_url(city_name, dep_str, ret_str):
    clean = city_name.replace("成田", "").replace("羽田", "").replace("仁川", "").replace("關西", "")
    if dep_str and ret_str and "彈性" not in dep_str:
        q = quote(f"{clean} 飯店 {dep_str} to {ret_str}")
    else:
        q = quote(f"{clean} 飯店")
    return f"https://www.google.com/travel/hotels?q={q}"


def parse_hour_min(time_str):
    try:
        part = time_str.strip().split()[-1]
        hh, mm = part.split(":")[:2]
        return int(hh), f"{int(hh):02d}:{int(mm):02d}"
    except Exception:
        return None, ""


# ==========================================
# 4. 額度查詢與熔斷降級引擎 (Circuit Breaker)
# ==========================================
def get_serpapi_remaining_quota():
    try:
        resp = requests.get(
            "https://serpapi.com/account.json",
            params={"api_key": SERPAPI_API_KEY},
            timeout=15,
        )
        resp.raise_for_status()
        val = resp.json().get("plan_searches_left")
        return int(val) if val is not None else None
    except Exception:
        return None


def get_line_quota_str():
    token, _ = get_line_credentials()
    if not token:
        return "N/A"
    headers = {"Authorization": f"Bearer {token}"}
    try:
        c = requests.get("https://api.line.me/v2/bot/message/quota/consumption", headers=headers, timeout=15)
        c.raise_for_status()
        used = c.json().get("totalUsage", "?")
        q = requests.get("https://api.line.me/v2/bot/message/quota", headers=headers, timeout=15)
        q.raise_for_status()
        qd = q.json()
        limit = qd.get("value") if qd.get("type") == "limited" else "∞"
        return f"{used}/{limit}"
    except Exception:
        return "N/A"


def evaluate_circuit_breaker(quota_left, now_tw):
    days_in_month = calendar.monthrange(now_tw.year, now_tw.month)[1]
    days_left = max(days_in_month - now_tw.day + 1, 1)

    if quota_left is None:
        return {
            "level": 0, "label": "🟢 健康", "sniper_cap": MAX_SNIPER_CALLS_PER_RUN,
            "windows": 2, "run_rmq_global": (now_tw.day % 2 == 0), "projected_end": "N/A",
        }

    avg_daily_burn = 7.0
    projected_end = round(quota_left - days_left * avg_daily_burn)

    if quota_left <= 5:
        return {"level": 3, "label": "🔴 熔斷停機", "sniper_cap": 0, "windows": 0, "run_rmq_global": False, "projected_end": projected_end}
    if quota_left < days_left * 4.5 + 5:
        return {"level": 2, "label": "🟠 省電模式", "sniper_cap": 0, "windows": 1, "run_rmq_global": False, "projected_end": projected_end}
    if quota_left < days_left * 6.5 + 8:
        return {"level": 1, "label": "🟡 節流降級", "sniper_cap": 0, "windows": 2, "run_rmq_global": (now_tw.day % 2 == 0), "projected_end": projected_end}
    return {"level": 0, "label": "🟢 健康", "sniper_cap": MAX_SNIPER_CALLS_PER_RUN, "windows": 2, "run_rmq_global": (now_tw.day % 2 == 0), "projected_end": projected_end}


# ==========================================
# 5. 量化時序資料庫（原子寫入 + 連跌追蹤 + 進場視窗統計）
# ==========================================
def load_ledger():
    default = {"schema_version": 3, "sent": {}, "stats": {}, "series": {}}
    src_file = LEDGER_FILE if os.path.exists(LEDGER_FILE) else (LEGACY_HISTORY_FILE if os.path.exists(LEGACY_HISTORY_FILE) else None)
    if not src_file:
        return default
    try:
        with open(src_file, "r", encoding="utf-8") as f:
            data = json.load(f)
        if "sent" not in data and "stats" not in data:
            return {"schema_version": 3, "sent": data, "stats": {}, "series": {}}
        data.setdefault("schema_version", 3)
        data.setdefault("sent", {})
        data.setdefault("stats", {})
        data.setdefault("series", {})
        return data
    except (json.JSONDecodeError, OSError):
        return default


def atomic_write_json(path, payload):
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def save_ledger(ledger, now_tw):
    now_utc = datetime.now(timezone.utc)
    cleaned_sent = {}
    for k, rec in ledger.get("sent", {}).items():
        try:
            sent_at = datetime.fromisoformat(rec["sent_at"])
            if (now_utc - sent_at).total_seconds() < COOLDOWN_HOURS * 3600:
                cleaned_sent[k] = rec
        except Exception:
            continue

    cutoff = (now_tw - timedelta(days=HISTORY_RETENTION_DAYS)).strftime("%Y-%m-%d")
    cleaned_series = {}
    for rk, pts in ledger.get("series", {}).items():
        kept = [p for p in pts if p.get("d", "") >= cutoff]
        if kept:
            cleaned_series[rk] = kept[-HISTORY_RETENTION_DAYS:]

    payload = {
        "schema_version": 3,
        "last_run": now_tw.strftime("%Y-%m-%d %H:%M"),
        "sent": cleaned_sent,
        "stats": ledger.get("stats", {}),
        "series": cleaned_series,
    }
    atomic_write_json(LEDGER_FILE, payload)


def update_series_and_quant(ledger, route_key, today_str, price, real_cost, source, lead_days, hotel_price):
    pts = ledger["series"].setdefault(route_key, [])
    past_pts = [p for p in pts if p.get("d") != today_str]
    pr_pct = None
    momentum_pct = None
    consecutive_drops = 0
    sample_days = len(past_pts)

    if sample_days >= 4:
        past_reals = [p["r"] for p in past_pts]
        cheaper_count = sum(1 for r in past_reals if r < real_cost)
        pr_pct = round(cheaper_count / len(past_reals) * 100)

    if past_pts:
        recent_7 = [p["r"] for p in past_pts[-7:]]
        ref_7 = statistics.median(recent_7)
        if ref_7 > 0:
            momentum_pct = round((real_cost - ref_7) / ref_7 * 100, 1)

        seq = [p["r"] for p in past_pts[-10:]] + [real_cost]
        for idx in range(len(seq) - 1, 0, -1):
            if seq[idx] < seq[idx - 1]:
                consecutive_drops += 1
            else:
                break

    entry = {"d": today_str, "p": price, "r": real_cost, "src": source}
    if lead_days < 365:
        entry["ld"] = lead_days
    if hotel_price:
        entry["h"] = hotel_price

    today_existing = next((p for p in pts if p.get("d") == today_str), None)
    if today_existing:
        if real_cost < today_existing["r"]:
            today_existing.update(entry)
    else:
        pts.append(entry)

    return {
        "pr_pct": pr_pct,
        "sample_days": sample_days,
        "momentum_pct": momentum_pct,
        "consecutive_drops": consecutive_drops,
    }


def compute_weekly_market_summary(all_evaluated, ledger):
    """計算週六大盤量化總結：區域均價漲跌、跳水 Top 3、最佳提前購票視窗"""
    region_moms = {"jp": [], "sea": [], "kr": []}
    for item in all_evaluated:
        mp = item["quant"].get("momentum_pct")
        if mp is not None:
            region_moms.setdefault(item["route"]["region"], []).append(mp)

    region_avg = {}
    for reg, vals in region_moms.items():
        if vals:
            region_avg[reg] = round(statistics.mean(vals), 1)

    movers = [x for x in all_evaluated if x["quant"].get("momentum_pct") is not None]
    movers.sort(key=lambda x: (x["quant"]["momentum_pct"], -x["quant"]["consecutive_drops"]))
    top_drops = [
        {
            "key": x["key"],
            "label": f"{x['route']['origin_name']}➔{x['route']['name']}",
            "momentum_pct": x["quant"]["momentum_pct"],
            "consecutive_drops": x["quant"]["consecutive_drops"],
            "price": x["primary"]["price"],
            "real_cost": x["primary"]["cost"]["real_cost"],
        }
        for x in movers[:3]
        if x["quant"]["momentum_pct"] < 0
    ]

    buckets = {"14天內": [], "15-30天": [], "31-60天": []}
    total_pts = 0
    for rk, pts in ledger.get("series", {}).items():
        r = ROUTES.get(rk)
        if not r:
            continue
        real_mkt = calc_route_benchmarks(r)["real_market"]
        for p in pts:
            ld = p.get("ld")
            if ld is None or real_mkt <= 0:
                continue
            total_pts += 1
            disc = (real_mkt - p["r"]) / real_mkt * 100
            if ld <= 14:
                buckets["14天內"].append(disc)
            elif ld <= 30:
                buckets["15-30天"].append(disc)
            elif ld <= 60:
                buckets["31-60天"].append(disc)

    best_window_text = "樣本累積中（達 14 日自動啟用）"
    valid_b = {k: round(statistics.mean(v), 1) for k, v in buckets.items() if len(v) >= 5}
    if valid_b and total_pts >= 30:
        best_k = max(valid_b, key=lambda k: valid_b[k])
        best_window_text = f"【{best_k}】最易撿便宜（均低於行情 {valid_b[best_k]:+.1f}%）"

    return {
        "region_avg": region_avg,
        "top_drops": top_drops,
        "best_window_text": best_window_text,
        "s_count": sum(1 for x in all_evaluated if x["eval"]["grade"] == "S"),
        "a_count": sum(1 for x in all_evaluated if x["eval"]["grade"] == "A"),
    }


def should_notify(sent_records, flight_key, current_real_cost):
    if IGNORE_COOLDOWN:
        return True
    if flight_key not in sent_records:
        return True
    rec = sent_records[flight_key]
    try:
        sent_at = datetime.fromisoformat(rec["sent_at"])
        hours = (datetime.now(timezone.utc) - sent_at).total_seconds() / 3600
        if hours >= COOLDOWN_HOURS:
            return True
        prev_real = rec.get("real_cost", rec.get("price", 0))
        if current_real_cost <= prev_real - PRICE_DROP_OVERRIDE:
            print(f"  ↳ 冷卻期內真實成本再降 NT$ {prev_real - current_real_cost:,}，破例通知！")
            return True
    except Exception:
        return True
    return False


# ==========================================
# 6. HTTP 安全請求（timeout=60s + 3 次自動重試）
# ==========================================
def serpapi_get(params, metrics):
    url = "https://serpapi.com/search.json"
    for attempt in range(3):
        try:
            metrics["api_calls"] += 1
            resp = requests.get(url, params=params, timeout=60)
            resp.raise_for_status()
            return resp.json()
        except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as e:
            if attempt == 2:
                raise
            metrics["retries"] += 1
            print(f"  ↳ 查詢逾時，等待 5 秒後第 {attempt + 2} 次重試：{e}")
            time.sleep(5)
    return {}


# ==========================================
# 7. 第一層：動態滾動雙月廣掃引擎 (Explore + 免費榨取 hotel_price)
# ==========================================
def get_rolling_windows(now_tw, window_count):
    start_offset = 1 if now_tw.day >= MONTH_ROLLOVER_DAY else 0
    windows = []
    for i in range(window_count):
        m = ((now_tw.month - 1 + start_offset + i) % 12) + 1
        label = f"{m}月清艙" if (start_offset == 0 and i == 0) else f"{m}月規劃"
        windows.append({"key": f"w{i}", "month": m, "label": label})
    return windows


def fetch_wide_explore(now_tw, cb, metrics):
    windows = get_rolling_windows(now_tw, cb["windows"])
    dur_code = 1 if (now_tw.day % 2 == 1) else 2
    dur_label = "短程3-5天" if dur_code == 1 else "標準5-7天"

    lookup = {}
    for rk, r in ROUTES.items():
        lookup[(r["origin"], r["dest"])] = rk
        for alt in r.get("alt_dests", []):
            lookup[(r["origin"], alt)] = rk

    origin_plans = [
        {"origin": "RMQ", "areas": ["/m/03_3d"] + ([None] if cb["run_rmq_global"] else [])},
        {"origin": "TPE", "areas": ["/m/03_3d"]},
    ]

    results = {rk: {} for rk in ROUTES}
    active_keys = set()
    for rk, r in ROUTES.items():
        if r["origin"] == "RMQ" and (r["region"] == "jp" or cb["run_rmq_global"]):
            active_keys.add(rk)
        elif r["origin"] == "TPE" and r["region"] == "jp":
            active_keys.add(rk)

    for plan in origin_plans:
        origin = plan["origin"]
        for w_cfg in windows:
            for area_id in plan["areas"]:
                params = {
                    "engine": "google_travel_explore",
                    "departure_id": origin,
                    "month": str(w_cfg["month"]),
                    "travel_duration": str(dur_code),
                    "stops": "1",
                    "currency": "TWD",
                    "hl": "zh-tw",
                    "gl": "tw",
                    "type": "1",
                    "api_key": SERPAPI_API_KEY,
                }
                if area_id:
                    params["arrival_area_id"] = area_id

                data = serpapi_get(params, metrics)
                explore_url = data.get("search_metadata", {}).get(
                    "google_travel_explore_url", "https://www.google.com/travel/explore"
                )

                for dest in data.get("destinations") or []:
                    dest_code = dest.get("destination_airport", {}).get("code")
                    price = dest.get("flight_price")
                    rk = lookup.get((origin, dest_code))
                    if not rk or not price:
                        continue

                    route = ROUTES[rk]
                    airline = dest.get("airline", "直飛航空")
                    cost_info = calc_real_cost(route, int(price), airline)
                    bench = calc_route_benchmarks(route)

                    if origin == "TPE" and route["base_type"] == "lcc" and cost_info["is_fsc"]:
                        if cost_info["real_cost"] > bench["real_target"] + 800:
                            continue

                    dep_date = dest.get("start_date", "")
                    ret_date = dest.get("end_date", "")
                    trip_days = calc_trip_days(dep_date, ret_date)
                    lead_days = days_until_departure(dep_date)

                    raw_hotel = dest.get("hotel_price")
                    try:
                        hotel_price = int(raw_hotel) if raw_hotel and int(raw_hotel) > 0 else None
                    except Exception:
                        hotel_price = None

                    hotel_thresh = HOTEL_HIGH_THRESHOLD.get(route["region"], 4500)
                    is_expensive_hotel = bool(hotel_price and hotel_price >= hotel_thresh)

                    sort_cost = cost_info["real_cost"] + (2500 if trip_days > MAX_PREFERRED_DAYS + 1 else 0)
                    w_key = w_cfg["key"]
                    existing = results[rk].get(w_key)
                    if existing and sort_cost >= existing["_sort_cost"]:
                        continue

                    direct_link = (
                        f"https://www.google.com/travel/flights?q=Flights%20to%20{dest_code}%20from%20{origin}"
                        f"%20on%20{dep_date}%20through%20{ret_date}%20nonstop"
                        if dep_date and ret_date
                        else explore_url
                    )

                    ref_slot = lookup_ref_timetable(origin, dest_code, airline)

                    results[rk][w_key] = {
                        "label": w_cfg["label"],
                        "price": int(price),
                        "dep_date": dep_date or "彈性日期",
                        "ret_date": ret_date or "彈性日期",
                        "trip_days": trip_days,
                        "lead_days": lead_days,
                        "airline": airline,
                        "duration": format_duration(dest.get("flight_duration")),
                        "time_slot": ref_slot,
                        "is_ref_time": bool(ref_slot),
                        "hotel_price": hotel_price,
                        "is_expensive_hotel": is_expensive_hotel,
                        "leave_days": calc_leave_days(dep_date, ret_date),
                        "is_last_minute": lead_days < MIN_DAYS_AHEAD,
                        "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
                        "holiday": detect_holiday(dep_date, ret_date),
                        "dest_peak": detect_dest_peak(dep_date, ret_date, route["region"]),
                        "link": direct_link,
                        "source": "explore",
                        "cost": cost_info,
                        "_sort_cost": sort_cost,
                    }

    return results, windows, dur_label, active_keys


# ==========================================
# 8. 第二層：台中日越＆泰國精準補狙引擎 (Google Flights + 紅眼過濾)
# ==========================================
def pick_sniper_dates(route, now_tw):
    lead_pool = [14, 28, 42]
    base_lead = lead_pool[now_tw.day % len(lead_pool)]
    allowed_wd = route.get("sniper_wd", [4, 6, 1])
    nights = 4 if (now_tw.day % 2 == 1) else 5

    cand = now_tw.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=base_lead)
    for _ in range(7):
        if cand.weekday() in allowed_wd:
            break
        cand += timedelta(days=1)
    ret = cand + timedelta(days=nights)
    return cand.strftime("%Y-%m-%d"), ret.strftime("%Y-%m-%d")


def select_sniper_targets(results, stats, sniper_cap):
    if sniper_cap <= 0:
        return []
    candidates = []
    for rk, r in ROUTES.items():
        tier = r.get("sniper_tier", 0)
        if tier <= 0:
            continue
        is_missed = len(results.get(rk, {})) == 0
        if tier == 3 and not is_missed:
            continue
        last_sniped = stats.get(rk, {}).get("last_sniped", "2000-01-01")
        candidates.append((0 if is_missed else 1, last_sniped, tier, rk))

    candidates.sort()
    return [c[3] for c in candidates[:sniper_cap]]


def run_precision_sniper(results, stats, now_tw, sniper_cap, metrics, active_keys):
    targets = select_sniper_targets(results, stats, sniper_cap)
    sniper_report = {"attempted": [], "hits": []}
    if not targets:
        return sniper_report

    today_str = now_tw.strftime("%Y-%m-%d")
    for rk in targets:
        route = ROUTES[rk]
        active_keys.add(rk)
        dep_date, ret_date = pick_sniper_dates(route, now_tw)
        sniper_report["attempted"].append(f"{route['origin_name']}➔{route['name']}({dep_date})")
        stats.setdefault(rk, {})["last_sniped"] = today_str

        params = {
            "engine": "google_flights",
            "departure_id": route["origin"],
            "arrival_id": route.get("sniper_dest", route["dest"]),
            "outbound_date": dep_date,
            "return_date": ret_date,
            "type": "1",
            "stops": "1",
            "currency": "TWD",
            "hl": "zh-tw",
            "gl": "tw",
            "api_key": SERPAPI_API_KEY,
        }
        try:
            data = serpapi_get(params, metrics)
        except Exception as e:
            print(f"  ↳ 補狙 [{route['origin_name']}➔{route['name']}] 失敗：{e}")
            continue

        all_opts = (data.get("best_flights") or []) + (data.get("other_flights") or [])
        gf_url = data.get("search_metadata", {}).get(
            "google_flights_url",
            f"https://www.google.com/travel/flights?q=Flights%20to%20{route['dest']}%20from%20{route['origin']}%20on%20{dep_date}%20through%20{ret_date}%20nonstop",
        )

        best_cand = None
        bench = calc_route_benchmarks(route)

        for opt in all_opts:
            price = opt.get("price")
            legs = opt.get("flights") or []
            if not price or len(legs) != 1:
                continue
            leg = legs[0]
            airline = leg.get("airline", "直飛航空")
            dep_h, dep_hm = parse_hour_min(leg.get("departure_airport", {}).get("time", ""))
            arr_h, arr_hm = parse_hour_min(leg.get("arrival_airport", {}).get("time", ""))

            if dep_h is not None and (dep_h < 6 or dep_h >= 23):
                continue
            if arr_h is not None and (1 <= arr_h <= 5):
                continue

            cost_info = calc_real_cost(route, int(price), airline)
            if route["origin"] == "TPE" and route["base_type"] == "lcc" and cost_info["is_fsc"]:
                if cost_info["real_cost"] > bench["real_target"] + 800:
                    continue

            if best_cand is None or cost_info["real_cost"] < best_cand["cost"]["real_cost"]:
                trip_days = calc_trip_days(dep_date, ret_date)
                lead_days = days_until_departure(dep_date)
                m_num = int(dep_date.split("-")[1])
                best_cand = {
                    "label": f"{m_num}月補狙",
                    "price": int(price),
                    "dep_date": dep_date,
                    "ret_date": ret_date,
                    "trip_days": trip_days,
                    "lead_days": lead_days,
                    "airline": airline,
                    "duration": format_duration(opt.get("total_duration") or leg.get("duration")),
                    "time_slot": f"{dep_hm}➔{arr_hm}" if (dep_hm and arr_hm) else "",
                    "is_ref_time": False,
                    "hotel_price": None,
                    "is_expensive_hotel": False,
                    "leave_days": calc_leave_days(dep_date, ret_date),
                    "is_last_minute": lead_days < MIN_DAYS_AHEAD,
                    "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
                    "holiday": detect_holiday(dep_date, ret_date),
                    "dest_peak": detect_dest_peak(dep_date, ret_date, route["region"]),
                    "link": gf_url,
                    "source": "sniper",
                    "cost": cost_info,
                    "_sort_cost": cost_info["real_cost"],
                }

        if best_cand:
            results[rk]["sniper"] = best_cand
            sniper_report["hits"].append(f"{route['origin_name']}➔{route['name']}")
            print(
                f"🎯 補狙命中 [{route['origin_name']}➔{route['name']}] {dep_date}~{ret_date} "
                f"NT$ {best_cand['price']:,} (真實 {best_cand['cost']['real_cost']:,}) {best_cand['airline']} {best_cand['time_slot']}"
            )
        else:
            print(f"🎯 補狙無符合非紅眼直飛 [{route['origin_name']}➔{route['name']}] ({dep_date}~{ret_date})")

    return sniper_report


# ==========================================
# 9. 量化評級模型 (S / A / B / C)
# ==========================================
def score_and_grade(route, primary, is_record_low, quant):
    bench = calc_route_benchmarks(route)
    real_cost = primary["cost"]["real_cost"]
    real_target = bench["real_target"]
    real_market = bench["real_market"]

    discount_pct = round((real_market - real_cost) / real_market * 100) if real_market > 0 else 0
    target_diff = real_target - real_cost

    score = 50.0
    score += max(-25.0, min(30.0, discount_pct * 1.4))
    score += max(-15.0, min(15.0, (target_diff / 1000.0) * 8.0))
    if is_record_low:
        score += 12.0
    elif quant["pr_pct"] is not None and quant["pr_pct"] <= 15:
        score += 8.0
    if primary.get("holiday"):
        score += 5.0
    leave = primary.get("leave_days")
    trip_days = primary.get("trip_days", 0)
    if leave is not None and trip_days > 0 and (trip_days / max(leave, 1)) >= 1.5:
        score += 4.0
    if primary.get("is_long_trip"):
        score -= 8.0
    if route.get("priority"):
        score += 6.0
    if primary["cost"]["is_fsc_inversion"]:
        score += 6.0
    if primary.get("is_expensive_hotel"):
        score -= 4.0
    if primary.get("dest_peak"):
        score -= 3.0
    score = round(max(0.0, min(100.0, score)), 1)

    if (is_record_low and real_cost <= real_target * 1.05) or real_cost <= real_target * 0.92 or score >= 82:
        grade = "S"
        badge_text, badge_bg, badge_color = "🔥 S級神價", "#FCE8E6", "#C5221F"
    elif real_cost <= real_target or score >= 68:
        grade = "A"
        badge_text, badge_bg, badge_color = "🟢 A級甜價", "#E6F4EA", "#137333"
    elif real_cost <= real_market * 1.05:
        grade = "B"
        badge_text, badge_bg, badge_color = "🟡 B級合理", "#FEF7E0", "#B06000"
    else:
        grade = "C"
        badge_text, badge_bg, badge_color = "🔴 C級觀望", "#F1F3F4", "#5F6368"

    if grade == "S":
        if primary["cost"]["is_fsc_inversion"]:
            advice = f"👑 傳航倒掛神價！免加行李真實成本省 {max(discount_pct, 0)}%，直接鎖定！"
        elif is_record_low:
            advice = f"🔥 創監控以來真實成本新低！低於行情 {max(discount_pct, 0)}%，優先入手！"
        else:
            advice = f"🔥 真實成本大幅擊穿目標價（省 {max(discount_pct, 0)}%），強烈建議搶票！"
    elif grade == "A":
        if primary.get("holiday"):
            advice = f"🎉 涵蓋{primary['holiday']}且達真實甜價（省 {max(discount_pct, 0)}%），連假可提早卡位。"
        elif primary["is_last_minute"]:
            advice = f"⚡ 即期清艙達標！真實成本低於行情 {max(discount_pct, 0)}%，說走就走。"
        else:
            advice = f"💡 真實落地成本達標（省 {max(discount_pct, 0)}%），檔期合適可直接下手。"
    elif grade == "B":
        advice = f"📊 落在合理行情，真實成本距目標尚差 NT$ {abs(target_diff):,}，列入觀察。"
    else:
        advice = f"⏳ 真實成本高於行情 {abs(discount_pct)}%，目前偏貴建議觀望。"

    warnings = []
    if primary.get("dest_peak"):
        warnings.append(f"卡到{primary['dest_peak']}")
    if primary.get("is_expensive_hotel"):
        warnings.append(f"當地飯店偏高(約${primary['hotel_price']:,}/晚)")
    if warnings:
        advice += f" ⚠️注意：{'、'.join(warnings)}，建議先查房再開票。"

    return {
        "grade": grade,
        "score": score,
        "badge_text": badge_text,
        "badge_bg": badge_bg,
        "badge_color": badge_color,
        "discount_pct": discount_pct,
        "target_diff": target_diff,
        "real_target": real_target,
        "real_market": real_market,
        "advice": advice,
    }


# ==========================================
# 10. Matplotlib 旗艦戰情圖表生成（weekly_chart.png）
# ==========================================
def generate_weekly_chart(all_evaluated, ledger, now_tw):
    """產出 1200x630 高質感深色戰情圖，自動偵測中文字型防豆腐字"""
    if not all_evaluated:
        return False
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        from matplotlib import font_manager
    except Exception as e:
        print(f"matplotlib 無法載入，略過圖表繪製：{e}")
        return False

    preferred_fonts = [
        "Noto Sans CJK TC", "Noto Sans TC", "Noto Sans CJK JP",
        "Microsoft JhengHei", "PingFang TC", "WenQuanYi Zen Hei", "SimHei",
    ]
    available = {f.name for f in font_manager.fontManager.ttflist}
    chosen_font = next((f for f in preferred_fonts if f in available), None)
    use_zh = chosen_font is not None
    if chosen_font:
        plt.rcParams["font.sans-serif"] = [chosen_font, "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    top10 = sorted(all_evaluated, key=lambda x: x["eval"]["score"], reverse=True)[:10]
    top10.reverse()

    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(12, 6.3), dpi=120,
        gridspec_kw={"width_ratios": [1.35, 1.0]},
        facecolor="#0F172A",
    )
    for ax in (ax1, ax2):
        ax.set_facecolor("#1E293B")
        for spine in ax.spines.values():
            spine.set_color("#334155")
        ax.tick_params(colors="#CBD5E1", labelsize=9.5)

    labels, reals, targets, colors = [], [], [], []
    grade_color = {"S": "#F43F5E", "A": "#10B981", "B": "#F59E0B", "C": "#64748B"}

    for x in top10:
        r = x["route"]
        lbl = f"{r['origin_name']}→{r['name']}" if use_zh else f"{r['origin']}->{r['dest']}"
        if r.get("priority"):
            lbl = ("★ " if use_zh else "* ") + lbl
        labels.append(lbl)
        reals.append(x["primary"]["cost"]["real_cost"])
        targets.append(x["eval"]["real_target"])
        colors.append(grade_color.get(x["eval"]["grade"], "#64748B"))

    y_pos = list(range(len(labels)))
    bars = ax1.barh(y_pos, reals, height=0.62, color=colors, alpha=0.92, edgecolor="#0F172A")
    ax1.scatter(targets, y_pos, color="#FACC15", marker="D", s=46, zorder=5,
                label=("真實目標價" if use_zh else "Real Target"))

    max_x = max(reals + targets) * 1.22
    ax1.set_xlim(0, max_x)
    ax1.set_yticks(y_pos)
    ax1.set_yticklabels(labels, fontweight="bold", color="#F8FAFC")
    ax1.grid(axis="x", color="#334155", linestyle="--", alpha=0.5)
    ax1.set_title(
        "Top 10 真實落地成本排行 (TWD)" if use_zh else "Top 10 Real Landed Cost (TWD)",
        color="#F8FAFC", fontsize=12, fontweight="bold", pad=10,
    )
    ax1.legend(loc="lower right", facecolor="#0F172A", edgecolor="#334155", labelcolor="#F8FAFC", fontsize=8.5)

    for bar, x_item in zip(bars, top10):
        rc = x_item["primary"]["cost"]["real_cost"]
        g = x_item["eval"]["grade"]
        ax1.text(
            bar.get_width() + max_x * 0.015,
            bar.get_y() + bar.get_height() / 2,
            f"${rc:,} ({g})",
            va="center", ha="left", color="#F8FAFC", fontsize=8.5, fontweight="bold",
        )

    date_reg = {}
    for rk, pts in ledger.get("series", {}).items():
        r = ROUTES.get(rk)
        if not r:
            continue
        for p in pts[-30:]:
            date_reg.setdefault(p["d"], {"jp": [], "sea": []})
            if r["region"] in ("jp", "sea"):
                date_reg[p["d"]][r["region"]].append(p["r"])

    sorted_dates = sorted(date_reg.keys())[-21:]
    if len(sorted_dates) >= 3:
        jp_vals = [statistics.mean(date_reg[d]["jp"]) if date_reg[d]["jp"] else None for d in sorted_dates]
        sea_vals = [statistics.mean(date_reg[d]["sea"]) if date_reg[d]["sea"] else None for d in sorted_dates]
        x_idx = list(range(len(sorted_dates)))
        short_d = [d[5:] for d in sorted_dates]

        jp_xy = [(i, v) for i, v in zip(x_idx, jp_vals) if v is not None]
        sea_xy = [(i, v) for i, v in zip(x_idx, sea_vals) if v is not None]
        if jp_xy:
            ax2.plot([p[0] for p in jp_xy], [p[1] for p in jp_xy], color="#38BDF8", marker="o",
                     linewidth=2.2, markersize=4, label=("日本線均價" if use_zh else "Japan Avg"))
        if sea_xy:
            ax2.plot([p[0] for p in sea_xy], [p[1] for p in sea_xy], color="#C084FC", marker="s",
                     linewidth=2.2, markersize=4, label=("越泰線均價" if use_zh else "SEA Avg"))

        step = max(1, len(sorted_dates) // 5)
        ax2.set_xticks(x_idx[::step])
        ax2.set_xticklabels(short_d[::step], rotation=20, color="#CBD5E1")
        ax2.grid(True, color="#334155", linestyle="--", alpha=0.5)
        ax2.set_title(
            "區域真實落地均價走勢" if use_zh else "Regional Real Cost Trend",
            color="#F8FAFC", fontsize=12, fontweight="bold", pad=10,
        )
        ax2.legend(loc="best", facecolor="#0F172A", edgecolor="#334155", labelcolor="#F8FAFC", fontsize=8.5)
    else:
        xs = [x["primary"]["cost"]["real_cost"] for x in all_evaluated]
        ys = [x["eval"]["discount_pct"] for x in all_evaluated]
        cs = [grade_color.get(x["eval"]["grade"], "#64748B") for x in all_evaluated]
        ax2.scatter(xs, ys, c=cs, s=68, alpha=0.9, edgecolors="#F8FAFC", linewidths=0.6)
        ax2.axhline(0, color="#94A3B8", linestyle="--", linewidth=1)
        for x_item in sorted(all_evaluated, key=lambda z: z["eval"]["score"], reverse=True)[:5]:
            r = x_item["route"]
            tag = r["name"] if use_zh else r["dest"]
            ax2.annotate(
                tag,
                (x_item["primary"]["cost"]["real_cost"], x_item["eval"]["discount_pct"]),
                xytext=(5, 4), textcoords="offset points", color="#F8FAFC", fontsize=8.5, fontweight="bold",
            )
        ax2.grid(True, color="#334155", linestyle="--", alpha=0.5)
        ax2.set_xlabel("真實落地成本 (TWD)" if use_zh else "Real Cost (TWD)", color="#CBD5E1", fontsize=9)
        ax2.set_ylabel("低於行情 %" if use_zh else "Discount vs Market %", color="#CBD5E1", fontsize=9)
        ax2.set_title(
            "全線 CP 價值散佈圖 (左上最超值)" if use_zh else "CP Value Map (Top-Left Best)",
            color="#F8FAFC", fontsize=12, fontweight="bold", pad=10,
        )

    sup = (
        f"台中機票戰情室 v3.1 ｜ {now_tw.strftime('%Y-%m-%d %H:%M')} CST"
        if use_zh
        else f"RMQ Flight Radar v3.1 | {now_tw.strftime('%Y-%m-%d %H:%M')} CST"
    )
    fig.suptitle(sup, color="#38BDF8", fontsize=13.5, fontweight="bold", y=0.97)
    plt.tight_layout(rect=[0, 0.02, 1, 0.93])
    fig.savefig(CHART_FILE, facecolor=fig.get_facecolor(), dpi=120)
    plt.close(fig)
    print(f"已產出戰情圖表：{CHART_FILE}（中文字型：{chosen_font or 'Fallback IATA'}）")
    return True


# ==========================================
# 11. LINE 旗艦 v3.1 圖卡（水位條 + 雙欄KPI + 微日曆 + 機酒 + 自動拆包防 50KB）
# ==========================================
def make_pill(text, bg_color, text_color):
    return {
        "type": "box",
        "layout": "vertical",
        "backgroundColor": bg_color,
        "cornerRadius": "10px",
        "paddingStart": "6px",
        "paddingEnd": "6px",
        "paddingTop": "2px",
        "paddingBottom": "2px",
        "flex": 0,
        "contents": [
            {"type": "text", "text": text, "color": text_color, "size": "xxs", "weight": "bold"}
        ],
    }


def build_price_gauge(real_cost, prev_min_real, real_target, real_market, grade):
    """原生 Flex 價格水位視覺條：史低 ──●──── 目標 ── 行情"""
    low_ref = min(
        [v for v in (prev_min_real, real_cost, int(real_target * 0.85)) if v is not None]
    )
    high_ref = max(int(real_market * 1.12), real_cost + 500, low_ref + 1000)
    ratio = (real_cost - low_ref) / (high_ref - low_ref)
    left_flex = max(5, min(95, int(round(ratio * 100))))
    right_flex = max(5, 100 - left_flex)

    bar_color = {
        "S": "#E11D48",
        "A": "#16A34A",
        "B": "#D97706",
        "C": "#6B7280",
    }.get(grade, "#2563EB")

    low_lbl = f"史低${prev_min_real:,}" if prev_min_real else f"低標${low_ref:,}"

    return {
        "type": "box",
        "layout": "vertical",
        "margin": "xs",
        "spacing": "xs",
        "contents": [
            {
                "type": "box",
                "layout": "horizontal",
                "height": "7px",
                "cornerRadius": "4px",
                "backgroundColor": "#E5E7EB",
                "alignItems": "center",
                "contents": [
                    {
                        "type": "box",
                        "layout": "vertical",
                        "flex": left_flex,
                        "height": "7px",
                        "backgroundColor": bar_color,
                        "contents": [{"type": "filler"}],
                    },
                    {
                        "type": "box",
                        "layout": "vertical",
                        "width": "7px",
                        "height": "7px",
                        "cornerRadius": "4px",
                        "backgroundColor": "#111827",
                        "flex": 0,
                        "contents": [{"type": "filler"}],
                    },
                    {
                        "type": "box",
                        "layout": "vertical",
                        "flex": right_flex,
                        "height": "7px",
                        "backgroundColor": "#E5E7EB",
                        "contents": [{"type": "filler"}],
                    },
                ],
            },
            {
                "type": "box",
                "layout": "horizontal",
                "contents": [
                    {"type": "text", "text": low_lbl, "size": "xxs", "color": "#6B7280", "flex": 1, "adjustMode": "shrink-to-fit"},
                    {"type": "text", "text": f"目標${real_target:,}", "size": "xxs", "color": "#111827", "weight": "bold", "align": "center", "flex": 1, "adjustMode": "shrink-to-fit"},
                    {"type": "text", "text": f"行情${real_market:,}", "size": "xxs", "color": "#6B7280", "align": "end", "flex": 1, "adjustMode": "shrink-to-fit"},
                ],
            },
        ],
    }


def build_leave_calendar_strip(dep_str, ret_str):
    """視覺化請假微日曆條：紅=週末/國定假日，灰=需請假工作日"""
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
    except Exception:
        return None
    days = (d2 - d1).days + 1
    if days <= 0 or days > 14:
        return None

    cells = []
    limit = min(days, 8)
    for i in range(limit):
        cur = d1 + timedelta(days=i)
        wd = WEEKDAYS_ZH[cur.weekday()]
        is_off = cur.weekday() >= 5 or is_tw_holiday(cur)
        cells.append({
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#FEE2E2" if is_off else "#E5E7EB",
            "cornerRadius": "4px",
            "paddingStart": "4px",
            "paddingEnd": "4px",
            "paddingTop": "1px",
            "paddingBottom": "1px",
            "flex": 0,
            "contents": [
                {
                    "type": "text",
                    "text": wd if is_off else f"{wd}假",
                    "size": "xxs",
                    "weight": "bold",
                    "color": "#B91C1C" if is_off else "#374151",
                }
            ],
        })
    if days > limit:
        cells.append({
            "type": "text",
            "text": f"+{days - limit}",
            "size": "xxs",
            "color": "#6B7280",
            "flex": 0,
            "gravity": "center",
        })

    return {
        "type": "box",
        "layout": "horizontal",
        "spacing": "xs",
        "margin": "xs",
        "contents": cells,
    }


def build_card0_overview(
    all_evaluated, windows, dur_label, coverage_hit, coverage_total,
    sniper_report, cb, quota_left, line_quota_str, updated_at,
    fx_rates, dashboard_url, chart_url
):
    cov_pct = round(coverage_hit / coverage_total * 100) if coverage_total else 0
    win_str = "/".join([f"{w['month']}月" for w in windows]) or "略過"
    proj_str = f"+{cb['projected_end']}" if isinstance(cb["projected_end"], int) and cb["projected_end"] >= 0 else str(cb["projected_end"])
    fx_line = format_fx_banner(fx_rates)

    champ_text = "今日無有效直飛報價"
    if all_evaluated:
        champ = max(all_evaluated, key=lambda x: x["eval"]["score"])
        r, p = champ["route"], champ["primary"]
        champ_text = (
            f"{r['origin_name']}➔{r['name']}（{champ['eval']['grade']}級 {champ['eval']['score']}分）\n"
            f"票面 ${p['price']:,}｜落地 ${p['cost']['real_cost']:,}"
        )

    eval_map = {x["key"]: x for x in all_evaluated}
    vip_lines = []
    for vk in VIP_KEYS:
        r = ROUTES[vk]
        item = eval_map.get(vk)
        if item:
            p, ev = item["primary"], item["eval"]
            vip_lines.append(f"• {r['name']}：${p['price']:,}（落地${p['cost']['real_cost']:,}｜{ev['grade']}）")
        else:
            vip_lines.append(f"• {r['name']}：本日無直飛報價")

    near_items = [x for x in all_evaluated if x["eval"]["grade"] in ("B", "C")]
    near_items.sort(key=lambda x: x["eval"]["real_target"] - x["primary"]["cost"]["real_cost"], reverse=True)
    watch_lines = []
    for item in near_items[:3]:
        r = item["route"]
        gap = item["primary"]["cost"]["real_cost"] - item["eval"]["real_target"]
        watch_lines.append(f"• {r['origin_name']}➔{r['name']}：${item['primary']['price']:,}（{'差 $' + format(gap, ',') if gap > 0 else '達標'}）")
    if not watch_lines:
        watch_lines.append("• 所有掃描航線皆已進入甜價區！")

    sniper_stat = f"補狙 {len(sniper_report['hits'])}/{len(sniper_report['attempted'])}" if sniper_report["attempted"] else "補狙待命"

    body_contents = [
        {"type": "text", "text": f"🗓️ {win_str}（{dur_label}）｜覆蓋 {coverage_hit}/{coverage_total} ({cov_pct}%)", "size": "xxs", "color": "#374151", "weight": "bold", "wrap": True},
        {"type": "text", "text": f"⚡ Serp 剩 {quota_left if quota_left is not None else 'N/A'}（月底估 {proj_str}）｜{sniper_stat}", "size": "xxs", "color": "#6B7280", "wrap": True},
    ]
    if fx_line:
        body_contents.append({"type": "text", "text": fx_line, "size": "xxs", "color": "#0369A1", "weight": "bold", "wrap": True})

    body_contents.extend([
        {"type": "separator", "margin": "xs"},
        {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#FEF3C7",
            "cornerRadius": "8px",
            "paddingAll": "8px",
            "contents": [
                {"type": "text", "text": "🏆 本日真實 CP 冠軍", "size": "xxs", "weight": "bold", "color": "#92400E"},
                {"type": "text", "text": champ_text, "size": "xs", "weight": "bold", "color": "#111827", "wrap": True, "margin": "xs"},
            ],
        },
        {"type": "text", "text": "⭐ VIP 優先快覽（北九州/大分/小松）", "size": "xxs", "weight": "bold", "color": "#0F766E", "margin": "xs"},
        {"type": "text", "text": "\n".join(vip_lines), "size": "xxs", "color": "#374151", "wrap": True},
        {"type": "separator", "margin": "xs"},
        {"type": "text", "text": "👀 準達標觀察（距目標最近）", "size": "xxs", "weight": "bold", "color": "#1D4ED8"},
        {"type": "text", "text": "\n".join(watch_lines), "size": "xxs", "color": "#4B5563", "wrap": True},
    ])

    footer_contents = []
    if dashboard_url and dashboard_url.startswith("http"):
        footer_contents.append({
            "type": "button",
            "style": "primary",
            "color": "#111827",
            "height": "sm",
            "action": {"type": "uri", "label": "📊 開啟 60 天戰情室", "uri": dashboard_url},
        })
    footer_contents.append({
        "type": "text",
        "text": f"{updated_at} ｜ 行李+{LCC_BAGGAGE_COST} 桃園+{TPE_TOTAL_PENALTY} ｜ LINE {line_quota_str}",
        "size": "xxs",
        "color": "#9CA3AF",
        "align": "center",
        "adjustMode": "shrink-to-fit",
    })

    bubble = {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#111827",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {"type": "text", "text": "📡 機票戰情總覽 v3", "color": "#FFFFFF", "weight": "bold", "size": "md", "flex": 1, "adjustMode": "shrink-to-fit"},
                make_pill(cb["label"], "#1F2937", "#F9FAFB"),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "12px",
            "contents": body_contents,
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "10px",
            "contents": footer_contents,
        },
    }

    if chart_url and chart_url.startswith("https://"):
        bubble["hero"] = {
            "type": "image",
            "url": chart_url,
            "size": "full",
            "aspectRatio": "1200:630",
            "aspectMode": "cover",
        }
        if dashboard_url and dashboard_url.startswith("http"):
            bubble["hero"]["action"] = {"type": "uri", "uri": dashboard_url}

    return bubble


def build_card1_weekly_summary(weekly_summary, updated_at, dashboard_url):
    """Card 1：大盤量化週報總結卡（區域溫濕度 + 跳水 Top 3 + 最佳出手視窗）"""
    ra = weekly_summary["region_avg"]

    def fmt_temp(val, name):
        if val is None:
            return f"{name}：樣本累積中"
        arrow = "↘" if val < 0 else ("↗" if val > 0 else "→")
        mood = "偏冷可撿" if val <= -3 else ("升溫觀望" if val >= 3 else "盤整")
        return f"{name}：{arrow} {val:+.1f}%（{mood}）"

    temp_lines = [
        fmt_temp(ra.get("jp"), "🇯🇵 日本線 7日均價"),
        fmt_temp(ra.get("sea"), "🌴 越泰線 7日均價"),
    ]

    drop_lines = []
    for idx, d in enumerate(weekly_summary["top_drops"], 1):
        streak = f"｜連跌{d['consecutive_drops']}天" if d["consecutive_drops"] >= 2 else ""
        drop_lines.append(f"{idx}. {d['label']} {d['momentum_pct']:+.1f}%（落地${d['real_cost']:,}{streak}）")
    if not drop_lines:
        drop_lines.append("• 本週暫無顯著跳水航線，持續監測中")

    footer_contents = []
    if dashboard_url and dashboard_url.startswith("http"):
        footer_contents.append({
            "type": "button",
            "style": "secondary",
            "height": "sm",
            "action": {"type": "uri", "label": "📈 看 60 天完整折線", "uri": dashboard_url},
        })
    footer_contents.append({
        "type": "text",
        "text": f"量化週報 ｜ S級 {weekly_summary['s_count']} 條 ・ A級 {weekly_summary['a_count']} 條 ｜ {updated_at}",
        "size": "xxs",
        "color": "#9CA3AF",
        "align": "center",
        "adjustMode": "shrink-to-fit",
    })

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#1E3A8A",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {"type": "text", "text": "📊 市場量化總結分析", "color": "#FFFFFF", "weight": "bold", "size": "md", "flex": 1, "adjustMode": "shrink-to-fit"},
                make_pill("週報洞察", "#DBEAFE", "#1E40AF"),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "sm",
            "paddingAll": "13px",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "backgroundColor": "#EFF6FF",
                    "cornerRadius": "8px",
                    "paddingAll": "9px",
                    "contents": [
                        {"type": "text", "text": "🌡️ 大盤溫濕度（近 7 日動能）", "size": "xxs", "weight": "bold", "color": "#1E40AF"},
                        {"type": "text", "text": "\n".join(temp_lines), "size": "xs", "color": "#1F2937", "wrap": True, "margin": "xs"},
                    ],
                },
                {"type": "text", "text": "📉 本週跳水黑馬 Top 3", "size": "xs", "weight": "bold", "color": "#DC2626"},
                {"type": "text", "text": "\n".join(drop_lines), "size": "xs", "color": "#374151", "wrap": True},
                {"type": "separator", "margin": "xs"},
                {"type": "text", "text": "🎯 歷史最佳進場視窗", "size": "xs", "weight": "bold", "color": "#0F766E"},
                {"type": "text", "text": weekly_summary["best_window_text"], "size": "xs", "color": "#374151", "wrap": True},
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "10px",
            "contents": footer_contents,
        },
    }


def build_flight_bubble(item, updated_at, quota_left, line_quota_str):
    route = item["route"]
    primary = item["primary"]
    secondary = item["secondary"]
    ev = item["eval"]
    quant = item["quant"]
    is_record_low = item["is_record_low"]
    prev_min_real = item["prev_min_real"]

    price = primary["price"]
    cost = primary["cost"]
    real_cost = cost["real_cost"]
    trip_days = primary.get("trip_days", 0)
    nights = max(trip_days - 1, 1) if trip_days > 1 else 0
    is_tpe = route["origin"] == "TPE"

    ticket_sub = "含託運" if cost["is_fsc"] else f"不含託運(+{cost['bag_cost']:,})"
    landed_parts = []
    if cost["bag_cost"] > 0:
        landed_parts.append("行李")
    if cost["tpe_cost"] > 0:
        landed_parts.append("桃園")
    landed_sub = ("含" + "+".join(landed_parts)) if landed_parts else "台中直飛全含"

    is_hot = ev["grade"] in ("S", "A")
    right_bg = "#FEF2F2" if is_hot else "#EFF6FF"
    right_fg = "#DC2626" if is_hot else "#1D4ED8"

    per_day_str = f"均${round(real_cost / trip_days):,}/人天" if trip_days > 0 else ""
    multi_line = (
        f"👥 {TRAVELERS}人落地 NT$ {real_cost * TRAVELERS:,}（{per_day_str}）"
        if TRAVELERS > 1
        else f"📌 單人日均 {per_day_str}"
    )

    q_parts = [f"行情{'省' if ev['discount_pct'] >= 0 else '高'}{abs(ev['discount_pct'])}%"]
    if quant["pr_pct"] is not None:
        q_parts.append(f"PR{quant['pr_pct']}(勝{100 - quant['pr_pct']}%)")
    elif prev_min_real is not None and not is_record_low:
        diff_min = real_cost - prev_min_real
        q_parts.append("平史低" if diff_min <= 0 else f"距史低+${diff_min:,}")
    else:
        q_parts.append(f"累計{quant['sample_days'] + 1}日")

    if quant["momentum_pct"] is not None:
        mp = quant["momentum_pct"]
        if mp <= -1.5:
            q_parts.append(f"7日↘{abs(mp):.0f}%")
        elif mp >= 1.5:
            q_parts.append(f"7日↗{mp:.0f}%")
        else:
            q_parts.append("7日持平")
    if quant.get("consecutive_drops", 0) >= 2:
        q_parts.append(f"連跌{quant['consecutive_drops']}天")
    quant_line = " ｜ ".join(q_parts)

    price_block = []
    if is_record_low and prev_min_real is not None:
        price_block.append(
            {"type": "text", "text": f"🔥 破歷史真實新低（原紀錄 ${prev_min_real:,}）", "size": "xs", "color": "#DC2626", "weight": "bold"}
        )
    elif cost["is_fsc_inversion"]:
        price_block.append(
            {"type": "text", "text": "👑 傳航倒掛（免加行李比廉航更香）", "size": "xs", "color": "#7C3AED", "weight": "bold"}
        )

    price_block.extend([
        {
            "type": "box",
            "layout": "horizontal",
            "spacing": "sm",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "backgroundColor": "#F3F4F6",
                    "cornerRadius": "8px",
                    "paddingAll": "7px",
                    "contents": [
                        {"type": "text", "text": "票面單人", "size": "xxs", "color": "#6B7280"},
                        {"type": "text", "text": f"${price:,}", "size": "lg", "weight": "bold", "color": "#111827", "adjustMode": "shrink-to-fit"},
                        {"type": "text", "text": ticket_sub, "size": "xxs", "color": "#6B7280", "adjustMode": "shrink-to-fit"},
                    ],
                },
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "backgroundColor": right_bg,
                    "cornerRadius": "8px",
                    "paddingAll": "7px",
                    "contents": [
                        {"type": "text", "text": "台中真實落地", "size": "xxs", "color": right_fg, "weight": "bold"},
                        {"type": "text", "text": f"${real_cost:,}", "size": "lg", "weight": "bold", "color": right_fg, "adjustMode": "shrink-to-fit"},
                        {"type": "text", "text": landed_sub, "size": "xxs", "color": right_fg, "adjustMode": "shrink-to-fit"},
                    ],
                },
            ],
        },
        build_price_gauge(real_cost, prev_min_real, ev["real_target"], ev["real_market"], ev["grade"]),
        {"type": "text", "text": multi_line, "size": "xxs", "color": "#374151", "weight": "bold", "adjustMode": "shrink-to-fit"},
        {"type": "text", "text": quant_line, "size": "xxs", "color": "#6B7280", "adjustMode": "shrink-to-fit"},
    ])

    pills = []
    if route.get("priority"):
        pills.append(make_pill("⭐VIP", "#CCFBF1", "#0F766E"))
    leave = primary.get("leave_days")
    if leave is not None:
        if leave == 0:
            pills.append(make_pill("🏖️免請假", "#E6F4EA", "#137333"))
        elif leave <= 3:
            pills.append(make_pill(f"🏖️請{leave}玩{trip_days}" if trip_days > 0 else f"🏖️請{leave}天", "#E6F4EA", "#137333"))
        else:
            pills.append(make_pill(f"📅請{leave}玩{trip_days}" if trip_days > 0 else f"📅請{leave}天", "#F1F3F4", "#3C4043"))
    if primary.get("dest_peak"):
        pills.append(make_pill(f"⚠️{primary['dest_peak']}", "#FEF3C7", "#92400E"))
    elif primary.get("is_expensive_hotel"):
        pills.append(make_pill("⚠️房價偏高", "#FEF3C7", "#92400E"))
    elif primary.get("holiday"):
        pills.append(make_pill(f"🎉{primary['holiday']}", "#FCE8E6", "#C5221F"))
    elif primary["source"] == "sniper":
        pills.append(make_pill("🎯精準補狙", "#E0E7FF", "#3730A3"))
    elif primary["is_last_minute"]:
        pills.append(make_pill("⚡即期", "#FEF7E0", "#B06000"))

    lead_d = primary.get("lead_days", 999)
    cd_str = f" ⏳倒數{lead_d}天" if 0 <= lead_d <= 90 else ""
    date_text = f"📅【{primary['label']}】{format_date_range(primary['dep_date'], primary['ret_date'])}{cd_str}"

    time_part = f" {primary['time_slot']}" if primary.get("time_slot") else ""
    dur_part = f"（{primary['duration']}）" if primary.get("duration") else ""
    airline_line = f"✈️ {primary['airline']}｜直飛{time_part}{dur_part}"

    detail_contents = [
        {"type": "text", "text": date_text, "size": "xs", "color": "#1F2937", "weight": "bold", "wrap": True},
    ]
    leave_strip = build_leave_calendar_strip(primary["dep_date"], primary["ret_date"])
    if leave_strip:
        detail_contents.append(leave_strip)
    if pills:
        detail_contents.append({"type": "box", "layout": "horizontal", "spacing": "xs", "margin": "xs", "contents": pills[:3]})
    detail_contents.append({"type": "text", "text": airline_line, "size": "xs", "color": "#4B5563", "margin": "xs", "wrap": True})

    if primary.get("hotel_price") and nights > 0:
        hp = primary["hotel_price"]
        pkg_total = real_cost * TRAVELERS + hp * nights
        hotel_flag = " ⚠️" if primary.get("is_expensive_hotel") else ""
        detail_contents.append({
            "type": "text",
            "text": f"🏨 當地房均 ${hp:,}/晚｜{TRAVELERS}人機+1房約 ${pkg_total:,}{hotel_flag}",
            "size": "xxs",
            "color": "#B45309" if primary.get("is_expensive_hotel") else "#0F766E",
            "weight": "bold",
            "margin": "xs",
            "wrap": True,
        })

    if secondary:
        sec_date = format_short_date(secondary["dep_date"], secondary["ret_date"])
        sec_hol = f" 🎉{secondary['holiday']}" if secondary.get("holiday") else ""
        detail_contents.append({
            "type": "text",
            "text": f"🗓️ {secondary['label']}：${secondary['price']:,}（落地${secondary['cost']['real_cost']:,}｜{sec_date}{sec_hol}）",
            "size": "xxs",
            "color": "#1D4ED8",
            "margin": "xs",
            "wrap": True,
        })

    hotel_url = build_hotel_search_url(route["name"], primary["dep_date"], primary["ret_date"])
    header_bg = "#0F766E" if is_tpe else ("#4C1D95" if route["region"] == "sea" else "#1A365D")
    title_icon = "🚄" if is_tpe else "✈️"

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": header_bg,
            "paddingAll": "11px",
            "alignItems": "center",
            "contents": [
                {"type": "text", "text": f"{title_icon} {route['origin_name']} ➔ {route['name']}", "color": "#FFFFFF", "weight": "bold", "size": "md", "flex": 1, "adjustMode": "shrink-to-fit"},
                make_pill(ev["badge_text"], ev["badge_bg"], ev["badge_color"]),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "12px",
            "contents": [
                *price_block,
                {"type": "separator", "margin": "sm"},
                {"type": "box", "layout": "vertical", "margin": "sm", "spacing": "xs", "contents": detail_contents},
                {
                    "type": "box",
                    "layout": "vertical",
                    "backgroundColor": "#FFF8E1",
                    "cornerRadius": "8px",
                    "paddingAll": "8px",
                    "margin": "sm",
                    "contents": [
                        {"type": "text", "text": ev["advice"], "size": "xs", "color": "#7A4F01", "wrap": True}
                    ],
                },
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingTop": "0px",
            "contents": [
                {
                    "type": "box",
                    "layout": "horizontal",
                    "spacing": "sm",
                    "contents": [
                        {
                            "type": "button",
                            "style": "primary",
                            "color": "#1A73E8",
                            "height": "sm",
                            "flex": 1,
                            "action": {"type": "uri", "label": "🔍 查時刻", "uri": primary["link"]},
                        },
                        {
                            "type": "button",
                            "style": "secondary",
                            "height": "sm",
                            "flex": 1,
                            "action": {"type": "uri", "label": "🏨 查飯店", "uri": hotel_url},
                        },
                    ],
                },
                {
                    "type": "text",
                    "text": f"{updated_at} ｜ Serp 剩 {quota_left if quota_left is not None else 'N/A'} ｜ LINE {line_quota_str}",
                    "size": "xxs",
                    "color": "#9AA0A6",
                    "align": "center",
                    "adjustMode": "shrink-to-fit",
                },
            ],
        },
    }


def verify_hero_image_accessible(url):
    """確認戰情圖表可公開存取；若走 Cloudflare Pages 允許短暫輪詢等待建置上線"""
    if not url or not url.startswith("https://"):
        return False
    attempts = 5 if ".pages.dev" in url else 2
    for idx in range(attempts):
        try:
            r = requests.head(url, timeout=8, allow_redirects=True)
            if r.status_code == 200:
                return True
        except Exception:
            pass
        if idx < attempts - 1:
            time.sleep(5)
    return False


def strip_unavailable_heroes(messages):
    """若圖表無法公開讀取（例如私有倉或建置延遲），優雅移除 hero 確保卡片正常送達"""
    for msg in messages:
        if msg.get("type") != "flex":
            continue
        bubbles = msg.get("contents", {}).get("contents", [])
        for b in bubbles:
            hero = b.get("hero")
            if hero and hero.get("type") == "image":
                if not verify_hero_image_accessible(hero.get("url", "")):
                    print("  ↳ 圖表網址暫無法公開存取（可能為私有倉或 CDN 延遲），已自動移除 hero 避免破圖。")
                    b.pop("hero", None)


def _encode_compact_json(obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return raw, len(raw)


def _split_carousel_message(msg, max_bytes=MAX_FLEX_CAROUSEL_BYTES):
    """確保每組 LINE Carousel 嚴格低於 50 KB 上限（超過 46 KB 自動對半拆分）"""
    contents = msg.get("contents") or {}
    if contents.get("type") != "carousel":
        return [msg]

    bubbles = list(contents.get("contents") or [])
    if not bubbles:
        return []

    def build_msg(chunk):
        return {
            "type": "flex",
            "altText": msg.get("altText", "機票戰情室"),
            "contents": {"type": "carousel", "contents": chunk},
        }

    candidate = build_msg(bubbles)
    _, size = _encode_compact_json(candidate)
    if size <= max_bytes or len(bubbles) == 1:
        return [candidate]

    mid = len(bubbles) // 2
    return (
        _split_carousel_message(build_msg(bubbles[:mid]), max_bytes)
        + _split_carousel_message(build_msg(bubbles[mid:]), max_bytes)
    )


def send_line_messages(messages):
    if not messages:
        return
    token, user_id = get_line_credentials()
    if not token or not user_id:
        raise RuntimeError(f"缺少 LINE 憑證（token_len={len(token)}, user_id_len={len(user_id)}）")

    strip_unavailable_heroes(messages)

    expanded = []
    for m in messages:
        if m.get("type") == "flex":
            expanded.extend(_split_carousel_message(m))
        else:
            expanded.append(m)

    url = "https://api.line.me/v2/bot/message/push"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {token}",
    }

    for i in range(0, len(expanded), 5):
        batch = expanded[i:i + 5]
        payload = {"to": user_id, "messages": batch}
        raw_bytes, size = _encode_compact_json(payload)
        resp = requests.post(url, headers=headers, data=raw_bytes, timeout=20)
        if not resp.ok:
            print(
                f"LINE Push 失敗：batch={i // 5 + 1} msgs={len(batch)} size={size}B "
                f"status={resp.status_code} body={resp.text}"
            )
        resp.raise_for_status()
        print(f"  ↳ LINE Push 成功：batch={i // 5 + 1} msgs={len(batch)} size={size}B")


def send_line_text(message):
    token, user_id = get_line_credentials()
    if not token or not user_id:
        print("發送 LINE 文字失敗：缺少 LINE_ACCESS_TOKEN 或 LINE_USER_ID")
        return
    try:
        resp = requests.post(
            "https://api.line.me/v2/bot/message/push",
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
            json={"to": user_id, "messages": [{"type": "text", "text": message}]},
            timeout=15,
        )
        if not resp.ok:
            print(f"發送 LINE 文字失敗：status={resp.status_code} body={resp.text}")
    except Exception as e:
        print(f"發送 LINE 文字失敗：{e}")


# ==========================================
# 12. 匯出前端戰情室資料 (dashboard_data.json)
# ==========================================
def build_dashboard_payload(
    all_evaluated, weekly_summary, fx_rates, windows, dur_label,
    cb, health_payload, now_tw
):
    routes_data = []
    for x in sorted(all_evaluated, key=lambda z: z["eval"]["score"], reverse=True):
        r = x["route"]
        p = x["primary"]
        ev = x["eval"]
        q = x["quant"]
        routes_data.append({
            "key": x["key"],
            "origin": r["origin"],
            "origin_name": r["origin_name"],
            "dest": r["dest"],
            "name": r["name"],
            "region": r["region"],
            "priority": bool(r.get("priority")),
            "grade": ev["grade"],
            "score": ev["score"],
            "price": p["price"],
            "real_cost": p["cost"]["real_cost"],
            "bag_cost": p["cost"]["bag_cost"],
            "tpe_cost": p["cost"]["tpe_cost"],
            "is_fsc": p["cost"]["is_fsc"],
            "is_fsc_inversion": p["cost"]["is_fsc_inversion"],
            "real_target": ev["real_target"],
            "real_market": ev["real_market"],
            "discount_pct": ev["discount_pct"],
            "prev_min_real": x["prev_min_real"],
            "is_record_low": x["is_record_low"],
            "pr_pct": q["pr_pct"],
            "momentum_pct": q["momentum_pct"],
            "consecutive_drops": q["consecutive_drops"],
            "dep_date": p["dep_date"],
            "ret_date": p["ret_date"],
            "trip_days": p["trip_days"],
            "lead_days": p.get("lead_days"),
            "leave_days": p.get("leave_days"),
            "airline": p["airline"],
            "duration": p.get("duration", ""),
            "time_slot": p.get("time_slot", ""),
            "is_ref_time": p.get("is_ref_time", False),
            "hotel_price": p.get("hotel_price"),
            "is_expensive_hotel": p.get("is_expensive_hotel", False),
            "holiday": p.get("holiday"),
            "dest_peak": p.get("dest_peak"),
            "source": p["source"],
            "label": p["label"],
            "advice": ev["advice"],
            "flight_url": p["link"],
            "hotel_url": build_hotel_search_url(r["name"], p["dep_date"], p["ret_date"]),
        })

    return {
        "schema_version": 3,
        "updated_at": now_tw.strftime("%Y-%m-%d %H:%M"),
        "cost_model": {
            "lcc_baggage": LCC_BAGGAGE_COST,
            "tpe_transfer": TPE_TRANSFER_COST,
            "tpe_time_penalty": TPE_TIME_PENALTY,
            "tpe_total": TPE_TOTAL_PENALTY,
            "default_travelers": TRAVELERS,
        },
        "fx_rates": fx_rates,
        "windows": [w["label"] for w in windows],
        "duration_bucket": dur_label,
        "circuit_breaker": cb,
        "weekly_summary": weekly_summary,
        "health": health_payload,
        "routes": routes_data,
        "route_meta": {
            k: {
                "origin_name": r["origin_name"],
                "name": r["name"],
                "region": r["region"],
                "priority": bool(r.get("priority")),
                **calc_route_benchmarks(r),
            }
            for k, r in ROUTES.items()
        },
    }


# ==========================================
# 13. 兩段式主流程（--phase scan / notify / all）
# ==========================================
def run_scan_phase(defer_notify=False):
    t0 = time.time()
    now_tw = datetime.now(TW_TZ)
    today_str = now_tw.strftime("%Y-%m-%d")
    updated_at = now_tw.strftime("%m/%d %H:%M")

    dashboard_url, chart_url = resolve_public_urls(now_tw)
    fx_rates = fetch_fx_rates()
    ledger = load_ledger()
    sent_records = ledger["sent"]
    stats = ledger["stats"]

    effective_mode = (
        ("overview" if now_tw.weekday() in OVERVIEW_WEEKDAYS else "alert")
        if PUSH_MODE == "auto"
        else PUSH_MODE
    )

    quota_before = get_serpapi_remaining_quota()
    cb = evaluate_circuit_breaker(quota_before, now_tw)
    print(f"模式：{effective_mode}（週{WEEKDAYS_ZH[now_tw.weekday()]}）｜熔斷：{cb['label']}（Serp 剩 {quota_before}）")

    if cb["level"] >= 3:
        msg = f"🔴 機票雷達啟動額度熔斷：SerpApi 僅剩 {quota_before} 次，今日暫停掃描以保留緊急額度。"
        print(msg)
        if defer_notify:
            atomic_write_json(PENDING_PAYLOAD_FILE, {"messages": [{"type": "text", "text": msg}]})
        else:
            send_line_text(msg)
        return

    metrics = {"api_calls": 0, "retries": 0}
    try:
        results, windows, dur_label, active_keys = fetch_wide_explore(now_tw, cb, metrics)
        sniper_report = run_precision_sniper(results, stats, now_tw, cb["sniper_cap"], metrics, active_keys)
    except Exception as e:
        err_msg = f"⚠️ 機票雷達查詢異常（已重試 3 次）：{e}\n請檢查 GitHub Actions Log 或 SerpApi 狀態。"
        print(err_msg)
        send_line_text(err_msg)
        return

    all_evaluated = []
    notify_items = []
    pending_sent_updates = {}
    missed_routes = []

    for key, route in ROUTES.items():
        cands = list(results.get(key, {}).values())
        if not cands:
            if key in active_keys:
                missed_routes.append(f"{route['origin_name']}➔{route['name']}")
                print(f"[{route['origin_name']}➔{route['name']}] 本次無符合條件直飛報價")
            continue

        cands.sort(key=lambda x: x["_sort_cost"])
        primary = cands[0]
        secondary = cands[1] if len(cands) > 1 else None

        price = primary["price"]
        real_cost = primary["cost"]["real_cost"]

        prev_stat = stats.get(key, {})
        prev_min_real = prev_stat.get("min_real_cost")
        if prev_min_real is None and prev_stat.get("min_price") is not None:
            prev_min_real = calc_real_cost(route, prev_stat["min_price"], primary["airline"])["real_cost"]

        is_record_low = prev_min_real is not None and real_cost < prev_min_real
        quant = update_series_and_quant(
            ledger, key, today_str, price, real_cost,
            primary["source"], primary.get("lead_days", 999), primary.get("hotel_price")
        )
        ev = score_and_grade(route, primary, is_record_low, quant)

        if prev_min_real is None or real_cost < prev_min_real:
            stats.setdefault(key, {}).update({
                "min_price": price,
                "min_real_cost": real_cost,
                "dep_date": primary["dep_date"],
                "ret_date": primary["ret_date"],
                "recorded_at": today_str,
            })

        tag = " [🔥史低]" if is_record_low else ""
        src_tag = " [🎯補狙]" if primary["source"] == "sniper" else ""
        print(
            f"[{route['origin_name']}➔{route['name']}] {ev['grade']}級({ev['score']}) "
            f"票面 ${price:,}｜落地 ${real_cost:,} ({primary['airline']} {primary['dep_date']}~{primary['ret_date']}){src_tag}{tag}"
        )

        item = {
            "key": key,
            "route": route,
            "primary": primary,
            "secondary": secondary,
            "eval": ev,
            "quant": quant,
            "is_record_low": is_record_low,
            "prev_min_real": prev_min_real,
        }
        all_evaluated.append(item)

        flight_key = f"{key}_{primary['dep_date']}_{primary['ret_date']}"
        is_alert_worthy = ev["grade"] in ("S", "A") or is_record_low

        if effective_mode == "overview":
            notify_items.append(item)
            if is_alert_worthy:
                pending_sent_updates[flight_key] = {
                    "price": price,
                    "real_cost": real_cost,
                    "sent_at": datetime.now(timezone.utc).isoformat(),
                }
        elif is_alert_worthy:
            if should_notify(sent_records, flight_key, real_cost):
                notify_items.append(item)
                pending_sent_updates[flight_key] = {
                    "price": price,
                    "real_cost": real_cost,
                    "sent_at": datetime.now(timezone.utc).isoformat(),
                }
            else:
                print(f"  ↳ 48h 冷卻中略過 ({flight_key})")

    weekly_summary = compute_weekly_market_summary(all_evaluated, ledger)
    chart_ok = generate_weekly_chart(all_evaluated, ledger, now_tw)
    active_chart_url = chart_url if chart_ok else ""

    quota_after = get_serpapi_remaining_quota()
    line_quota_str = get_line_quota_str()
    coverage_total = len(active_keys)
    coverage_hit = len([x for x in all_evaluated if x["key"] in active_keys])
    coverage_pct = round(coverage_hit / coverage_total * 100, 1) if coverage_total else 0.0

    # 組裝推播訊息（每組上限 6 張搭配 _split_carousel_message 雙保險防 50KB 限制）
    line_messages = []
    if notify_items:
        card0 = build_card0_overview(
            all_evaluated, windows, dur_label, coverage_hit, coverage_total,
            sniper_report, cb, quota_after, line_quota_str, updated_at,
            fx_rates, dashboard_url, active_chart_url
        )
        card1 = build_card1_weekly_summary(weekly_summary, updated_at, dashboard_url) if effective_mode == "overview" else None

        main_items = sorted(
            [x for x in notify_items if x["route"]["origin"] == "RMQ" or x["route"]["region"] == "sea"],
            key=lambda x: x["eval"]["score"],
            reverse=True,
        )
        tpe_jp_all = [x for x in notify_items if x["route"]["origin"] == "TPE" and x["route"]["region"] == "jp"]
        tpe_vip = sorted([x for x in tpe_jp_all if x["route"].get("priority")], key=lambda x: x["eval"]["score"], reverse=True)
        tpe_rest = sorted([x for x in tpe_jp_all if not x["route"].get("priority")], key=lambda x: x["eval"]["score"], reverse=True)
        tpe_jp_selected = (tpe_vip + tpe_rest)[:12]

        head_cards = [card0] + ([card1] if card1 else [])

        if main_items:
            main_bubbles = [build_flight_bubble(x, updated_at, quota_after, line_quota_str) for x in main_items[:10]]
            all_main_bubbles = head_cards + main_bubbles
            for idx in range(0, len(all_main_bubbles), 6):
                line_messages.append({
                    "type": "flex",
                    "altText": "✈️ 機票戰情室 v3：台中直飛＆越泰真實成本排行！",
                    "contents": {"type": "carousel", "contents": all_main_bubbles[idx:idx + 6]},
                })
        elif tpe_jp_selected:
            jp_bubbles = [build_flight_bubble(x, updated_at, quota_after, line_quota_str) for x in tpe_jp_selected[:10]]
            all_jp_bubbles = head_cards + jp_bubbles
            for idx in range(0, len(all_jp_bubbles), 6):
                line_messages.append({
                    "type": "flex",
                    "altText": "🚄 機票戰情室 v3：桃園日本甜價警報！",
                    "contents": {"type": "carousel", "contents": all_jp_bubbles[idx:idx + 6]},
                })
            tpe_jp_selected = []

        if tpe_jp_selected:
            tpe_bubbles = [build_flight_bubble(x, updated_at, quota_after, line_quota_str) for x in tpe_jp_selected[:12]]
            for idx in range(0, len(tpe_bubbles), 6):
                line_messages.append({
                    "type": "flex",
                    "altText": "🚄 桃園日本廉航＆VIP 關注（北九州/大分/小松）！",
                    "contents": {"type": "carousel", "contents": tpe_bubbles[idx:idx + 6]},
                })

        sent_records.update(pending_sent_updates)
    else:
        print("今日無新的 S/A 級達標甜價，維持靜音。")
        if coverage_pct < HEALTH_COVERAGE_FLOOR:
            line_messages.append({
                "type": "text",
                "text": (
                    f"⚠️ 機票雷達健康異常：今日主動覆蓋率僅 {coverage_hit}/{coverage_total} ({coverage_pct}%)，"
                    f"窗口 {'/'.join(str(w['month']) + '月' for w in windows)}，請檢視戰情室健康面板。"
                ),
            })

    if isinstance(quota_after, int) and quota_after <= LOW_QUOTA_THRESHOLD:
        line_messages.append({
            "type": "text",
            "text": f"⚠️ SerpApi 額度偏低：本月僅剩 {quota_after} 次，系統將自動啟動省電降級。",
        })

    health_payload = {
        "timestamp": now_tw.strftime("%Y-%m-%d %H:%M:%S"),
        "mode": effective_mode,
        "circuit_breaker": cb,
        "duration_sec": round(time.time() - t0, 1),
        "api_calls": metrics["api_calls"],
        "retries": metrics["retries"],
        "serpapi_left": quota_after,
        "line_quota": line_quota_str,
        "windows": [w["label"] for w in windows],
        "duration_bucket": dur_label,
        "coverage_hit": coverage_hit,
        "coverage_total": coverage_total,
        "coverage_pct": coverage_pct,
        "sniper": sniper_report,
        "missed_routes": missed_routes,
    }
    dashboard_payload = build_dashboard_payload(
        all_evaluated, weekly_summary, fx_rates, windows, dur_label, cb, health_payload, now_tw
    )

    atomic_write_json(HEALTH_FILE, health_payload)
    atomic_write_json(DASHBOARD_DATA_FILE, dashboard_payload)
    save_ledger(ledger, now_tw)
    print(f"掃描與資料匯出完成（耗時 {health_payload['duration_sec']}s｜API {metrics['api_calls']} 次｜覆蓋率 {coverage_pct}%）")

    if defer_notify:
        atomic_write_json(PENDING_PAYLOAD_FILE, {"messages": line_messages})
        print(f"已暫存 {len(line_messages)} 則 LINE 訊息，待 git push 後發送。")
    elif line_messages:
        send_line_messages(line_messages)
        print(f"已發送 {len(line_messages)} 則 LINE 訊息。")


def run_notify_phase():
    if not os.path.exists(PENDING_PAYLOAD_FILE):
        print("無待發送的 LINE 推播暫存檔，結束。")
        return
    with open(PENDING_PAYLOAD_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)
    messages = data.get("messages", [])
    if messages:
        send_line_messages(messages)
        print(f"已順利推送 {len(messages)} 則 LINE 戰情訊息！")
    else:
        print("本次無須推送任何 LINE 訊息。")
    try:
        os.remove(PENDING_PAYLOAD_FILE)
    except OSError:
        pass


def main():
    parser = argparse.ArgumentParser(description="RMQ Flight Radar Flagship v3.1")
    parser.add_argument("--phase", choices=["all", "scan", "notify"], default="all")
    args = parser.parse_args()

    if args.phase == "scan":
        run_scan_phase(defer_notify=True)
    elif args.phase == "notify":
        run_notify_phase()
    else:
        run_scan_phase(defer_notify=False)


if __name__ == "__main__":
    main()
