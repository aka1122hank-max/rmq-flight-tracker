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
SERPAPI_API_KEY = os.environ["SERPAPI_API_KEY"].strip()
LINE_ACCESS_TOKEN = os.environ["LINE_ACCESS_TOKEN"].strip()
LINE_USER_ID = os.environ["LINE_USER_ID"].strip()
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").strip().lower() == "true"
PUSH_MODE = os.environ.get("PUSH_MODE", "auto").strip().lower()  # auto / overview / alert

# ==========================================
# 1. 旗艦核心策略與真實落地成本參數
# ==========================================
LEDGER_FILE = "price_ledger.json"
LEGACY_HISTORY_FILE = "sent_history.json"
HEALTH_FILE = "run_health.json"

COOLDOWN_HOURS = 48
PRICE_DROP_OVERRIDE = 500          # 冷卻期內真實成本再降 >= $500 破例重推
LOW_QUOTA_THRESHOLD = 15           # SerpApi 剩餘低於此值發警告
HEALTH_COVERAGE_FLOOR = 55         # 主動掃描覆蓋率低於 55% 發出健康異常警報
MAX_SNIPER_CALLS_PER_RUN = 2       # 每日精準補狙上限（~60 次/月）
HISTORY_RETENTION_DAYS = 60        # 每條航線保留 60 天報價時序

# 真實落地成本加權基準（台中人視角）
LCC_BAGGAGE_COST = 2200            # 廉航來回 20kg 託運行李還原費
TPE_TRANSFER_COST = 1400           # 台中↔桃園高鐵/停車/油資接駁費
TPE_TIME_PENALTY = 800             # 台中↔桃園往返 ~4 小時時間與體力成本
TPE_TOTAL_PENALTY = TPE_TRANSFER_COST + TPE_TIME_PENALTY  # 合計 +$2,200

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

# 2027 台灣國定連假（已校正 2027 勞動連假為 4/30~5/2）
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

# ==========================================
# 2. 航線監控清單（台中 11 線 + 桃園日泰 24 線，共 35 線）
#    base_type: "fsc" 代表目標/行情價以傳航全含為基準；"lcc" 以廉航裸票為基準
#    sniper_tier: 1=主力精準補狙, 2=泰國補狙, 3=VIP 備援補盲, 0=僅廣掃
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
# 3. 基礎工具與真實落地成本引擎
# ==========================================
def is_fsc_airline(airline_name):
    if not airline_name:
        return False
    low = airline_name.lower()
    return any(kw in low for kw in FSC_KEYWORDS)


def calc_route_benchmarks(route):
    """計算該航線在『台中出發＋含託運』同基準下的真實目標價與真實行情價"""
    base_bag = 0 if route.get("base_type") == "fsc" else LCC_BAGGAGE_COST
    base_tpe = TPE_TOTAL_PENALTY if route["origin"] == "TPE" else 0
    return {
        "real_target": route["target"] + base_bag + base_tpe,
        "real_market": route["market"] + base_bag + base_tpe,
    }


def calc_real_cost(route, price, airline_name):
    """計算實際報價的真實落地總成本與細項"""
    fsc = is_fsc_airline(airline_name)
    bag_cost = 0 if fsc else LCC_BAGGAGE_COST
    tpe_cost = TPE_TOTAL_PENALTY if route["origin"] == "TPE" else 0
    real_cost = int(price) + bag_cost + tpe_cost
    # 傳航倒掛：基準是廉航路線，但抓到傳航且真實成本低於等於目標門檻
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
    """從 '2027-01-15 08:50' 或 '08:50' 萃取 (hour, 'HH:MM')"""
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
    headers = {"Authorization": f"Bearer {LINE_ACCESS_TOKEN}"}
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
    """依據本月剩餘天數與額度動態決定運作等級，防止月底前斷糧"""
    days_in_month = calendar.monthrange(now_tw.year, now_tw.month)[1]
    days_left = max(days_in_month - now_tw.day + 1, 1)

    if quota_left is None:
        return {"level": 0, "label": "🟢 健康", "sniper_cap": MAX_SNIPER_CALLS_PER_RUN, "windows": 2, "run_rmq_global": (now_tw.day % 2 == 0), "projected_end": "N/A"}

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
# 5. 量化時序資料庫（原子寫入 + 無痛相容舊檔）
# ==========================================
def load_ledger():
    default = {"schema_version": 2, "sent": {}, "stats": {}, "series": {}}
    src_file = LEDGER_FILE if os.path.exists(LEDGER_FILE) else (LEGACY_HISTORY_FILE if os.path.exists(LEGACY_HISTORY_FILE) else None)
    if not src_file:
        return default
    try:
        with open(src_file, "r", encoding="utf-8") as f:
            data = json.load(f)
        if "sent" not in data and "stats" not in data:
            return {"schema_version": 2, "sent": data, "stats": {}, "series": {}}
        data.setdefault("schema_version", 2)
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

    # 清理超過 60 天的時序點
    cutoff = (now_tw - timedelta(days=HISTORY_RETENTION_DAYS)).strftime("%Y-%m-%d")
    cleaned_series = {}
    for rk, pts in ledger.get("series", {}).items():
        kept = [p for p in pts if p.get("d", "") >= cutoff]
        if kept:
            cleaned_series[rk] = kept[-HISTORY_RETENTION_DAYS:]

    payload = {
        "schema_version": 2,
        "last_run": now_tw.strftime("%Y-%m-%d %H:%M"),
        "sent": cleaned_sent,
        "stats": ledger.get("stats", {}),
        "series": cleaned_series,
    }
    atomic_write_json(LEDGER_FILE, payload)


def update_series_and_quant(ledger, route_key, today_str, price, real_cost, source):
    """寫入當日最佳報價並計算 PR 百分位與 7 日動能"""
    pts = ledger["series"].setdefault(route_key, [])
    # 計算歷史基準（納入今天之前之樣本，避免自我污染）
    past_pts = [p for p in pts if p.get("d") != today_str]
    pr_pct = None
    momentum_pct = None
    sample_days = len(past_pts)

    if sample_days >= 4:
        past_reals = [p["r"] for p in past_pts]
        cheaper_count = sum(1 for r in past_reals if r < real_cost)
        pr_pct = round(cheaper_count / len(past_reals) * 100)

    if past_pts:
        recent_7 = [p["r"] for p in past_pts[-7:]]
        ref_7 = statistics.median(recent_7)
        if ref_7 > 0:
            momentum_pct = round((real_cost - ref_7) / ref_7 * 100)

    # 更新今日快照（同日重跑保留較低真實成本）
    today_existing = next((p for p in pts if p.get("d") == today_str), None)
    if today_existing:
        if real_cost < today_existing["r"]:
            today_existing.update({"p": price, "r": real_cost, "src": source})
    else:
        pts.append({"d": today_str, "p": price, "r": real_cost, "src": source})

    return {
        "pr_pct": pr_pct,
        "sample_days": sample_days,
        "momentum_pct": momentum_pct,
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
# 7. 第一層：動態滾動雙月廣掃引擎 (Explore)
# ==========================================
def get_rolling_windows(now_tw, window_count):
    """1~18 號掃 [本月, 下月]；19 號起自動滾動掃 [下月, 下下月]"""
    start_offset = 1 if now_tw.day >= MONTH_ROLLOVER_DAY else 0
    windows = []
    for i in range(window_count):
        m = ((now_tw.month - 1 + start_offset + i) % 12) + 1
        label = f"{m}月清艙" if (start_offset == 0 and i == 0) else f"{m}月規劃"
        windows.append({"key": f"w{i}", "month": m, "label": label})
    return windows


def fetch_wide_explore(now_tw, cb, metrics):
    windows = get_rolling_windows(now_tw, cb["windows"])
    # 奇數日掃短程(1: 3~5天)，偶數日掃標準(2: 5~7天)
    dur_code = 1 if (now_tw.day % 2 == 1) else 2
    dur_label = "短程3-5天" if dur_code == 1 else "標準5-7天"

    # 建立 (origin, dest_code) -> route_key 對照（支援 BKK/DMK 多機場合併）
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

                    # 桃園廉航路線：不盲刪傳航！僅當「高價傳航且無倒掛優勢」時過濾
                    if origin == "TPE" and route["base_type"] == "lcc" and cost_info["is_fsc"]:
                        if cost_info["real_cost"] > bench["real_target"] + 800:
                            continue

                    dep_date = dest.get("start_date", "")
                    ret_date = dest.get("end_date", "")
                    trip_days = calc_trip_days(dep_date, ret_date)
                    lead_days = days_until_departure(dep_date)

                    # 同一窗口比對：優先比較真實落地成本（長程>8天施加虛擬懲罰，避免蓋掉正常天數）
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

                    results[rk][w_key] = {
                        "label": w_cfg["label"],
                        "price": int(price),
                        "dep_date": dep_date or "彈性日期",
                        "ret_date": ret_date or "彈性日期",
                        "trip_days": trip_days,
                        "airline": airline,
                        "duration": format_duration(dest.get("flight_duration")),
                        "time_slot": "",
                        "leave_days": calc_leave_days(dep_date, ret_date),
                        "is_last_minute": lead_days < MIN_DAYS_AHEAD,
                        "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
                        "holiday": detect_holiday(dep_date, ret_date),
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
    """依航線常見執飛日輪動未來 2/4/6 週窗口，鎖定 5~6 天黃金區間"""
    lead_pool = [14, 28, 42]
    base_lead = lead_pool[now_tw.day % len(lead_pool)]
    allowed_wd = route.get("sniper_wd", [4, 6, 1])
    nights = 4 if (now_tw.day % 2 == 1) else 5  # 5天4夜 / 6天5夜交替

    cand = now_tw.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=base_lead)
    for _ in range(7):
        if cand.weekday() in allowed_wd:
            break
        cand += timedelta(days=1)
    ret = cand + timedelta(days=nights)
    return cand.strftime("%Y-%m-%d"), ret.strftime("%Y-%m-%d")


def select_sniper_targets(results, stats, sniper_cap):
    """智慧挑選今日最需要補狙的航線（盲區優先 ＋ 輪詢防重複打同一條）"""
    if sniper_cap <= 0:
        return []
    candidates = []
    for rk, r in ROUTES.items():
        tier = r.get("sniper_tier", 0)
        if tier <= 0:
            continue
        is_missed = len(results.get(rk, {})) == 0
        # Tier 3 (VIP 備援) 只有在廣掃漏抓時才進入補狙名單
        if tier == 3 and not is_missed:
            continue
        last_sniped = stats.get(rk, {}).get("last_sniped", "2000-01-01")
        # 排序：廣掃空白優先 -> 越久沒補狙優先 -> Tier 越前面優先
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

            # 嚴格過濾紅眼班機（23:00~05:59 起飛 或 01:00~05:59 落地）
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
                m_num = int(dep_date.split("-")[1])
                best_cand = {
                    "label": f"{m_num}月補狙",
                    "price": int(price),
                    "dep_date": dep_date,
                    "ret_date": ret_date,
                    "trip_days": trip_days,
                    "airline": airline,
                    "duration": format_duration(opt.get("total_duration") or leg.get("duration")),
                    "time_slot": f"{dep_hm}➔{arr_hm}" if (dep_hm and arr_hm) else "",
                    "leave_days": calc_leave_days(dep_date, ret_date),
                    "is_last_minute": days_until_departure(dep_date) < MIN_DAYS_AHEAD,
                    "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
                    "holiday": detect_holiday(dep_date, ret_date),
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
    target_diff = real_target - real_cost  # >0 代表低於真實目標

    # 綜合量化分（0~100）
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
    if leave is not None and trip_days > 0:
        eff = trip_days / max(leave, 1)
        if eff >= 1.5:
            score += 4.0
    if primary.get("is_long_trip"):
        score -= 8.0
    if route.get("priority"):
        score += 6.0
    if primary["cost"]["is_fsc_inversion"]:
        score += 6.0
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

    # 專業戰情點評
    if grade == "S":
        if primary["cost"]["is_fsc_inversion"]:
            advice = f"👑 傳航倒掛神價！免加行李真實成本省 {max(discount_pct, 0)}%，直接鎖定！"
        elif is_record_low:
            advice = f"🔥 創監控以來真實成本新低！低於行情 {max(discount_pct, 0)}%，極具入手價值！"
        else:
            advice = f"🔥 真實成本大幅擊穿目標價，比行情省 {max(discount_pct, 0)}%，強烈建議搶票！"
    elif grade == "A":
        if primary.get("holiday"):
            advice = f"🎉 涵蓋{primary['holiday']}且達真實甜價（省 {max(discount_pct, 0)}%），連假檔期可提早卡位。"
        elif primary["is_last_minute"]:
            advice = f"⚡ 即期清艙達標！真實成本低於行情 {max(discount_pct, 0)}%，適合說走就走。"
        else:
            advice = f"💡 真實落地成本達標（省 {max(discount_pct, 0)}%），若檔期合適可直接下手。"
    elif grade == "B":
        gap = abs(target_diff)
        advice = f"📊 落在合理行情，真實成本距目標還差 NT$ {gap:,}，可列觀察名單待降價。"
    else:
        advice = f"⏳ 真實成本高於行情 {abs(discount_pct)}%，目前偏貴建議繼續觀望。"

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
# 10. LINE 戰情室 UI（Card 0 總覽卡 ＋ 旗艦決策卡）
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


def build_card0_overview(
    all_evaluated, windows, dur_label, coverage_hit, coverage_total,
    sniper_report, cb, quota_left, line_quota_str, updated_at
):
    """置頂戰情總覽卡：3 秒掌握覆蓋率、額度壽命、全場真實 CP 冠軍、VIP 快覽與 Watchlist"""
    cov_pct = round(coverage_hit / coverage_total * 100) if coverage_total else 0
    win_str = "/".join([f"{w['month']}月" for w in windows]) or "略過"
    proj_str = f"+{cb['projected_end']}" if isinstance(cb["projected_end"], int) and cb["projected_end"] >= 0 else str(cb["projected_end"])

    # 1. 全場真實 CP 冠軍
    champ_text = "今日無有效直飛報價"
    if all_evaluated:
        champ = max(all_evaluated, key=lambda x: x["eval"]["score"])
        r = champ["route"]
        p = champ["primary"]
        champ_text = (
            f"{r['origin_name']}➔{r['name']}（{champ['eval']['grade']}級）\n"
            f"票面 NT$ {p['price']:,}｜真實 NT$ {p['cost']['real_cost']:,}"
        )

    # 2. VIP 優先追蹤（北九州 / 大分 / 小松）
    eval_map = {x["key"]: x for x in all_evaluated}
    vip_lines = []
    for vk in VIP_KEYS:
        r = ROUTES[vk]
        item = eval_map.get(vk)
        if item:
            p = item["primary"]
            ev = item["eval"]
            vip_lines.append(f"• {r['name']}：${p['price']:,}（真實 ${p['cost']['real_cost']:,}｜{ev['grade']}）")
        else:
            vip_lines.append(f"• {r['name']}：本日無直飛報價")

    # 3. 準達標 Watchlist（尚未達 S/A，但距真實目標最近的前 3 條）
    near_items = [x for x in all_evaluated if x["eval"]["grade"] in ("B", "C")]
    near_items.sort(key=lambda x: x["eval"]["real_target"] - x["primary"]["cost"]["real_cost"], reverse=True)
    watch_lines = []
    for item in near_items[:3]:
        r = item["route"]
        gap = item["primary"]["cost"]["real_cost"] - item["eval"]["real_target"]
        gap_str = f"差 ${gap:,}" if gap > 0 else "已達標"
        watch_lines.append(f"• {r['origin_name']}➔{r['name']}：${item['primary']['price']:,}（{gap_str}）")
    if not watch_lines:
        watch_lines.append("• 所有掃描航線皆已進入甜價區！")

    sniper_stat = f"補狙 {len(sniper_report['hits'])}/{len(sniper_report['attempted'])}" if sniper_report["attempted"] else "補狙待命"

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#111827",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "text",
                    "text": "📡 機票戰情總覽 v2",
                    "color": "#FFFFFF",
                    "weight": "bold",
                    "size": "md",
                    "flex": 1,
                    "adjustMode": "shrink-to-fit",
                },
                make_pill(cb["label"], "#1F2937", "#F9FAFB"),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "sm",
            "paddingAll": "12px",
            "contents": [
                {
                    "type": "text",
                    "text": f"🗓️ {win_str}（{dur_label}）｜覆蓋 {coverage_hit}/{coverage_total} ({cov_pct}%)",
                    "size": "xxs",
                    "color": "#374151",
                    "weight": "bold",
                    "wrap": True,
                },
                {
                    "type": "text",
                    "text": f"⚡ Serp 剩 {quota_left if quota_left is not None else 'N/A'}（月底估 {proj_str}）｜{sniper_stat}",
                    "size": "xxs",
                    "color": "#6B7280",
                    "wrap": True,
                },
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
                {
                    "type": "text",
                    "text": "⭐ VIP 優先快覽（北九州/大分/小松）",
                    "size": "xxs",
                    "weight": "bold",
                    "color": "#0F766E",
                    "margin": "xs",
                },
                {
                    "type": "text",
                    "text": "\n".join(vip_lines),
                    "size": "xxs",
                    "color": "#374151",
                    "wrap": True,
                },
                {"type": "separator", "margin": "xs"},
                {
                    "type": "text",
                    "text": "👀 準達標觀察（距目標最近）",
                    "size": "xxs",
                    "weight": "bold",
                    "color": "#1D4ED8",
                },
                {
                    "type": "text",
                    "text": "\n".join(watch_lines),
                    "size": "xxs",
                    "color": "#4B5563",
                    "wrap": True,
                },
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "paddingAll": "10px",
            "contents": [
                {
                    "type": "text",
                    "text": f"{updated_at} ｜ 基準：行李+{LCC_BAGGAGE_COST} 桃園+{TPE_TOTAL_PENALTY} ｜ LINE {line_quota_str}",
                    "size": "xxs",
                    "color": "#9CA3AF",
                    "align": "center",
                    "adjustMode": "shrink-to-fit",
                }
            ],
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
    is_tpe = route["origin"] == "TPE"

    # 每日攤提（依真實落地成本計算更有參考力）
    per_day_str = f"均 ${round(real_cost / trip_days):,}/天" if trip_days > 0 else ""

    # 真實成本拆解說明
    cost_parts = []
    if cost["bag_cost"] > 0:
        cost_parts.append(f"行李+{cost['bag_cost']:,}")
    else:
        cost_parts.append("含託運")
    if cost["tpe_cost"] > 0:
        cost_parts.append(f"桃園+{cost['tpe_cost']:,}")
    else:
        cost_parts.append("台中直飛")
    real_cost_line = f"真實落地 NT$ {real_cost:,}（{' / '.join(cost_parts)}）"

    # 量化指標條（折價率 + PR 百分位 + 7 日動能 / 距史低）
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
        if mp <= -2:
            q_parts.append(f"7日↘{abs(mp)}%")
        elif mp >= 2:
            q_parts.append(f"7日↗{mp}%")
        else:
            q_parts.append("7日持平")
    quant_line = " ｜ ".join(q_parts)

    # 膠囊標籤列（最多 3 個確保手機單行美觀）
    pills = []
    if route.get("priority"):
        pills.append(make_pill("⭐VIP關注", "#CCFBF1", "#0F766E"))
    leave = primary.get("leave_days")
    if leave is not None:
        if leave == 0:
            pills.append(make_pill("🏖️免請假", "#E6F4EA", "#137333"))
        elif leave <= 3:
            lbl = f"🏖️請{leave}玩{trip_days}" if trip_days > 0 else f"🏖️請{leave}天"
            pills.append(make_pill(lbl, "#E6F4EA", "#137333"))
        else:
            lbl = f"📅請{leave}玩{trip_days}" if trip_days > 0 else f"📅請{leave}天"
            pills.append(make_pill(lbl, "#F1F3F4", "#3C4043"))
    if primary.get("holiday"):
        pills.append(make_pill(f"🎉{primary['holiday']}", "#FCE8E6", "#C5221F"))
    elif primary["source"] == "sniper":
        pills.append(make_pill("🎯精準補狙", "#E0E7FF", "#3730A3"))
    elif primary["is_last_minute"]:
        pills.append(make_pill("⚡即期", "#FEF7E0", "#B06000"))
    elif primary.get("is_long_trip"):
        pills.append(make_pill("⚠️偏長", "#F1F3F4", "#5F6368"))

    # 頂部異常亮點提示
    price_block = []
    if is_record_low and prev_min_real is not None:
        price_block.append(
            {"type": "text", "text": f"🔥 破歷史真實新低（原紀錄 NT$ {prev_min_real:,}）", "size": "xs", "color": "#D93025", "weight": "bold"}
        )
    elif cost["is_fsc_inversion"]:
        price_block.append(
            {"type": "text", "text": "👑 傳航倒掛（免加行李比廉航更香）", "size": "xs", "color": "#7C3AED", "weight": "bold"}
        )

    price_row = [
        {
            "type": "text",
            "text": f"NT$ {price:,}",
            "weight": "bold",
            "size": "xxl",
            "color": "#D93025" if ev["grade"] in ("S", "A") else "#202124",
            "flex": 0,
            "adjustMode": "shrink-to-fit",
        }
    ]
    if per_day_str:
        price_row.append(
            {
                "type": "text",
                "text": per_day_str,
                "size": "xs",
                "color": "#1A73E8",
                "weight": "bold",
                "align": "end",
                "gravity": "bottom",
                "margin": "sm",
            }
        )

    price_block.extend([
        {"type": "box", "layout": "baseline", "contents": price_row},
        {"type": "text", "text": real_cost_line, "size": "xs", "color": "#1F2937", "weight": "bold", "adjustMode": "shrink-to-fit"},
        {"type": "text", "text": quant_line, "size": "xxs", "color": "#6B7280", "adjustMode": "shrink-to-fit"},
    ])

    time_part = f" {primary['time_slot']}" if primary.get("time_slot") else ""
    dur_part = f"（{primary['duration']}）" if primary.get("duration") else ""
    airline_line = f"✈️ {primary['airline']}｜直飛{time_part}{dur_part}"

    detail_contents = [
        {
            "type": "text",
            "text": f"📅 【{primary['label']}】{format_date_range(primary['dep_date'], primary['ret_date'])}",
            "size": "xs",
            "color": "#3C4043",
            "weight": "bold",
            "wrap": True,
        }
    ]
    if pills:
        detail_contents.append({"type": "box", "layout": "horizontal", "spacing": "xs", "margin": "xs", "contents": pills[:3]})
    detail_contents.append({"type": "text", "text": airline_line, "size": "xs", "color": "#5F6368", "margin": "xs", "wrap": True})

    if secondary:
        sec_date = format_short_date(secondary["dep_date"], secondary["ret_date"])
        sec_hol = f" 🎉{secondary['holiday']}" if secondary.get("holiday") else ""
        detail_contents.append(
            {
                "type": "text",
                "text": f"🗓️ {secondary['label']}：${secondary['price']:,}（真實 ${secondary['cost']['real_cost']:,}｜{sec_date}{sec_hol}）",
                "size": "xxs",
                "color": "#1A73E8",
                "margin": "xs",
                "wrap": True,
            }
        )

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
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "text",
                    "text": f"{title_icon} {route['origin_name']} ➔ {route['name']}",
                    "color": "#FFFFFF",
                    "weight": "bold",
                    "size": "md",
                    "flex": 1,
                    "adjustMode": "shrink-to-fit",
                },
                make_pill(ev["badge_text"], ev["badge_bg"], ev["badge_color"]),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "sm",
            "paddingAll": "13px",
            "contents": [
                *price_block,
                {"type": "separator", "margin": "sm"},
                {"type": "box", "layout": "vertical", "margin": "sm", "spacing": "xs", "contents": detail_contents},
                {
                    "type": "box",
                    "layout": "vertical",
                    "backgroundColor": "#FFF8E1",
                    "cornerRadius": "8px",
                    "paddingAll": "9px",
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
            "spacing": "sm",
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


def send_line_carousels(carousel_list):
    url = "https://api.line.me/v2/bot/message/push"
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {LINE_ACCESS_TOKEN}"}
    messages = [
        {
            "type": "flex",
            "altText": item["alt_text"],
            "contents": {"type": "carousel", "contents": item["bubbles"][:12]},
        }
        for item in carousel_list[:5]
        if item.get("bubbles")
    ]
    if not messages:
        return
    resp = requests.post(url, headers=headers, json={"to": LINE_USER_ID, "messages": messages}, timeout=20)
    resp.raise_for_status()


def send_line_text(message):
    try:
        requests.post(
            "https://api.line.me/v2/bot/message/push",
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {LINE_ACCESS_TOKEN}"},
            json={"to": LINE_USER_ID, "messages": [{"type": "text", "text": message}]},
            timeout=15,
        )
    except Exception as e:
        print(f"發送 LINE 文字失敗：{e}")


# ==========================================
# 11. 主流程控制與健康度自檢
# ==========================================
def main():
    t0 = time.time()
    now_tw = datetime.now(TW_TZ)
    today_str = now_tw.strftime("%Y-%m-%d")
    updated_at = now_tw.strftime("%m/%d %H:%M")

    ledger = load_ledger()
    sent_records = ledger["sent"]
    stats = ledger["stats"]

    effective_mode = (
        ("overview" if now_tw.weekday() in OVERVIEW_WEEKDAYS else "alert")
        if PUSH_MODE == "auto"
        else PUSH_MODE
    )

    # 執行前免費查額度 ＋ 啟動熔斷評估
    quota_before = get_serpapi_remaining_quota()
    cb = evaluate_circuit_breaker(quota_before, now_tw)
    print(f"模式：{effective_mode}（週{WEEKDAYS_ZH[now_tw.weekday()]}）｜熔斷狀態：{cb['label']}（Serp 剩 {quota_before}）")

    if cb["level"] >= 3:
        msg = f"🔴 機票雷達啟動額度熔斷：SerpApi 僅剩 {quota_before} 次，今日暫停掃描以保留緊急額度。"
        print(msg)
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

        # 依真實成本排序挑出主推與次推
        cands.sort(key=lambda x: x["_sort_cost"])
        primary = cands[0]
        secondary = cands[1] if len(cands) > 1 else None

        price = primary["price"]
        real_cost = primary["cost"]["real_cost"]

        prev_stat = stats.get(key, {})
        prev_min_real = prev_stat.get("min_real_cost")
        if prev_min_real is None and prev_stat.get("min_price") is not None:
            # 相容舊檔：補算舊紀錄的真實成本
            prev_min_real = calc_real_cost(route, prev_stat["min_price"], primary["airline"])["real_cost"]

        is_record_low = prev_min_real is not None and real_cost < prev_min_real
        quant = update_series_and_quant(ledger, key, today_str, price, real_cost, primary["source"])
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
            f"票面 ${price:,}｜真實 ${real_cost:,} ({primary['airline']} {primary['dep_date']}~{primary['ret_date']}){src_tag}{tag}"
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

    # 額度與覆蓋率統計
    quota_after = get_serpapi_remaining_quota()
    line_quota_str = get_line_quota_str()
    coverage_total = len(active_keys)
    coverage_hit = len([x for x in all_evaluated if x["key"] in active_keys])
    coverage_pct = round(coverage_hit / coverage_total * 100, 1) if coverage_total else 0.0

    # 組裝 LINE 輪播（嚴守單一輪播上限 12 張；Carousel 1 置頂 Card 0）
    if notify_items:
        card0 = build_card0_overview(
            all_evaluated, windows, dur_label, coverage_hit, coverage_total,
            sniper_report, cb, quota_after, line_quota_str, updated_at
        )

        # 輪播 1：台中全線 + 桃園泰國（歸為主力戰區）
        main_items = sorted(
            [x for x in notify_items if x["route"]["origin"] == "RMQ" or x["route"]["region"] == "sea"],
            key=lambda x: x["eval"]["score"],
            reverse=True,
        )

        # 輪播 2：桃園日本線（北九州/大分/小松 VIP 保底優先入列）
        tpe_jp_all = [x for x in notify_items if x["route"]["origin"] == "TPE" and x["route"]["region"] == "jp"]
        tpe_vip = sorted([x for x in tpe_jp_all if x["route"].get("priority")], key=lambda x: x["eval"]["score"], reverse=True)
        tpe_rest = sorted([x for x in tpe_jp_all if not x["route"].get("priority")], key=lambda x: x["eval"]["score"], reverse=True)
        tpe_jp_selected = (tpe_vip + tpe_rest)[:12]

        carousels = []
        if main_items:
            bubbles_1 = [card0] + [build_flight_bubble(x, updated_at, quota_after, line_quota_str) for x in main_items[:11]]
            carousels.append({"alt_text": "✈️ 機票戰情室：台中直飛＆東南亞真實成本排行！", "bubbles": bubbles_1})
        elif tpe_jp_selected:
            # 平日若只有桃園日本線觸發，仍將 Card 0 置頂於第一張
            bubbles_1 = [card0] + [build_flight_bubble(x, updated_at, quota_after, line_quota_str) for x in tpe_jp_selected[:11]]
            carousels.append({"alt_text": "🚄 機票戰情室：桃園日本甜價警報！", "bubbles": bubbles_1})
            tpe_jp_selected = []

        if tpe_jp_selected:
            bubbles_2 = [build_flight_bubble(x, updated_at, quota_after, line_quota_str) for x in tpe_jp_selected[:12]]
            carousels.append({"alt_text": "🚄 桃園日本廉航＆VIP 關注（北九州/大分/小松）！", "bubbles": bubbles_2})

        send_line_carousels(carousels)
        sent_records.update(pending_sent_updates)
        print(f"已推播 {len(carousels)} 組戰情輪播（共 {len(notify_items)} 條航線達標/總覽）")
    else:
        print("今日無新的 S/A 級達標甜價，維持靜音。")
        if coverage_pct < HEALTH_COVERAGE_FLOOR:
            send_line_text(
                f"⚠️ 機票雷達健康異常：今日主動覆蓋率僅 {coverage_hit}/{coverage_total} ({coverage_pct}%)，"
                f"窗口 {'/'.join(str(w['month']) + '月' for w in windows)}，請檢視 run_health.json。"
            )

    if isinstance(quota_after, int) and quota_after <= LOW_QUOTA_THRESHOLD:
        send_line_text(f"⚠️ SerpApi 額度偏低：本月僅剩 {quota_after} 次，系統將自動啟動省電降級。")

    # 輸出結構化健康報告與原子寫入時序庫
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
    atomic_write_json(HEALTH_FILE, health_payload)
    save_ledger(ledger, now_tw)
    print(f"完成執行（耗時 {health_payload['duration_sec']}s｜API 呼叫 {metrics['api_calls']} 次｜覆蓋率 {coverage_pct}%）")


if __name__ == "__main__":
    main()
