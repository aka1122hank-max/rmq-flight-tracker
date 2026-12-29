import argparse
import calendar
import json
import os
import re
import statistics
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests

# ==========================================
# 0. 環境變數與基礎憑證
# ==========================================
SERPAPI_API_KEY = os.environ.get("SERPAPI_API_KEY", "").strip()
SERPAPI_API_KEYS_RAW = os.environ.get("SERPAPI_API_KEYS", "").strip()
TRAVELPAYOUTS_TOKEN = os.environ.get("TRAVELPAYOUTS_TOKEN", "").strip()
LINE_ACCESS_TOKEN = os.environ.get("LINE_ACCESS_TOKEN", "").strip()
LINE_USER_ID = os.environ.get("LINE_USER_ID", "").strip()
IGNORE_COOLDOWN = os.environ.get("IGNORE_COOLDOWN", "false").strip().lower() == "true"
PUSH_MODE = os.environ.get("PUSH_MODE", "auto").strip().lower()  # auto / overview / alert
TRAVELERS = max(1, int(os.environ.get("TRAVELERS", "2") or "2"))  # 預設雙人快閃參考
SERPAPI_RENEWAL_DAY = max(1, min(28, int(os.environ.get("SERPAPI_RENEWAL_DAY", "6") or "6")))  # SerpApi 每月重置日（預設每月 6 號）
REPLAY_CACHED = os.environ.get("REPLAY_CACHED", "false").strip().lower() == "true"  # 免扣額度：讀現有快取重繪圖表與 LINE 推播

GITHUB_REPOSITORY = os.environ.get("GITHUB_REPOSITORY", "").strip()
DASHBOARD_URL_ENV = (
    os.environ.get("DASHBOARD_URL", "").strip()
    or os.environ.get("CLOUDFLARE_PAGES_URL", "").strip()
)
CHART_BASE_URL_ENV = os.environ.get("CHART_BASE_URL", "").strip()

# ==========================================
# 1. 旗艦 v6.1 核心策略、真實落地成本與精品住宿參數
# ==========================================
LEDGER_FILE = "price_ledger.json"
LEGACY_HISTORY_FILE = "sent_history.json"
HEALTH_FILE = "run_health.json"
DASHBOARD_DATA_FILE = "dashboard_data.json"
CHART_FILE = "weekly_chart.png"
CARDS_DIR = "cards"
PENDING_PAYLOAD_FILE = ".pending_line_payload.json"
CURATION_FILE = "travel_curation.json"
CLEARANCE_DEALS_FILE = "clearance_deals.json"
MISSIONS_FILE = "missions.json"
FORWARD_CALENDAR_FILE = "forward_calendar.json"
FORWARD_SCAN_MONTHS = 6
FORWARD_STALE_SEEN_DAYS = 7
MAX_FORWARD_CALENDAR_BYTES = 146000
DEFAULT_WALL_CITIES = ["TYO", "NGO", "FUK", "BKK", "CNX", "DAD"]

FORWARD_HOLIDAYS_TW_2027 = [
    {"id": "winter", "label": "寒假", "start": "2027-01-21", "end": "2027-02-14"},
    {"id": "cny", "label": "春節", "start": "2027-02-05", "end": "2027-02-11"},
    {"id": "228", "label": "228", "start": "2027-02-27", "end": "2027-03-01"},
    {"id": "qingming", "label": "清明", "start": "2027-04-03", "end": "2027-04-06"},
    {"id": "dragon", "label": "端午", "start": "2027-06-09", "end": "2027-06-09"},
    {"id": "summer", "label": "暑假", "start": "2027-07-01", "end": "2027-08-30"},
]

FORWARD_PEAKS_JP_2027 = [
    {"id": "sakura", "label": "櫻花季", "start": "2027-03-25", "end": "2027-04-10"},
    {"id": "gw", "label": "黃金週", "start": "2027-04-29", "end": "2027-05-05"},
    {"id": "obon", "label": "盂蘭盆", "start": "2027-08-12", "end": "2027-08-16"},
]

COOLDOWN_HOURS = 48
PRICE_DROP_OVERRIDE = 500          # 冷卻期內真實成本再降 >= $500 破例重推
LOW_QUOTA_THRESHOLD = 15           # SerpApi 剩餘低於此值發警告
SERPAPI_SAFETY_RESERVE = 8         # v8.3 動態配速保留水位（<= 8 時進入極省電保底）
HEALTH_COVERAGE_FLOOR = 20         # 混合引擎模式預設地板（純 SerpApi 仍以 55% 評估）
HOT_ROUTE_FLOOR = 6                # Travelpayouts 熱門線即時命中地板
CORE_STALE_DAYS = 7                # 核心主力線快取沿用上限（天）
TP_MISS_SKIP_DAYS = 3              # 連續未命中後跳過探測天數
MAX_SNIPER_CALLS_PER_RUN = 4       # v8.3 每日精準補狙上限
HISTORY_RETENTION_DAYS = 60        # 每條航線保留 60 天報價時序
MAX_FLEX_CAROUSEL_BYTES = 44000    # v8.3 LINE 單組 Carousel 嚴控 < 44 KB 安全上限

# 真實落地成本加權基準（v8.3 台中人自駕整車分攤，拔除人頭 $800 時間懲罰）
LCC_BAGGAGE_COST = 2200            # 廉航來回 20kg 託運行李還原費（2人單人基準）
LCC_BAG_5P_OUT_40KG = 2400         # 5人共享廉航去程 40kg 託運總價
LCC_BAG_5P_RET_60KG = 3400         # 5人共享廉航回程 60kg 託運總價
LCC_BAG_5P_TOTAL = LCC_BAG_5P_OUT_40KG + LCC_BAG_5P_RET_60KG  # 合計 $5,800 ($1,160/人)
TPE_CAR_ROUNDTRIP_FUEL_TOLL = 1000 # 台中↔桃園來回油資＋過路費（整車）
TPE_PARKING_PER_DAY = 150          # 桃園機場周邊停車費（每日/整車）
TPE_TRANSFER_COST = TPE_CAR_ROUNDTRIP_FUEL_TOLL
TPE_TIME_PENALTY = 0               # v8.3 拔除人頭 $800 時間罰金
TPE_TOTAL_PENALTY = TPE_CAR_ROUNDTRIP_FUEL_TOLL + TPE_PARKING_PER_DAY * 6  # 預設 6 天整車參考 $1,900

# 精品質感住宿預算帶（每晚/雙人房 TWD）：預設 $3,000 ~ $5,000
HOTEL_BUDGET_MIN = 3000
HOTEL_BUDGET_MAX = 5000
HOTEL_HIGH_THRESHOLD = {"jp": 5000, "sea": 5000, "kr": 5000}

# 35 城「質感旅宿（3,000–5,000 區間）」平日基準雙人房價（零 API 額度保底模型）
BOUTIQUE_HOTEL_BASELINE = {
    # 台中出發・日本
    "OKA": 4100, "NGO": 3700, "TAK": 3500, "KMJ": 3600, "NRT": 4600, "CTS": 4300,
    # 台中出發・越泰韓
    "DAD": 3600, "HAN": 3200, "PQC": 4200, "CNX": 3300, "ICN": 3900,
    # 桃園出發・VIP
    "TPE_KKJ": 3300, "TPE_OIT": 3900, "TPE_KMQ": 3800,
    # 桃園出發・泰國主力
    "TPE_BKK": 3600, "TPE_CNX": 3300,
    # 桃園出發・日本全線
    "TPE_CTS": 4300, "TPE_HKD": 3800, "TPE_AKJ": 3600, "TPE_SDJ": 3600,
    "TPE_HNA": 3500, "TPE_AXT": 3300, "TPE_FKS": 3200, "TPE_KIJ": 3400,
    "TPE_IBR": 3200, "TPE_NRT": 4600, "TPE_HND": 4800, "TPE_KIX": 4200,
    "TPE_OKJ": 3400, "TPE_YGJ": 3500, "TPE_KCZ": 3400, "TPE_FUK": 4100,
    "TPE_HSG": 3300, "TPE_KMI": 3400, "TPE_ISG": 4500,
}

# 檔期與紅眼規則
MONTH_ROLLOVER_DAY = 19            # 每月 19 號起自動滾動掃 [下月, 下下月]
MIN_PREFERRED_DAYS = 5             # v8.1 嚴格鎖定 5–7 天行程區間
MAX_PREFERRED_DAYS = 7             # 超過 7 天標記 ⚠️偏長 並扣評分
CORE_COVERAGE_KEYS = {             # v8.1 核心覆蓋線（不因連 3 次 TP miss 整段跳過）
    "OKA", "NGO", "TAK", "KMJ", "NRT", "CTS", "DAD", "PQC",
    "TPE_KKJ", "TPE_OIT", "TPE_KMQ",
}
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
    ("RMQ", "NRT", ("虎航", "tigerair"), "約15:30去/11:50回(二日)"),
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

# 2027（115學年度）會考與畢業典禮鎖定避雷區間（重疊即亮警示，避免誤訂撞期）

# 補狙自動避開之天價／撞期禁區（避免把 SerpApi 額度浪費在春節 $34K 或撞會考／畢典）
SNIPER_BLACKOUT_RANGES = [
    ("2027-01-29", "2027-02-14", "春節天價禁區"),
    ("2027-04-28", "2027-05-06", "日本黃金週禁區"),
    ("2027-05-14", "2027-05-15", "國中會考禁區"),
    ("2027-06-08", "2027-06-11", "畢業典禮禁區"),
]

KEY_SCHOOL_CONFLICTS = [
    ("2027-05-15", "2027-05-16", "卡國中會考(5/15-16)"),
    ("2027-06-08", "2027-06-11", "卡畢典區間(6/8-11)"),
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

# 台中 vs 桃園同航點套利對照表
ARBITRAGE_PAIRS = [
    ("NRT", "TPE_NRT", "東京成田"),
    ("CTS", "TPE_CTS", "札幌"),
    ("CNX", "TPE_CNX", "清邁"),
]

# 跨航點「不同點進出（Open-Jaw）」靈感配對（零額外 API 額度，以單程半價估算）
OPEN_JAW_PAIRS = [
    ("NRT", "NGO", "關東➔中部", "台中虎航東京進・名古屋回台中", "5/16 考完下午虎航飛東京玩迪士尼，順搭新幹線去犬山名古屋回台中。"),
    ("TPE_KMQ", "NGO", "北陸➔中部", "小松進・名古屋直飛回台中", "金澤與加賀溫泉一路向南接犬山、名古屋，不走回頭路。"),
    ("KMJ", "TPE_OIT", "九州橫斷", "台中飛熊本進・大分出", "熊本城➔阿蘇火山➔長湯氣泡湯➔別府由布院順路橫貫九州。"),
    ("KMJ", "TPE_KKJ", "九州縱貫", "台中飛熊本進・北九州出", "熊本山鹿溫泉一路向北收小倉與門司港百年洋樓。"),
    ("DAD", "HAN", "越南雙城", "台中飛峴港進・河內直飛回台中", "中越海灘會安接北越千年古都與巴特莊，雙點都從台中直飛。"),
]

# ==========================================
# 2. 航線監控清單（台中 11 線 + 桃園日泰 24 線，共 35 線）
# ==========================================
ROUTES = {
    # --- 台中出發・日本 (RMQ) ---
    "OKA": {"origin": "RMQ", "origin_name": "台中", "dest": "OKA", "name": "沖繩", "region": "jp", "base_type": "lcc", "target": 6500, "market": 7500, "fsc_benchmark": 10500, "sniper_tier": 0},
    "NGO": {"origin": "RMQ", "origin_name": "台中", "dest": "NGO", "name": "名古屋", "region": "jp", "base_type": "lcc", "target": 7500, "market": 8500, "fsc_benchmark": 13000, "sniper_tier": 1, "sniper_wd": [4, 6, 1]},
    "TAK": {"origin": "RMQ", "origin_name": "台中", "dest": "TAK", "name": "高松", "region": "jp", "base_type": "fsc", "target": 9500, "market": 10800, "fsc_benchmark": 12500, "sniper_tier": 1, "sniper_wd": [4, 6, 1]},
    "KMJ": {"origin": "RMQ", "origin_name": "台中", "dest": "KMJ", "name": "熊本", "region": "jp", "base_type": "fsc", "target": 10500, "market": 12000, "fsc_benchmark": 13000, "sniper_tier": 1, "sniper_wd": [4, 6, 1]},
    "NRT": {"origin": "RMQ", "origin_name": "台中", "dest": "NRT", "name": "東京成田", "region": "jp", "base_type": "lcc", "target": 7800, "market": 9800, "fsc_benchmark": 14500, "prefer_airline": "tigerair", "exam_dream": True, "sniper_tier": 1, "sniper_wd": [6, 1, 4]},
    "CTS": {"origin": "RMQ", "origin_name": "台中", "dest": "CTS", "name": "札幌", "region": "jp", "base_type": "fsc", "target": 13500, "market": 15800, "fsc_benchmark": 17500, "sniper_tier": 0},

    # --- 台中出發・越泰韓 (RMQ) ---
    "DAD": {"origin": "RMQ", "origin_name": "台中", "dest": "DAD", "name": "峴港", "region": "sea", "base_type": "fsc", "target": 7200, "market": 9000, "fsc_benchmark": 12000, "sniper_tier": 1, "sniper_wd": [4, 5, 2]},
    "HAN": {"origin": "RMQ", "origin_name": "台中", "dest": "HAN", "name": "河內", "region": "sea", "base_type": "lcc", "target": 5500, "market": 6800, "fsc_benchmark": 10500, "sniper_tier": 1, "sniper_wd": [4, 6, 2]},
    "PQC": {"origin": "RMQ", "origin_name": "台中", "dest": "PQC", "name": "富國島", "region": "sea", "base_type": "fsc", "target": 8500, "market": 10500, "fsc_benchmark": 12000, "sniper_tier": 1, "sniper_wd": [4, 6, 2]},
    "CNX": {"origin": "RMQ", "origin_name": "台中", "dest": "CNX", "name": "清邁", "region": "sea", "base_type": "lcc", "target": 7200, "market": 9200, "fsc_benchmark": 13500, "sniper_tier": 0},
    "ICN": {"origin": "RMQ", "origin_name": "台中", "dest": "ICN", "name": "首爾仁川", "region": "kr", "base_type": "lcc", "target": 6500, "market": 7800, "fsc_benchmark": 11500, "sniper_tier": 0},

    # --- 桃園出發・VIP 優先關注（北九州 / 大分 / 小松）---
    "TPE_KKJ": {"origin": "TPE", "origin_name": "桃園", "dest": "KKJ", "name": "北九州", "region": "jp", "base_type": "fsc", "target": 7500, "market": 9200, "fsc_benchmark": 12500, "priority": True, "sniper_tier": 3, "sniper_wd": [3, 5, 0]},
    "TPE_OIT": {"origin": "TPE", "origin_name": "桃園", "dest": "OIT", "name": "大分", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "fsc_benchmark": 13000, "priority": True, "sniper_tier": 3, "sniper_wd": [2, 5]},
    "TPE_KMQ": {"origin": "TPE", "origin_name": "桃園", "dest": "KMQ", "name": "小松", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8500, "fsc_benchmark": 13000, "priority": True, "sniper_tier": 3, "sniper_wd": [3, 6]},

    # --- 桃園出發・泰國主力 (TPE) ---
    "TPE_BKK": {"origin": "TPE", "origin_name": "桃園", "dest": "BKK", "alt_dests": ["DMK"], "sniper_dest": "BKK,DMK", "name": "曼谷", "region": "sea", "base_type": "lcc", "target": 6200, "market": 8000, "fsc_benchmark": 12500, "sniper_tier": 2, "sniper_wd": [4, 5, 1]},
    "TPE_CNX": {"origin": "TPE", "origin_name": "桃園", "dest": "CNX", "name": "清邁", "region": "sea", "base_type": "lcc", "target": 6500, "market": 8500, "fsc_benchmark": 13500, "sniper_tier": 2, "sniper_wd": [4, 6, 1]},

    # --- 桃園出發・日本全線（保留 TPE_FUK）---
    "TPE_CTS": {"origin": "TPE", "origin_name": "桃園", "dest": "CTS", "name": "札幌", "region": "jp", "base_type": "lcc", "target": 8500, "market": 11000, "fsc_benchmark": 17500, "sniper_tier": 0},
    "TPE_HKD": {"origin": "TPE", "origin_name": "桃園", "dest": "HKD", "name": "函館", "region": "jp", "base_type": "lcc", "target": 7500, "market": 9500, "fsc_benchmark": 15500, "sniper_tier": 0},
    "TPE_AKJ": {"origin": "TPE", "origin_name": "桃園", "dest": "AKJ", "name": "旭川", "region": "jp", "base_type": "lcc", "target": 7500, "market": 9500, "fsc_benchmark": 15500, "sniper_tier": 0},
    "TPE_SDJ": {"origin": "TPE", "origin_name": "桃園", "dest": "SDJ", "name": "仙台", "region": "jp", "base_type": "lcc", "target": 7000, "market": 9000, "fsc_benchmark": 14000, "sniper_tier": 0},
    "TPE_HNA": {"origin": "TPE", "origin_name": "桃園", "dest": "HNA", "name": "花卷", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "fsc_benchmark": 13500, "sniper_tier": 0},
    "TPE_AXT": {"origin": "TPE", "origin_name": "桃園", "dest": "AXT", "name": "秋田", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "fsc_benchmark": 13500, "sniper_tier": 0},
    "TPE_FKS": {"origin": "TPE", "origin_name": "桃園", "dest": "FKS", "name": "福島", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "fsc_benchmark": 13500, "sniper_tier": 0},
    "TPE_KIJ": {"origin": "TPE", "origin_name": "桃園", "dest": "KIJ", "name": "新潟", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "fsc_benchmark": 13500, "sniper_tier": 0},
    "TPE_IBR": {"origin": "TPE", "origin_name": "桃園", "dest": "IBR", "name": "茨城", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "fsc_benchmark": 13500, "sniper_tier": 0},
    "TPE_NRT": {"origin": "TPE", "origin_name": "桃園", "dest": "NRT", "name": "東京成田", "region": "jp", "base_type": "lcc", "target": 7000, "market": 9000, "fsc_benchmark": 14500, "sniper_tier": 0},
    "TPE_HND": {"origin": "TPE", "origin_name": "桃園", "dest": "HND", "name": "東京羽田", "region": "jp", "base_type": "lcc", "target": 7500, "market": 9500, "fsc_benchmark": 14500, "sniper_tier": 0},
    "TPE_KIX": {"origin": "TPE", "origin_name": "桃園", "dest": "KIX", "name": "大阪關西", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8500, "fsc_benchmark": 13000, "sniper_tier": 0},
    "TPE_OKJ": {"origin": "TPE", "origin_name": "桃園", "dest": "OKJ", "name": "岡山", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "fsc_benchmark": 12500, "sniper_tier": 0},
    "TPE_YGJ": {"origin": "TPE", "origin_name": "桃園", "dest": "YGJ", "name": "米子", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "fsc_benchmark": 13000, "sniper_tier": 0},
    "TPE_KCZ": {"origin": "TPE", "origin_name": "桃園", "dest": "KCZ", "name": "高知", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8200, "fsc_benchmark": 13000, "sniper_tier": 0},
    "TPE_FUK": {"origin": "TPE", "origin_name": "桃園", "dest": "FUK", "name": "福岡", "region": "jp", "base_type": "lcc", "target": 6500, "market": 8500, "fsc_benchmark": 13000, "sniper_tier": 0},
    "TPE_HSG": {"origin": "TPE", "origin_name": "桃園", "dest": "HSG", "name": "佐賀", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "fsc_benchmark": 12500, "sniper_tier": 0},
    "TPE_KMI": {"origin": "TPE", "origin_name": "桃園", "dest": "KMI", "name": "宮崎", "region": "jp", "base_type": "lcc", "target": 6000, "market": 7500, "fsc_benchmark": 12500, "sniper_tier": 0},
    "TPE_ISG": {"origin": "TPE", "origin_name": "桃園", "dest": "ISG", "name": "石垣島", "region": "jp", "base_type": "lcc", "target": 5000, "market": 6500, "fsc_benchmark": 10000, "sniper_tier": 0},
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


def resolve_asset_url(rel_path, now_tw):
    """將專案相對路徑（如 cards/hero_NRT.png）轉成 LINE 可公開讀取的 HTTPS 圖片網址"""
    dashboard_url = (
        os.environ.get("DASHBOARD_URL", "").strip()
        or os.environ.get("CLOUDFLARE_PAGES_URL", "").strip()
        or DASHBOARD_URL_ENV
    )
    chart_base = os.environ.get("CHART_BASE_URL", "").strip() or CHART_BASE_URL_ENV
    ts = int(now_tw.timestamp())
    clean = rel_path.lstrip("/")
    if chart_base:
        return f"{chart_base.rstrip('/')}/{clean}?v={ts}"
    if dashboard_url and ".pages.dev" in dashboard_url:
        return f"{dashboard_url.rstrip('/')}/{clean}?v={ts}"
    if GITHUB_REPOSITORY and "/" in GITHUB_REPOSITORY:
        owner, repo = GITHUB_REPOSITORY.split("/", 1)
        return f"https://raw.githubusercontent.com/{owner}/{repo}/main/{clean}?v={ts}"
    if dashboard_url:
        return f"{dashboard_url.rstrip('/')}/{clean}?v={ts}"
    return ""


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
        parts.append(f"JPY {fx['JPY']:.3f}{f'({tag})' if tag else ''}")
    if "THB" in fx:
        parts.append(f"THB {fx['THB']:.2f}")
    if "VND_1K" in fx:
        parts.append(f"千盾 {fx['VND_1K']:.2f}")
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


def calc_tpe_car_total(trip_days=6, free_park=False):
    days = max(int(trip_days or 6), 1)
    park = 0 if free_park else TPE_PARKING_PER_DAY * days
    return TPE_CAR_ROUNDTRIP_FUEL_TOLL + park


def _parse_time_slot_hm(time_slot):
    """從多種格式 time_slot 解析 (去程時分, 回程時分)，無資料回傳 None。"""
    s = str(time_slot or "")
    matches = re.findall(r"(\d{1,2}):(\d{2})", s)
    out_hm = None
    ret_hm = None
    if matches:
        oh, om = int(matches[0][0]), int(matches[0][1])
        if 0 <= oh <= 23 and 0 <= om <= 59:
            out_hm = (oh, om)
    if len(matches) >= 2 and ("/" in s or "回" in s):
        rh, rm = int(matches[1][0]), int(matches[1][1])
        if 0 <= rh <= 23 and 0 <= rm <= 59:
            ret_hm = (rh, rm)
    return out_hm, ret_hm


def is_early_flight_slot(time_slot):
    """去程起飛時間 < 08:30 回傳 True。"""
    out_hm, _ = _parse_time_slot_hm(time_slot)
    if not out_hm:
        return False
    return (out_hm[0] * 60 + out_hm[1]) < (8 * 60 + 30)


def calc_flight_time_quality(time_slot):
    """依去程與回程起飛時間計算時段品質分數與標籤（早去晚回 +6、午去午回 +2、晚去早回 -6）。"""
    out_hm, ret_hm = _parse_time_slot_hm(time_slot)
    if not out_hm:
        return 0, "一般時段"
    om = out_hm[0] * 60 + out_hm[1]
    out_bucket = "early" if om <= 11 * 60 + 30 else ("mid" if om < 17 * 60 else "late")
    if not ret_hm:
        if out_bucket == "early":
            return 2, "早班去程"
        if out_bucket == "mid":
            return 2, "午去午回"
        return -2, "晚班去程"
    rm = ret_hm[0] * 60 + ret_hm[1]
    ret_bucket = "early" if rm <= 12 * 60 else ("mid" if rm < 17 * 60 else "late")
    if out_bucket == "early" and ret_bucket == "late":
        return 6, "早去晚回"
    if out_bucket == "late" and ret_bucket == "early":
        return -6, "晚去早回"
    if out_bucket == "early" and ret_bucket == "mid":
        return 2, "早去午回"
    if out_bucket == "mid" and ret_bucket == "late":
        return 2, "午去晚回"
    if out_bucket == "mid" and ret_bucket == "mid":
        return 2, "午去午回"
    if out_bucket == "early" and ret_bucket == "early":
        return 0, "早去早回"
    if out_bucket == "late" and ret_bucket == "late":
        return 0, "晚去晚回"
    return -2, "時段普通"


def load_missions(path=MISSIONS_FILE):
    if not os.path.exists(path):
        return []
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        items = data.get("missions") if isinstance(data, dict) else []
        return items if isinstance(items, list) else []
    except Exception:
        return []


def route_city_group(route):
    """Map route destination IATA to logical city group (TYO merges NRT/HND, BKK merges BKK/DMK)."""
    dest = str((route or {}).get("dest") or "").upper()
    if dest in ("NRT", "HND"):
        return "TYO"
    if dest in ("BKK", "DMK"):
        return "BKK"
    return dest


def load_wall_default_cities(path=MISSIONS_FILE):
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            cities = data.get("wall_default_cities") if isinstance(data, dict) else None
            if isinstance(cities, list) and cities:
                cleaned = [str(c).strip().upper() for c in cities if str(c).strip()]
                if cleaned:
                    return cleaned
        except Exception:
            pass
    return list(DEFAULT_WALL_CITIES)


def _is_valid_iso_date(s):
    return isinstance(s, str) and bool(re.match(r"^\d{4}-\d{2}-\d{2}$", s))


def calc_forward_window_hotel(route_key, route, dep_date, ret_date, live_hotel=None):
    """Compute nightly hotel estimate for a specific future stay window (reuses 2027 sat/holiday multiplier)."""
    if live_hotel is not None:
        try:
            lh = int(live_hotel)
            if lh > 0:
                return lh
        except Exception:
            pass
    base = BOUTIQUE_HOTEL_BASELINE.get(route_key, 3800)
    peak_info = analyze_stay_peak_nights(dep_date, ret_date, (route or {}).get("region", "jp"))
    mult = peak_info.get("avg_mult", 1.0)
    if detect_dest_peak(dep_date, ret_date, (route or {}).get("region", "jp")):
        mult = max(mult, 1.35)
    elif detect_holiday(dep_date, ret_date) and mult < 1.25:
        mult = max(mult, 1.25)
    return int(round((base * mult) / 50.0) * 50)


def load_forward_calendar(path=FORWARD_CALENDAR_FILE):
    if not os.path.exists(path):
        return {}
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def ingest_cand_into_forward_raw(forward_raw, rk, route, cand, today_str, live_hotel=None):
    """Ingest one non-stale 5-7d future flight quote into dual-track forward_raw[rk][dep_date]."""
    if forward_raw is None or not route or not isinstance(cand, dict):
        return False
    if cand.get("source") == "stale_cache":
        return False
    dep_date = str(cand.get("dep_date") or "")
    ret_date = str(cand.get("ret_date") or "")
    if not (_is_valid_iso_date(dep_date) and _is_valid_iso_date(ret_date)):
        return False
    if dep_date <= today_str:
        return False
    td = int(cand.get("trip_days") or calc_trip_days(dep_date, ret_date) or 0)
    if td < MIN_PREFERRED_DAYS or td > MAX_PREFERRED_DAYS:
        return False
    try:
        price = int(cand.get("price") or 0)
    except Exception:
        return False
    if price <= 0:
        return False

    airline = str(cand.get("airline") or "直飛航空")
    cost = cand.get("cost") if isinstance(cand.get("cost"), dict) else calc_real_cost(route, price, airline, td)
    rc = int(cost.get("real_cost") or price)
    rc5 = int(cost.get("real_cost_5p") or rc)
    is_fsc = bool(cost.get("is_fsc"))
    lv = cand.get("leave_days")
    if lv is None:
        lv = calc_leave_days(dep_date, ret_date)
    seen = str(cand.get("seen") or today_str)
    if not _is_valid_iso_date(seen):
        seen = today_str
    hp = calc_forward_window_hotel(rk, route, dep_date, ret_date, live_hotel or cand.get("hotel_price"))
    rec = {
        "d": dep_date,
        "r": ret_date,
        "td": td,
        "lv": int(lv) if lv is not None else 0,
        "p": price,
        "rc": rc,
        "rc5": rc5,
        "al": airline[:16],
        "fsc": is_fsc,
        "hp": hp,
        "seen": seen,
    }
    bucket = forward_raw.setdefault(rk, {}).setdefault(dep_date, {})
    prev_all = bucket.get("best_all")
    if prev_all is None or rc < prev_all["rc"] or (rc == prev_all["rc"] and seen >= prev_all.get("seen", "")):
        bucket["best_all"] = rec
    if is_fsc:
        prev_fsc = bucket.get("best_fsc")
        if prev_fsc is None or rc < prev_fsc["rc"] or (rc == prev_fsc["rc"] and seen >= prev_fsc.get("seen", "")):
            bucket["best_fsc"] = rec
    return True


def seed_forward_raw_from_existing(forward_raw, existing_fc, all_evaluated, ledger, now_tw):
    """Preserve prior unexpired fresh forward points and seed from ledger / evaluated snapshots (no fake data)."""
    today_str = now_tw.strftime("%Y-%m-%d")
    cutoff_seen = (now_tw.date() - timedelta(days=FORWARD_STALE_SEEN_DAYS)).strftime("%Y-%m-%d")

    # 1) Prior forward_calendar.json points (still future & seen within 7d)
    for rk, rdata in ((existing_fc or {}).get("routes") or {}).items():
        route = ROUTES.get(rk)
        if not route or not isinstance(rdata, dict):
            continue
        for pt in rdata.get("points") or []:
            if not isinstance(pt, dict):
                continue
            seen = str(pt.get("seen") or "")
            dep = str(pt.get("d") or "")
            ret = str(pt.get("r") or "")
            if not (_is_valid_iso_date(dep) and _is_valid_iso_date(ret) and dep > today_str):
                continue
            if seen and seen < cutoff_seen:
                continue
            al = str(pt.get("al") or "直飛航空")
            p_val = int(pt.get("p") or 0)
            td = int(pt.get("td") or calc_trip_days(dep, ret) or 0)
            if p_val > 0 and MIN_PREFERRED_DAYS <= td <= MAX_PREFERRED_DAYS:
                cand = {
                    "dep_date": dep, "ret_date": ret, "trip_days": td,
                    "leave_days": pt.get("lv"), "price": p_val, "airline": al,
                    "hotel_price": pt.get("hp"), "seen": seen or today_str,
                    "cost": {
                        "real_cost": int(pt.get("rc") or p_val),
                        "real_cost_5p": int(pt.get("rc5") or pt.get("rc") or p_val),
                        "is_fsc": bool(pt.get("fsc")),
                    },
                }
                ingest_cand_into_forward_raw(forward_raw, rk, route, cand, today_str, live_hotel=pt.get("hp"))
            fp_val = pt.get("fp")
            if fp_val is not None and int(fp_val) > 0 and MIN_PREFERRED_DAYS <= td <= MAX_PREFERRED_DAYS:
                fal = str(pt.get("fal") or al)
                f_cost = calc_real_cost(route, int(fp_val), fal, td)
                bucket = forward_raw.setdefault(rk, {}).setdefault(dep, {})
                prev_fsc = bucket.get("best_fsc")
                if prev_fsc is None or int(fp_val) < prev_fsc["rc"]:
                    bucket["best_fsc"] = {
                        "d": dep, "r": ret, "td": td,
                        "lv": int(pt.get("lv") if pt.get("lv") is not None else (calc_leave_days(dep, ret) or 0)),
                        "p": int(fp_val) - (f_cost["tpe_cost"] if route["origin"] == "TPE" else 0),
                        "rc": int(fp_val),
                        "rc5": int(fp_val) - f_cost["tpe_cost"] + f_cost["tpe_cost_5p"] if route["origin"] == "TPE" else int(fp_val),
                        "al": fal[:16],
                        "fsc": True,
                        "hp": int(pt.get("hp") or calc_forward_window_hotel(rk, route, dep, ret)),
                        "seen": seen or today_str,
                    }

    # 2) Valid future points from price_ledger.json series (within 7d, non-stale)
    for rk, pts in ((ledger or {}).get("series") or {}).items():
        route = ROUTES.get(rk)
        if not route or not isinstance(pts, list):
            continue
        for lp in pts:
            if not isinstance(lp, dict) or lp.get("src") == "stale_cache":
                continue
            seen = str(lp.get("d") or "")
            if seen and seen < cutoff_seen:
                continue
            dep = str(lp.get("dep") or "")
            ret = str(lp.get("ret") or "")
            if not (_is_valid_iso_date(dep) and _is_valid_iso_date(ret) and dep > today_str):
                continue
            price = int(lp.get("p") or 0)
            td = int(lp.get("td") or calc_trip_days(dep, ret) or 0)
            if price <= 0 or td < MIN_PREFERRED_DAYS or td > MAX_PREFERRED_DAYS:
                continue
            al = str(lp.get("al") or "直飛航空")
            hp_live = int(lp["h"]) if (lp.get("hs") == "live" and lp.get("h")) else None
            ingest_cand_into_forward_raw(
                forward_raw, rk, route,
                {"dep_date": dep, "ret_date": ret, "trip_days": td, "price": price, "airline": al, "seen": seen or today_str, "source": lp.get("src", "ledger")},
                today_str, live_hotel=hp_live,
            )

    # 3) Current evaluated routes (enriches live hotel prices)
    for item in all_evaluated or []:
        rk = item.get("key")
        route = item.get("route") or ROUTES.get(rk)
        p = item.get("primary") or {}
        if not route or not p or p.get("source") == "stale_cache":
            continue
        live_hp = p.get("hotel_price") if p.get("hotel_source") == "live" else None
        ingest_cand_into_forward_raw(forward_raw, rk, route, p, today_str, live_hotel=live_hp)


def compute_forward_route_stats(points, mode="all"):
    rows = []
    for pt in points or []:
        if mode == "fsc":
            if pt.get("fp") is not None:
                rows.append((pt["d"], pt["r"], pt["td"], pt["lv"], int(pt["fp"]), pt.get("fal") or pt.get("al", "")))
            elif pt.get("fsc"):
                rows.append((pt["d"], pt["r"], pt["td"], pt["lv"], int(pt["rc"]), pt.get("al", "")))
        else:
            rows.append((pt["d"], pt["r"], pt["td"], pt["lv"], int(pt["rc"]), pt.get("al", "")))
    if not rows:
        return None
    prices = [x[4] for x in rows]
    ranked = sorted(rows, key=lambda x: (x[4], x[0]))
    cheapest_dates = [
        {"d": x[0], "r": x[1], "td": x[2], "lv": x[3], "rc": x[4], "al": x[5]}
        for x in ranked[:3]
    ]
    return {
        "min": int(min(prices)),
        "common": int(round(statistics.median(prices))),
        "max": int(max(prices)),
        "best_airline": ranked[0][5],
        "count": len(rows),
        "cheapest_dates": cheapest_dates,
    }


def _calc_reasonable_cap(points, route):
    bench = calc_route_benchmarks(route)["real_market"]
    vals = sorted(int(pt["rc"]) for pt in (points or []) if pt.get("rc"))
    if not vals:
        return int(bench)
    idx = int(0.65 * (len(vals) - 1))
    p65 = vals[max(0, min(idx, len(vals) - 1))]
    return int(min(p65, bench))


def _trim_forward_routes_to_fit(payload, max_bytes):
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(raw) <= max_bytes:
        return payload
    routes_map = payload.get("routes") or {}
    while len(raw) > max_bytes:
        longest_rk = max(routes_map.keys(), key=lambda k: len(routes_map[k].get("points") or []), default=None)
        if not longest_rk:
            break
        pts = routes_map[longest_rk].get("points") or []
        if len(pts) <= 6:
            break
        keep_d = set()
        by_rc = sorted(pts, key=lambda p: (p["rc"], p["d"]))
        for p in by_rc[:3]:
            keep_d.add(p["d"])
        keep_d.add(by_rc[-1]["d"])
        fsc_pts = [p for p in pts if p.get("fp") is not None]
        if fsc_pts:
            keep_d.add(min(fsc_pts, key=lambda p: p["fp"])["d"])
        # Drop every other removable point to shrink quickly while preserving spacing & extrema
        new_pts = []
        drop_toggle = False
        for p in pts:
            if p["d"] in keep_d:
                new_pts.append(p)
            else:
                if drop_toggle:
                    new_pts.append(p)
                drop_toggle = not drop_toggle
        if len(new_pts) == len(pts):
            break
        routes_map[longest_rk]["points"] = new_pts
        routes_map[longest_rk]["stats_all"] = compute_forward_route_stats(new_pts, "all")
        routes_map[longest_rk]["stats_fsc"] = compute_forward_route_stats(new_pts, "fsc")
        raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return payload


def build_and_save_forward_calendar(
    forward_raw, now_tw, out_path=FORWARD_CALENDAR_FILE, default_cities=None, max_bytes=MAX_FORWARD_CALENDAR_BYTES
):
    """Build compact dual-track 6-month forward_calendar.json (strictly 5-7d, future-only, honest gaps)."""
    range_start = (now_tw.date() + timedelta(days=1)).strftime("%Y-%m-%d")
    range_end = (now_tw.date() + timedelta(days=180)).strftime("%Y-%m-%d")
    cutoff_seen = (now_tw.date() - timedelta(days=FORWARD_STALE_SEEN_DAYS)).strftime("%Y-%m-%d")
    cities_out = list(default_cities or load_wall_default_cities())

    routes_out = {}
    for rk, route in ROUTES.items():
        by_date = (forward_raw or {}).get(rk) or {}
        points = []
        for dep_d in sorted(by_date.keys()):
            if dep_d < range_start or dep_d > range_end:
                continue
            slot = by_date[dep_d] or {}
            b_all = slot.get("best_all") or slot.get("best_fsc")
            b_fsc = slot.get("best_fsc")
            if not b_all:
                continue
            seen = str(b_all.get("seen") or "")
            if seen and seen < cutoff_seen:
                continue
            td = int(b_all.get("td") or 0)
            if td < MIN_PREFERRED_DAYS or td > MAX_PREFERRED_DAYS:
                continue
            fp = int(b_fsc["rc"]) if (b_fsc and (not b_fsc.get("seen") or b_fsc.get("seen") >= cutoff_seen)) else None
            fal = str(b_fsc["al"]) if fp is not None else None
            pt = {
                "d": b_all["d"],
                "r": b_all["r"],
                "td": td,
                "lv": int(b_all.get("lv") or 0),
                "p": int(b_all["p"]),
                "rc": int(b_all["rc"]),
                "rc5": int(b_all["rc5"]),
                "al": str(b_all["al"]),
                "fsc": bool(b_all.get("fsc")),
                "fp": fp,
                "fal": fal,
                "hp": int(b_all.get("hp") or BOUTIQUE_HOTEL_BASELINE.get(rk, 3800)),
                "seen": seen or now_tw.strftime("%Y-%m-%d"),
            }
            points.append(pt)

        if not points:
            continue
        routes_out[rk] = {
            "origin": route["origin"],
            "origin_name": route["origin_name"],
            "dest": route["dest"],
            "city_group": route_city_group(route),
            "name": route["name"],
            "region": route["region"],
            "reasonable_cap": _calc_reasonable_cap(points, route),
            "stats_all": compute_forward_route_stats(points, "all"),
            "stats_fsc": compute_forward_route_stats(points, "fsc"),
            "points": points,
        }

    payload = {
        "schema_version": "8.4",
        "updated_at": now_tw.strftime("%Y-%m-%d %H:%M"),
        "range_start": range_start,
        "range_end": range_end,
        "holidays_tw": FORWARD_HOLIDAYS_TW_2027,
        "peaks_jp": FORWARD_PEAKS_JP_2027,
        "default_cities": cities_out,
        "routes": routes_out,
    }
    payload = _trim_forward_routes_to_fit(payload, max_bytes)
    tmp_path = f"{out_path}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp_path, out_path)
    return payload


def evaluate_missions_status(missions, all_evaluated):
    """彙整 missions.json 每個任務的最佳命中、分數與整包估價。"""
    out = []
    for m in (missions or []):
        rkeys = list(m.get("route_keys") or [])
        pax = int(m.get("pax") or 2)
        target_total = int(m.get("target_pkg_total") or 0)
        status = str(m.get("status") or "hunting")
        win = str(m.get("target_window") or "")
        w_start, w_end = "", ""
        if "~" in win:
            parts = win.split("~", 1)
            w_start, w_end = parts[0].strip(), parts[1].strip()

        cands = [x for x in (all_evaluated or []) if x["key"] in rkeys]
        win_cands = []
        if w_start and w_end:
            win_cands = [
                x for x in cands
                if x["primary"].get("dep_date", "") >= w_start
                and x["primary"].get("dep_date", "") <= w_end
            ]
        pool = win_cands if win_cands else cands
        best = max(pool, key=lambda x: x["eval"]["score"]) if pool else None

        best_info = None
        if best:
            p = best["primary"]
            ev = best["eval"]
            r = best["route"]
            nights = int(p.get("nights") or 4)
            hp = int(p.get("hotel_price") or 3800)
            if pax >= 5:
                hp_5p = max(int(round(hp * 1.15 / 50.0) * 50), 4500 if r.get("region") == "jp" else 3800)
                pkg_total = int(p["cost"]["real_cost_5p"]) * pax + hp_5p * nights
            else:
                pkg_total = int(p["cost"]["real_cost"]) * pax + hp * nights
            diff_target = (pkg_total - target_total) if target_total > 0 else None
            best_info = {
                "key": best["key"],
                "origin_name": r["origin_name"],
                "name": r["name"],
                "dep_date": p["dep_date"],
                "ret_date": p["ret_date"],
                "trip_days": p["trip_days"],
                "airline": p["airline"],
                "score": ev["score"],
                "grade": ev["grade"],
                "real_cost": p["cost"]["real_cost"],
                "real_cost_5p": p["cost"]["real_cost_5p"],
                "pkg_total": pkg_total,
                "diff_target": diff_target,
                "in_window": bool(win_cands),
                "action_signal": ev.get("action_signal", "hold"),
            }
        out.append({
            "id": m.get("id", ""),
            "title": m.get("title", ""),
            "route_keys": rkeys,
            "target_window": win,
            "pax": pax,
            "target_pkg_total": target_total,
            "status": status,
            "best": best_info,
        })
    return out


def calc_route_benchmarks(route, trip_days=6):
    base_bag = 0 if route.get("base_type") == "fsc" else LCC_BAGGAGE_COST
    base_tpe = round(calc_tpe_car_total(trip_days) / 2) if route["origin"] == "TPE" else 0
    return {
        "real_target": route["target"] + base_bag + base_tpe,
        "real_market": route["market"] + base_bag + base_tpe,
    }


def get_fsc_benchmark(route):
    """取得該航線傳統航空常態落地參考價（優先用 ROUTES.fsc_benchmark，無則對齊 real_market）。"""
    fb = route.get("fsc_benchmark")
    if fb and int(fb) > 0:
        return int(fb)
    return int(calc_route_benchmarks(route)["real_market"])


def _format_fsc_quote(cand):
    if not cand:
        return None
    _, tq_label = calc_flight_time_quality(cand.get("time_slot", ""))
    return {
        "airline": cand.get("airline", "傳統航空"),
        "price": int(cand.get("price") or 0),
        "real_cost": int(cand["cost"]["real_cost"]),
        "real_cost_5p": int(cand["cost"].get("real_cost_5p", cand["cost"]["real_cost"])),
        "dep_date": cand.get("dep_date", ""),
        "ret_date": cand.get("ret_date", ""),
        "trip_days": int(cand.get("trip_days") or 6),
        "time_slot": cand.get("time_slot", ""),
        "time_quality_label": tq_label,
        "link": cand.get("link", ""),
    }


def evaluate_fsc_spread_and_verdict(route, primary, all_cands):
    """v8.3.1 零額外 API 雙軌裁決（LCC vs FSC）：
    - 回傳 (updated_primary, fsc_info)
    - fsc_verdict: fsc_direct | lcc_inverted | fsc_better | lcc_win
    - 若主報價為廉航且 fsc_spread <= 0：
      * 有實抓 best_fsc -> 直接切換為主報價傳航 (fsc_direct, switched_from_inverted_lcc=True)
      * 無實抓 best_fsc -> 維持並標記 lcc_inverted (綜合分扣 15 分)
    - 若主報價為廉航且 0 < fsc_spread <= 2000 -> fsc_better (綜合分扣 6 分)
    - 若 fsc_spread > 2000 -> lcc_win
    """
    fsc_bench = get_fsc_benchmark(route)
    fsc_cands = [c for c in (all_cands or []) if (c.get("cost") or {}).get("is_fsc")]
    best_fsc_cand = min(fsc_cands, key=lambda c: c["cost"]["real_cost"]) if fsc_cands else None

    if best_fsc_cand:
        fsc_ref_price = int(best_fsc_cand["cost"]["real_cost"])
        fsc_ref_source = "live"
    else:
        fsc_ref_price = fsc_bench
        fsc_ref_source = "benchmark"

    updated_primary = primary
    switched = False
    is_primary_fsc = bool((primary.get("cost") or {}).get("is_fsc"))
    primary_real = int(primary["cost"]["real_cost"])

    if not is_primary_fsc:
        raw_spread = fsc_ref_price - primary_real
        if raw_spread <= 0:
            if best_fsc_cand is not None:
                updated_primary = best_fsc_cand
                switched = True
                fsc_verdict = "fsc_direct"
                fsc_spread = fsc_bench - int(best_fsc_cand["cost"]["real_cost"])
                ref_for_score = int(best_fsc_cand["cost"]["real_cost"])
            else:
                fsc_verdict = "lcc_inverted"
                fsc_spread = raw_spread  # negative or 0: LCC more expensive than FSC ref
                ref_for_score = fsc_ref_price
        elif raw_spread <= 2000:
            fsc_verdict = "fsc_better"
            fsc_spread = raw_spread
            ref_for_score = fsc_ref_price
        else:
            fsc_verdict = "lcc_win"
            fsc_spread = raw_spread
            ref_for_score = fsc_ref_price
    else:
        fsc_verdict = "fsc_direct"
        fsc_spread = fsc_bench - primary_real  # positive means FSC beats its own typical benchmark
        ref_for_score = primary_real

    tq_score, _ = calc_flight_time_quality(updated_primary.get("time_slot", ""))
    bench_disc_pct = ((fsc_bench - ref_for_score) / fsc_bench * 100.0) if fsc_bench > 0 else 0.0
    verdict_bonus = {
        "fsc_direct": 15.0,
        "lcc_inverted": 12.0,
        "fsc_better": 8.0,
        "lcc_win": -20.0,
    }.get(fsc_verdict, 0.0)
    fsc_value_score = round(
        max(0.0, min(100.0, 50.0 + bench_disc_pct * 1.4 + tq_score + verdict_bonus + (6.0 if route.get("priority") else 0.0))),
        1,
    )

    fsc_info = {
        "fsc_benchmark": fsc_bench,
        "fsc_ref_price": fsc_ref_price,
        "fsc_ref_source": fsc_ref_source,
        "fsc_spread": int(fsc_spread),
        "fsc_verdict": fsc_verdict,
        "fsc_value_score": fsc_value_score,
        "switched_from_inverted_lcc": switched,
        "best_fsc_quote": _format_fsc_quote(best_fsc_cand),
    }
    return updated_primary, fsc_info


def build_fsc_ranking(all_evaluated):
    """依 fsc_value_score 降冪產出最值得直接入手傳統航空的航線清單。"""
    eligible = []
    for x in (all_evaluated or []):
        fi = x.get("fsc_info") or {}
        verdict = fi.get("fsc_verdict", "")
        if verdict not in ("fsc_direct", "lcc_inverted", "fsc_better"):
            continue
        r, p, ev = x["route"], x["primary"], x["eval"]
        eligible.append({
            "key": x["key"],
            "origin_name": r["origin_name"],
            "name": r["name"],
            "airline": p["airline"],
            "dep_date": p["dep_date"],
            "ret_date": p["ret_date"],
            "trip_days": p["trip_days"],
            "real_cost": p["cost"]["real_cost"],
            "real_cost_5p": p["cost"].get("real_cost_5p", p["cost"]["real_cost"]),
            "fsc_ref_price": fi.get("fsc_ref_price"),
            "fsc_ref_source": fi.get("fsc_ref_source"),
            "fsc_spread": fi.get("fsc_spread"),
            "fsc_verdict": verdict,
            "fsc_value_score": fi.get("fsc_value_score", 0.0),
            "switched_from_inverted_lcc": bool(fi.get("switched_from_inverted_lcc")),
            "time_quality_label": ev.get("time_quality_label", "一般時段"),
            "best_fsc_quote": fi.get("best_fsc_quote"),
            "flight_url": p.get("link", ""),
        })
    eligible.sort(key=lambda z: (-z["fsc_value_score"], z["real_cost"]))
    return eligible


def calc_real_cost(route, price, airline_name, trip_days=6):
    fsc = is_fsc_airline(airline_name)
    bag_cost = 0 if fsc else LCC_BAGGAGE_COST
    tpe_car_total = calc_tpe_car_total(trip_days) if route["origin"] == "TPE" else 0
    tpe_cost = round(tpe_car_total / 2) if route["origin"] == "TPE" else 0
    bag_cost_5p = 0 if fsc else round(LCC_BAG_5P_TOTAL / 5)
    tpe_cost_5p = round(tpe_car_total / 5) if route["origin"] == "TPE" else 0
    real_cost = int(price) + bag_cost + tpe_cost
    real_cost_5p = int(price) + bag_cost_5p + tpe_cost_5p
    is_fsc_inversion = (
        route.get("base_type") == "lcc"
        and fsc
        and real_cost <= calc_route_benchmarks(route, trip_days)["real_target"] + 500
    )
    return {
        "is_fsc": fsc,
        "bag_cost": bag_cost,
        "bag_cost_5p": bag_cost_5p,
        "tpe_car_total": tpe_car_total,
        "tpe_cost": tpe_cost,
        "tpe_cost_5p": tpe_cost_5p,
        "real_cost": real_cost,
        "real_cost_5p": real_cost_5p,
        "is_fsc_inversion": is_fsc_inversion,
    }


def format_duration(minutes):
    try:
        m = int(minutes)
        if m <= 0:
            return ""
        h, rem = divmod(m, 60)
        if h and rem:
            return f"{h}h{rem}m"
        return f"{h}h" if h else f"{rem}m"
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


def _extract_dep_hour(time_slot):
    if not time_slot:
        return None
    m = re.search(r"(\d{1,2}):\d{2}", str(time_slot))
    return int(m.group(1)) if m else None


def detect_school_conflict(dep_str, ret_str, time_slot="", airline=""):
    """檢查航段是否撞到 2027 國中會考（5/15 全天、5/16 中午12:30結束；5/16下午起可出發！）或畢典（6/8-11）"""
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        exam1 = datetime(2027, 5, 15)
        exam2 = datetime(2027, 5, 16)
        if d1 <= exam1 <= d2:
            return "卡國中會考(5/15-16)"
        if d1 == exam2:
            dep_h = _extract_dep_hour(time_slot)
            is_tiger = "虎航" in (airline or "") or "tigerair" in (airline or "").lower()
            if dep_h is not None and dep_h < 13 and not is_tiger:
                return "5/16上午卡會考(改下午飛)"
        if d1 <= datetime(2027, 6, 11) and d2 >= datetime(2027, 6, 8):
            return "卡畢典區間(6/8-11)"
    except Exception:
        pass
    return None

CORE_CURATION_KEYS = ["TAK", "KMJ", "NGO", "NRT", "DAD", "HAN", "TPE_KKJ", "TPE_OIT", "TPE_KMQ"]


def load_clearance_bundle(now_tw):
    """載入 clearance_deals.json 完整包（deals 確定日期清倉 ＋ plan_deals 電商多日期方案 ＋ sources 健康度）"""
    empty = {"deals": [], "plan_deals": [], "sources": [], "updated_at": ""}
    if not os.path.exists(CLEARANCE_DEALS_FILE):
        return empty
    try:
        with open(CLEARANCE_DEALS_FILE, "r", encoding="utf-8") as f:
            raw = json.load(f)
        today_str = now_tw.strftime("%Y-%m-%d")
        if isinstance(raw, list):
            deals = [d for d in raw if isinstance(d, dict) and str(d.get("dep_date", "")) >= today_str]
            return {"deals": deals, "plan_deals": [], "sources": [], "updated_at": ""}
        if not isinstance(raw, dict):
            return empty
        raw_deals = raw.get("deals") or []
        deals = [d for d in raw_deals if isinstance(d, dict) and str(d.get("dep_date", "")) >= today_str]
        plan_deals = [p for p in (raw.get("plan_deals") or []) if isinstance(p, dict)]
        sources = raw.get("sources") or []
        return {
            "deals": deals,
            "plan_deals": plan_deals,
            "sources": sources,
            "updated_at": str(raw.get("updated_at") or ""),
        }
    except Exception:
        return empty


def load_clearance_deals(now_tw):
    return load_clearance_bundle(now_tw)["deals"]


def match_clearance_benchmark(deal):
    """將清倉票（含單點與 Open-Jaw 不同點進出）對應到 ROUTES 目標價與行情基準（台中視角落地價）"""
    origin = str(deal.get("origin") or "TPE").upper()
    dest = str(deal.get("dest") or "").upper()
    ret_dest = str(deal.get("ret_dest") or "").upper()

    def _find_route(d_code):
        if not d_code:
            return None, None
        # 1. 同出發地精準匹配
        for rk, r in ROUTES.items():
            if r["origin"] == origin and (r["dest"] == d_code or d_code in (r.get("alt_dests") or [])):
                return rk, r
        # 2. 跨出發地同目的匹配（例如高雄/台南/桃園對標該航點基準）
        for rk, r in ROUTES.items():
            if r["dest"] == d_code or d_code in (r.get("alt_dests") or []):
                return rk, r
        return None, None

    rk1, r1 = _find_route(dest)
    rk2, r2 = _find_route(ret_dest) if ret_dest and ret_dest != dest else (None, None)

    def _bench_for(r):
        if not r:
            return None
        b = calc_route_benchmarks(r)
        return b["real_target"], b["real_market"], BOUTIQUE_HOTEL_BASELINE.get(
            next((k for k, v in ROUTES.items() if v is r), ""), 3900
        )

    b1 = _bench_for(r1)
    b2 = _bench_for(r2)
    if b1 and b2:
        real_target = int(round((b1[0] + b2[0]) / 2.0))
        real_market = int(round((b1[1] + b2[1]) / 2.0))
        hotel_base = int(round((b1[2] + b2[2]) / 2.0 / 50.0) * 50)
    elif b1:
        real_target, real_market, hotel_base = b1
    else:
        reg = deal.get("region", "jp")
        real_target = 10500 if reg == "jp" else (8800 if reg == "sea" else 9500)
        real_market = 12500 if reg == "jp" else (10800 if reg == "sea" else 11200)
        hotel_base = int(deal.get("hotel_price") or 3800)

    real_cost = int(deal.get("real_cost") or deal.get("price") or 0)
    discount_pct = round((real_market - real_cost) / real_market * 100) if real_market > 0 else 0
    return {
        "matched_key": rk1,
        "real_target": real_target,
        "real_market": real_market,
        "hotel_base": hotel_base,
        "discount_pct": discount_pct,
        "target_diff": real_target - real_cost,
    }


def should_notify_clearance(sent_records, clr_key, real_cost, seats):
    """清倉急單專用防洗版冷卻：48h 內僅在再降 >= $500 或席次驟降至 <= 4 席時破例重推"""
    if IGNORE_COOLDOWN:
        return True, "強制重推"
    if clr_key not in sent_records:
        return True, "首次急單"
    rec = sent_records[clr_key]
    try:
        sent_at = datetime.fromisoformat(rec["sent_at"])
        hours = (datetime.now(timezone.utc) - sent_at).total_seconds() / 3600
        if hours >= COOLDOWN_HOURS:
            return True, "冷卻期滿"
        prev_real = int(rec.get("real_cost", rec.get("price", 0)) or 0)
        if prev_real > 0 and real_cost <= prev_real - PRICE_DROP_OVERRIDE:
            return True, f"再降${prev_real - real_cost:,}"
        prev_seats = rec.get("seats")
        if seats is not None and prev_seats is not None and int(seats) < int(prev_seats) and int(seats) <= 4:
            return True, f"席次驟降({prev_seats}➔{seats})"
    except Exception:
        return True, "急單通知"
    return False, "48h冷卻中"


def evaluate_clearance_alerts(clearance_deals, sent_records, now_tw):
    """篩選達標清倉急單（落地價 <= 目標價 或 低於行情 >= 15%）並檢查獨立冷卻"""
    triggered = []
    pending_updates = {}
    today_str = now_tw.strftime("%Y-%m-%d")

    for d in clearance_deals or []:
        dep_date = str(d.get("dep_date") or "")
        if not dep_date or dep_date < today_str:
            continue
        real_cost = int(d.get("real_cost") or d.get("price") or 0)
        if real_cost <= 0:
            continue
        bm = match_clearance_benchmark(d)
        hit_price = (real_cost <= bm["real_target"]) or (bm["discount_pct"] >= 15)
        if not hit_price:
            continue

        seats = d.get("seats")
        urgent_reasons = []
        if real_cost <= bm["real_target"]:
            urgent_reasons.append(f"破目標省${bm['real_target'] - real_cost:,}")
        elif bm["discount_pct"] >= 15:
            urgent_reasons.append(f"低於行情{bm['discount_pct']}%")
        if seats is not None and int(seats) <= 4:
            urgent_reasons.append(f"僅剩{seats}席")
        if d.get("today_only"):
            urgent_reasons.append("限時今日")
        if d.get("deadline"):
            urgent_reasons.append(str(d["deadline"]))
        if dep_date == "2027-05-16":
            urgent_reasons.append("5/16考後黃金檔")

        al_short = str(d.get("airline_short") or d.get("airline") or "AIR")
        dest_sig = f"{d.get('dest')}_{d.get('ret_dest')}" if d.get("ret_dest") else str(d.get("dest"))
        clr_key = f"clr_{dep_date}_{d.get('origin')}_{dest_sig}_{al_short}"

        ok, reason = should_notify_clearance(sent_records, clr_key, real_cost, seats)
        if not ok:
            print(f"  ↳ 清倉急單 48h 冷卻略過 ({clr_key})")
            continue

        triggered.append({
            "deal": d,
            "bench": bm,
            "urgent_reasons": urgent_reasons,
            "notify_reason": reason,
            "clr_key": clr_key,
        })
        pending_updates[clr_key] = {
            "price": int(d.get("price") or real_cost),
            "real_cost": real_cost,
            "seats": seats,
            "sent_at": datetime.now(timezone.utc).isoformat(),
        }

    triggered.sort(key=lambda x: (-x["bench"]["discount_pct"], x["deal"].get("real_cost", 999999)))
    return triggered, pending_updates


def restore_stale_route_from_ledger(key, route, ledger, now_tw, max_age_days=CORE_STALE_DAYS):
    """
    安全版 7 天快取沿用（v6.1）：
    - 絕不偽造「今天+28天」假日期，也絕不重複沿用 stale_cache 導致無限續命
    - 僅沿用帶有真實 dep_date / ret_date / airline 且尚未過期（dep_date > 今日）的實測快照
    """
    pts = ledger.get("series", {}).get(key) or []
    if not pts:
        return None
    cutoff = (now_tw.date() - timedelta(days=max_age_days)).strftime("%Y-%m-%d")
    today_str = now_tw.strftime("%Y-%m-%d")
    valid_recent = []
    for p in pts:
        if p.get("d", "") < cutoff or p.get("src") == "stale_cache":
            continue
        dep_s = str(p.get("dep") or "")
        ret_s = str(p.get("ret") or "")
        if not dep_s or not ret_s or dep_s <= today_str:
            continue
        td_val = int(p.get("td") or calc_trip_days(dep_s, ret_s) or 0)
        if td_val < MIN_PREFERRED_DAYS or td_val > MAX_PREFERRED_DAYS:
            continue
        valid_recent.append(p)
    if not valid_recent:
        return None
    last = valid_recent[-1]
    price = int(last.get("p") or 0)
    if price <= 0:
        return None
    dep_date = str(last["dep"])
    ret_date = str(last["ret"])
    airline = str(last.get("al") or ("星宇航空" if route.get("base_type") == "fsc" else "台灣虎航"))
    cost_info = calc_real_cost(route, price, airline)
    age_days = max((now_tw.date() - datetime.strptime(last["d"], "%Y-%m-%d").date()).days, 1)
    trip_days = int(last.get("td") or calc_trip_days(dep_date, ret_date) or 5)
    lead_days = days_until_departure(dep_date)
    ref_slot = str(last.get("ts") or lookup_ref_timetable(route["origin"], route["dest"], airline))
    return {
        "label": f"近期參考({age_days}d前)",
        "price": price,
        "dep_date": dep_date,
        "ret_date": ret_date,
        "trip_days": trip_days,
        "lead_days": lead_days,
        "airline": airline,
        "duration": "",
        "time_slot": ref_slot,
        "is_ref_time": True,
        "hotel_price": int(last["h"]) if last.get("h") else None,
        "leave_days": calc_leave_days(dep_date, ret_date),
        "is_last_minute": lead_days < MIN_DAYS_AHEAD,
        "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
        "holiday": detect_holiday(dep_date, ret_date),
        "dest_peak": detect_dest_peak(dep_date, ret_date, route["region"]),
        "link": str(last.get("url") or f"https://www.google.com/travel/flights?q=Flights%20to%20{route['dest']}%20from%20{route['origin']}%20on%20{dep_date}%20through%20{ret_date}%20nonstop"),
        "source": "stale_cache",
        "stale_age_days": age_days,
        "fetched_at": str(last.get("fa") or f"{last['d']} 09:00"),
        "cost": cost_info,
        "_sort_cost": cost_info["real_cost"],
    }


def evaluate_tiered_health(all_evaluated, ledger, now_tw, used_tp):
    """分層健康度：熱門線即時命中 vs 核心 9 城 7 天真實新鮮度（排除 stale_cache 自循環）"""
    live_keys = {x["key"] for x in all_evaluated if x["primary"].get("source") != "stale_cache"}
    core_fresh = 0
    cutoff = (now_tw.date() - timedelta(days=CORE_STALE_DAYS)).strftime("%Y-%m-%d")
    for ck in CORE_CURATION_KEYS:
        if ck in live_keys:
            core_fresh += 1
            continue
        pts = ledger.get("series", {}).get(ck) or []
        if any(p.get("d", "") >= cutoff and p.get("src") != "stale_cache" for p in pts):
            core_fresh += 1
    tp_live_cnt = sum(1 for x in all_evaluated if x["primary"].get("source") == "travelpayouts")
    if used_tp:
        abnormal = (tp_live_cnt < HOT_ROUTE_FLOOR and core_fresh < 5)
    else:
        abnormal = (len(live_keys) < 8 and core_fresh < 4)
    return {
        "tp_live_count": tp_live_cnt,
        "core_fresh_count": core_fresh,
        "core_total": len(CORE_CURATION_KEYS),
        "abnormal": abnormal,
    }

def load_travel_curation():
    if not os.path.exists(CURATION_FILE):
        return {}
    try:
        with open(CURATION_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data.get("cities", {}) if isinstance(data, dict) else {}
    except Exception:
        return {}


def get_season_key(dep_str):
    try:
        m = int(dep_str.split("-")[1])
    except Exception:
        m = datetime.now(TW_TZ).month
    if m in (3, 4, 5):
        return "spring"
    if m in (6, 7, 8):
        return "summer"
    if m in (9, 10, 11):
        return "autumn"
    return "winter"


def _nth_weekday_in_month(year, month, nth, iso_wd):
    """回傳該月份第 nth 個 iso_wd (1=週一..7=週日) 的日期物件"""
    first = datetime(year, month, 1)
    first_iso = first.isoweekday()
    offset = (iso_wd - first_iso) % 7
    day = 1 + offset + (nth - 1) * 7
    days_in_m = calendar.monthrange(year, month)[1]
    if day > days_in_m:
        return None
    return datetime(year, month, day)


def evaluate_spot_schedule(rule, dep_str, ret_str):
    """依據實際出發～回程日期比對公休日／限定開館日"""
    if not rule:
        return None
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
    except Exception:
        return "須事前預約" if rule.get("reservation") else None

    days = []
    cur = d1
    while cur <= d2 and len(days) <= 14:
        days.append(cur)
        cur += timedelta(days=1)

    rtype = rule.get("type")
    if rtype == "open_weekdays":
        allowed = set(rule.get("weekdays", []))
        hits = [f"{d.month}/{d.day}({WEEKDAYS_ZH[d.weekday()]})" for d in days if d.isoweekday() in allowed]
        if hits:
            return f"可約{'/'.join(hits[:3])}"
        return "本檔期無開館日"
    if rtype == "closed_weekdays":
        closed = set(rule.get("weekdays", []))
        hits = [f"{d.month}/{d.day}({WEEKDAYS_ZH[d.weekday()]})" for d in days if d.isoweekday() in closed]
        if hits:
            return f"避開{'/'.join(hits[:2])}休"
        return "全程開放"
    if rtype == "closed_nth_weekday":
        iso_wd = rule.get("weekday", 3)
        alt_months = set(rule.get("alt_months", []))
        hits = []
        for d in days:
            nth = rule.get("alt_nth", rule.get("nth", 1)) if d.month in alt_months else rule.get("nth", 1)
            target_dt = _nth_weekday_in_month(d.year, d.month, nth, iso_wd)
            if target_dt and target_dt.date() == d.date():
                hits.append(f"{d.month}/{d.day}({WEEKDAYS_ZH[d.weekday()]})")
        if hits:
            part = rule.get("partial", "休")
            return f"避開{hits[0]}{part}"
        return "全程開放"
    if rtype == "reservation_only":
        return "事前預約限定"
    return None


LINE_THEME_FALLBACK = {
    "storybook": {"kicker": "STORYBOOK DREAM・繪本圓夢", "header_bg": "#C46A5B", "accent": "#C46A5B", "soft_bg": "#FDF2EE", "pill_bg": "#FBE3DC", "pill_fg": "#9A4235"},
    "onsen_zen": {"kicker": "ONSEN ZEN・和風湯煙", "header_bg": "#245953", "accent": "#245953", "soft_bg": "#EDF5F3", "pill_bg": "#DFF0EC", "pill_fg": "#1B4641"},
    "heritage_craft": {"kicker": "HERITAGE CRAFT・昭和工藝", "header_bg": "#1F2D3D", "accent": "#A67647", "soft_bg": "#F4EFE6", "pill_bg": "#EAE0D0", "pill_fg": "#6B4926"},
    "tropical_resort": {"kicker": "TROPICAL RESORT・海灣度假", "header_bg": "#1E6B7B", "accent": "#D47E2A", "soft_bg": "#F9F4EA", "pill_bg": "#FDEBD2", "pill_fg": "#9A5513"},
}


def build_curation_bundle(route_key, dep_str, ret_str, curation_cities):
    """為 9 座深度策展城產出主題色票＋食／社／酒物／秘境微摘要（精簡不超 LINE 50KB）"""
    city = curation_cities.get(route_key)
    if not city:
        return {"teaser": "", "lines": [], "theme_spec": None, "theme_label": ""}

    studio = city.get("studio") or {}
    theme_id = studio.get("theme", "onsen_zen")
    theme_spec = studio.get("theme_spec") or LINE_THEME_FALLBACK.get(theme_id, LINE_THEME_FALLBACK["onsen_zen"])
    theme_label = studio.get("theme_label", "")

    lines = []
    rests = city.get("table_restaurants") or []
    if rests:
        r0 = rests[0]
        r_name = r0["name"].split("（")[0]
        lines.append(f"食｜{r_name}（{r0['cuisine']}）")

    shrines = city.get("shrines_sanctuary") or []
    if shrines:
        s0 = shrines[0]
        s_name = s0["name"].split("（")[0]
        om = s0["omamori"].split("（")[0]
        if len(om) > 16:
            om = om[:15] + "…"
        lines.append(f"社｜{s_name}・{om}")

    sakes = city.get("local_sake") or []
    goods = city.get("lifestyle_goods") or []
    sake_part = sakes[0]["name"].split("（")[0] if sakes else ""
    good_part = goods[0]["name"].split("（")[0] if goods else ""
    if sake_part and good_part:
        lines.append(f"物｜{sake_part[:10]} ＋ {good_part[:10]}")
    elif sake_part:
        lines.append(f"酒｜{sake_part}")

    l3_list = city.get("tiers", {}).get("L3", [])
    l3_part = ""
    if l3_list:
        l3 = l3_list[0]
        sched = evaluate_spot_schedule(l3.get("rule"), dep_str, ret_str)
        l3_name = l3["name"].split("（")[0].split("・")[0]
        l3_part = f"秘境「{l3_name}」{sched}" if sched else f"秘境「{l3_name}」"
        lines.append(f"秘｜{l3_part}")

    season_key = get_season_key(dep_str)
    s_info = city.get("seasons", {}).get(season_key, {})
    teaser = s_info.get("line_teaser", city.get("subtitle", ""))
    full_teaser = f"✦ 策展：{teaser}{'｜' + l3_part if l3_part else ''}"
    return {
        "teaser": full_teaser,
        "lines": lines,
        "theme_id": theme_id,
        "theme_spec": theme_spec,
        "theme_label": theme_label,
    }


def build_curation_teaser(route_key, dep_str, ret_str, curation_cities):
    return build_curation_bundle(route_key, dep_str, ret_str, curation_cities)["teaser"]



def classify_travel_window(dep_str, ret_str, time_slot="", airline=""):
    """依 2027 精準行事曆分類出遊情景：5/16下午考完直衝黃金檔、5/17-6/7考後檔、畢典避雷 6/8-11、畢後 6/12-28"""
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
    except Exception:
        return {
            "code": "couple",
            "badge": "學期間・2人說走就走",
            "short": "2人說走就走",
            "suggested_pax": 2,
            "suggested_rooms": 1,
            "conflict": None,
        }

    conflict = detect_school_conflict(dep_str, ret_str, time_slot=time_slot, airline=airline)
    mid = d1 + timedelta(days=max((d2 - d1).days // 2, 0))
    md = (mid.month, mid.day)

    if (1, 20) <= md <= (2, 16):
        return {
            "code": "winter_family",
            "badge": "寒假・親子全家/母女",
            "short": "寒假檔",
            "suggested_pax": 5,
            "suggested_rooms": 1,
            "conflict": conflict,
        }
    if d1 == datetime(2027, 5, 16) and d2 <= datetime(2027, 6, 7) and not conflict:
        return {
            "code": "grad_mother_daughter",
            "badge": "考後直衝・母女黃金檔(5/16午飛)",
            "short": "5/16考後直衝",
            "suggested_pax": 2,
            "suggested_rooms": 1,
            "conflict": None,
        }
    if d1.year == 2027 and d1 >= datetime(2027, 5, 17) and d2 <= datetime(2027, 6, 7):
        return {
            "code": "grad_mother_daughter",
            "badge": "考後畢典前・母女黃金檔",
            "short": "考後母女檔",
            "suggested_pax": 2,
            "suggested_rooms": 1,
            "conflict": None,
        }
    if d1.year == 2027 and d1 >= datetime(2027, 6, 12) and d2 <= datetime(2027, 6, 28):
        return {
            "code": "grad_mother_daughter",
            "badge": "畢典後暑假前・母女輕旅",
            "short": "畢後母女檔",
            "suggested_pax": 2,
            "suggested_rooms": 1,
            "conflict": None,
        }
    if (5, 17) <= md <= (6, 28):
        badge = f"畢業季・注意{conflict}" if conflict else "考後畢業季・母女輕旅"
        short = "畢典撞期風險" if (conflict and "畢典" in conflict) else ("會考撞期風險" if conflict else "母女畢業檔")
        return {
            "code": "grad_mother_daughter",
            "badge": badge,
            "short": short,
            "suggested_pax": 2,
            "suggested_rooms": 1,
            "conflict": conflict,
        }
    if (6, 29) <= md <= (8, 30):
        return {
            "code": "summer_family",
            "badge": "暑假・全家2-5人/母女",
            "short": "暑假檔",
            "suggested_pax": 5,
            "suggested_rooms": 2,
            "conflict": conflict,
        }
    return {
        "code": "couple",
        "badge": "學期間・2人說走就走",
        "short": "2人說走就走",
        "suggested_pax": 2,
        "suggested_rooms": 1,
        "conflict": conflict,
    }


JP_HOLIDAYS_2027 = {
    "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-11",
    "2027-02-11", "2027-02-23", "2027-03-21", "2027-03-22",
    "2027-04-29", "2027-04-30", "2027-05-01", "2027-05-02", "2027-05-03", "2027-05-04", "2027-05-05",
    "2027-07-19", "2027-08-11", "2027-08-12", "2027-08-13", "2027-08-14", "2027-08-15", "2027-08-16",
    "2027-09-20", "2027-09-23", "2027-10-11", "2027-11-03", "2027-11-23",
    "2027-12-29", "2027-12-30", "2027-12-31",
}
JP_SUPER_PEAK_2027 = {
    "2027-01-01", "2027-01-02", "2027-01-03",
    "2027-05-01", "2027-05-02", "2027-05-03", "2027-05-04", "2027-05-05",
    "2027-08-13", "2027-08-14", "2027-08-15",
    "2027-12-30", "2027-12-31",
}


def analyze_stay_peak_nights(dep_str, ret_str, region="jp"):
    """計算住宿期間的週六夜與 2027 日本國定假日/連假夜數與加權平均房價倍率。"""
    has_peak = False
    peak_count = 0
    multipliers = []
    try:
        d1 = datetime.strptime(dep_str, "%Y-%m-%d")
        d2 = datetime.strptime(ret_str, "%Y-%m-%d")
        nights = max((d2 - d1).days, 1)
        for i in range(nights):
            nd = d1 + timedelta(days=i)
            ds = nd.strftime("%Y-%m-%d")
            is_sat = (nd.weekday() == 5)
            is_jp_super = (region == "jp" and ds in JP_SUPER_PEAK_2027)
            is_jp_hol = (region == "jp" and ds in JP_HOLIDAYS_2027)
            if is_jp_super:
                multipliers.append(1.60)
                peak_count += 1
                has_peak = True
            elif is_jp_hol:
                multipliers.append(1.45)
                peak_count += 1
                has_peak = True
            elif is_sat:
                multipliers.append(1.35)
                peak_count += 1
                has_peak = True
            else:
                multipliers.append(1.0)
    except Exception:
        return {"has_peak_night": False, "peak_nights_count": 0, "avg_mult": 1.0}
    avg_mult = sum(multipliers) / len(multipliers) if multipliers else 1.0
    return {"has_peak_night": has_peak, "peak_nights_count": peak_count, "avg_mult": avg_mult}


def resolve_boutique_hotel(route_key, route, primary, all_cands, ledger):
    """
    零 API 額度三層精品房價補全引擎（對齊 NT$ 3,000–5,000 質感旅宿基準＋2027 台日週六/連假房價倍率）：
    1. 第一層（實測）：primary 或同航線其他 explore 候選抓到的 hotel_price
    2. 第二層（歷史均）：price_ledger.json 近 30 日實測房價中位數
    3. 第三層（質感估）：35 城精品基準 × 週六夜(1.35x)／日本連假(1.45–1.60x)動態係數
    """
    peak_info = analyze_stay_peak_nights(
        primary.get("dep_date", ""),
        primary.get("ret_date", ""),
        route.get("region", "jp"),
    )

    # Layer 1: Live Explore price (including inheritance when Sniper wins)
    live_price = primary.get("hotel_price")
    if not live_price:
        for c in all_cands:
            if c.get("hotel_price"):
                live_price = c["hotel_price"]
                break

    if live_price and int(live_price) > 0:
        hp = int(live_price)
        return {
            "hotel_price": hp,
            "hotel_source": "live",
            "hotel_source_label": "實測",
            "is_expensive_hotel": hp > HOTEL_BUDGET_MAX,
            "in_sweet_spot": HOTEL_BUDGET_MIN <= hp <= HOTEL_BUDGET_MAX,
            "has_peak_night": peak_info["has_peak_night"],
            "peak_nights_count": peak_info["peak_nights_count"],
        }

    # Layer 2: Ledger recent 30-day real hotel price history
    hist_vals = [
        int(p["h"])
        for p in (ledger.get("series", {}).get(route_key) or [])[-30:]
        if p.get("h") and p.get("hs", "live") == "live" and int(p["h"]) > 0
    ]
    if hist_vals:
        hp = int(round(statistics.median(hist_vals), -1))
        return {
            "hotel_price": hp,
            "hotel_source": "history",
            "hotel_source_label": "歷史均",
            "is_expensive_hotel": hp > HOTEL_BUDGET_MAX,
            "in_sweet_spot": HOTEL_BUDGET_MIN <= hp <= HOTEL_BUDGET_MAX,
            "has_peak_night": peak_info["has_peak_night"],
            "peak_nights_count": peak_info["peak_nights_count"],
        }

    # Layer 3: Calibrated 35-city boutique baseline × 2027 JP holiday/Saturday night multiplier
    base = BOUTIQUE_HOTEL_BASELINE.get(route_key, 3800)
    mult = peak_info["avg_mult"]
    if primary.get("dest_peak"):
        mult = max(mult, 1.35)
    elif primary.get("holiday") and mult < 1.25:
        mult = max(mult, 1.25)

    hp = int(round((base * mult) / 50.0) * 50)
    return {
        "hotel_price": hp,
        "hotel_source": "model",
        "hotel_source_label": "質感估",
        "is_expensive_hotel": hp > HOTEL_BUDGET_MAX,
        "in_sweet_spot": HOTEL_BUDGET_MIN <= hp <= HOTEL_BUDGET_MAX,
        "has_peak_night": peak_info["has_peak_night"],
        "peak_nights_count": peak_info["peak_nights_count"],
    }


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
        return f"{d1.strftime('%m/%d')}({WEEKDAYS_ZH[d1.weekday()]})~{d2.strftime('%m/%d')}({WEEKDAYS_ZH[d2.weekday()]})・{days}天{nights}夜"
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
        q = quote(f"{clean} 精品飯店 大浴場 {dep_str} to {ret_str}")
    else:
        q = quote(f"{clean} 精品飯店 大浴場")
    return f"https://www.google.com/travel/hotels?q={q}"


def build_family_hotel_url(city_name, dep_str, ret_str):
    """全家 4–5 人 1 戶民宿／公寓式旅宿專屬檢索連結"""
    clean = city_name.replace("成田", "").replace("羽田", "").replace("仁川", "").replace("關西", "")
    if dep_str and ret_str and "彈性" not in dep_str:
        q = quote(f"{clean} 家庭民宿 公寓式飯店 5人 {dep_str} to {ret_str}")
    else:
        q = quote(f"{clean} 家庭民宿 公寓式飯店 5人")
    return f"https://www.google.com/travel/hotels?q={q}"


def evaluate_climate_comfort(region, dest_code, dep_str):
    """零額度氣候體感舒適度燈號（黃金季 / 盛夏避暑型 / 雨季提醒 / 微涼好行）"""
    try:
        m = int(dep_str.split("-")[1])
    except Exception:
        m = datetime.now(TW_TZ).month

    if dest_code == "DAD":
        if m in (2, 3, 4, 5):
            return {"code": "golden", "short": "黃金季", "label": "乾爽黃金季", "tip": "中越晴朗少雨、海色最藍，沙灘與古鎮皆宜。"}
        if m in (6, 7, 8):
            return {"code": "indoor", "short": "避暑型", "label": "藍海避暑型", "tip": "晴朗少雨但正午日照強，建議清晨玩海、中午巴拿山或室內 SPA。"}
        return {"code": "rainy", "short": "雨季提醒", "label": "中越雨季提醒", "tip": "9–12 月中越易降雨（10–11 月豪雨高峰），建議排好室內咖啡與飯店設施備案。"}

    if dest_code == "HAN":
        if m in (10, 11, 12, 1, 2, 3, 4):
            return {"code": "golden", "short": "黃金季", "label": "涼爽黃金季", "tip": "北越乾爽微涼，極適合還劍湖慢步與寧平、下龍灣遊船。"}
        if m in (5, 6, 7, 8):
            return {"code": "indoor", "short": "避暑型", "label": "盛夏避暑型", "tip": "北越夏季炎熱偶有陣雨，白天鎖定巴特莊陶瓷館、美術館與西湖咖啡館。"}
        return {"code": "cool", "short": "換季微雨", "label": "換季舒爽", "tip": "夏末轉秋漸涼，備妥輕便摺疊傘即可輕鬆出遊。"}

    if dest_code == "PQC":
        if m in (11, 12, 1, 2, 3, 4):
            return {"code": "golden", "short": "黃金季", "label": "乾季黃金期", "tip": "富國島全年最晴朗無風浪時段，極適合海島度假。"}
        if m in (6, 7, 8, 9, 10):
            return {"code": "rainy", "short": "雨季提醒", "label": "季風雨季提醒", "tip": "西南季風易有短時強陣雨，建議挑選設施豐富的度假村。"}
        return {"code": "indoor", "short": "換季暖熱", "label": "暖熱換季", "tip": "氣溫偏高偶有陣雨，正午適合泳池與飯店 SPA。"}

    if region == "sea":
        if m in (11, 12, 1, 2):
            return {"code": "golden", "short": "黃金季", "label": "乾爽涼季", "tip": "泰國全年最舒爽少雨時節，白日戶外與夜市都輕鬆。"}
        if m in (3, 4, 5):
            return {"code": "indoor", "short": "避暑型", "label": "熱季避暑型", "tip": "日間高溫，優先安排冷氣設計商場、精品咖啡與傍晚活動。"}
        return {"code": "rainy", "short": "午後雷雨", "label": "雨季午後陣雨", "tip": "多為午後短時雷陣雨，彈性安排室內按摩與咖啡館即可。"}

    if dest_code in ("CTS", "HKD", "AKJ"):
        if m in (6, 7, 8, 9):
            return {"code": "golden", "short": "避暑黃金", "label": "盛夏避暑黃金", "tip": "北海道夏季乾爽不悶熱，是日本最理想的暑假避暑勝地。"}
        if m in (12, 1, 2):
            return {"code": "cool", "short": "雪國湯旅", "label": "粉雪溫泉季", "tip": "白雪配露天風呂極具氛圍，注意防滑鞋與防風外套。"}
        return {"code": "golden", "short": "舒爽好行", "label": "春秋舒爽季", "tip": "氣溫涼爽遊客較少，適合自駕慢遊。"}

    if dest_code in ("OKA", "ISG"):
        if m in (3, 4, 5, 10, 11):
            return {"code": "golden", "short": "黃金季", "label": "海島黃金季", "tip": "海風宜人不酷熱，避開颱風高峰期最輕鬆。"}
        if m == 6:
            return {"code": "rainy", "short": "梅雨留意", "label": "沖繩梅雨季", "tip": "6 月中上旬較易降雨，預留水族館與咖啡館備案。"}
        if m in (7, 8, 9):
            return {"code": "indoor", "short": "海泳防曬", "label": "盛夏海泳型", "tip": "海水最藍但須防曬並留意夏季颱風動態。"}
        return {"code": "cool", "short": "暖冬慢旅", "label": "暖冬舒適", "tip": "冬季約 18–21°C 少雨舒服，適合純放鬆逛街吃美食。"}

    if m in (3, 4, 5, 10, 11):
        return {"code": "golden", "short": "黃金季", "label": "春秋黃金季", "tip": "氣溫乾爽舒適，庭園散策、溫泉與戶外體驗皆在巔峰。"}
    if m == 6:
        return {"code": "rainy", "short": "梅雨微雨", "label": "初夏梅雨季", "tip": "6 月偶有細雨但氣溫溫和且繡球花盛開，排幾個室內美術館超詩意。"}
    if m in (7, 8, 9):
        return {"code": "indoor", "short": "避暑型", "label": "盛夏室內避暑", "tip": "正午偏熱，建議清晨逛戶外名園、中午轉進冷氣美術館與設計湯屋。"}
    return {"code": "cool", "short": "冬日暖湯", "label": "晴冷溫泉季", "tip": "晴冷少雨、能見度極佳，泡露天溫泉與品嚐冬季海鮮最對味。"}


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
SERPAPI_KEY_STATE = {"keys": [], "active": "", "quotas": {}}


def get_serpapi_key_pool():
    """支援單組 SERPAPI_API_KEY 或逗號分隔多組 SERPAPI_API_KEYS 自動輪替池"""
    raw_items = []
    for src in (SERPAPI_API_KEYS_RAW, SERPAPI_API_KEY):
        if src:
            for part in re.split(r"[,;\s]+", src):
                k = part.strip()
                if k and k not in raw_items:
                    raw_items.append(k)
    return raw_items


def select_active_serpapi_key():
    pool = get_serpapi_key_pool()
    if not pool:
        return ""
    if SERPAPI_KEY_STATE["quotas"]:
        best_k = max(pool, key=lambda k: SERPAPI_KEY_STATE["quotas"].get(k, -1))
        if SERPAPI_KEY_STATE["quotas"].get(best_k, 0) > 0:
            SERPAPI_KEY_STATE["active"] = best_k
            return best_k
    SERPAPI_KEY_STATE["active"] = pool[0]
    return pool[0]


def get_serpapi_remaining_quota():
    pool = get_serpapi_key_pool()
    if not pool:
        return None
    total = 0
    found_any = False
    quotas = {}
    for k in pool:
        try:
            resp = requests.get("https://serpapi.com/account.json", params={"api_key": k}, timeout=12)
            resp.raise_for_status()
            val = resp.json().get("plan_searches_left")
            if val is not None:
                q = int(val)
                quotas[k] = q
                total += q
                found_any = True
        except Exception:
            continue
    if found_any:
        SERPAPI_KEY_STATE["keys"] = pool
        SERPAPI_KEY_STATE["quotas"] = quotas
        select_active_serpapi_key()
        return total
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


def calc_next_renewal(now_tw, renewal_day=SERPAPI_RENEWAL_DAY):
    """精準計算距離下次 SerpApi 免費額度重置日（例如每月 6 號）的剩餘天數"""
    today = now_tw.date()
    if today.day < renewal_day:
        next_dt = today.replace(day=renewal_day)
    else:
        if today.month == 12:
            next_dt = today.replace(year=today.year + 1, month=1, day=renewal_day)
        else:
            next_dt = today.replace(month=today.month + 1, day=renewal_day)
    days_left = max((next_dt - today).days, 1)
    return next_dt.strftime("%Y-%m-%d"), days_left


def evaluate_circuit_breaker(quota_left, now_tw, renewal_day=SERPAPI_RENEWAL_DAY):
    """v8.3 動態額度配速（Smart Quota Pacing）：
    - 保留水位 SERPAPI_SAFETY_RESERVE = 8
    - daily_budget = max(0, (quota_left - 8) // days_to_reset)
    - daily_budget >= 2：放行 RMQ 廣掃(1) + TPE 廣掃(1) + min(4, daily_budget - 2) 狙擊
    - daily_budget == 0：進入極省電保底（0 SerpApi，只跑 Travelpayouts + stale_cache）
    """
    next_renewal, days_left = calc_next_renewal(now_tw, renewal_day)
    days_to_reset = max(1, int(days_left))

    if quota_left is None:
        return {
            "level": 0, "label": "動態配速", "daily_budget": 4, "sniper_cap": 2,
            "windows": 2, "run_rmq_global": True, "run_tpe_global": True,
            "safety_reserve": SERPAPI_SAFETY_RESERVE,
            "projected_end": "N/A", "next_renewal": next_renewal, "days_left": days_to_reset,
        }

    q_left = int(quota_left)
    daily_budget = max(0, (q_left - SERPAPI_SAFETY_RESERVE) // days_to_reset)

    if daily_budget == 0:
        level, label, sniper_cap, windows = 3, "極省電保底", 0, 1
        run_rmq_global, run_tpe_global, est_burn = False, False, 0.0
    elif daily_budget == 1:
        level, label, sniper_cap, windows = 2, "單點省電", 0, 1
        run_rmq_global, run_tpe_global, est_burn = True, False, 1.0
    else:
        sniper_cap = min(MAX_SNIPER_CALLS_PER_RUN, daily_budget - 2)
        run_rmq_global, run_tpe_global, windows = True, True, 2
        level = 0 if daily_budget >= 4 else 1
        label = "動態配速" if level == 0 else "精準配速"
        est_burn = float(2 + sniper_cap)

    projected_end = max(0, round(q_left - days_to_reset * est_burn))
    return {
        "level": level, "label": label, "daily_budget": daily_budget,
        "sniper_cap": sniper_cap, "windows": windows,
        "run_rmq_global": run_rmq_global, "run_tpe_global": run_tpe_global,
        "safety_reserve": SERPAPI_SAFETY_RESERVE,
        "projected_end": projected_end, "next_renewal": next_renewal, "days_left": days_to_reset,
    }


# ==========================================
# 5. 量化時序資料庫（原子寫入 + 連跌追蹤 + 進場視窗統計）
# ==========================================
def load_ledger():
    default = {"schema_version": 4, "sent": {}, "stats": {}, "series": {}}
    src_file = LEDGER_FILE if os.path.exists(LEDGER_FILE) else (LEGACY_HISTORY_FILE if os.path.exists(LEGACY_HISTORY_FILE) else None)
    if not src_file:
        return default
    try:
        with open(src_file, "r", encoding="utf-8") as f:
            data = json.load(f)
        if "sent" not in data and "stats" not in data:
            return {"schema_version": 4, "sent": data, "stats": {}, "series": {}}
        data.setdefault("schema_version", 4)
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


def prune_ledger(ledger, now_tw):
    """移除已停用航線鍵（如 TPE_AOJ/TPE_MYJ/TPE_UKB）與已過期的 dep_date，防止過期快取再度回流。"""
    today_str = now_tw.strftime("%Y-%m-%d")
    cutoff = (now_tw - timedelta(days=HISTORY_RETENTION_DAYS)).strftime("%Y-%m-%d")

    raw_stats = ledger.get("stats", {}) or {}
    cleaned_stats = {}
    for rk, st in raw_stats.items():
        if rk not in ROUTES or not isinstance(st, dict):
            continue
        st_copy = dict(st)
        dep_s = st_copy.get("dep_date")
        if dep_s and str(dep_s) <= today_str:
            st_copy.pop("dep_date", None)
            st_copy.pop("ret_date", None)
        cleaned_stats[rk] = st_copy

    cleaned_series = {}
    for rk, pts in (ledger.get("series", {}) or {}).items():
        if rk not in ROUTES or not isinstance(pts, list):
            continue
        kept = []
        for p in pts:
            if not isinstance(p, dict) or p.get("d", "") < cutoff:
                continue
            p_copy = dict(p)
            dep_s = p_copy.get("dep")
            if dep_s and str(dep_s) <= today_str:
                p_copy.pop("dep", None)
                p_copy.pop("ret", None)
            kept.append(p_copy)
        if kept:
            cleaned_series[rk] = kept[-HISTORY_RETENTION_DAYS:]

    ledger["stats"] = cleaned_stats
    ledger["series"] = cleaned_series
    return ledger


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

    prune_ledger(ledger, now_tw)

    payload = {
        "schema_version": 4,
        "last_run": now_tw.strftime("%Y-%m-%d %H:%M"),
        "sent": cleaned_sent,
        "stats": ledger.get("stats", {}),
        "series": ledger.get("series", {}),
    }
    atomic_write_json(LEDGER_FILE, payload)


def update_series_and_quant(
    ledger, route_key, today_str, price, real_cost, source, lead_days,
    hotel_price, hotel_source, meta_snap=None
):
    pts = ledger["series"].setdefault(route_key, [])
    past_pts = [p for p in pts if p.get("d") != today_str and p.get("src") != "stale_cache" and isinstance(p.get("r"), (int, float))]

    # v8.3 Outlier Guard：僅排除統計計算中偏離中位數逾 1.8x 的異常跳價（保留原始點位不刪除）
    outlier_filtered_count = 0
    clean_past = past_pts
    if len(past_pts) >= 4:
        med_r = statistics.median([p["r"] for p in past_pts])
        if med_r > 0:
            filtered = [p for p in past_pts if p["r"] <= med_r * 1.8]
            outlier_filtered_count = len(past_pts) - len(filtered)
            if filtered:
                clean_past = filtered

    pr_pct = None
    momentum_pct = None
    consecutive_drops = 0
    delta_prev = None
    clean_min_real = min([p["r"] for p in clean_past]) if clean_past else None
    sample_days = len(clean_past)

    if sample_days >= 4:
        past_reals = [p["r"] for p in clean_past]
        cheaper_count = sum(1 for r in past_reals if r < real_cost)
        pr_pct = round(cheaper_count / len(past_reals) * 100)

    if clean_past:
        prev_pt = clean_past[-1]
        delta_prev = int(round(real_cost - prev_pt["r"]))
        recent_7 = [p["r"] for p in clean_past[-7:]]
        ref_7 = statistics.median(recent_7)
        if ref_7 > 0:
            momentum_pct = round((real_cost - ref_7) / ref_7 * 100, 1)

        seq = [p["r"] for p in clean_past[-10:]] + [real_cost]
        for idx in range(len(seq) - 1, 0, -1):
            if seq[idx] < seq[idx - 1]:
                consecutive_drops += 1
            else:
                break

    # stale_cache 僅作顯示沿用，絕不回寫 ledger 避免無限續命與汙染 60 天走勢
    if source != "stale_cache":
        entry = {"d": today_str, "p": price, "r": real_cost, "src": source}
        if lead_days < 365:
            entry["ld"] = lead_days
        if hotel_price:
            entry["h"] = hotel_price
            entry["hs"] = hotel_source
        if isinstance(meta_snap, dict):
            snap_dep = str(meta_snap.get("dep_date") or "")
            dep_valid = bool(snap_dep and "彈性" not in snap_dep and snap_dep > today_str)
            for k_src, k_dst in (
                ("dep_date", "dep"),
                ("ret_date", "ret"),
                ("airline", "al"),
                ("time_slot", "ts"),
                ("trip_days", "td"),
                ("link", "url"),
                ("fetched_at", "fa"),
            ):
                if k_src in ("dep_date", "ret_date") and not dep_valid:
                    continue
                val = meta_snap.get(k_src)
                if val and "彈性" not in str(val):
                    entry[k_dst] = val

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
        "delta_prev": delta_prev,
        "clean_min_real": clean_min_real,
        "outlier_filtered_count": outlier_filtered_count,
    }

def compute_arbitrage_summary(all_evaluated):
    """計算台中直飛 vs 桃園北上同航點真實落地價差"""
    ev_map = {x["key"]: x for x in all_evaluated}
    pairs = []
    for rmq_k, tpe_k, city_name in ARBITRAGE_PAIRS:
        rmq_it = ev_map.get(rmq_k)
        tpe_it = ev_map.get(tpe_k)
        if not rmq_it or not tpe_it:
            continue
        rmq_real = rmq_it["primary"]["cost"]["real_cost"]
        tpe_real = tpe_it["primary"]["cost"]["real_cost"]
        diff = rmq_real - tpe_real  # > 0 代表北上桃園更便宜
        if diff >= 1500:
            verdict = f"北上省 ${diff:,}/人"
            winner = "TPE"
        elif diff > 0:
            verdict = f"價差僅 ${diff:,}・留台中更省心"
            winner = "RMQ"
        else:
            verdict = f"台中直飛反省 ${abs(diff):,}/人"
            winner = "RMQ"
        pairs.append({
            "city": city_name,
            "rmq_key": rmq_k,
            "tpe_key": tpe_k,
            "rmq_real": rmq_real,
            "tpe_real": tpe_real,
            "rmq_ticket": rmq_it["primary"]["price"],
            "tpe_ticket": tpe_it["primary"]["price"],
            "diff": diff,
            "winner": winner,
            "verdict": verdict,
        })
    return pairs


def compute_open_jaw_pairs(all_evaluated):
    """依據既有單點報價估算經典不同點進出（Open-Jaw）組合，零額外 API 消耗"""
    ev_map = {x["key"]: x for x in all_evaluated}
    combos = []
    for k_in, k_out, tag, title, desc in OPEN_JAW_PAIRS:
        it_in = ev_map.get(k_in)
        it_out = ev_map.get(k_out)
        if not it_in or not it_out:
            continue
        est_flight_1p = int(round((it_in["primary"]["cost"]["real_cost"] + it_out["primary"]["cost"]["real_cost"]) / 2.0, -1))
        avg_hotel = int(round((it_in["primary"]["hotel_price"] + it_out["primary"]["hotel_price"]) / 2.0 / 50.0) * 50)
        combos.append({
            "tag": tag,
            "title": title,
            "desc": desc,
            "in_key": k_in,
            "out_key": k_out,
            "in_name": f"{it_in['route']['origin_name']}➔{it_in['route']['name']}",
            "out_name": f"{it_out['route']['origin_name']}➔{it_out['route']['name']}",
            "est_real_1p": est_flight_1p,
            "avg_hotel": avg_hotel,
            "dep_sample": it_in["primary"]["dep_date"],
            "ret_sample": it_in["primary"]["ret_date"],
        })
    return combos


def compute_weekly_market_summary(all_evaluated, ledger):
    """計算週六大盤量化總結：區域均價、跳水 Top 3、請假 CP 王、機+酒地板王"""
    region_moms = {"jp": [], "sea": [], "kr": []}
    for item in all_evaluated:
        mp = item["quant"].get("momentum_pct")
        if mp is not None:
            region_moms.setdefault(item["route"]["region"], []).append(mp)

    region_avg = {reg: round(statistics.mean(vals), 1) for reg, vals in region_moms.items() if vals}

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

    # 請假 CP 王（旅遊天數 / 請假天數最高，且非超長天數）
    leave_king = None
    leave_cands = [
        x for x in all_evaluated
        if x["primary"].get("leave_days") is not None
        and x["primary"].get("trip_days", 0) >= 4
        and not x["primary"].get("is_long_trip")
    ]
    if leave_cands:
        lk = max(
            leave_cands,
            key=lambda x: (x["primary"]["trip_days"] / max(x["primary"]["leave_days"], 0.5), x["eval"]["score"]),
        )
        leave_king = {
            "key": lk["key"],
            "label": f"{lk['route']['origin_name']}➔{lk['route']['name']}",
            "leave_days": lk["primary"]["leave_days"],
            "trip_days": lk["primary"]["trip_days"],
            "real_cost": lk["primary"]["cost"]["real_cost"],
            "date": format_short_date(lk["primary"]["dep_date"], lk["primary"]["ret_date"]),
        }

    # 雙人機+酒地板王（含精品住宿全包最低）
    pkg_king = None
    if all_evaluated:
        pk = min(all_evaluated, key=lambda x: x["primary"]["pkg_2p_total"])
        pkg_king = {
            "key": pk["key"],
            "label": f"{pk['route']['origin_name']}➔{pk['route']['name']}",
            "pkg_2p_total": pk["primary"]["pkg_2p_total"],
            "hotel_price": pk["primary"]["hotel_price"],
            "nights": pk["primary"]["nights"],
            "date": format_short_date(pk["primary"]["dep_date"], pk["primary"]["ret_date"]),
        }

    # 歷史最佳進場視窗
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
        best_window_text = f"【{best_k}】最易撿便宜（低於行情 {valid_b[best_k]:+.1f}%）"

    return {
        "region_avg": region_avg,
        "top_drops": top_drops,
        "leave_king": leave_king,
        "pkg_king": pkg_king,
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
    req_params = dict(params)
    active_key = select_active_serpapi_key() or req_params.get("api_key", "")
    req_params["api_key"] = active_key
    for attempt in range(3):
        try:
            metrics["api_calls"] += 1
            resp = requests.get(url, params=req_params, timeout=60)
            if resp.status_code == 429 and active_key in SERPAPI_KEY_STATE["quotas"]:
                SERPAPI_KEY_STATE["quotas"][active_key] = 0
                next_k = select_active_serpapi_key()
                if next_k and next_k != active_key:
                    active_key = next_k
                    req_params["api_key"] = active_key
                    continue
            resp.raise_for_status()
            if active_key in SERPAPI_KEY_STATE["quotas"]:
                SERPAPI_KEY_STATE["quotas"][active_key] = max(0, SERPAPI_KEY_STATE["quotas"][active_key] - 1)
            return resp.json()
        except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as e:
            if attempt == 2:
                raise
            metrics["retries"] += 1
            print(f"  ↳ 查詢逾時，等待 5 秒後第 {attempt + 2} 次重試：{e}")
            time.sleep(5)
    return {}


# ==========================================
# 6B. 零 SerpApi 消耗替代資料引擎（Travelpayouts 免費雙軌廣掃：LCC vs FSC）
# ==========================================
IATA_AIRLINE_ZH = {
    "JX": "星宇航空", "IT": "台灣虎航", "BR": "長榮航空", "CI": "中華航空",
    "7G": "星悅航空", "VJ": "越捷航空", "VN": "越南航空", "KE": "大韓航空",
    "TW": "德威航空", "MM": "樂桃航空", "TR": "酷航", "FD": "泰亞航",
    "AK": "亞洲航空", "D7": "亞航 X", "Z2": "菲亞航", "LJ": "真航空",
    "7C": "濟州航空", "BX": "釜山航空", "SL": "泰獅航", "VZ": "泰越捷航空",
    "JL": "日本航空", "NH": "全日空", "CX": "國泰航空", "TG": "泰國航空",
    "OZ": "韓亞航空", "GK": "捷星日本",
}


def fetch_travelpayouts_wide(now_tw, window_count, metrics, stats=None, forward_raw=None):
    """
    旗艦 v8.4 併發＋核心線保護＋雙軌留存（LCC vs FSC）＋6個月未來票價日曆廣掃：
    - 免費 Travelpayouts 擴充掃描 6 個月 (limit=100)，零額外 SerpApi 消耗
    - 嚴格鎖定 5–7 天行程區間（MIN_PREFERRED_DAYS <= trip_days <= MAX_PREFERRED_DAYS）
    - 戰術 results 維持鎖定 tactical_windows；全部未來有效日期併入 forward_raw
    """
    tactical_windows = get_rolling_windows(now_tw, max(window_count, 2))
    tactical_keys = {w["key"] for w in tactical_windows}
    scan_count = max(window_count, FORWARD_SCAN_MONTHS) if forward_raw is not None else max(window_count, 2)
    scan_windows = get_rolling_windows(now_tw, scan_count)
    dur_label = "標準5-7天"
    results = {rk: {} for rk in ROUTES}
    active_keys = set(ROUTES.keys())
    headers = {"X-Access-Token": TRAVELPAYOUTS_TOKEN}
    today_str = now_tw.strftime("%Y-%m-%d")
    stats_map = stats if isinstance(stats, dict) else {}

    def _should_skip_tp(rk):
        if rk in CORE_COVERAGE_KEYS:
            return False
        st = stats_map.get(rk) or {}
        streak = int(st.get("tp_miss_streak", 0) or 0)
        if streak < 3:
            return False
        last_probe = st.get("tp_last_probe")
        if not last_probe:
            return False
        try:
            d_last = datetime.strptime(last_probe, "%Y-%m-%d").date()
            return (now_tw.date() - d_last).days < TP_MISS_SKIP_DAYS
        except Exception:
            return False

    def _build_cand(route, w_cfg, it):
        price = it.get("price")
        dep_raw = str(it.get("departure_at") or "")
        ret_raw = str(it.get("return_at") or "")
        if not price or len(dep_raw) < 10 or len(ret_raw) < 10:
            return None
        dep_date, ret_date = dep_raw[:10], ret_raw[:10]
        if dep_date <= today_str:
            return None
        trip_days = calc_trip_days(dep_date, ret_date)
        if trip_days < MIN_PREFERRED_DAYS or trip_days > MAX_PREFERRED_DAYS:
            return None
        al_code = str(it.get("airline") or "").upper()
        airline = IATA_AIRLINE_ZH.get(al_code, al_code or "直飛航空")
        cost_info = calc_real_cost(route, int(price), airline, trip_days)
        dep_hm = dep_raw[11:16] if len(dep_raw) >= 16 else ""
        dep_h = int(dep_hm[:2]) if dep_hm and dep_hm[:2].isdigit() else None
        if dep_h is not None and (dep_h < 5 or dep_h >= 23):
            return None
        if dep_date == "2027-05-16" and dep_h is not None and dep_h < 13:
            return None
        dest_code = it.get("destination") or route["dest"]
        ref_slot = lookup_ref_timetable(route["origin"], dest_code, airline)
        lead_days = days_until_departure(dep_date)
        return {
            "label": w_cfg["label"],
            "price": int(price),
            "dep_date": dep_date,
            "ret_date": ret_date,
            "trip_days": trip_days,
            "lead_days": lead_days,
            "airline": airline,
            "duration": format_duration(it.get("duration_to")),
            "time_slot": (f"{dep_hm}去" if dep_hm else ref_slot),
            "is_ref_time": not bool(dep_hm) and bool(ref_slot),
            "hotel_price": None,
            "leave_days": calc_leave_days(dep_date, ret_date),
            "is_last_minute": lead_days < MIN_DAYS_AHEAD,
            "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
            "holiday": detect_holiday(dep_date, ret_date),
            "dest_peak": detect_dest_peak(dep_date, ret_date, route["region"]),
            "link": (
                f"https://www.google.com/travel/flights?q=Flights%20to%20{dest_code}"
                f"%20from%20{route['origin']}%20on%20{dep_date}%20through%20{ret_date}%20nonstop"
            ),
            "source": "travelpayouts",
            "fetched_at": now_tw.strftime("%Y-%m-%d %H:%M"),
            "cost": cost_info,
            "_sort_cost": cost_info["real_cost"],
        }

    tasks = []
    skipped_cnt = 0
    for rk, route in ROUTES.items():
        if _should_skip_tp(rk):
            skipped_cnt += 1
            continue
        origin = route["origin"]
        dest_list = [route["dest"]] + list(route.get("alt_dests") or [])
        for w_cfg in scan_windows:
            ym = f"{w_cfg['year']}-{w_cfg['month']:02d}"
            for dest in dest_list:
                tasks.append((rk, route, w_cfg, origin, dest, ym))

    def _worker(task):
        rk, route, w_cfg, origin, dest, ym = task
        best_lcc = None
        best_fsc = None
        all_cands = []
        try:
            resp = requests.get(
                "https://api.travelpayouts.com/aviasales/v3/prices_for_dates",
                params={
                    "origin": origin,
                    "destination": dest,
                    "departure_at": ym,
                    "unique": "false",
                    "sorting": "price",
                    "direct": "true",
                    "currency": "twd",
                    "limit": "100",
                    "one_way": "false",
                    "token": TRAVELPAYOUTS_TOKEN,
                },
                headers=headers,
                timeout=10,
            )
            if resp.ok:
                for it in resp.json().get("data") or []:
                    cand = _build_cand(route, w_cfg, it)
                    if not cand:
                        continue
                    if forward_raw is not None:
                        all_cands.append(cand)
                    if cand["cost"]["is_fsc"]:
                        if best_fsc is None or cand["_sort_cost"] < best_fsc["_sort_cost"]:
                            best_fsc = cand
                    else:
                        if best_lcc is None or cand["_sort_cost"] < best_lcc["_sort_cost"]:
                            best_lcc = cand
        except Exception:
            pass
        return rk, w_cfg["key"], best_lcc, best_fsc, all_cands

    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(_worker, t) for t in tasks]
        for fut in as_completed(futs):
            rk, w_key, lcc_cand, fsc_cand, all_cands = fut.result()
            if forward_raw is not None and all_cands:
                route = ROUTES[rk]
                for c in all_cands:
                    ingest_cand_into_forward_raw(forward_raw, rk, route, c, today_str)
            if w_key in tactical_keys:
                if lcc_cand:
                    prev = results[rk].get(f"{w_key}_lcc")
                    if prev is None or lcc_cand["_sort_cost"] < prev["_sort_cost"]:
                        results[rk][f"{w_key}_lcc"] = lcc_cand
                if fsc_cand:
                    prev_f = results[rk].get(f"{w_key}_fsc")
                    if prev_f is None or fsc_cand["_sort_cost"] < prev_f["_sort_cost"]:
                        results[rk][f"{w_key}_fsc"] = fsc_cand

    for rk in ROUTES:
        if _should_skip_tp(rk):
            continue
        st = stats_map.setdefault(rk, {})
        st["tp_last_probe"] = today_str
        if results[rk]:
            st["tp_miss_streak"] = 0
        else:
            st["tp_miss_streak"] = int(st.get("tp_miss_streak", 0) or 0) + 1

    metrics["tp_hits"] = sum(1 for v in results.values() if v)
    metrics["tp_skipped"] = skipped_cnt
    return results, tactical_windows, dur_label, active_keys

# ==========================================
# 7. 第一層：動態滾動雙月廣掃引擎 (Explore + 飯店實測擷取)
# ==========================================
def get_rolling_windows(now_tw, window_count):
    start_offset = 1 if now_tw.day >= MONTH_ROLLOVER_DAY else 0
    windows = []
    for i in range(window_count):
        total_m = (now_tw.month - 1) + start_offset + i
        y = now_tw.year + (total_m // 12)
        m = (total_m % 12) + 1
        label = f"{m}月清艙" if (start_offset == 0 and i == 0) else f"{m}月規劃"
        windows.append({"key": f"w{i}", "year": y, "month": m, "label": label})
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

    run_tpe_global = bool(cb.get("run_tpe_global", False))
    run_rmq_global = bool(cb.get("run_rmq_global", False))
    origin_plans = [
        {"origin": "RMQ", "areas": [None] if run_rmq_global else ["/m/03_3d"]},
        {"origin": "TPE", "areas": [None] if run_tpe_global else ["/m/03_3d"]},
    ]

    results = {rk: {} for rk in ROUTES}
    active_keys = set()
    for rk, r in ROUTES.items():
        if r["origin"] == "RMQ" and (r["region"] == "jp" or run_rmq_global):
            active_keys.add(rk)
        elif r["origin"] == "TPE" and (r["region"] == "jp" or run_tpe_global):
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

                    dep_date = dest.get("start_date", "")
                    ret_date = dest.get("end_date", "")
                    if not dep_date or not ret_date or dep_date <= now_tw.strftime("%Y-%m-%d"):
                        continue
                    trip_days = calc_trip_days(dep_date, ret_date)
                    if trip_days < MIN_PREFERRED_DAYS or trip_days > MAX_PREFERRED_DAYS:
                        continue

                    route = ROUTES[rk]
                    airline = dest.get("airline", "直飛航空")
                    cost_info = calc_real_cost(route, int(price), airline, trip_days)
                    bench = calc_route_benchmarks(route, trip_days)

                    if origin == "TPE" and route["base_type"] == "lcc" and cost_info["is_fsc"]:
                        if cost_info["real_cost"] > bench["real_target"] + 800:
                            continue
                    lead_days = days_until_departure(dep_date)

                    raw_hotel = dest.get("hotel_price")
                    try:
                        hotel_price = int(raw_hotel) if raw_hotel and int(raw_hotel) > 0 else None
                    except Exception:
                        hotel_price = None

                    sort_cost = cost_info["real_cost"]
                    w_key = w_cfg["key"]
                    existing = results[rk].get(w_key)
                    if existing and sort_cost >= existing["_sort_cost"]:
                        # 若新候選沒更便宜但有抓到房價、原候選缺房價，順手補上
                        if hotel_price and not existing.get("hotel_price"):
                            existing["hotel_price"] = hotel_price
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
                        "leave_days": calc_leave_days(dep_date, ret_date),
                        "is_last_minute": lead_days < MIN_DAYS_AHEAD,
                        "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
                        "holiday": detect_holiday(dep_date, ret_date),
                        "dest_peak": detect_dest_peak(dep_date, ret_date, route["region"]),
                        "link": direct_link,
                        "source": "explore",
                        "fetched_at": now_tw.strftime("%Y-%m-%d %H:%M"),
                        "cost": cost_info,
                        "_sort_cost": sort_cost,
                    }

    return results, windows, dur_label, active_keys


# ==========================================
# 8. 第二層：台中日越＆泰國精準補狙引擎 (Google Flights + 紅眼過濾)
# ==========================================
def _overlaps_sniper_blackout(dep_dt, ret_dt):
    d1, d2 = dep_dt.date(), ret_dt.date()
    for b_start, b_end, _ in SNIPER_BLACKOUT_RANGES:
        bs = datetime.strptime(b_start, "%Y-%m-%d").date()
        be = datetime.strptime(b_end, "%Y-%m-%d").date()
        if d1 <= be and d2 >= bs:
            return True
    return False


def pick_sniper_dates(route, now_tw):
    """專案檔期狙擊表（v6.1）：優先鎖定 2027/5/16 考後午飛東京虎航，並自動繞開春節、黃金週與撞期禁區"""
    base_today = now_tw.replace(hour=0, minute=0, second=0, microsecond=0)
    if route.get("exam_dream"):
        exam_dep = datetime(2027, 5, 16, tzinfo=TW_TZ)
        days_to_exam = (exam_dep - base_today).days
        # 提早至 165 天內即納入 5/16 專案狙擊，不再把 SerpApi 額度浪費在 1/31 春節天價！
        if 10 <= days_to_exam <= 165:
            # calc_trip_days 為含頭尾天數：+5=6天、+6=7天（嚴格鎖定 5–7 天）
            ret_dt = exam_dep + timedelta(days=6 if now_tw.day % 2 == 0 else 5)
            return exam_dep.strftime("%Y-%m-%d"), ret_dt.strftime("%Y-%m-%d")

    lead_pool = [18, 32, 46, 60]
    start_idx = now_tw.day % len(lead_pool)
    allowed_wd = route.get("sniper_wd", [4, 6, 1])
    nights = 5 if (route.get("prefer_airline") == "tigerair" and route["dest"] == "NRT") else (4 if (now_tw.day % 2 == 1) else 5)

    for shift in range(len(lead_pool) + 4):
        lead = lead_pool[(start_idx + shift) % len(lead_pool)] + (14 if shift >= len(lead_pool) else 0)
        cand = base_today + timedelta(days=lead)
        for _ in range(7):
            if cand.weekday() in allowed_wd:
                break
            cand += timedelta(days=1)
        ret = cand + timedelta(days=nights)
        if not _overlaps_sniper_blackout(cand, ret):
            return cand.strftime("%Y-%m-%d"), ret.strftime("%Y-%m-%d")

    # Fallback if somehow all overlapped
    cand = base_today + timedelta(days=35)
    return cand.strftime("%Y-%m-%d"), (cand + timedelta(days=nights)).strftime("%Y-%m-%d")

def select_sniper_targets(results, stats, sniper_cap, now_tw=None, missions=None):
    """v8.3 任務優先動態補狙：優先 missions.json 進行中任務 + 未命中的核心 LCC 線。"""
    if sniper_cap <= 0:
        return []
    today = (now_tw or datetime.now(TW_TZ)).date()
    mission_keys = set()
    for m in (missions or []):
        if str(m.get("status") or "hunting") == "hunting":
            mission_keys.update(m.get("route_keys") or [])
    core_set = set(CORE_COVERAGE_KEYS) | {"HAN"}
    scored = []
    for rk, r in ROUTES.items():
        tier = r.get("sniper_tier", 0)
        is_mission = rk in mission_keys
        if tier <= 0 and not is_mission:
            continue
        st = stats.get(rk, {})
        is_missed = len(results.get(rk, {})) == 0
        if tier == 3 and not is_missed and not is_mission:
            continue
        high_streak = int(st.get("high_price_streak", 0) or 0)
        cool_days = 7 if high_streak >= 2 else (2 if (rk in core_set or is_mission) else 4)
        last_sniped = st.get("last_sniped", "2000-01-01")
        try:
            elapsed = (today - datetime.strptime(last_sniped, "%Y-%m-%d").date()).days
        except Exception:
            elapsed = 999
        if elapsed < cool_days and not (is_mission and is_missed):
            continue
        roi = 0
        if is_mission:
            roi += 120
        if rk == "NRT":
            roi += 60
        if rk in core_set:
            roi += 40
        if is_missed:
            roi += 35
        if r.get("base_type") == "lcc" and is_missed:
            roi += 20
        roi += min(elapsed, 30)
        roi -= high_streak * 15
        scored.append((-roi, last_sniped, rk))

    scored.sort()
    return [x[2] for x in scored[:sniper_cap]]


def run_precision_sniper(results, stats, now_tw, sniper_cap, metrics, active_keys, missions=None):
    targets = select_sniper_targets(results, stats, sniper_cap, now_tw, missions=missions)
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
        best_fsc = None
        best_preferred = None
        best_alt_carrier = None
        prefer_kw = (route.get("prefer_airline") or "").lower()
        trip_days = calc_trip_days(dep_date, ret_date)
        bench = calc_route_benchmarks(route, trip_days)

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
            if dep_date == "2027-05-16" and dep_h is not None and dep_h < 13:
                continue

            if dep_date <= today_str or trip_days < MIN_PREFERRED_DAYS or trip_days > MAX_PREFERRED_DAYS:
                continue
            cost_info = calc_real_cost(route, int(price), airline, trip_days)
            lead_days = days_until_departure(dep_date)
            m_num = int(dep_date.split("-")[1])
            cand_obj = {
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
                "leave_days": calc_leave_days(dep_date, ret_date),
                "is_last_minute": lead_days < MIN_DAYS_AHEAD,
                "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
                "holiday": detect_holiday(dep_date, ret_date),
                "dest_peak": detect_dest_peak(dep_date, ret_date, route["region"]),
                "link": gf_url,
                "source": "sniper",
                "fetched_at": now_tw.strftime("%Y-%m-%d %H:%M"),
                "cost": cost_info,
                "_sort_cost": cost_info["real_cost"],
            }

            if cost_info["is_fsc"]:
                if best_fsc is None or cost_info["real_cost"] < best_fsc["cost"]["real_cost"]:
                    best_fsc = cand_obj

            if best_cand is None or cost_info["real_cost"] < best_cand["cost"]["real_cost"]:
                best_cand = cand_obj

            is_pref = bool(prefer_kw) and (prefer_kw in airline.lower() or ("虎航" in airline and prefer_kw == "tigerair"))
            if is_pref:
                if best_preferred is None or cost_info["real_cost"] < best_preferred["cost"]["real_cost"]:
                    best_preferred = cand_obj
            else:
                if best_alt_carrier is None or cost_info["real_cost"] < best_alt_carrier["cost"]["real_cost"]:
                    best_alt_carrier = cand_obj

        if best_preferred and best_cand:
            if best_preferred["cost"]["real_cost"] <= best_cand["cost"]["real_cost"] + 600:
                best_cand = best_preferred
            if best_alt_carrier:
                best_cand["carrier_compare"] = (
                    f"{best_preferred['airline']}落地${best_preferred['cost']['real_cost']:,} vs "
                    f"{best_alt_carrier['airline']}${best_alt_carrier['cost']['real_cost']:,}"
                )

        if best_fsc:
            results[rk]["sniper_fsc"] = best_fsc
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
def score_and_grade(route, primary, is_record_low, quant, fsc_info=None):
    trip_days = primary.get("trip_days", 6)
    bench = calc_route_benchmarks(route, trip_days)
    real_cost = primary["cost"]["real_cost"]
    real_target = bench["real_target"]
    real_market = bench["real_market"]

    discount_pct = round((real_market - real_cost) / real_market * 100) if real_market > 0 else 0
    target_diff = real_target - real_cost

    tq_score, tq_label = calc_flight_time_quality(primary.get("time_slot", ""))
    is_early_flight = is_early_flight_slot(primary.get("time_slot", ""))

    fsc_verdict = (fsc_info or {}).get("fsc_verdict", "")
    # [史低] 防呆：若 fsc_verdict 為 lcc_inverted / fsc_better，直接禁止標記史低與領取史低加分
    is_record_low_eff = bool(is_record_low) and fsc_verdict not in ("lcc_inverted", "fsc_better")

    score = 50.0
    score += max(-25.0, min(30.0, discount_pct * 1.4))
    score += max(-15.0, min(15.0, (target_diff / 1000.0) * 8.0))
    score += tq_score
    if is_record_low_eff:
        score += 12.0
    elif quant["pr_pct"] is not None and quant["pr_pct"] <= 15 and fsc_verdict not in ("lcc_inverted", "fsc_better"):
        score += 8.0
    if primary.get("holiday"):
        score += 5.0
    leave = primary.get("leave_days")
    if leave is not None and trip_days > 0 and (trip_days / max(leave, 1)) >= 1.5:
        score += 4.0
    if primary.get("is_long_trip"):
        score -= 8.0
    if route.get("priority"):
        score += 6.0
    if route.get("exam_dream") and primary["travel_window"]["code"] == "grad_mother_daughter":
        score += 6.0
    advice_extra = f"（{primary['carrier_compare']}）" if primary.get("carrier_compare") else ""
    if primary["cost"]["is_fsc_inversion"]:
        score += 6.0
    if primary.get("is_expensive_hotel"):
        score -= 4.0
    if primary.get("dest_peak"):
        score -= 3.0
    if fsc_verdict == "lcc_inverted":
        score -= 15.0
    elif fsc_verdict == "fsc_better":
        score -= 6.0
    score = round(max(0.0, min(100.0, score)), 1)

    if (is_record_low_eff and real_cost <= real_target * 1.05) or real_cost <= real_target * 0.92 or score >= 82:
        grade = "S"
        badge_text, badge_bg, badge_color = "S 臻選神價", "#FDECE6", "#A94424"
    elif real_cost <= real_target or score >= 68:
        grade = "A"
        badge_text, badge_bg, badge_color = "A 質感甜價", "#E4F1EE", "#1E5650"
    elif real_cost <= real_market * 1.05:
        grade = "B"
        badge_text, badge_bg, badge_color = "B 合理行情", "#F5EFE1", "#8C6526"
    else:
        grade = "C"
        badge_text, badge_bg, badge_color = "C 偏高觀望", "#ECEAE6", "#64615B"

    # [史低] 防呆：C 級禁止標記史低（同步扣回若有加到的史低分）
    if grade == "C" and is_record_low_eff:
        is_record_low_eff = False
        score = round(max(0.0, score - 12.0), 1)

    pr_pct = quant.get("pr_pct")
    if grade == "S" or (is_record_low_eff and real_cost <= real_target * 1.05) or (pr_pct is not None and pr_pct <= 15 and real_cost <= real_target * 1.05):
        action_signal = "buy"
    elif grade == "A" or score >= 62 or (quant.get("delta_prev") is not None and quant["delta_prev"] <= -300):
        action_signal = "watch"
    else:
        action_signal = "hold"

    tw_badge = primary["travel_window"]["badge"]
    if grade == "S":
        if primary["cost"]["is_fsc_inversion"]:
            advice = f"傳航倒掛神價（免加行李省 {max(discount_pct, 0)}%），適合【{tw_badge}】直接鎖定。"
        elif is_record_low_eff:
            advice = f"創監控以來真實成本新低（低於行情 {max(discount_pct, 0)}%），【{tw_badge}】優先出發。"
        else:
            advice = f"真實落地大幅擊穿目標價（省 {max(discount_pct, 0)}%），【{tw_badge}】強烈推薦。"
    elif grade == "A":
        if primary.get("holiday"):
            advice = f"涵蓋{primary['holiday']}且達甜價（省 {max(discount_pct, 0)}%），建議提早卡位。"
        elif primary["is_last_minute"]:
            advice = f"即期清艙達標（省 {max(discount_pct, 0)}%），符合【{tw_badge}】說走就走節奏。"
        else:
            advice = f"真實成本達標（省 {max(discount_pct, 0)}%），【{tw_badge}】檔期合適即可下手。"
    elif grade == "B":
        advice = f"落在合理行情，距目標尚差 NT$ {abs(target_diff):,}，先列入口袋觀察。"
    else:
        advice = f"真實成本高於行情 {abs(discount_pct)}%，目前偏貴建議先觀望。"

    warnings = []
    if fsc_verdict == "lcc_inverted":
        warnings.append(f"廉航倒掛貴傳航基準 ${abs(int(fsc_info.get('fsc_spread', 0))):,}，建議直上傳航")
    elif fsc_verdict == "fsc_better":
        warnings.append(f"距傳航僅差 ${int(fsc_info.get('fsc_spread', 0)):,}，建議改買傳航")
    if primary.get("school_conflict"):
        warnings.append(f"{primary['school_conflict']}（母女出遊請避開）")
    if primary.get("dest_peak"):
        warnings.append(f"卡到{primary['dest_peak']}")
    if primary.get("climate", {}).get("code") == "rainy":
        warnings.append(primary["climate"]["label"])
    if primary.get("is_expensive_hotel"):
        warnings.append(f"住宿超 $5,000 預算(約${primary['hotel_price']:,}/晚)")
    if advice_extra:
        advice += advice_extra
    if warnings:
        advice += f" 提醒：{'、'.join(warnings)}。"

    return {
        "grade": grade,
        "score": score,
        "is_record_low_guarded": is_record_low_eff,
        "time_quality_score": tq_score,
        "time_quality_label": tq_label,
        "is_early_flight": is_early_flight,
        "action_signal": action_signal,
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
# 10. Matplotlib 精緻旅行誌風格戰情圖表（和紙暖白 × 航空深藍 × 陶土橘）
# ==========================================
def _airline_brand_color(name):
    s = str(name or "")
    if any(k in s for k in ("華航", "中華", "China Airlines")):
        return "#B54B6E"
    if any(k in s for k in ("長榮", "EVA")):
        return "#1F6E43"
    if any(k in s for k in ("星宇", "STARLUX")):
        return "#2C3E50"
    if any(k in s for k in ("國泰", "Cathay")):
        return "#006564"
    if any(k in s for k in ("虎航", "Tigerair")):
        return "#C96A1E"
    if any(k in s for k in ("樂桃", "Peach")):
        return "#A1427A"
    if any(k in s for k in ("酷航", "Scoot")):
        return "#B8840E"
    if any(k in s for k in ("日本航空", "JAL")):
        return "#9B2D30"
    if any(k in s for k in ("全日空", "ANA")):
        return "#1D4E89"
    if any(k in s for k in ("泰航", "Thai")):
        return "#5B3B8C"
    if any(k in s for k in ("越捷", "Vietjet")):
        return "#B55239"
    if any(k in s for k in ("越南", "Vietnam")):
        return "#1D6B78"
    return "#3F5149"


def generate_weekly_chart(all_evaluated, ledger, now_tw, forward_cal=None):
    """產出 1080x1350 雜誌級和紙 6 個月未來票價走勢牆海報（零表情符號缺字、誠實斷點）。"""
    if not all_evaluated and not (forward_cal and forward_cal.get("routes")):
        return False
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import matplotlib.dates as mdates
        from matplotlib import font_manager
        from matplotlib.patches import FancyBboxPatch, Rectangle
    except Exception as e:
        print(f"matplotlib 無法載入，略過圖表繪製：{e}")
        return False

    # 明確載入 Noto Sans CJK TC（支援 Ubuntu apt fonts-noto-cjk .ttc）
    chosen_font = None
    font_candidates = [
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    ]
    preferred_names = [
        "Noto Sans CJK TC", "Noto Sans TC", "Noto Sans CJK JP",
        "Microsoft JhengHei", "PingFang TC", "WenQuanYi Zen Hei",
    ]
    available = {f.name for f in font_manager.fontManager.ttflist}
    chosen_font = next((f for f in preferred_names if f in available), None)
    if not chosen_font:
        for fp_ttc in font_candidates:
            if os.path.exists(fp_ttc):
                try:
                    font_manager.fontManager.addfont(fp_ttc)
                    available = {f.name for f in font_manager.fontManager.ttflist}
                    chosen_font = next((f for f in preferred_names if f in available), None)
                    if not chosen_font:
                        chosen_font = font_manager.FontProperties(fname=fp_ttc).get_name()
                    break
                except Exception:
                    pass
    use_zh = chosen_font is not None
    if chosen_font:
        plt.rcParams["font.sans-serif"] = [chosen_font, "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    # 和紙雜誌海報色票
    BG_WASHI = "#FAF7F0"
    CARD_BG = "#FDFBF7"
    INK = "#1C2420"
    MUTED = "#6B6860"
    LINE_PINE = "#1F4E3D"
    BAND_SAGE = "#C4D7C8"
    BAND_HOL = "#EFE9DC"
    PEAK_LINE = "#CFA9A9"
    MIN_GOLD = "#C99A3B"
    GOLD_TEXT = "#9E7018"
    GRID_SOFT = "#E7E1D5"

    fc = forward_cal if isinstance(forward_cal, dict) else {}
    fc_routes = fc.get("routes") or {}
    default_cities = fc.get("default_cities") or load_wall_default_cities()
    holidays = fc.get("holidays_tw") or FORWARD_HOLIDAYS_TW_2027
    peaks_jp = fc.get("peaks_jp") or FORWARD_PEAKS_JP_2027

    try:
        x_start = datetime.strptime(fc.get("range_start") or (now_tw.date() + timedelta(days=1)).strftime("%Y-%m-%d"), "%Y-%m-%d")
        x_end = datetime.strptime(fc.get("range_end") or (now_tw.date() + timedelta(days=180)).strftime("%Y-%m-%d"), "%Y-%m-%d")
    except Exception:
        x_start = datetime.combine(now_tw.date() + timedelta(days=1), datetime.min.time())
        x_end = x_start + timedelta(days=179)

    def _pick_city_row(city_code):
        code = str(city_code or "").upper()
        cands_fc = [
            (rk, rd) for rk, rd in fc_routes.items()
            if rd.get("city_group") == code or rk == code or rd.get("dest") == code
        ]
        if cands_fc:
            rk, rd = min(
                cands_fc,
                key=lambda kv: (kv[1].get("stats_all") or {}).get("min", 999999),
            )
            return {"key": rk, "data": rd}
        # Fallback to live evaluated snapshot (1 point)
        cands_ev = [
            x for x in (all_evaluated or [])
            if route_city_group(x["route"]) == code or x["key"] == code or x["route"].get("dest") == code
        ]
        if cands_ev:
            best_ev = min(cands_ev, key=lambda x: x["primary"]["cost"]["real_cost"])
            r, p = best_ev["route"], best_ev["primary"]
            dep_s = str(p.get("dep_date") or "")
            pts = []
            if _is_valid_iso_date(dep_s):
                pts.append({
                    "d": dep_s, "r": str(p.get("ret_date") or dep_s),
                    "td": int(p.get("trip_days") or 6),
                    "lv": int(p.get("leave_days") or 0),
                    "rc": int(p["cost"]["real_cost"]),
                    "al": str(p.get("airline") or "直飛"),
                })
            rc_val = int(p["cost"]["real_cost"])
            return {
                "key": best_ev["key"],
                "data": {
                    "name": r["name"], "origin_name": r["origin_name"],
                    "dest": r["dest"], "region": r["region"],
                    "reasonable_cap": calc_route_benchmarks(r)["real_market"],
                    "stats_all": {
                        "min": rc_val, "common": rc_val, "max": rc_val,
                        "best_airline": str(p.get("airline") or "直飛"),
                        "cheapest_dates": pts,
                    },
                    "points": pts,
                    "is_snapshot": True,
                },
            }
        # Honest empty placeholder for default cities awaiting next scan
        meta_match = next(
            ((rk, r) for rk, r in ROUTES.items() if route_city_group(r) == code or rk == code or r.get("dest") == code),
            None,
        )
        if meta_match:
            rk, r = meta_match
            return {
                "key": rk,
                "data": {
                    "name": r["name"], "origin_name": r["origin_name"],
                    "dest": r["dest"], "region": r["region"],
                    "reasonable_cap": calc_route_benchmarks(r)["real_market"],
                    "stats_all": None,
                    "points": [],
                    "is_empty": True,
                },
            }
        return None

    rows = []
    for cc in default_cities[:6]:
        picked = _pick_city_row(cc)
        if picked:
            rows.append(picked)
    if not rows:
        for rk in list(fc_routes.keys())[:6]:
            rows.append({"key": rk, "data": fc_routes[rk]})
    if not rows:
        return False

    # 嚴格 1080 x 1350 (7.2 * 150 = 1080, 9.0 * 150 = 1350)
    fig = plt.figure(figsize=(7.2, 9.0), dpi=150, facecolor=BG_WASHI)
    fig.patch.set_facecolor(BG_WASHI)

    # Header block
    fig.text(
        0.045, 0.958,
        "TAICHUNG TRAVEL CONCIERGE v8.4",
        fontsize=8.2, fontweight="bold", color=GOLD_TEXT, va="top", ha="left",
    )
    fig.text(
        0.045, 0.935,
        "未來 6 個月便宜日期一次看" if use_zh else "6-Month Forward Fare Wall",
        fontsize=19.5, fontweight="bold", color=INK, va="top", ha="left",
    )
    fig.text(
        0.045, 0.896,
        f"更新 {now_tw.strftime('%Y-%m-%d %H:%M')} ｜ 嚴格 5–7 天直飛・綜合最優落地價"
        if use_zh else f"Updated {now_tw.strftime('%Y-%m-%d %H:%M')} | 5-7d Direct Landed",
        fontsize=8.3, color=MUTED, va="top", ha="left",
    )

    # Compact Legend swatches top-right
    leg_ax = fig.add_axes([0.62, 0.892, 0.34, 0.045], facecolor=BG_WASHI)
    leg_ax.axis("off")
    leg_ax.set_xlim(0, 1)
    leg_ax.set_ylim(0, 1)
    leg_ax.add_patch(Rectangle((0.0, 0.35), 0.075, 0.34, facecolor=BAND_SAGE, alpha=0.85, edgecolor="none"))
    leg_ax.text(0.09, 0.52, "合理價帶" if use_zh else "Fair", fontsize=7.6, color=INK, va="center")
    leg_ax.add_patch(Rectangle((0.35, 0.35), 0.075, 0.34, facecolor=BAND_HOL, edgecolor="#DFD7C6", linewidth=0.6))
    leg_ax.text(0.44, 0.52, "台灣假期" if use_zh else "Holiday", fontsize=7.6, color=INK, va="center")
    leg_ax.scatter([0.74], [0.52], s=36, color=MIN_GOLD, edgecolor="#FFFFFF", linewidth=1.2, zorder=5)
    leg_ax.text(0.79, 0.52, "最低價" if use_zh else "Low", fontsize=7.6, color=GOLD_TEXT, fontweight="bold", va="center")

    # Subtle divider under header
    div_ax = fig.add_axes([0.045, 0.878, 0.91, 0.004], facecolor=BG_WASHI)
    div_ax.axis("off")
    div_ax.axhline(0.5, color="#DDD5C5", linewidth=1.0)

    # Holiday labels bar aligned to plot x-range [0.255, 0.865]
    plot_left, plot_w = 0.255, 0.610
    axis_ax = fig.add_axes([plot_left, 0.844, plot_w, 0.032], facecolor=BG_WASHI)
    axis_ax.set_xlim(x_start, x_end)
    axis_ax.set_ylim(0, 1)
    axis_ax.axis("off")
    label_slots_used = []
    for h in holidays:
        try:
            hs = datetime.strptime(h["start"], "%Y-%m-%d")
            he = datetime.strptime(h["end"], "%Y-%m-%d")
            if he < x_start or hs > x_end:
                continue
            cs, ce = max(hs, x_start), min(he, x_end)
            mid_d = cs + (ce - cs) / 2
            mid_num = mdates.date2num(mid_d)
            if any(abs(mid_num - prev) < 12 for prev in label_slots_used):
                continue
            label_slots_used.append(mid_num)
            lbl_txt = "寒假/春節" if (h.get("id") == "winter" and use_zh) else (h["label"] if use_zh else h["id"])
            axis_ax.text(mid_d, 0.45, lbl_txt, fontsize=6.9, color="#7A6E5A", fontweight="bold", ha="center", va="center")
        except Exception:
            pass

    # City rows layout
    n_rows = len(rows)
    area_top = 0.840
    area_bottom = 0.145
    gap = 0.011
    row_h = (area_top - area_bottom - gap * (n_rows - 1)) / max(n_rows, 1)

    for idx, item in enumerate(rows):
        rd = item["data"]
        pts = [p for p in (rd.get("points") or []) if _is_valid_iso_date(p.get("d", "")) and p.get("rc")]
        st = rd.get("stats_all") or (compute_forward_route_stats(pts, "all") if pts else None) or {}
        rc_vals = [int(p["rc"]) for p in pts]
        has_pts = bool(rc_vals)
        min_v = int(st.get("min") or (min(rc_vals) if rc_vals else 0))
        com_v = int(st.get("common") or (int(round(statistics.median(rc_vals))) if rc_vals else min_v))
        max_v = int(st.get("max") or (max(rc_vals) if rc_vals else min_v))
        cap_v = int(rd.get("reasonable_cap") or max_v or 10000)
        best_al = str(st.get("best_airline") or "待更新")
        short_al = best_al.replace("航空", "").replace("台灣", "").replace("泰國亞洲", "泰亞航")[:4] or "直飛"

        y0 = area_top - (idx + 1) * row_h - idx * gap

        # Soft row background card
        card_ax = fig.add_axes([0.04, y0, 0.92, row_h], facecolor="none", zorder=0)
        card_ax.axis("off")
        card_ax.add_patch(FancyBboxPatch(
            (0.0, 0.0), 1.0, 1.0,
            boxstyle="round,pad=0.0,rounding_size=0.02",
            mutation_aspect=0.18,
            facecolor=CARD_BG, edgecolor="#E6DFD2", linewidth=0.8,
        ))

        # Left metadata block
        city_name = (rd.get("name") or "").replace("成田", "").replace("關西", "").replace("仁川", "")
        if not use_zh:
            city_name = rd.get("dest", item["key"])
        orig_tag = rd.get("origin_name") or ""
        fig.text(0.056, y0 + row_h * 0.72, city_name, fontsize=11.6, fontweight="bold", color=INK, va="center", ha="left")
        fig.text(0.056 + (0.088 if len(city_name) >= 3 else 0.068), y0 + row_h * 0.72, orig_tag if use_zh else rd.get("origin", ""), fontsize=6.9, color=MUTED, va="center", ha="left")

        pill_ax = fig.add_axes([0.056, y0 + row_h * 0.42, 0.098, row_h * 0.19], facecolor="none")
        pill_ax.axis("off")
        pill_ax.add_patch(FancyBboxPatch(
            (0.0, 0.0), 1.0, 1.0,
            boxstyle="round,pad=0.0,rounding_size=0.22",
            mutation_aspect=0.35,
            facecolor=_airline_brand_color(best_al) if has_pts else "#9CA39C", edgecolor="none",
        ))
        pill_ax.text(0.5, 0.5, short_al if use_zh else short_al[:3], fontsize=6.6, fontweight="bold", color="#FFFFFF", ha="center", va="center")

        if has_pts:
            fig.text(
                0.056, y0 + row_h * 0.25,
                f"最低 ${min_v:,}" if use_zh else f"Low ${min_v:,}",
                fontsize=8.0, fontweight="bold", color=GOLD_TEXT, va="center", ha="left",
            )
            fig.text(
                0.056, y0 + row_h * 0.09,
                f"常見 ${com_v:,}" if use_zh else f"Med ${com_v:,}",
                fontsize=7.0, color=MUTED, va="center", ha="left",
            )
        else:
            fig.text(0.056, y0 + row_h * 0.22, "待下次掃描" if use_zh else "Pending", fontsize=7.6, color=MUTED, va="center", ha="left")

        # Plot axes
        ax = fig.add_axes([plot_left, y0 + row_h * 0.16, plot_w, row_h * 0.72], facecolor=CARD_BG)
        y_base_lo = min(min_v, cap_v) if has_pts else cap_v * 0.7
        y_base_hi = max(max_v, cap_v) if has_pts else cap_v * 1.25
        y_lo = max(0, y_base_lo * 0.86)
        y_hi = max(y_base_hi, y_lo + 2000) * 1.12
        ax.set_xlim(x_start, x_end)
        ax.set_ylim(y_lo, y_hi)

        # Holiday vertical bands
        for h in holidays:
            try:
                hs = datetime.strptime(h["start"], "%Y-%m-%d")
                he = datetime.strptime(h["end"], "%Y-%m-%d")
                if he < x_start or hs > x_end:
                    continue
                ax.axvspan(max(hs, x_start), max(min(he, x_end), max(hs, x_start) + timedelta(days=1)), color=BAND_HOL, alpha=0.95, zorder=1)
            except Exception:
                pass

        # JP peak markers (for JP routes)
        if rd.get("region") == "jp":
            for pk in peaks_jp:
                try:
                    ps = datetime.strptime(pk["start"], "%Y-%m-%d")
                    if x_start <= ps <= x_end:
                        ax.axvline(ps, color=PEAK_LINE, linestyle=":", linewidth=0.9, zorder=1.5)
                except Exception:
                    pass

        # Sage-green reasonable price band [y_lo, cap_v]
        band_top = max(y_lo, min(cap_v, y_hi))
        ax.axhspan(y_lo, band_top, color=BAND_SAGE, alpha=0.52, zorder=1.2)
        ax.axhline(band_top, color="#8FB096", linestyle="--", linewidth=0.75, zorder=1.4)

        # Honest-gap line plot
        parsed_pts = []
        for p in pts:
            try:
                parsed_pts.append((datetime.strptime(p["d"], "%Y-%m-%d"), int(p["rc"])))
            except Exception:
                pass
        parsed_pts.sort(key=lambda t: t[0])

        if len(parsed_pts) >= 2:
            seg_x, seg_y = [], []
            for d_obj, val in parsed_pts:
                if seg_x and (d_obj - seg_x[-1]).days > 21:
                    ax.plot(seg_x, seg_y, color=LINE_PINE, linewidth=1.8, zorder=3)
                    seg_x, seg_y = [], []
                seg_x.append(d_obj)
                seg_y.append(val)
            if len(seg_x) >= 2:
                ax.plot(seg_x, seg_y, color=LINE_PINE, linewidth=1.8, zorder=3)
            ax.scatter([t[0] for t in parsed_pts], [t[1] for t in parsed_pts], s=14, color=LINE_PINE, edgecolor="#FFFFFF", linewidth=0.6, zorder=4)
            # Highlight minimum dot in amber-gold
            min_pt = min(parsed_pts, key=lambda t: t[1])
            ax.scatter([min_pt[0]], [min_pt[1]], s=52, color=MIN_GOLD, edgecolor="#FFFFFF", linewidth=1.5, zorder=5)
        elif len(parsed_pts) == 1:
            d_obj, val = parsed_pts[0]
            ax.axhline(val, color=LINE_PINE, linestyle="--", linewidth=0.95, alpha=0.55, zorder=2.5)
            ax.scatter([d_obj], [val], s=58, color=MIN_GOLD, edgecolor="#FFFFFF", linewidth=1.6, zorder=5)
            ax.text(
                d_obj + timedelta(days=5), val,
                f"快照 ${val:,}" if use_zh else f"${val:,}",
                fontsize=7.1, color=INK, fontweight="bold", va="center", zorder=6,
                bbox=dict(boxstyle="round,pad=0.22", facecolor=CARD_BG, edgecolor="#DFD7C8", linewidth=0.6, alpha=0.96),
            )
        else:
            ax.text(
                0.5, 0.56,
                "尚無未過期報價・待下次掃描累積" if use_zh else "Pending next scan",
                transform=ax.transAxes, fontsize=7.6, color=MUTED, ha="center", va="center", zorder=6,
                bbox=dict(boxstyle="round,pad=0.3", facecolor=CARD_BG, edgecolor="#E2DACB", linewidth=0.6, alpha=0.95),
            )

        for side in ("top", "right", "left", "bottom"):
            ax.spines[side].set_visible(False)
        ax.set_yticks([])
        if idx == n_rows - 1:
            ax.xaxis.set_major_locator(mdates.MonthLocator())
            ax.xaxis.set_major_formatter(mdates.DateFormatter("%m月" if use_zh else "%b"))
            ax.tick_params(axis="x", labelsize=7.2, colors=MUTED, length=0, pad=2)
        else:
            ax.set_xticks([])
        ax.grid(axis="x", color=GRID_SOFT, linestyle="-", linewidth=0.5, zorder=0.5)

        # Right-side price scale labels (Max top, Reasonable cap cleanly separated below)
        if has_pts:
            fig.text(0.876, y0 + row_h * 0.80, "最高" if use_zh else "Max", fontsize=6.1, color=MUTED, va="center", ha="left")
            fig.text(0.876, y0 + row_h * 0.66, f"${max_v:,}", fontsize=7.1, fontweight="bold", color=INK, va="center", ha="left")
        cap_frac = (band_top - y_lo) / max(y_hi - y_lo, 1)
        cap_rel = min(0.36, max(0.20, 0.16 + 0.52 * cap_frac))
        fig.text(0.876, y0 + row_h * (cap_rel + 0.08), "合理價" if use_zh else "Fair", fontsize=6.1, color="#4B6E54", va="center", ha="left")
        fig.text(0.876, y0 + row_h * (cap_rel - 0.07), f"${cap_v:,}", fontsize=7.0, fontweight="bold", color="#2F593A", va="center", ha="left")

    # Bottom champion cheapest-dates callout block
    populated_rows = [it for it in rows if (it["data"].get("stats_all") or {}).get("min")]
    champ = min(
        populated_rows or rows,
        key=lambda item: (item["data"].get("stats_all") or {}).get("min", 999999),
    )
    champ_rd = champ["data"]
    champ_st = champ_rd.get("stats_all") or {}
    champ_dates = (champ_st.get("cheapest_dates") or [])[:3]
    champ_name = champ_rd.get("name") or champ["key"]

    fig.text(
        0.045, 0.118,
        f"冠軍低價窗：{champ_rd.get('origin_name', '')}→{champ_name} 最便宜日期"
        if use_zh else f"Best Dates: {champ_rd.get('origin_name', '')}->{champ_name}",
        fontsize=9.4, fontweight="bold", color=INK, va="center", ha="left",
    )

    if champ_dates:
        box_w = 0.285
        box_gap = 0.025
        for bi, cd in enumerate(champ_dates):
            bx = 0.045 + bi * (box_w + box_gap)
            bax = fig.add_axes([bx, 0.056, box_w, 0.047], facecolor="none")
            bax.axis("off")
            bax.add_patch(FancyBboxPatch(
                (0.0, 0.0), 1.0, 1.0,
                boxstyle="round,pad=0.0,rounding_size=0.04",
                mutation_aspect=0.22,
                facecolor="#F3ECE0", edgecolor="#D8C9AA", linewidth=0.9,
            ))
            d_short = f"{cd['d'][5:].replace('-', '/')}–{cd['r'][5:].replace('-', '/')}"
            lv_txt = f"請{cd.get('lv', 0)}天假" if use_zh else f"{cd.get('lv', 0)}d leave"
            bax.text(0.5, 0.66, f"{d_short}  ${int(cd['rc']):,}", fontsize=7.9, fontweight="bold", color=LINE_PINE, ha="center", va="center")
            bax.text(0.5, 0.28, f"{cd.get('td', 6)}天・{lv_txt}", fontsize=6.7, color=MUTED, ha="center", va="center")

    fig.text(
        0.5, 0.026,
        "零額外 SerpApi 消耗 ｜ 嚴格 5–7 天直飛 ｜ 缺資料誠實留白斷點（無內插造假）"
        if use_zh else "0 extra SerpApi | Strict 5-7d direct | Honest data gaps",
        fontsize=7.3, color=MUTED, ha="center", va="center",
    )

    fig.savefig(CHART_FILE, facecolor=BG_WASHI, dpi=150)
    plt.close(fig)
    print(f"已產出雜誌級 1080x1350 走勢海報：{CHART_FILE}（字型：{chosen_font or 'Fallback'}）")
    return True



# ==========================================
# 10B. 旗艦 v6.1：4 大主題專屬「插畫封面圖」生成器（cards/hero_<KEY>.png）
# ==========================================
def generate_theme_hero_cards(notify_items, curation_cities, now_tw):
    """為本次推播的深度策展城即時繪製專屬風格封面圖（繪本／湯煙／工藝／南洋），供 LINE Flex Hero 呈現"""
    generated = {}
    curated_items = [x for x in notify_items if x["key"] in curation_cities]
    if not curated_items:
        return generated
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        from matplotlib import font_manager
        from matplotlib.patches import Circle, Ellipse, FancyBboxPatch, Polygon, Rectangle, Wedge
        import numpy as np
    except Exception as e:
        print(f"略過主題封面圖生成：{e}")
        return generated

    os.makedirs(CARDS_DIR, exist_ok=True)
    preferred_fonts = [
        "Noto Sans CJK TC", "Noto Sans TC", "Noto Sans CJK JP",
        "Microsoft JhengHei", "PingFang TC", "WenQuanYi Zen Hei", "SimHei",
    ]
    available = {f.name for f in font_manager.fontManager.ttflist}
    chosen_font = next((f for f in preferred_fonts if f in available), None)
    if chosen_font:
        plt.rcParams["font.sans-serif"] = [chosen_font, "DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False

    seen = set()
    for item in curated_items[:12]:
        rk = item["key"]
        if rk in seen:
            continue
        seen.add(rk)
        city = curation_cities[rk]
        route = item["route"]
        p = item["primary"]
        ev = item["eval"]
        theme = (city.get("studio") or {}).get("theme", "onsen_zen")
        rel_path = f"{CARDS_DIR}/hero_{rk}.png"

        pref = city.get("prefecture", "")
        c_title = pref if pref.startswith(city["city_zh"]) else f"{city['city_zh']}・{pref}"
        if len(c_title) > 13:
            c_title = f"{city['city_zh']}・{pref.split('・')[0]}"
        raw_sub = city.get("subtitle", "")
        c_sub = raw_sub if len(raw_sub) <= 19 else (raw_sub.split("、")[0] + "・私房慢旅")

        fig, ax = plt.subplots(figsize=(6.0, 2.55), dpi=150)
        ax.set_xlim(0, 600)
        ax.set_ylim(0, 255)
        ax.axis("off")
        plt.subplots_adjust(left=0, right=1, top=1, bottom=0)

        if theme == "storybook":
            # === THEME 1: 日系粉彩繪本風（東京迪士尼 × 韓流圓夢）===
            fig.patch.set_facecolor("#FFFCF6")
            ax.set_facecolor("#FFFCF6")
            for gx in range(20, 600, 28):
                for gy in range(20, 255, 28):
                    ax.add_patch(Circle((gx, gy), 1.0, color="#EAE2D3", zorder=1))
            ax.add_patch(Rectangle((0, 0), 600, 66, facecolor="#B9DAA5", edgecolor="#3E3A39", linewidth=2.2, zorder=2))
            ax.add_patch(Circle((530, 206), 24, facecolor="#F6D27A", edgecolor="#3E3A39", linewidth=2.2, zorder=3))
            # Fairytale Castle Silhouette
            ax.add_patch(Polygon([[412, 66], [468, 175], [524, 66]], facecolor="#D5C3E0", edgecolor="#3E3A39", linewidth=2.0, zorder=3))
            ax.add_patch(Rectangle((382, 66), 88, 66, facecolor="#FFFFFF", edgecolor="#3E3A39", linewidth=2.2, zorder=4))
            ax.add_patch(Rectangle((412, 132), 28, 38, facecolor="#FFFFFF", edgecolor="#3E3A39", linewidth=2.2, zorder=4))
            ax.add_patch(Polygon([[406, 170], [426, 218], [446, 170]], facecolor="#A8D3E6", edgecolor="#3E3A39", linewidth=2.2, zorder=5))
            ax.add_patch(Polygon([[376, 132], [392, 168], [408, 132]], facecolor="#F2A497", edgecolor="#3E3A39", linewidth=2.0, zorder=5))
            ax.add_patch(Polygon([[444, 132], [460, 168], [476, 132]], facecolor="#F2A497", edgecolor="#3E3A39", linewidth=2.0, zorder=5))
            ax.add_patch(Wedge((426, 66), 15, 0, 180, facecolor="#F6D27A", edgecolor="#3E3A39", linewidth=2.0, zorder=5))
            ax.plot([344, 354], [142, 82], color="#3E3A39", linewidth=1.6, zorder=4)
            ax.add_patch(Circle((342, 152), 14, facecolor="#F2A497", edgecolor="#3E3A39", linewidth=2.0, zorder=5))
            ax.plot([366, 354], [130, 82], color="#3E3A39", linewidth=1.6, zorder=4)
            ax.add_patch(Circle((368, 140), 11, facecolor="#F6D27A", edgecolor="#3E3A39", linewidth=2.0, zorder=5))
            ax.add_patch(FancyBboxPatch((340, 46), 196, 22, boxstyle="round,pad=2,rounding_size=9", facecolor="#FFFFFF", edgecolor="#3E3A39", linewidth=2.0, zorder=6))
            ax.add_patch(Rectangle((342, 52), 192, 5, facecolor="#F2A497", zorder=7))
            ax.add_patch(FancyBboxPatch((10, 10), 580, 235, boxstyle="round,pad=0,rounding_size=16", facecolor="none", edgecolor="#3E3A39", linewidth=2.4, zorder=10))
            ax.add_patch(FancyBboxPatch((28, 198), 168, 26, boxstyle="round,pad=2,rounding_size=12", facecolor="#F2A497", edgecolor="#3E3A39", linewidth=1.8, zorder=8))
            ax.text(112, 211, f"{route['origin']} → {route['dest']}  繪本圓夢", color="#3E3A39", fontsize=9.8, fontweight="bold", ha="center", va="center", zorder=9)
            ax.text(30, 162, c_title, color="#3E3A39", fontsize=17.5, fontweight="bold", va="center", zorder=9)
            ax.text(30, 130, f"{p['travel_window']['short']} ｜ {p['airline']}", color="#C46A5B", fontsize=10.5, fontweight="bold", va="center", zorder=9)
            ax.add_patch(FancyBboxPatch((28, 76), 198, 36, boxstyle="round,pad=2,rounding_size=11", facecolor="#FEF8E6", edgecolor="#3E3A39", linewidth=1.8, zorder=8))
            ax.text(127, 94, f"2人機酒 ${p['pkg_2p_total']:,} ({ev['grade']}級)", color="#3E3A39", fontsize=11.0, fontweight="bold", ha="center", va="center", zorder=9)

        elif theme == "onsen_zen":
            # === THEME 2: 和風湯煙編輯誌（高松・熊本・大分・小松）===
            fig.patch.set_facecolor("#F7F4EF")
            ax.set_facecolor("#F7F4EF")
            xs = np.linspace(0, 600, 120)
            m1 = 92 + 44 * np.sin((xs - 160) / 110.0) + 18 * np.cos(xs / 55.0)
            ax.fill_between(xs, 0, np.clip(m1, 20, 180), color="#DCE7E3", zorder=1)
            m2 = 62 + 30 * np.sin((xs - 260) / 95.0)
            ax.fill_between(xs, 0, np.clip(m2, 15, 130), color="#B8CFC8", zorder=2)
            ax.add_patch(Polygon([[356, 126], [446, 168], [536, 126]], facecolor="#245953", edgecolor="#1C232B", linewidth=1.6, zorder=4))
            ax.add_patch(Rectangle((378, 66), 136, 60, facecolor="#FFFFFF", edgecolor="#245953", linewidth=1.6, zorder=4))
            ax.add_patch(Rectangle((402, 66), 34, 42, facecolor="#F4EDE0", edgecolor="#245953", linewidth=1.2, zorder=5))
            ax.add_patch(Rectangle((456, 66), 34, 42, facecolor="#FCECE5", edgecolor="#245953", linewidth=1.2, zorder=5))
            ax.add_patch(Ellipse((536, 56), 72, 20, facecolor="#E5F1EE", edgecolor="#245953", linewidth=1.5, zorder=5))
            ys_s = np.linspace(68, 136, 40)
            ax.plot(526 + 5 * np.sin(ys_s / 8.0), ys_s, color="#B85C38", linewidth=2.2, alpha=0.85, zorder=6)
            ax.plot(546 + 5 * np.sin(ys_s / 8.0 + 1.2), ys_s + 6, color="#B85C38", linewidth=2.2, alpha=0.85, zorder=6)
            ax.add_patch(FancyBboxPatch((542, 198), 32, 32, boxstyle="round,pad=1,rounding_size=5", facecolor="#B85C38", edgecolor="#8C3B1E", linewidth=1.4, zorder=8))
            ax.text(558, 214, "湯", color="#FFFFFF", fontsize=14, fontweight="bold", ha="center", va="center", zorder=9)
            ax.add_patch(Rectangle((12, 12), 576, 231, facecolor="none", edgecolor="#D5CAB8", linewidth=1.6, zorder=10))
            ax.add_patch(Rectangle((24, 52), 4.5, 166, facecolor="#245953", zorder=8))
            ax.text(42, 208, f"ONSEN ZEN ｜ {route['origin']} → {route['dest']} ・ 和風湯煙", color="#245953", fontsize=9.6, fontweight="bold", va="center", zorder=9)
            ax.text(42, 166, c_title, color="#1C232B", fontsize=17.5, fontweight="bold", va="center", zorder=9)
            ax.text(42, 132, c_sub, color="#5F5B54", fontsize=9.6, va="center", zorder=9)
            ax.add_patch(FancyBboxPatch((42, 74), 214, 34, boxstyle="round,pad=2,rounding_size=8", facecolor="#245953", edgecolor="none", zorder=8))
            ax.text(149, 91, f"2人機酒 ${p['pkg_2p_total']:,}  ｜  {ev['grade']}級", color="#FFFFFF", fontsize=10.8, fontweight="bold", ha="center", va="center", zorder=9)

        elif theme == "heritage_craft":
            # === THEME 3: 昭和古城工藝風（名古屋・北九州）===
            fig.patch.set_facecolor("#F4EFE6")
            ax.set_facecolor("#F4EFE6")
            ax.add_patch(Rectangle((0, 206), 600, 49, facecolor="#1F2D3D", zorder=2))
            ax.add_patch(Rectangle((12, 12), 576, 231, facecolor="none", edgecolor="#B07D4F", linewidth=2.0, zorder=10))
            ax.plot([332, 332], [20, 198], color="#B07D4F", linestyle="--", linewidth=1.5, zorder=6)
            ax.add_patch(Polygon([[356, 36], [368, 86], [434, 86], [446, 36]], facecolor="#A9B4BE", edgecolor="#1F2D3D", linewidth=1.6, zorder=4))
            ax.add_patch(Rectangle((374, 86), 54, 34, facecolor="#FFFDF9", edgecolor="#1F2D3D", linewidth=1.6, zorder=4))
            ax.add_patch(Polygon([[360, 120], [401, 146], [442, 120]], facecolor="#1F2D3D", zorder=5))
            ax.add_patch(Rectangle((384, 140), 34, 22, facecolor="#FFFDF9", edgecolor="#1F2D3D", linewidth=1.4, zorder=4))
            ax.add_patch(Polygon([[374, 162], [401, 184], [428, 162]], facecolor="#1F2D3D", zorder=5))
            ax.add_patch(Rectangle((464, 36), 108, 82, facecolor="#B07D4F", edgecolor="#1F2D3D", linewidth=1.6, zorder=4))
            ax.add_patch(Polygon([[456, 118], [518, 156], [580, 118]], facecolor="#344E6B", edgecolor="#1F2D3D", linewidth=1.6, zorder=5))
            ax.add_patch(Circle((518, 134), 10, facecolor="#FFFDF9", edgecolor="#1F2D3D", linewidth=1.4, zorder=6))
            for wx in (480, 510, 540):
                ax.add_patch(Rectangle((wx, 62), 16, 28, facecolor="#FFFDF9", edgecolor="#1F2D3D", linewidth=1.2, zorder=5))
            ax.text(28, 229, f"EXPRESS PASS  ｜  {route['origin']} → {route['dest']}  ・  昭和工藝巡禮", color="#E6CFA8", fontsize=9.8, fontweight="bold", va="center", zorder=9)
            ax.text(28, 166, c_title, color="#1F2D3D", fontsize=17.2, fontweight="bold", va="center", zorder=9)
            ax.text(28, 132, f"{p['airline']}  ｜  {format_short_date(p['dep_date'], p['ret_date'])}", color="#6B4926", fontsize=10.4, fontweight="bold", va="center", zorder=9)
            ax.add_patch(FancyBboxPatch((28, 66), 218, 38, boxstyle="round,pad=2,rounding_size=6", facecolor="#1F2D3D", edgecolor="#B07D4F", linewidth=1.6, zorder=8))
            ax.text(137, 85, f"2人機酒 ${p['pkg_2p_total']:,} ({ev['grade']}級)", color="#F4EFE6", fontsize=11.0, fontweight="bold", ha="center", va="center", zorder=9)

        else:
            # === THEME 4: 南洋海灣度假風（峴港・河內）===
            fig.patch.set_facecolor("#FAF7F0")
            ax.set_facecolor("#FAF7F0")
            xs = np.linspace(0, 600, 120)
            w1 = 96 + 10 * np.sin(xs / 42.0)
            ax.fill_between(xs, 0, w1, color="#8BC5CF", zorder=1)
            w2 = 52 + 8 * np.cos(xs / 38.0)
            ax.fill_between(xs, 0, w2, color="#F2DEC1", zorder=2)
            ax.add_patch(Circle((534, 206), 26, facecolor="#F4CF7B", edgecolor="none", zorder=2))
            ax.add_patch(Rectangle((402, 54), 124, 72, facecolor="#F4CF7B", edgecolor="#1F3438", linewidth=1.8, zorder=4))
            ax.add_patch(Polygon([[390, 126], [464, 166], [538, 126]], facecolor="#C96D3B", edgecolor="#1F3438", linewidth=1.8, zorder=5))
            ax.add_patch(Rectangle((446, 54), 36, 46, facecolor="#1E6B7B", edgecolor="#1F3438", linewidth=1.5, zorder=5))
            for lx, lcol in [(420, "#D9822B"), (508, "#E36E5A")]:
                ax.plot([lx, lx], [126, 108], color="#1F3438", linewidth=1.5, zorder=5)
                ax.add_patch(Ellipse((lx, 96), 18, 22, facecolor=lcol, edgecolor="#1F3438", linewidth=1.5, zorder=6))
            # Graceful Curved Coastal Palm Silhouette
            t_p = np.linspace(0, 1, 24)
            tx = 356 + 18 * t_p - 4 * (t_p ** 2)
            ty = 46 + 110 * t_p
            ax.plot(tx, ty, color="#8C6239", linewidth=5.2, solid_capstyle="round", zorder=4)
            top_x, top_y = tx[-1], ty[-1]
            for dx, dy, arch in [(-38, -10, 16), (-26, 16, 12), (24, 18, 12), (40, -6, 16), (-14, -22, 10)]:
                fx = top_x + dx * t_p
                fy = top_y + dy * t_p + arch * np.sin(np.pi * t_p)
                ax.plot(fx, fy, color="#3E7C59", linewidth=3.8, solid_capstyle="round", zorder=5)
            ax.add_patch(FancyBboxPatch((10, 10), 580, 235, boxstyle="round,pad=0,rounding_size=16", facecolor="none", edgecolor="#1E6B7B", linewidth=2.0, zorder=10))
            ax.add_patch(FancyBboxPatch((28, 198), 182, 25, boxstyle="round,pad=2,rounding_size=12", facecolor="#1E6B7B", edgecolor="none", zorder=8))
            ax.text(119, 210.5, f"{route['origin']} → {route['dest']}  海灣慢活", color="#FFFFFF", fontsize=9.8, fontweight="bold", ha="center", va="center", zorder=9)
            ax.text(30, 162, c_title, color="#1F3438", fontsize=17.5, fontweight="bold", va="center", zorder=9)
            cli_lbl = (p.get("climate") or {}).get("label", "乾爽度假季")
            ax.text(30, 130, f"{cli_lbl} ｜ {p['airline']}", color="#B8621B", fontsize=10.4, fontweight="bold", va="center", zorder=9)
            ax.add_patch(FancyBboxPatch((28, 76), 206, 36, boxstyle="round,pad=2,rounding_size=11", facecolor="#FFFFFF", edgecolor="#1E6B7B", linewidth=1.8, zorder=8))
            ax.text(131, 94, f"2人機酒 ${p['pkg_2p_total']:,} ({ev['grade']}級)", color="#1E6B7B", fontsize=11.0, fontweight="bold", ha="center", va="center", zorder=9)

        fig.savefig(rel_path, dpi=150)
        plt.close(fig)
        url = resolve_asset_url(rel_path, now_tw)
        generated[rk] = {"path": rel_path, "url": url}

    print(f"已產出 {len(generated)} 張主題式插畫 LINE 封面圖：{list(generated.keys())}")
    return generated


# ==========================================
# 11. LINE 旗艦 v6.1 登機證精品圖卡（和紙暖白 × 深松綠 × 陶土橘）
# ==========================================
def make_pill(text, bg_color, text_color):
    return {
        "type": "box",
        "layout": "vertical",
        "backgroundColor": bg_color,
        "cornerRadius": "10px",
        "paddingStart": "7px",
        "paddingEnd": "7px",
        "paddingTop": "2px",
        "paddingBottom": "2px",
        "flex": 0,
        "contents": [
            {"type": "text", "text": text, "color": text_color, "size": "xxs", "weight": "bold"}
        ],
    }


def build_price_gauge(real_cost, prev_min_real, real_target, real_market, grade):
    low_ref = min([v for v in (prev_min_real, real_cost, int(real_target * 0.85)) if v is not None])
    high_ref = max(int(real_market * 1.12), real_cost + 500, low_ref + 1000)
    ratio = (real_cost - low_ref) / (high_ref - low_ref)
    left_flex = max(5, min(95, int(round(ratio * 100))))
    right_flex = max(5, 100 - left_flex)

    bar_color = {"S": "#B85C38", "A": "#245953", "B": "#B68D40", "C": "#8B8680"}.get(grade, "#245953")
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
                "height": "6px",
                "cornerRadius": "3px",
                "backgroundColor": "#E8E2D8",
                "alignItems": "center",
                "contents": [
                    {"type": "box", "layout": "vertical", "flex": left_flex, "height": "6px", "backgroundColor": bar_color, "contents": [{"type": "filler"}]},
                    {"type": "box", "layout": "vertical", "width": "6px", "height": "6px", "cornerRadius": "3px", "backgroundColor": "#1C232B", "flex": 0, "contents": [{"type": "filler"}]},
                    {"type": "box", "layout": "vertical", "flex": right_flex, "height": "6px", "backgroundColor": "#E8E2D8", "contents": [{"type": "filler"}]},
                ],
            },
            {
                "type": "box",
                "layout": "horizontal",
                "contents": [
                    {"type": "text", "text": low_lbl, "size": "xxs", "color": "#78716C", "flex": 1, "adjustMode": "shrink-to-fit"},
                    {"type": "text", "text": f"目標${real_target:,}", "size": "xxs", "color": "#1C232B", "weight": "bold", "align": "center", "flex": 1, "adjustMode": "shrink-to-fit"},
                    {"type": "text", "text": f"行情${real_market:,}", "size": "xxs", "color": "#78716C", "align": "end", "flex": 1, "adjustMode": "shrink-to-fit"},
                ],
            },
        ],
    }


def build_leave_calendar_strip(dep_str, ret_str):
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
            "backgroundColor": "#FDECE6" if is_off else "#EFECE6",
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
                    "color": "#A94424" if is_off else "#4A4843",
                }
            ],
        })
    if days > limit:
        cells.append({"type": "text", "text": f"+{days - limit}", "size": "xxs", "color": "#78716C", "flex": 0, "gravity": "center"})

    return {"type": "box", "layout": "horizontal", "spacing": "xs", "margin": "xs", "contents": cells}


def _signal_emoji_label(sig):
    if sig == "buy":
        return "🟢鎖票"
    if sig == "watch":
        return "🟡觀察"
    return "⚪盤整"


def _fmt_delta_prev(item):
    if item.get("is_record_low"):
        return "🆕史低"
    dp = (item.get("quant") or {}).get("delta_prev")
    if dp is None:
        return "新進榜"
    if dp < 0:
        return f"↘-${abs(int(dp)):,}"
    if dp > 0:
        return f"↗+${int(dp):,}"
    return "持平"


def _build_route_deeplink(dashboard_url, route_key, pax=2):
    base = (dashboard_url or "").split("?")[0].split("#")[0].rstrip("/")
    if not base.startswith("http"):
        return ""
    sep = "/" if not base.endswith(".html") else ""
    return f"{base}{sep}?route={route_key}&pax={int(pax)}"


def build_daily_rank_overview(
    ranked_items, missions_status, coverage_hit, coverage_total,
    core_hit, core_total, cb, quota_left, line_quota_str,
    updated_at, fx_rates, dashboard_url, now_tw, fsc_ranking=None,
):
    """v8.3.1 Bubble 0：每日分數排名總覽卡（任務進度＋Top 5 降冪去倒掛＋傳航入手推薦 Top 3＋系統健康一行摘要）。"""
    mmdd = now_tw.strftime("%m/%d")
    wd = WEEKDAYS_ZH[now_tw.weekday()]
    core_pct = round(core_hit / core_total * 100) if core_total else 0
    cov_warn = "⚠️" if core_pct < 50 else ""
    daily_b = cb.get("daily_budget", 0)
    q_txt = str(quota_left) if quota_left is not None else "N/A"

    body_contents = []

    # 🎯 鎖定任務進度
    active_m = [m for m in (missions_status or []) if m.get("status") != "booked"]
    m_lines = []
    for m in active_m[:2]:
        b = m.get("best")
        if b:
            diff = b.get("diff_target")
            if diff is None:
                diff_txt = ""
            elif diff <= 0:
                diff_txt = f" 省${abs(diff):,}"
            else:
                diff_txt = f" 差${diff:,}"
            m_lines.append(f"• {m['title'][:10]}：{b['score']:.0f}分｜${b['pkg_total']:,}{diff_txt}")
        else:
            m_lines.append(f"• {m['title'][:10]}：今日暫無命中")
    if not m_lines:
        m_lines.append("• 目前無進行中狙擊任務")

    body_contents.extend([
        {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#F7F4EF",
            "cornerRadius": "8px",
            "paddingAll": "7px",
            "contents": [
                {"type": "text", "text": "🎯 鎖定任務進度", "size": "xxs", "weight": "bold", "color": "#245953"},
                {"type": "text", "text": "\n".join(m_lines), "size": "xxs", "color": "#1C232B", "wrap": True, "margin": "xs"},
            ],
        },
        {"type": "text", "text": "🏆 今日分數排名 Top 5", "size": "xs", "weight": "bold", "color": "#B85C38", "margin": "xs"},
    ])

    top5 = ranked_items[:5]
    if not top5:
        body_contents.append({"type": "text", "text": "• 今日暫無有效直飛報價", "size": "xxs", "color": "#78716C"})
    else:
        for idx, it in enumerate(top5, 1):
            r, p, ev = it["route"], it["primary"], it["eval"]
            fi = it.get("fsc_info") or {}
            fv = fi.get("fsc_verdict", "")
            fsp = int(fi.get("fsc_spread") or 0)
            sig_lbl = _signal_emoji_label(ev.get("action_signal", "hold"))
            dp_lbl = _fmt_delta_prev(it)
            tq_lbl = ev.get("time_quality_label", "一般時段")
            early_tag = " 🌙早班" if (ev.get("is_early_flight") and r["origin"] == "TPE") else ""
            if fv == "fsc_direct":
                fsc_tag = " ✈️傳航"
            elif fv == "lcc_win" and fsp > 0:
                fsc_tag = f" 省傳航${fsp / 1000:.1f}K"
            elif fv == "fsc_better":
                fsc_tag = " 差傳航少"
            elif fv == "lcc_inverted":
                fsc_tag = " ⚠️倒掛"
            else:
                fsc_tag = ""
            row_line1 = f"{idx}. {r['origin_name']}➔{r['name']}｜{ev['score']:.0f}分 {sig_lbl}{fsc_tag}"
            row_line2 = f"   ${p['cost']['real_cost']:,} ({dp_lbl})｜{p['airline'][:5]}・{p['trip_days']}天・{tq_lbl}{early_tag}"
            body_contents.append({
                "type": "box",
                "layout": "vertical",
                "spacing": "none",
                "margin": "xs",
                "contents": [
                    {"type": "text", "text": row_line1, "size": "xxs", "weight": "bold", "color": "#1C232B", "adjustMode": "shrink-to-fit"},
                    {"type": "text", "text": row_line2, "size": "xxs", "color": "#57534E", "adjustMode": "shrink-to-fit"},
                ],
            })

    # ✈️ 傳航入手推薦 Top 3
    fsc_list = fsc_ranking if fsc_ranking is not None else build_fsc_ranking(ranked_items)
    if fsc_list:
        f_lines = []
        for fi_item in fsc_list[:3]:
            fv = fi_item.get("fsc_verdict")
            if fv == "fsc_direct":
                ref_txt = f"{fi_item['airline'][:4]}${fi_item['real_cost']:,}"
            else:
                ref_txt = f"改買傳航約${int(fi_item.get('fsc_ref_price') or 0):,}"
            f_lines.append(f"• {fi_item['origin_name']}➔{fi_item['name']}：{ref_txt}（{fi_item['fsc_value_score']:.0f}分）")
        body_contents.append({
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#E4F1EE",
            "cornerRadius": "8px",
            "paddingAll": "7px",
            "margin": "xs",
            "contents": [
                {"type": "text", "text": "✈️ 傳航入手推薦 Top 3", "size": "xxs", "weight": "bold", "color": "#1E5650"},
                {"type": "text", "text": "\n".join(f_lines), "size": "xxs", "color": "#1C232B", "wrap": True, "margin": "xs"},
            ],
        })

    fx_line = format_fx_banner(fx_rates)
    health_line = f"{cov_warn}覆蓋 {coverage_hit}/{coverage_total}｜SerpApi 剩 {q_txt}(配額{daily_b})｜LINE {line_quota_str}"
    body_contents.extend([
        {"type": "separator", "margin": "xs", "color": "#E5DDD0"},
        {"type": "text", "text": f"⚙️ {health_line}", "size": "xxs", "color": "#A94424" if cov_warn else "#78716C", "wrap": True},
    ])
    if fx_line:
        body_contents.append({"type": "text", "text": f"匯率｜{fx_line}", "size": "xxs", "color": "#245953", "adjustMode": "shrink-to-fit"})

    top1_key = top5[0]["key"] if top5 else ""
    cta_uri = _build_route_deeplink(dashboard_url, top1_key, 2) if top1_key else (dashboard_url or "")
    footer_contents = []
    if cta_uri and cta_uri.startswith("http"):
        footer_contents.append({
            "type": "button",
            "style": "primary",
            "color": "#245953",
            "height": "sm",
            "action": {"type": "uri", "label": f"直達首選 {top5[0]['route']['name']}" if top5 else "開啟旅行戰情室", "uri": cta_uri},
        })
    footer_contents.append({
        "type": "text",
        "text": f"v8.3.1 日報 {updated_at} ｜ 單則 Carousel 直送",
        "size": "xxs",
        "color": "#A8A29E",
        "align": "center",
    })

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#1C232B",
            "paddingAll": "11px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "contents": [
                        {"type": "text", "text": "DAILY SCORE RANKING", "color": "#C8A97E", "size": "xxs", "weight": "bold"},
                        {"type": "text", "text": f"✈️ 機票戰情日報（{mmdd} 週{wd}）", "color": "#FFFFFF", "weight": "bold", "size": "sm", "adjustMode": "shrink-to-fit"},
                    ],
                },
                make_pill(cb.get("label", "配速"), "#2C3744", "#F7F4EF"),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "11px",
            "backgroundColor": "#FFFFFF",
            "contents": body_contents,
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "9px",
            "backgroundColor": "#FAF8F5",
            "contents": footer_contents,
        },
    }


def assemble_daily_line_carousel(
    all_evaluated, missions_status, coverage_hit, coverage_total,
    core_hit, core_total, cb, quota_left, line_quota_str,
    updated_at, fx_rates, dashboard_url, hero_cards_map, now_tw,
    max_bytes=MAX_FLEX_CAROUSEL_BYTES, fsc_ranking=None,
):
    """v8.3.1 嚴格產出單一 1 則 LINE Flex Carousel（<= 6 張 bubble 且 < 44 KB，Top 5 自動將 lcc_inverted 降排）。"""
    ranked = sorted(
        all_evaluated or [],
        key=lambda x: (
            1 if (x.get("fsc_info") or {}).get("fsc_verdict") == "lcc_inverted" else 0,
            -x["eval"]["score"],
        ),
    )
    card0 = build_daily_rank_overview(
        ranked, missions_status, coverage_hit, coverage_total,
        core_hit, core_total, cb, quota_left, line_quota_str,
        updated_at, fx_rates, dashboard_url, now_tw, fsc_ranking=fsc_ranking,
    )
    alt_text = f"✈️ 機票戰情日報（{now_tw.strftime('%m/%d')}）｜今日 Top {min(5, len(ranked))} ＆ 傳航推薦 Top 3"
    for top_n in (5, 4, 3, 2, 1, 0):
        route_bubbles = [
            build_flight_bubble(
                x, updated_at, quota_left, line_quota_str, dashboard_url,
                (hero_cards_map or {}).get(x["key"], {}).get("url", ""),
            )
            for x in ranked[:top_n]
        ]
        msg = {
            "type": "flex",
            "altText": alt_text,
            "contents": {"type": "carousel", "contents": [card0, *route_bubbles]},
        }
        _, size = _encode_compact_json(msg)
        if size <= max_bytes or top_n == 0:
            return [msg]
    return [msg]


def build_card0_overview(
    all_evaluated, windows, dur_label, coverage_hit, coverage_total,
    sniper_report, cb, quota_left, line_quota_str, updated_at,
    fx_rates, dashboard_url, chart_url
):
    cov_pct = round(coverage_hit / coverage_total * 100) if coverage_total else 0
    win_str = "/".join([f"{w['month']}月" for w in windows]) or "略過"
    proj_str = f"+{cb['projected_end']}" if isinstance(cb["projected_end"], int) and cb["projected_end"] >= 0 else str(cb["projected_end"])
    fx_line = format_fx_banner(fx_rates)

    champ_line1 = "今日無有效直飛報價"
    champ_line2 = ""
    if all_evaluated:
        champ = max(all_evaluated, key=lambda x: x["eval"]["score"])
        r, p = champ["route"], champ["primary"]
        champ_line1 = f"{r['origin_name']} ✈ {r['name']}｜{champ['eval']['grade']}級・{p['travel_window']['short']}"
        champ_line2 = f"單人落地 ${p['cost']['real_cost']:,} ｜ 2人機+酒 ${p['pkg_2p_total']:,}"

    eval_map = {x["key"]: x for x in all_evaluated}
    vip_lines = []
    for vk in VIP_KEYS:
        r = ROUTES[vk]
        item = eval_map.get(vk)
        if item:
            p, ev = item["primary"], item["eval"]
            vip_lines.append(f"• {r['name']}：機${p['cost']['real_cost']:,}｜2人機酒${p['pkg_2p_total']:,} ({ev['grade']})")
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
        watch_lines.append("• 所有掃描航線皆已進入質感甜價區")

    sniper_stat = f"補狙 {len(sniper_report['hits'])}/{len(sniper_report['attempted'])}" if sniper_report["attempted"] else "補狙待命"

    body_contents = [
        {"type": "text", "text": f"{win_str}（{dur_label}）｜覆蓋 {coverage_hit}/{coverage_total} ({cov_pct}%)", "size": "xxs", "color": "#1C232B", "weight": "bold", "wrap": True},
        {"type": "text", "text": f"Serp 剩 {quota_left if quota_left is not None else 'N/A'}（至{cb.get('next_renewal', '重置')[5:]}估 {proj_str}）｜{sniper_stat}", "size": "xxs", "color": "#78716C", "wrap": True},
    ]
    if fx_line:
        body_contents.append({"type": "text", "text": f"匯率參考｜{fx_line}", "size": "xxs", "color": "#245953", "weight": "bold", "wrap": True})

    body_contents.extend([
        {"type": "separator", "margin": "xs", "color": "#E5DDD0"},
        {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#F7F4EF",
            "cornerRadius": "8px",
            "paddingAll": "9px",
            "contents": [
                {"type": "text", "text": "TODAY'S PICK・本日質感首選", "size": "xxs", "weight": "bold", "color": "#B85C38"},
                {"type": "text", "text": champ_line1, "size": "xs", "weight": "bold", "color": "#1C232B", "adjustMode": "shrink-to-fit", "margin": "xs"},
                *([{"type": "text", "text": champ_line2, "size": "xs", "weight": "bold", "color": "#245953", "adjustMode": "shrink-to-fit"}] if champ_line2 else []),
            ],
        },
        {"type": "text", "text": "VIP 航點快覽（北九州・大分・小松）", "size": "xxs", "weight": "bold", "color": "#245953", "margin": "xs"},
        {"type": "text", "text": "\n".join(vip_lines), "size": "xxs", "color": "#44403C", "wrap": True},
        {"type": "separator", "margin": "xs", "color": "#E5DDD0"},
        {"type": "text", "text": "準達標觀察（距目標最近）", "size": "xxs", "weight": "bold", "color": "#78716C"},
        {"type": "text", "text": "\n".join(watch_lines), "size": "xxs", "color": "#57534E", "wrap": True},
    ])

    footer_contents = []
    if dashboard_url and dashboard_url.startswith("http"):
        footer_contents.append({
            "type": "button",
            "style": "primary",
            "color": "#245953",
            "height": "sm",
            "action": {"type": "uri", "label": "開啟旅行戰情室 (2-5人)", "uri": dashboard_url},
        })
    footer_contents.append({
        "type": "text",
        "text": f"{updated_at} ｜ 住宿基準 $3-5K ｜ LINE {line_quota_str}",
        "size": "xxs",
        "color": "#A8A29E",
        "align": "center",
        "adjustMode": "shrink-to-fit",
    })

    bubble = {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#1C232B",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "contents": [
                        {"type": "text", "text": "TRAVEL CONCIERGE", "color": "#C8A97E", "size": "xxs", "weight": "bold"},
                        {"type": "text", "text": "台中出發・質感機酒總覽", "color": "#FFFFFF", "weight": "bold", "size": "sm", "adjustMode": "shrink-to-fit"},
                    ],
                },
                make_pill(cb["label"], "#2C3744", "#F7F4EF"),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "12px",
            "backgroundColor": "#FFFFFF",
            "contents": body_contents,
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "10px",
            "backgroundColor": "#FAF8F5",
            "contents": footer_contents,
        },
    }

    if chart_url and chart_url.startswith("https://"):
        bubble["hero"] = {
            "type": "image",
            "url": chart_url,
            "size": "full",
            "aspectRatio": "4:5",
            "aspectMode": "cover",
        }
        if dashboard_url and dashboard_url.startswith("http"):
            bubble["hero"]["action"] = {"type": "uri", "uri": dashboard_url}

    return bubble


def build_card1_curation_digest(all_evaluated, curation_cities):
    """填補 Card 1 下半留白：呈現 2 座焦點策展城【嚴選食・淨心社・地酒】預告"""
    if not curation_cities:
        return []
    curated_hits = [x for x in sorted(all_evaluated, key=lambda z: z["eval"]["score"], reverse=True) if x["key"] in curation_cities]
    picks = [x["key"] for x in curated_hits[:2]]
    if len(picks) < 2:
        for fallback_k in ("NRT", "TAK", "NGO", "KMJ"):
            if fallback_k in curation_cities and fallback_k not in picks:
                picks.append(fallback_k)
            if len(picks) >= 2:
                break
    lines = []
    for ck in picks:
        c = curation_cities[ck]
        th = (c.get("studio") or {}).get("theme_label", "")
        r0 = (c.get("table_restaurants") or [{}])[0].get("name", "").split("（")[0]
        s0 = (c.get("shrines_sanctuary") or [{}])[0].get("name", "").split("（")[0]
        j0 = (c.get("local_sake") or [{}])[0].get("name", "").split("（")[0]
        lines.append(f"• {c['city_zh']}({th[:4]})：{r0}｜{s0}｜{j0[:9]}")
    if not lines:
        return []
    return [
        {"type": "separator", "margin": "xs", "color": "#E5DDD0"},
        {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": "#F4EFE6",
            "cornerRadius": "8px",
            "paddingAll": "9px",
            "contents": [
                {"type": "text", "text": "本週風物策展預告（食・社・地酒）", "size": "xxs", "weight": "bold", "color": "#8C5E35"},
                {"type": "text", "text": "\n".join(lines), "size": "xxs", "color": "#44403C", "wrap": True, "margin": "xs"},
            ],
        },
    ]


def build_card1_weekly_summary(weekly_summary, arbitrage_pairs, updated_at, dashboard_url, all_evaluated=None, curation_cities=None):
    """Card 1：大盤量化與精品行程週報卡（溫濕度 + 跳水 Top 3 + 請假CP王 + 機酒地板王）"""
    ra = weekly_summary["region_avg"]

    def fmt_temp(val, name):
        if val is None:
            return f"{name}：累積中"
        arrow = "↘" if val < 0 else ("↗" if val > 0 else "→")
        mood = "可撿便宜" if val <= -3 else ("升溫觀望" if val >= 3 else "盤整")
        return f"{name}：{arrow} {val:+.1f}%（{mood}）"

    temp_lines = [
        fmt_temp(ra.get("jp"), "日本線 7日均價"),
        fmt_temp(ra.get("sea"), "越泰線 7日均價"),
    ]

    drop_lines = []
    for idx, d in enumerate(weekly_summary["top_drops"], 1):
        streak = f"・連跌{d['consecutive_drops']}天" if d["consecutive_drops"] >= 2 else ""
        drop_lines.append(f"{idx}. {d['label']} {d['momentum_pct']:+.1f}%（${d['real_cost']:,}{streak}）")
    if not drop_lines:
        drop_lines.append("• 本週暫無顯著跳水航線，持續監測中")

    highlights = []
    lk = weekly_summary.get("leave_king")
    if lk:
        highlights.append(f"• 請假 CP 王：{lk['label']}（請{lk['leave_days']}玩{lk['trip_days']}・{lk['date']}）")
    pk = weekly_summary.get("pkg_king")
    if pk:
        highlights.append(f"• 2人機酒地板：{pk['label']} ${pk['pkg_2p_total']:,}（含{pk['nights']}晚質感宿）")
    if arbitrage_pairs:
        p0 = arbitrage_pairs[0]
        highlights.append(f"• 台中vs桃園({p0['city']})：{p0['verdict']}")

    footer_contents = []
    if dashboard_url and dashboard_url.startswith("http"):
        footer_contents.append({
            "type": "button",
            "style": "secondary",
            "height": "sm",
            "action": {"type": "uri", "label": "看60天走勢與全家試算", "uri": dashboard_url},
        })
    footer_contents.append({
        "type": "text",
        "text": f"S級 {weekly_summary['s_count']} ・ A級 {weekly_summary['a_count']} ｜ {updated_at}",
        "size": "xxs",
        "color": "#A8A29E",
        "align": "center",
    })

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#245953",
            "paddingAll": "12px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "contents": [
                        {"type": "text", "text": "WEEKLY BRIEFING", "color": "#CBE3DF", "size": "xxs", "weight": "bold"},
                        {"type": "text", "text": "市場行情與行程亮點", "color": "#FFFFFF", "weight": "bold", "size": "sm"},
                    ],
                },
                make_pill("週報洞察", "#E4F1EE", "#1E5650"),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "sm",
            "paddingAll": "13px",
            "backgroundColor": "#FFFFFF",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "backgroundColor": "#F7F4EF",
                    "cornerRadius": "8px",
                    "paddingAll": "9px",
                    "contents": [
                        {"type": "text", "text": "區域均價動能（近 7 日）", "size": "xxs", "weight": "bold", "color": "#245953"},
                        {"type": "text", "text": "\n".join(temp_lines), "size": "xs", "color": "#1C232B", "wrap": True, "margin": "xs"},
                    ],
                },
                {"type": "text", "text": "本週跳水焦點 Top 3", "size": "xs", "weight": "bold", "color": "#B85C38"},
                {"type": "text", "text": "\n".join(drop_lines), "size": "xs", "color": "#44403C", "wrap": True},
                {"type": "separator", "margin": "xs", "color": "#E5DDD0"},
                {"type": "text", "text": "質感行程精選榜", "size": "xs", "weight": "bold", "color": "#1C232B"},
                {"type": "text", "text": "\n".join(highlights) if highlights else weekly_summary["best_window_text"], "size": "xxs", "color": "#44403C", "wrap": True},
                *build_card1_curation_digest(all_evaluated or [], curation_cities or {}),
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "10px",
            "backgroundColor": "#FAF8F5",
            "contents": footer_contents,
        },
    }


def build_flight_bubble(item, updated_at, quota_left, line_quota_str, dashboard_url="", hero_url=""):
    """登機證風格精品旅訊卡：100% 呈現單人落地機票 + 精品住宿 + 2人機酒全包"""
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
    nights = primary["nights"]
    hp = primary["hotel_price"]
    hs_lbl = primary["hotel_source_label"]
    pkg_2p = primary["pkg_2p_total"]
    tw = primary["travel_window"]
    is_tpe = route["origin"] == "TPE"

    landed_parts = []
    if cost["bag_cost"] > 0:
        landed_parts.append(f"含行李+{cost['bag_cost']:,}")
    if cost["tpe_cost"] > 0:
        landed_parts.append(f"含桃園+{cost['tpe_cost']:,}")
    ticket_note = f"票面 ${price:,}（{'・'.join(landed_parts) if landed_parts else '台中直飛含託運'}）"

    is_hot = ev["grade"] in ("S", "A")
    pkg_bg = "#FDECE6" if ev["grade"] == "S" else ("#E4F1EE" if ev["grade"] == "A" else "#F5EFE1")
    pkg_fg = "#A94424" if ev["grade"] == "S" else ("#1E5650" if ev["grade"] == "A" else "#8C6526")

    # 量化指標條
    q_parts = [f"低於行情 {ev['discount_pct']}%" if ev["discount_pct"] >= 0 else f"高於行情 {abs(ev['discount_pct'])}%"]
    if quant["pr_pct"] is not None:
        q_parts.append(f"PR{quant['pr_pct']}")
    elif prev_min_real is not None and not is_record_low:
        diff_min = real_cost - prev_min_real
        q_parts.append("平史低" if diff_min <= 0 else f"距史低+${diff_min:,}")
    if quant["momentum_pct"] is not None:
        mp = quant["momentum_pct"]
        if mp <= -1.5:
            q_parts.append(f"7日↘{abs(mp):.0f}%")
        elif mp >= 1.5:
            q_parts.append(f"7日↗{mp:.0f}%")
    if quant.get("consecutive_drops", 0) >= 2:
        q_parts.append(f"連跌{quant['consecutive_drops']}天")
    quant_line = " ｜ ".join(q_parts)

    price_block = []
    if is_record_low and prev_min_real is not None:
        price_block.append({"type": "text", "text": f"NEW LOW・破歷史真實新低（原 ${prev_min_real:,}）", "size": "xxs", "color": "#A94424", "weight": "bold"})
    elif cost["is_fsc_inversion"]:
        price_block.append({"type": "text", "text": "FSC DEAL・傳航倒掛（含託運比廉航划算）", "size": "xxs", "color": "#245953", "weight": "bold"})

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
                    "backgroundColor": "#F7F4EF",
                    "cornerRadius": "8px",
                    "paddingAll": "8px",
                    "contents": [
                        {"type": "text", "text": "單人真實落地", "size": "xxs", "color": "#78716C"},
                        {"type": "text", "text": f"${real_cost:,}", "size": "lg", "weight": "bold", "color": "#1C232B", "adjustMode": "shrink-to-fit"},
                        {"type": "text", "text": f"票面 ${price:,}", "size": "xxs", "color": "#78716C", "adjustMode": "shrink-to-fit"},
                    ],
                },
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "backgroundColor": pkg_bg,
                    "cornerRadius": "8px",
                    "paddingAll": "8px",
                    "contents": [
                        {"type": "text", "text": "2人機＋酒全包", "size": "xxs", "color": pkg_fg, "weight": "bold"},
                        {"type": "text", "text": f"${pkg_2p:,}", "size": "lg", "weight": "bold", "color": pkg_fg, "adjustMode": "shrink-to-fit"},
                        {"type": "text", "text": f"宿${hp:,}/晚({hs_lbl})", "size": "xxs", "color": pkg_fg, "adjustMode": "shrink-to-fit"},
                    ],
                },
            ],
        },
        build_price_gauge(real_cost, prev_min_real, ev["real_target"], ev["real_market"], ev["grade"]),
        {"type": "text", "text": ticket_note, "size": "xxs", "color": "#57534E", "adjustMode": "shrink-to-fit"},
        {"type": "text", "text": quant_line, "size": "xxs", "color": "#78716C", "adjustMode": "shrink-to-fit"},
    ])

    # 精選膠囊標籤（最多 3 個保持留白質感；若撞會考/畢典優先紅橘警示）
    pills = []
    if primary.get("school_conflict"):
        pills.append(make_pill(f"⚠{primary['school_conflict'].split('(')[0]}", "#FDECE6", "#A94424"))
    else:
        pills.append(make_pill(tw["short"], "#EFEBF3" if tw["code"] == "grad_mother_daughter" else "#EFECE6", "#584266" if tw["code"] == "grad_mother_daughter" else "#1C232B"))
    if route.get("priority"):
        pills.append(make_pill("VIP 精選", "#E4F1EE", "#1E5650"))
    leave = primary.get("leave_days")
    if leave is not None:
        if leave == 0:
            pills.append(make_pill("免請假", "#E4F1EE", "#1E5650"))
        else:
            pills.append(make_pill(f"請{leave}玩{trip_days}", "#F5EFE1", "#8C6526"))
    if primary.get("dest_peak"):
        pills.append(make_pill(primary["dest_peak"], "#FDECE6", "#A94424"))
    elif primary.get("is_expensive_hotel"):
        pills.append(make_pill("住宿>$5K", "#FDECE6", "#A94424"))
    elif primary.get("holiday"):
        pills.append(make_pill(primary["holiday"], "#FDECE6", "#A94424"))
    elif primary["source"] == "sniper":
        pills.append(make_pill("精準補狙", "#E4F1EE", "#1E5650"))

    lead_d = primary.get("lead_days", 999)
    cd_str = f"（倒數{lead_d}天）" if 0 <= lead_d <= 90 else ""
    date_text = f"{format_date_range(primary['dep_date'], primary['ret_date'])}{cd_str}"

    time_part = f"・{primary['time_slot']}" if primary.get("time_slot") else ""
    dur_part = f" ({primary['duration']})" if primary.get("duration") else ""
    airline_line = f"{primary['airline']} 直飛{time_part}{dur_part}"

    detail_contents = [
        {"type": "text", "text": date_text, "size": "xs", "color": "#1C232B", "weight": "bold", "wrap": True},
    ]
    leave_strip = build_leave_calendar_strip(primary["dep_date"], primary["ret_date"])
    if leave_strip:
        detail_contents.append(leave_strip)
    detail_contents.append({"type": "box", "layout": "horizontal", "spacing": "xs", "margin": "xs", "contents": pills[:3]})
    detail_contents.append({"type": "text", "text": airline_line, "size": "xs", "color": "#57534E", "margin": "xs", "wrap": True})

    # 明確呈現飯店明細與 $3,000-$5,000 預算檢核
    hotel_status = "高於$5K預算" if primary.get("is_expensive_hotel") else "符合$3-5K質感帶"
    detail_contents.append({
        "type": "text",
        "text": f"質感旅宿 ${hp:,}/晚（{hs_lbl}・{nights}晚合計 ${hp * nights:,}・{hotel_status}）",
        "size": "xxs",
        "color": "#A94424" if primary.get("is_expensive_hotel") else "#245953",
        "weight": "bold",
        "margin": "xs",
        "wrap": True,
    })

    if secondary:
        sec_date = format_short_date(secondary["dep_date"], secondary["ret_date"])
        detail_contents.append({
            "type": "text",
            "text": f"備選 {secondary['label']}：機${secondary['cost']['real_cost']:,}（{sec_date}）",
            "size": "xxs",
            "color": "#78716C",
            "margin": "xs",
            "wrap": True,
        })

    hotel_url = build_hotel_search_url(route["name"], primary["dep_date"], primary["ret_date"])
    t_spec = primary.get("theme_spec")
    theme_id = primary.get("theme_id", "")

    theme_layouts = {
        "storybook": {
            "body_bg": "#FFFCF6", "footer_bg": "#FDF5ED", "sep": "#EAD8CE",
            "banner_bg": "#FBE3DC", "banner_fg": "#9A4235",
            "banner_txt": "★ 繪本圓夢節奏｜5/16午飛虎航優先・平日雙園 DPA 避人潮",
            "curation_title": "東京風物筆記（壽司・明治神宮・選物）",
        },
        "onsen_zen": {
            "body_bg": "#FAF7F2", "footer_bg": "#F2EDE3", "sep": "#DED5C6",
            "banner_bg": "#E2F0EC", "banner_fg": "#1B4641",
            "banner_txt": "♨ 和風湯煙慢旅｜一日兩景留白・大浴場＆秘境公休自動防雷",
            "curation_title": "在地風物策展（餐桌・神社御守・秘境）",
        },
        "heritage_craft": {
            "body_bg": "#FFFDF9", "footer_bg": "#F2ECE1", "sep": "#D9CCB8",
            "banner_bg": "#EFE5D6", "banner_fg": "#6B4926",
            "banner_txt": "◆ 昭和工藝票券｜名城建築・文具殿堂・地酒微醺路線",
            "curation_title": "職人工藝選單（老舖・神宮・地酒文具）",
        },
        "tropical_resort": {
            "body_bg": "#FFFDF8", "footer_bg": "#F4EFE2", "sep": "#E2D7C3",
            "banner_bg": "#FDEBD2", "banner_fg": "#9A5513",
            "banner_txt": f"☀ 海灣三段慢活｜晨光看海・正午SPA避暑・黃昏海鮮（{(primary.get('climate') or {}).get('short', '度假季')}）",
            "curation_title": "南洋度假策展（海味・古剎・咖啡精釀）",
        },
    }
    t_lay = theme_layouts.get(theme_id)

    if t_spec:
        header_bg = t_spec.get("header_bg", "#1C232B")
        kicker_line = f"{route['origin']} ✈ {route['dest']} ｜ {t_spec.get('kicker', '').split('・')[-1]}"
        curation_bg = t_spec.get("soft_bg", "#F7F4EF")
        curation_accent = t_spec.get("accent", "#245953")
    else:
        header_bg = "#245953" if is_tpe else ("#1E6B7B" if route["region"] == "sea" else ("#4A3B5C" if route["region"] == "kr" else "#1C232B"))
        kicker_line = f"{route['origin']} ✈ {route['dest']}"
        curation_bg = "#F7F4EF"
        curation_accent = "#245953"

    body_bg = t_lay["body_bg"] if t_lay else "#FFFFFF"
    footer_bg = t_lay["footer_bg"] if t_lay else "#FAF8F5"
    sep_col = t_lay["sep"] if t_lay else "#E5DDD0"

    curation_lines = primary.get("curation_lines") or []
    advice_contents = []
    if t_lay and curation_lines:
        advice_contents.append({"type": "text", "text": t_lay["curation_title"], "size": "xxs", "color": curation_accent, "weight": "bold"})
        for cl in curation_lines[:4]:
            advice_contents.append({
                "type": "text",
                "text": cl,
                "size": "xxs",
                "color": curation_accent if cl.startswith("秘｜") else "#3F3B36",
                "weight": "bold" if cl.startswith(("食｜", "秘｜")) else "regular",
                "wrap": True,
            })
        advice_contents.append({"type": "separator", "margin": "xs", "color": sep_col})
    advice_contents.append({"type": "text", "text": ev["advice"], "size": "xxs", "color": "#57534E", "wrap": True})
    if not curation_lines and primary.get("curation_teaser"):
        advice_contents.append({"type": "text", "text": primary["curation_teaser"], "size": "xxs", "color": curation_accent, "weight": "bold", "wrap": True})

    studio_uri = f"{dashboard_url.rstrip('/')}/?city={item['key']}&mode=studio" if (primary.get("has_curation") and dashboard_url and dashboard_url.startswith("http")) else ""
    dl_5p = _build_route_deeplink(dashboard_url, item["key"], 5)
    dl_2p = _build_route_deeplink(dashboard_url, item["key"], 2)
    footer_btns = [
        {
            "type": "box",
            "layout": "horizontal",
            "spacing": "sm",
            "contents": [
                {
                    "type": "button",
                    "style": "primary",
                    "color": header_bg,
                    "height": "sm",
                    "flex": 1,
                    "action": {"type": "uri", "label": "查航班", "uri": primary["link"]},
                },
                {
                    "type": "button",
                    "style": "secondary",
                    "height": "sm",
                    "flex": 1,
                    "action": {"type": "uri", "label": "挑飯店", "uri": hotel_url},
                },
            ],
        }
    ]
    if dl_5p and dl_2p:
        footer_btns.append({
            "type": "box",
            "layout": "horizontal",
            "spacing": "sm",
            "contents": [
                {
                    "type": "button",
                    "style": "secondary",
                    "height": "sm",
                    "flex": 1,
                    "action": {"type": "uri", "label": "2人戰情", "uri": dl_2p},
                },
                {
                    "type": "button",
                    "style": "secondary",
                    "height": "sm",
                    "flex": 1,
                    "action": {"type": "uri", "label": "5人戰情", "uri": dl_5p},
                },
            ],
        })
    elif studio_uri:
        footer_btns.append({
            "type": "button",
            "style": "secondary",
            "height": "sm",
            "action": {"type": "uri", "label": f"開啟{route['name']}互動手冊", "uri": studio_uri},
        })

    body_items = []
    if t_lay:
        body_items.append({
            "type": "box",
            "layout": "vertical",
            "backgroundColor": t_lay["banner_bg"],
            "cornerRadius": "8px",
            "paddingStart": "8px",
            "paddingEnd": "8px",
            "paddingTop": "5px",
            "paddingBottom": "5px",
            "margin": "none",
            "contents": [
                {"type": "text", "text": t_lay["banner_txt"], "size": "xxs", "weight": "bold", "color": t_lay["banner_fg"], "wrap": True}
            ],
        })
    body_items.extend([
        *price_block,
        {"type": "separator", "margin": "sm", "color": sep_col},
        {"type": "box", "layout": "vertical", "margin": "sm", "spacing": "xs", "contents": detail_contents},
        {
            "type": "box",
            "layout": "vertical",
            "backgroundColor": curation_bg,
            "cornerRadius": "8px",
            "paddingAll": "8px",
            "margin": "sm",
            "spacing": "xs",
            "contents": advice_contents,
        },
    ])

    bubble = {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": header_bg,
            "paddingAll": "11px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "contents": [
                        {"type": "text", "text": kicker_line, "color": "#EFE3D0", "size": "xxs", "weight": "bold", "adjustMode": "shrink-to-fit"},
                        {"type": "text", "text": f"{route['origin_name']} ➔ {route['name']}", "color": "#FFFFFF", "weight": "bold", "size": "md", "adjustMode": "shrink-to-fit"},
                    ],
                },
                make_pill(ev["badge_text"], ev["badge_bg"], ev["badge_color"]),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "12px",
            "backgroundColor": body_bg,
            "contents": body_items,
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "10px",
            "backgroundColor": footer_bg,
            "contents": [
                *footer_btns,
                {
                    "type": "text",
                    "text": f"{updated_at} ｜ Serp 剩 {quota_left if quota_left is not None else 'N/A'} ｜ LINE {line_quota_str}",
                    "size": "xxs",
                    "color": "#A8A29E",
                    "align": "center",
                    "adjustMode": "shrink-to-fit",
                },
            ],
        },
    }

    if hero_url and hero_url.startswith("https://"):
        bubble["hero"] = {
            "type": "image",
            "url": hero_url,
            "size": "full",
            "aspectRatio": "600:255",
            "aspectMode": "cover",
        }
        if studio_uri:
            bubble["hero"]["action"] = {"type": "uri", "uri": studio_uri}

    return bubble


def build_clearance_urgent_bubble(alert_obj, updated_at, dashboard_url=""):
    """v6.1 清倉急單獨立單卡（陶土紅頂欄・剩餘席次・台中真實落地 vs 表面價・不可退改防雷條）"""
    d = alert_obj["deal"]
    bm = alert_obj["bench"]
    reasons = alert_obj["urgent_reasons"]

    origin_name = d.get("origin_name") or "桃園"
    origin_code = d.get("origin") or "TPE"
    dest_name = d.get("dest_name") or d.get("dest") or "日本"
    dest_code = d.get("dest") or "TYO"
    ret_dest_name = d.get("ret_dest_name") or ""
    ret_dest_code = d.get("ret_dest") or ""
    is_oj = bool(d.get("is_open_jaw") or (ret_dest_code and ret_dest_code != dest_code))

    route_title = (
        f"{origin_name} ➔ {dest_name}進 / {ret_dest_name or ret_dest_code}出"
        if is_oj
        else f"{origin_name} ➔ {dest_name}"
    )
    kicker = (
        f"FLASH OPEN-JAW・{origin_code}✈{dest_code}/{ret_dest_code}"
        if is_oj
        else f"FLASH CLEARANCE・{origin_code} ✈ {dest_code}"
    )

    price = int(d.get("price") or 0)
    real_cost = int(d.get("real_cost") or price)
    nights = int(d.get("nights") or max(int(d.get("trip_days") or 5) - 1, 1))
    trip_days = int(d.get("trip_days") or (nights + 1))
    hp = int(d.get("hotel_price") or bm["hotel_base"] or 3800)
    pkg_2p = real_cost * 2 + hp * nights

    seats = d.get("seats")
    seat_pill_txt = f"僅剩 {seats} 席" if seats is not None else "限量清倉"
    seat_pill_bg = "#FDECE6" if (seats is not None and int(seats) <= 3) else "#FEF3C7"
    seat_pill_fg = "#A94424" if (seats is not None and int(seats) <= 3) else "#92400E"

    dep_date = str(d.get("dep_date") or "")
    ret_date = str(d.get("ret_date") or "")
    date_line = format_date_range(dep_date, ret_date) if (dep_date and ret_date) else f"{dep_date}（{trip_days}天）"
    leave_days = calc_leave_days(dep_date, ret_date) if (dep_date and ret_date) else None

    fl_nos = d.get("flight_nos") or ""
    t_slot = d.get("time_slot") or ""
    airline_line = f"{d.get('airline') or '直飛航空'}{' ' + fl_nos if fl_nos else ''}{'・' + t_slot if t_slot else ''}"

    bag_note = d.get("bag_note") or ("含託運行李" if d.get("has_bag") else "未含託運(已加$2,200試算)")
    transfer_note = (
        "台中直飛免接駁"
        if origin_code == "RMQ"
        else f"已含{origin_name}接駁 +${int(d.get('transfer_cost') or 2200):,}/人"
    )
    source_name = d.get("source_name") or "清倉來源"
    source_url = d.get("source_url") or (dashboard_url if dashboard_url.startswith("http") else "https://www.alwaystravel.tw/clearance")

    pills = [make_pill(" ｜ ".join(reasons[:2]) or "達標急單", "#FDECE6", "#A94424")]
    if leave_days is not None:
        pills.append(make_pill("免請假" if leave_days == 0 else f"請{leave_days}玩{trip_days}", "#E4F1EE", "#1E5650"))
    if is_oj:
        pills.append(make_pill("不同點進出", "#EFEBF3", "#584266"))

    risk_parts = ["團體清倉票確認後不可退票、改期、換人"]
    if d.get("deadline"):
        risk_parts.append(f"截止：{d['deadline']}")
    if d.get("cash_only"):
        risk_parts.append("現金價")
    risk_parts.append("建議先確認有位再訂房")

    footer_btns = [
        {
            "type": "box",
            "layout": "horizontal",
            "spacing": "sm",
            "contents": [
                {
                    "type": "button",
                    "style": "primary",
                    "color": "#A94424",
                    "height": "sm",
                    "flex": 1,
                    "action": {"type": "uri", "label": f"看{source_name[:5]}", "uri": source_url},
                },
                *(
                    [{
                        "type": "button",
                        "style": "secondary",
                        "height": "sm",
                        "flex": 1,
                        "action": {"type": "uri", "label": "開戰情月曆", "uri": dashboard_url},
                    }]
                    if dashboard_url and dashboard_url.startswith("http")
                    else []
                ),
            ],
        },
        {
            "type": "text",
            "text": f"急單偵測 {updated_at} ｜ 來源：{source_name} ｜ 0 SerpApi 消耗",
            "size": "xxs",
            "color": "#A8A29E",
            "align": "center",
            "adjustMode": "shrink-to-fit",
        },
    ]

    return {
        "type": "bubble",
        "size": "kilo",
        "header": {
            "type": "box",
            "layout": "horizontal",
            "backgroundColor": "#A94424",
            "paddingAll": "11px",
            "alignItems": "center",
            "contents": [
                {
                    "type": "box",
                    "layout": "vertical",
                    "flex": 1,
                    "contents": [
                        {"type": "text", "text": kicker, "color": "#FDE3D7", "size": "xxs", "weight": "bold", "adjustMode": "shrink-to-fit"},
                        {"type": "text", "text": route_title, "color": "#FFFFFF", "weight": "bold", "size": "md", "adjustMode": "shrink-to-fit"},
                    ],
                },
                make_pill(seat_pill_txt, seat_pill_bg, seat_pill_fg),
            ],
        },
        "body": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "12px",
            "backgroundColor": "#FFFDF9",
            "contents": [
                {
                    "type": "box",
                    "layout": "horizontal",
                    "spacing": "sm",
                    "contents": [
                        {
                            "type": "box",
                            "layout": "vertical",
                            "flex": 1,
                            "backgroundColor": "#F7F4EF",
                            "cornerRadius": "8px",
                            "paddingAll": "8px",
                            "contents": [
                                {"type": "text", "text": "台中真實落地", "size": "xxs", "color": "#78716C"},
                                {"type": "text", "text": f"${real_cost:,}", "size": "lg", "weight": "bold", "color": "#A94424", "adjustMode": "shrink-to-fit"},
                                {"type": "text", "text": f"表面 ${price:,} (目標${bm['real_target']:,})", "size": "xxs", "color": "#78716C", "adjustMode": "shrink-to-fit"},
                            ],
                        },
                        {
                            "type": "box",
                            "layout": "vertical",
                            "flex": 1,
                            "backgroundColor": "#E4F1EE",
                            "cornerRadius": "8px",
                            "paddingAll": "8px",
                            "contents": [
                                {"type": "text", "text": "2人機＋酒估", "size": "xxs", "color": "#1E5650", "weight": "bold"},
                                {"type": "text", "text": f"${pkg_2p:,}", "size": "lg", "weight": "bold", "color": "#1E5650", "adjustMode": "shrink-to-fit"},
                                {"type": "text", "text": f"宿${hp:,}/晚×{nights}晚", "size": "xxs", "color": "#1E5650", "adjustMode": "shrink-to-fit"},
                            ],
                        },
                    ],
                },
                {"type": "box", "layout": "horizontal", "spacing": "xs", "margin": "xs", "contents": pills[:3]},
                {"type": "separator", "margin": "xs", "color": "#EADCD0"},
                {"type": "text", "text": date_line, "size": "xs", "color": "#1C232B", "weight": "bold", "wrap": True},
                {"type": "text", "text": airline_line, "size": "xs", "color": "#44403C", "wrap": True},
                {"type": "text", "text": f"行李／成本：{bag_note}｜{transfer_note}", "size": "xxs", "color": "#245953", "weight": "bold", "wrap": True},
                {
                    "type": "box",
                    "layout": "vertical",
                    "backgroundColor": "#FDECE6",
                    "cornerRadius": "8px",
                    "paddingAll": "7px",
                    "margin": "xs",
                    "contents": [
                        {"type": "text", "text": f"⚠ 防雷：{'；'.join(risk_parts)}", "size": "xxs", "color": "#9A3412", "weight": "bold", "wrap": True}
                    ],
                },
            ],
        },
        "footer": {
            "type": "box",
            "layout": "vertical",
            "spacing": "xs",
            "paddingAll": "10px",
            "backgroundColor": "#FAF4EE",
            "contents": footer_btns,
        },
    }


def verify_hero_image_accessible(url):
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
    """快速批次驗證 hero 圖片可讀性：首張等待 CDN 同步，後續單次輕量檢查避免拖慢推播"""
    cdn_warmed = False
    for msg in messages:
        if msg.get("type") != "flex":
            continue
        bubbles = msg.get("contents", {}).get("contents", [])
        for b in bubbles:
            hero = b.get("hero")
            if hero and hero.get("type") == "image":
                url = hero.get("url", "")
                ok = False
                if cdn_warmed:
                    try:
                        ok = requests.head(url, timeout=6, allow_redirects=True).status_code == 200
                    except Exception:
                        ok = False
                else:
                    ok = verify_hero_image_accessible(url)
                    if ok:
                        cdn_warmed = True
                if not ok:
                    print(f"  ↳ 圖片網址暫無法公開存取（{url.split('/')[-1]}），已自動移除 hero 避免破圖。")
                    b.pop("hero", None)


def _encode_compact_json(obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return raw, len(raw)


def _split_carousel_message(msg, max_bytes=MAX_FLEX_CAROUSEL_BYTES):
    contents = msg.get("contents") or {}
    if contents.get("type") != "carousel":
        return [msg]

    bubbles = list(contents.get("contents") or [])
    if not bubbles:
        return []

    def build_msg(chunk):
        return {
            "type": "flex",
            "altText": msg.get("altText", "台中機票質感戰情室"),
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
    all_evaluated, weekly_summary, arbitrage_pairs, open_jaw_pairs, fx_rates, windows, dur_label,
    cb, health_payload, now_tw, clearance_bundle=None, missions_status=None, fsc_ranking=None
):
    routes_data = []
    for x in sorted(all_evaluated, key=lambda z: z["eval"]["score"], reverse=True):
        r = x["route"]
        p = x["primary"]
        ev = x["eval"]
        q = x["quant"]
        fi = x.get("fsc_info") or {}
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
            "action_signal": ev.get("action_signal", "hold"),
            "time_quality_label": ev.get("time_quality_label", "一般時段"),
            "time_quality_score": ev.get("time_quality_score", 0),
            "is_early_flight": bool(ev.get("is_early_flight")),
            "price": p["price"],
            "real_cost": p["cost"]["real_cost"],
            "real_cost_5p": p["cost"].get("real_cost_5p", p["cost"]["real_cost"]),
            "bag_cost": p["cost"]["bag_cost"],
            "bag_cost_5p": p["cost"].get("bag_cost_5p", p["cost"]["bag_cost"]),
            "tpe_car_total": p["cost"].get("tpe_car_total", 0),
            "tpe_cost": p["cost"]["tpe_cost"],
            "tpe_cost_5p": p["cost"].get("tpe_cost_5p", p["cost"]["tpe_cost"]),
            "is_fsc": p["cost"]["is_fsc"],
            "is_fsc_inversion": p["cost"]["is_fsc_inversion"],
            "fsc_benchmark": fi.get("fsc_benchmark", get_fsc_benchmark(r)),
            "fsc_ref_price": fi.get("fsc_ref_price", get_fsc_benchmark(r)),
            "fsc_ref_source": fi.get("fsc_ref_source", "benchmark"),
            "fsc_spread": fi.get("fsc_spread", 0),
            "fsc_verdict": fi.get("fsc_verdict", "fsc_direct" if p["cost"]["is_fsc"] else "lcc_win"),
            "fsc_value_score": fi.get("fsc_value_score", 0.0),
            "switched_from_inverted_lcc": bool(fi.get("switched_from_inverted_lcc")),
            "best_fsc_quote": fi.get("best_fsc_quote"),
            "real_target": ev["real_target"],
            "real_market": ev["real_market"],
            "discount_pct": ev["discount_pct"],
            "prev_min_real": x["prev_min_real"],
            "is_record_low": x["is_record_low"],
            "delta_prev": q.get("delta_prev"),
            "pr_pct": q["pr_pct"],
            "momentum_pct": q["momentum_pct"],
            "consecutive_drops": q["consecutive_drops"],
            "dep_date": p["dep_date"],
            "ret_date": p["ret_date"],
            "trip_days": p["trip_days"],
            "nights": p["nights"],
            "lead_days": p.get("lead_days"),
            "leave_days": p.get("leave_days"),
            "airline": p["airline"],
            "duration": p.get("duration", ""),
            "time_slot": p.get("time_slot", ""),
            "is_ref_time": p.get("is_ref_time", False),
            "hotel_price": p["hotel_price"],
            "hotel_source": p["hotel_source"],
            "hotel_source_label": p["hotel_source_label"],
            "has_peak_night": bool(p.get("has_peak_night")),
            "peak_nights_count": int(p.get("peak_nights_count", 0) or 0),
            "is_expensive_hotel": p["is_expensive_hotel"],
            "in_sweet_spot": p["in_sweet_spot"],
            "pkg_2p_total": p["pkg_2p_total"],
            "travel_window": p["travel_window"],
            "school_conflict": p.get("school_conflict"),
            "has_curation": bool(p.get("has_curation")),
            "curation_teaser": p.get("curation_teaser", ""),
            "holiday": p.get("holiday"),
            "dest_peak": p.get("dest_peak"),
            "source": p["source"],
            "fetched_at": p.get("fetched_at") or now_tw.strftime("%Y-%m-%d %H:%M"),
            "stale_days": int(p.get("stale_age_days", 0) or 0) if p.get("source") == "stale_cache" else 0,
            "label": p["label"],
            "advice": ev["advice"],
            "climate": p.get("climate"),
            "carrier_compare": p.get("carrier_compare", ""),
            "flight_url": p["link"],
            "hotel_url": build_hotel_search_url(r["name"], p["dep_date"], p["ret_date"]),
            "hotel_family_url": build_family_hotel_url(r["name"], p["dep_date"], p["ret_date"]),
        })

    return {
        "schema_version": 6,
        "updated_at": now_tw.strftime("%Y-%m-%d %H:%M"),
        "cost_model": {
            "lcc_baggage": LCC_BAGGAGE_COST,
            "lcc_bag_5p_out_40kg": LCC_BAG_5P_OUT_40KG,
            "lcc_bag_5p_ret_60kg": LCC_BAG_5P_RET_60KG,
            "lcc_bag_5p_total": LCC_BAG_5P_TOTAL,
            "tpe_car_fuel_toll": TPE_CAR_ROUNDTRIP_FUEL_TOLL,
            "tpe_parking_per_day": TPE_PARKING_PER_DAY,
            "tpe_transfer": TPE_TRANSFER_COST,
            "tpe_time_penalty": TPE_TIME_PENALTY,
            "tpe_total": TPE_TOTAL_PENALTY,
            "hotel_budget_min": HOTEL_BUDGET_MIN,
            "hotel_budget_max": HOTEL_BUDGET_MAX,
            "default_travelers": TRAVELERS,
        },
        "fx_rates": fx_rates,
        "windows": [w["label"] for w in windows],
        "duration_bucket": dur_label,
        "circuit_breaker": cb,
        "missions_status": missions_status or [],
        "fsc_ranking": fsc_ranking if fsc_ranking is not None else build_fsc_ranking(all_evaluated),
        "weekly_summary": weekly_summary,
        "arbitrage": arbitrage_pairs,
        "open_jaw": open_jaw_pairs,
        "clearance_deals": (clearance_bundle or {}).get("deals", []),
        "clearance_plans": (clearance_bundle or {}).get("plan_deals", []),
        "clearance_sources": (clearance_bundle or {}).get("sources", []),
        "health": health_payload,
        "routes": routes_data,
        "route_meta": {
            k: {
                "origin_name": r["origin_name"],
                "name": r["name"],
                "region": r["region"],
                "priority": bool(r.get("priority")),
                "hotel_baseline": BOUTIQUE_HOTEL_BASELINE.get(k, 3800),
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
    curation_cities = load_travel_curation()
    missions = load_missions()
    sent_records = ledger["sent"]
    stats = ledger["stats"]

    effective_mode = "daily" if PUSH_MODE == "auto" else PUSH_MODE

    quota_before = get_serpapi_remaining_quota()
    cb = evaluate_circuit_breaker(quota_before, now_tw)
    print(
        f"模式：{effective_mode}（週{WEEKDAYS_ZH[now_tw.weekday()]}）｜"
        f"狀態：{cb['label']}（Serp 剩 {quota_before}｜今日配額 {cb.get('daily_budget', 0)}｜狙擊上限 {cb.get('sniper_cap', 0)}）"
    )

    metrics = {"api_calls": 0, "retries": 0, "engines_used": []}
    sniper_report = {"attempted": [], "hits": []}
    forward_raw = {}
    existing_fc = load_forward_calendar()
    seed_forward_raw_from_existing(forward_raw, existing_fc, [], ledger, now_tw)
    try:
        if TRAVELPAYOUTS_TOKEN:
            results, windows, dur_label, active_keys = fetch_travelpayouts_wide(now_tw, cb["windows"], metrics, stats, forward_raw=forward_raw)
            metrics["engines_used"].append(f"Travelpayouts免費廣掃({metrics.get('tp_hits', 0)}城)")
            print(f"🌐 已啟用 Travelpayouts 8線併發廣掃：命中 {metrics.get('tp_hits', 0)} 城（黑名單略過 {metrics.get('tp_skipped', 0)} 城，消耗 0 次 SerpApi！）")
            if cb.get("daily_budget", 0) >= 2 and SERPAPI_API_KEY:
                explore_cb = {
                    **cb,
                    "windows": 1,
                    "run_rmq_global": bool(cb.get("run_rmq_global")),
                    "run_tpe_global": bool(cb.get("run_tpe_global")),
                }
                exp_results, _, _, exp_active = fetch_wide_explore(now_tw, explore_cb, metrics)
                active_keys.update(exp_active)
                for rk, wmap in exp_results.items():
                    for wk, cand in wmap.items():
                        prev_c = results[rk].get(wk)
                        if prev_c is None or cand["_sort_cost"] < prev_c["_sort_cost"]:
                            results[rk][wk] = cand
                metrics["engines_used"].append("SerpApi雙廣掃(RMQ+TPE)")
            if cb.get("sniper_cap", 0) > 0 and SERPAPI_API_KEY:
                sniper_report = run_precision_sniper(results, stats, now_tw, cb["sniper_cap"], metrics, active_keys, missions=missions)
                metrics["engines_used"].append(f"SerpApi精準核價({metrics['api_calls']}次)")
        elif cb.get("daily_budget", 0) > 0 and SERPAPI_API_KEY:
            results, windows, dur_label, active_keys = fetch_wide_explore(now_tw, cb, metrics)
            metrics["engines_used"].append(f"SerpApi廣掃({len(get_serpapi_key_pool())}組池)")
            sniper_report = run_precision_sniper(results, stats, now_tw, cb["sniper_cap"], metrics, active_keys, missions=missions)
        else:
            # 極省電保底（daily_budget == 0 且無 Travelpayouts）：僅沿用 7 天內有效 stale_cache
            windows = get_rolling_windows(now_tw, 1)
            dur_label = "極省電保底"
            results = {rk: {} for rk in ROUTES}
            active_keys = set(ROUTES.keys())
            metrics["engines_used"].append("極省電保底(7日快取)")
    except Exception as e:
        err_msg = f"⚠️ 機票雷達查詢異常（已重試 3 次）：{e}\n請檢查 GitHub Actions Log 或 SerpApi 狀態。"
        print(err_msg)
        send_line_text(err_msg)
        return

    all_evaluated = []
    pending_sent_updates = {}
    missed_routes = []

    for key, route in ROUTES.items():
        cands = list(results.get(key, {}).values())
        if not cands:
            stale_p = restore_stale_route_from_ledger(key, route, ledger, now_tw)
            if stale_p:
                cands = [stale_p]
                print(f"[{route['origin_name']}➔{route['name']}] 沿用 {stale_p['stale_age_days']}d 前快取（零額度保底）")
            else:
                if key in active_keys:
                    missed_routes.append(f"{route['origin_name']}➔{route['name']}")
                    print(f"[{route['origin_name']}➔{route['name']}] 本次無符合條件直飛報價")
                continue

        cands.sort(key=lambda x: x["_sort_cost"])
        primary, fsc_info = evaluate_fsc_spread_and_verdict(route, cands[0], cands)
        secondary = next((c for c in cands if c is not primary), None)

        # 補齊晚數、旅行情景與三層精品住宿成本（含 2027 週六/連假倍率）
        nights = max(primary.get("trip_days", 5) - 1, 1)
        primary["nights"] = nights
        primary["travel_window"] = classify_travel_window(primary["dep_date"], primary["ret_date"], primary.get("time_slot", ""), primary.get("airline", ""))
        primary["school_conflict"] = primary["travel_window"].get("conflict")
        hotel_info = resolve_boutique_hotel(key, route, primary, cands, ledger)
        primary.update(hotel_info)
        primary["pkg_2p_total"] = primary["cost"]["real_cost"] * 2 + primary["hotel_price"] * nights
        primary["climate"] = evaluate_climate_comfort(route["region"], route["dest"], primary["dep_date"])
        _cbund = build_curation_bundle(key, primary["dep_date"], primary["ret_date"], curation_cities)
        primary["curation_teaser"] = _cbund["teaser"]
        primary["curation_lines"] = _cbund["lines"]
        primary["theme_id"] = _cbund.get("theme_id", "")
        primary["theme_spec"] = _cbund["theme_spec"]
        primary["has_curation"] = key in curation_cities

        price = primary["price"]
        real_cost = primary["cost"]["real_cost"]

        prev_stat = stats.get(key, {})
        prev_min_real = prev_stat.get("min_real_cost")
        if prev_min_real is None and prev_stat.get("min_price") is not None:
            prev_min_real = calc_real_cost(route, prev_stat["min_price"], primary["airline"], primary.get("trip_days", 6))["real_cost"]

        is_record_low = prev_min_real is not None and real_cost < prev_min_real
        quant = update_series_and_quant(
            ledger, key, today_str, price, real_cost,
            primary["source"], primary.get("lead_days", 999),
            primary["hotel_price"], primary["hotel_source"],
            meta_snap=primary,
        )
        # Outlier Guard 若排除過極端值，以 clean_min_real 校正 prev_min_real 參考顯示
        if quant.get("outlier_filtered_count", 0) > 0 and quant.get("clean_min_real") is not None:
            prev_min_real = quant["clean_min_real"]
            is_record_low = real_cost < prev_min_real

        ev = score_and_grade(route, primary, is_record_low, quant, fsc_info=fsc_info)
        is_record_low = bool(ev.get("is_record_low_guarded", False))

        if primary.get("source") == "sniper":
            st_rk = stats.setdefault(key, {})
            if ev["discount_pct"] < -25:
                st_rk["high_price_streak"] = int(st_rk.get("high_price_streak", 0) or 0) + 1
            else:
                st_rk["high_price_streak"] = 0

        if primary.get("source") != "stale_cache" and (prev_min_real is None or real_cost < prev_min_real):
            upd = {
                "min_price": price,
                "min_real_cost": real_cost,
                "recorded_at": today_str,
            }
            if primary.get("dep_date") and str(primary["dep_date"]) > today_str:
                upd["dep_date"] = primary["dep_date"]
                upd["ret_date"] = primary["ret_date"]
            stats.setdefault(key, {}).update(upd)

        tag = " [史低]" if is_record_low else ""
        src_tag = " [補狙]" if primary["source"] == "sniper" else ""
        fsc_tag = f" [{fsc_info['fsc_verdict']}]" if fsc_info.get("fsc_verdict") else ""
        print(
            f"[{route['origin_name']}➔{route['name']}] {ev['grade']}({ev['score']}) "
            f"落地 ${real_cost:,}｜5人 ${primary['cost']['real_cost_5p']:,}｜宿 ${primary['hotel_price']:,}({primary['hotel_source_label']})｜"
            f"2人機酒 ${primary['pkg_2p_total']:,} [{ev['time_quality_label']}]{fsc_tag}{src_tag}{tag}"
        )

        item = {
            "key": key,
            "route": route,
            "primary": primary,
            "secondary": secondary,
            "eval": ev,
            "quant": quant,
            "fsc_info": fsc_info,
            "is_record_low": is_record_low,
            "prev_min_real": prev_min_real,
        }
        all_evaluated.append(item)

        flight_key = f"{key}_{primary['dep_date']}_{primary['ret_date']}"
        if primary.get("source") != "stale_cache" and (ev["grade"] in ("S", "A") or is_record_low):
            pending_sent_updates[flight_key] = {
                "price": price,
                "real_cost": real_cost,
                "sent_at": datetime.now(timezone.utc).isoformat(),
            }

    # v8.4 將當次 Explore / Sniper / primary（含實測房價）滾動併入 forward_calendar.json
    for rk_f, wmap_f in results.items():
        r_f = ROUTES.get(rk_f)
        if not r_f:
            continue
        for c_f in (wmap_f or {}).values():
            ingest_cand_into_forward_raw(forward_raw, rk_f, r_f, c_f, today_str)
    for ev_item in all_evaluated:
        p_ev = ev_item.get("primary") or {}
        if p_ev.get("source") != "stale_cache":
            live_hp = p_ev.get("hotel_price") if p_ev.get("hotel_source") == "live" else None
            ingest_cand_into_forward_raw(forward_raw, ev_item["key"], ev_item["route"], p_ev, today_str, live_hotel=live_hp)
    forward_cal = build_and_save_forward_calendar(
        forward_raw, now_tw, out_path=FORWARD_CALENDAR_FILE, default_cities=load_wall_default_cities()
    )
    print(f"📅 已更新 6 個月未來票價日曆：{FORWARD_CALENDAR_FILE}（{len(forward_cal.get('routes', {}))} 航線）")

    missions_status = evaluate_missions_status(missions, all_evaluated)
    fsc_ranking = build_fsc_ranking(all_evaluated)
    arbitrage_pairs = compute_arbitrage_summary(all_evaluated)
    open_jaw_pairs = compute_open_jaw_pairs(all_evaluated)
    weekly_summary = compute_weekly_market_summary(all_evaluated, ledger)
    chart_ok = generate_weekly_chart(all_evaluated, ledger, now_tw, forward_cal=forward_cal)
    active_chart_url = chart_url if chart_ok else ""
    hero_cards_map = generate_theme_hero_cards(all_evaluated, curation_cities, now_tw)

    quota_after = get_serpapi_remaining_quota()
    line_quota_str = get_line_quota_str()
    coverage_total = len(active_keys)
    coverage_hit = len([x for x in all_evaluated if x["key"] in active_keys])
    coverage_pct = round(coverage_hit / coverage_total * 100, 1) if coverage_total else 0.0
    core_hit = len([x for x in all_evaluated if x["key"] in CORE_COVERAGE_KEYS])
    core_total = len(CORE_COVERAGE_KEYS)

    # v8.3.1 每日固定發送嚴格 1 則單一 Flex Carousel（Bubble 0 總覽＋Top 5 去倒掛＋傳航 Top 3，< 44 KB）
    line_messages = assemble_daily_line_carousel(
        all_evaluated, missions_status, coverage_hit, coverage_total,
        core_hit, core_total, cb, quota_after, line_quota_str,
        updated_at, fx_rates, dashboard_url, hero_cards_map, now_tw,
        fsc_ranking=fsc_ranking,
    )
    sent_records.update(pending_sent_updates)

    clearance_bundle = load_clearance_bundle(now_tw)
    clr_alerts, clr_sent_updates = evaluate_clearance_alerts(clearance_bundle["deals"], sent_records, now_tw)
    if clr_alerts:
        sent_records.update(clr_sent_updates)
        print(f"⚡ 偵測到 {len(clr_alerts)} 筆清倉急單（維持單則日報不拆包，已寫入戰情室清倉月曆）")

    health_payload = {
        "timestamp": now_tw.strftime("%Y-%m-%d %H:%M:%S"),
        "mode": effective_mode,
        "circuit_breaker": cb,
        "duration_sec": round(time.time() - t0, 1),
        "api_calls": metrics["api_calls"],
        "retries": metrics["retries"],
        "engines_used": metrics.get("engines_used", ["SerpApi"]),
        "serpapi_pool_size": len(get_serpapi_key_pool()),
        "serpapi_left": quota_after,
        "line_quota": line_quota_str,
        "windows": [w["label"] for w in windows],
        "duration_bucket": dur_label,
        "coverage_hit": coverage_hit,
        "coverage_total": coverage_total,
        "coverage_pct": coverage_pct,
        "core_hit": core_hit,
        "core_total": core_total,
        "sniper": sniper_report,
        "tiered_health": evaluate_tiered_health(all_evaluated, ledger, now_tw, bool(TRAVELPAYOUTS_TOKEN)),
        "missed_routes": missed_routes,
    }
    dashboard_payload = build_dashboard_payload(
        all_evaluated, weekly_summary, arbitrage_pairs, open_jaw_pairs, fx_rates, windows, dur_label, cb, health_payload, now_tw, clearance_bundle, missions_status=missions_status, fsc_ranking=fsc_ranking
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




def run_replay_phase(defer_notify=False):
    """免扣 SerpApi 搜尋額度：直接讀取現有 dashboard_data.json + price_ledger.json + travel_curation.json，重繪圖表並測試 LINE 推播"""
    t0 = time.time()
    now_tw = datetime.now(TW_TZ)
    updated_at = now_tw.strftime("%m/%d %H:%M")
    if not os.path.exists(DASHBOARD_DATA_FILE):
        raise RuntimeError(f"找不到 {DASHBOARD_DATA_FILE}，請先執行過至少一次正常掃描。")

    with open(DASHBOARD_DATA_FILE, "r", encoding="utf-8") as f:
        cached = json.load(f)

    saved_routes = cached.get("routes") or []
    if not saved_routes:
        raise RuntimeError(f"{DASHBOARD_DATA_FILE} 內無航線資料可供重播測試。")

    dashboard_url, chart_url = resolve_public_urls(now_tw)
    fx_rates = fetch_fx_rates() or cached.get("fx_rates") or {}
    ledger = load_ledger()
    curation_cities = load_travel_curation()
    quota_now = get_serpapi_remaining_quota()
    cb = evaluate_circuit_breaker(quota_now, now_tw)
    line_quota_str = get_line_quota_str()

    # 還原既有窗口標籤與天數分桶
    win_labels = cached.get("windows") or ["快取檔期"]
    windows = [{"key": f"w{i}", "month": int(lbl.split("月")[0]) if "月" in lbl and lbl.split("月")[0].isdigit() else now_tw.month, "label": lbl} for i, lbl in enumerate(win_labels)]
    dur_label = cached.get("duration_bucket") or "標準5-7天"
    prev_health = cached.get("health") or {}
    sniper_report = prev_health.get("sniper") or {"attempted": [], "hits": []}
    missed_routes = prev_health.get("missed_routes") or []

    all_evaluated = []
    for row in saved_routes:
        rk = row.get("key")
        route = ROUTES.get(rk)
        if not route:
            continue
        price = int(row.get("price") or 0)
        airline = row.get("airline") or "直飛航空"
        cost_info = calc_real_cost(route, price, airline)
        dep_date = row.get("dep_date") or "彈性日期"
        ret_date = row.get("ret_date") or "彈性日期"
        trip_days = row.get("trip_days") or calc_trip_days(dep_date, ret_date) or 6
        nights = max(trip_days - 1, 1)
        lead_days = days_until_departure(dep_date)

        primary = {
            "label": row.get("label") or (win_labels[0] if win_labels else "規劃"),
            "price": price,
            "dep_date": dep_date,
            "ret_date": ret_date,
            "trip_days": trip_days,
            "nights": nights,
            "lead_days": lead_days,
            "airline": airline,
            "duration": row.get("duration") or "",
            "time_slot": row.get("time_slot") or lookup_ref_timetable(route["origin"], route["dest"], airline),
            "is_ref_time": bool(row.get("is_ref_time")),
            "hotel_price": row.get("hotel_price") if row.get("hotel_source", "live") == "live" else None,
            "leave_days": calc_leave_days(dep_date, ret_date),
            "is_last_minute": lead_days < MIN_DAYS_AHEAD,
            "is_long_trip": trip_days > MAX_PREFERRED_DAYS,
            "holiday": detect_holiday(dep_date, ret_date),
            "dest_peak": detect_dest_peak(dep_date, ret_date, route["region"]),
            "link": row.get("flight_url") or "https://www.google.com/travel/flights",
            "source": row.get("source") or "explore",
            "cost": cost_info,
            "_sort_cost": cost_info["real_cost"],
        }
        primary["travel_window"] = classify_travel_window(dep_date, ret_date, primary.get("time_slot", ""), airline)
        primary["school_conflict"] = primary["travel_window"].get("conflict")
        primary["climate"] = evaluate_climate_comfort(route["region"], route["dest"], dep_date)
        hotel_info = resolve_boutique_hotel(rk, route, primary, [], ledger)
        primary.update(hotel_info)
        primary["pkg_2p_total"] = primary["cost"]["real_cost"] * 2 + primary["hotel_price"] * nights
        _cbund = build_curation_bundle(rk, dep_date, ret_date, curation_cities)
        primary["curation_teaser"] = _cbund["teaser"]
        primary["curation_lines"] = _cbund["lines"]
        primary["theme_id"] = _cbund.get("theme_id", "")
        primary["theme_spec"] = _cbund["theme_spec"]
        primary["has_curation"] = rk in curation_cities

        prev_min_real = row.get("prev_min_real")
        is_record_low = bool(row.get("is_record_low"))
        quant = {
            "pr_pct": row.get("pr_pct"),
            "sample_days": len(ledger.get("series", {}).get(rk, [])),
            "momentum_pct": row.get("momentum_pct"),
            "consecutive_drops": row.get("consecutive_drops", 0),
        }
        ev = score_and_grade(route, primary, is_record_low, quant)
        all_evaluated.append({
            "key": rk,
            "route": route,
            "primary": primary,
            "secondary": None,
            "eval": ev,
            "quant": quant,
            "is_record_low": is_record_low,
            "prev_min_real": prev_min_real,
        })

    arbitrage_pairs = compute_arbitrage_summary(all_evaluated)
    open_jaw_pairs = compute_open_jaw_pairs(all_evaluated)
    weekly_summary = compute_weekly_market_summary(all_evaluated, ledger)
    replay_fwd_raw = {}
    seed_forward_raw_from_existing(replay_fwd_raw, load_forward_calendar(), all_evaluated, ledger, now_tw)
    forward_cal = build_and_save_forward_calendar(
        replay_fwd_raw, now_tw, out_path=FORWARD_CALENDAR_FILE, default_cities=load_wall_default_cities()
    )
    chart_ok = generate_weekly_chart(all_evaluated, ledger, now_tw, forward_cal=forward_cal)
    active_chart_url = chart_url if chart_ok else ""
    hero_cards_map = generate_theme_hero_cards(all_evaluated, curation_cities, now_tw)

    coverage_hit = prev_health.get("coverage_hit", len(all_evaluated))
    coverage_total = prev_health.get("coverage_total", len(all_evaluated))
    coverage_pct = prev_health.get("coverage_pct", 100.0)

    effective_mode = "overview" if PUSH_MODE in ("auto", "overview") else PUSH_MODE
    notify_items = (
        all_evaluated
        if effective_mode == "overview"
        else [x for x in all_evaluated if x["eval"]["grade"] in ("S", "A") or x["is_record_low"]]
    )

    line_messages = []
    if notify_items:
        card0 = build_card0_overview(
            all_evaluated, windows, dur_label, coverage_hit, coverage_total,
            sniper_report, cb, quota_now, line_quota_str, f"{updated_at} 重播",
            fx_rates, dashboard_url, active_chart_url
        )
        card1 = (
            build_card1_weekly_summary(weekly_summary, arbitrage_pairs, updated_at, dashboard_url, all_evaluated, curation_cities)
            if effective_mode == "overview"
            else None
        )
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
            main_bubbles = [build_flight_bubble(x, updated_at, quota_now, line_quota_str, dashboard_url, (hero_cards_map.get(x["key"]) or {}).get("url", "")) for x in main_items[:10]]
            all_main_bubbles = head_cards + main_bubbles
            for idx in range(0, len(all_main_bubbles), 6):
                line_messages.append({
                    "type": "flex",
                    "altText": "✈️ 台中精緻旅行戰情室：快取重播測試（0 SerpApi 額度）",
                    "contents": {"type": "carousel", "contents": all_main_bubbles[idx:idx + 6]},
                })
        elif tpe_jp_selected:
            jp_bubbles = [build_flight_bubble(x, updated_at, quota_now, line_quota_str, dashboard_url, (hero_cards_map.get(x["key"]) or {}).get("url", "")) for x in tpe_jp_selected[:10]]
            all_jp_bubbles = head_cards + jp_bubbles
            for idx in range(0, len(all_jp_bubbles), 6):
                line_messages.append({
                    "type": "flex",
                    "altText": "🚄 台中精緻旅行戰情室：快取重播測試（0 SerpApi 額度）",
                    "contents": {"type": "carousel", "contents": all_jp_bubbles[idx:idx + 6]},
                })
            tpe_jp_selected = []

        if tpe_jp_selected:
            tpe_bubbles = [build_flight_bubble(x, updated_at, quota_now, line_quota_str, dashboard_url, (hero_cards_map.get(x["key"]) or {}).get("url", "")) for x in tpe_jp_selected[:12]]
            for idx in range(0, len(tpe_bubbles), 6):
                line_messages.append({
                    "type": "flex",
                    "altText": "🚄 桃園日本精選＆VIP 航點（北九州・大分・小松）",
                    "contents": {"type": "carousel", "contents": tpe_bubbles[idx:idx + 6]},
                })

    health_payload = {
        **prev_health,
        "timestamp": now_tw.strftime("%Y-%m-%d %H:%M:%S"),
        "mode": f"replay/{effective_mode}",
        "circuit_breaker": cb,
        "duration_sec": round(time.time() - t0, 1),
        "api_calls": 0,
        "serpapi_left": quota_now,
        "line_quota": line_quota_str,
    }
    clearance_bundle = load_clearance_bundle(now_tw)
    dashboard_payload = build_dashboard_payload(
        all_evaluated, weekly_summary, arbitrage_pairs, open_jaw_pairs, fx_rates, windows, dur_label, cb, health_payload, now_tw, clearance_bundle
    )
    atomic_write_json(HEALTH_FILE, health_payload)
    atomic_write_json(DASHBOARD_DATA_FILE, dashboard_payload)
    print(f"♻️ 快取重播完成（SerpApi 消耗 0 次｜剩餘 {quota_now}｜暫存 {len(line_messages)} 則 LINE 訊息）")

    if defer_notify:
        atomic_write_json(PENDING_PAYLOAD_FILE, {"messages": line_messages})
    elif line_messages:
        send_line_messages(line_messages)


def run_clearance_only_phase(defer_notify=False):
    """v6.1 輕量急單模式（0 SerpApi / 0 Travelpayouts）：僅掃描清倉急單、更新 dashboard 清倉區塊並推送急單單卡"""
    now_tw = datetime.now(TW_TZ)
    updated_at = now_tw.strftime("%m/%d %H:%M")
    dashboard_url, _ = resolve_public_urls(now_tw)
    ledger = load_ledger()
    sent_records = ledger["sent"]
    bundle = load_clearance_bundle(now_tw)

    clr_alerts, clr_sent_updates = evaluate_clearance_alerts(bundle["deals"], sent_records, now_tw)
    print(
        f"⚡ 清倉急單快掃完成（0 API 消耗）：確定日期 {len(bundle['deals'])} 筆、"
        f"電商計畫票 {len(bundle['plan_deals'])} 筆、觸發急單 {len(clr_alerts)} 筆"
    )

    # 同步更新既有 dashboard_data.json 中的清倉區塊（不動原散客資料）
    if os.path.exists(DASHBOARD_DATA_FILE):
        try:
            with open(DASHBOARD_DATA_FILE, "r", encoding="utf-8") as f:
                dash = json.load(f)
            dash["clearance_deals"] = bundle["deals"]
            dash["clearance_plans"] = bundle["plan_deals"]
            dash["clearance_sources"] = bundle["sources"]
            dash["clearance_updated_at"] = bundle["updated_at"] or now_tw.strftime("%Y-%m-%d %H:%M")
            atomic_write_json(DASHBOARD_DATA_FILE, dash)
        except Exception as e:
            print(f"  ↳ 更新 dashboard_data.json 清倉區略過：{e}")

    line_messages = []
    if clr_alerts:
        clr_bubbles = [build_clearance_urgent_bubble(a, updated_at, dashboard_url) for a in clr_alerts[:6]]
        line_messages.append({
            "type": "flex",
            "altText": f"⚡ 清倉急單達標！偵測到 {len(clr_alerts)} 筆低於目標價限量機位",
            "contents": {"type": "carousel", "contents": clr_bubbles},
        })
        sent_records.update(clr_sent_updates)
        save_ledger(ledger, now_tw)

    if defer_notify:
        atomic_write_json(PENDING_PAYLOAD_FILE, {"messages": line_messages})
    elif line_messages:
        send_line_messages(line_messages)
        print(f"已發送 {len(line_messages)} 則清倉急單 LINE 推播！")


def main():
    parser = argparse.ArgumentParser(description="RMQ Flight Radar Flagship v6.1 Boutique Curation")
    parser.add_argument("--phase", choices=["all", "scan", "notify", "replay", "clearance-only"], default="all")
    args = parser.parse_args()

    if args.phase == "clearance-only":
        run_clearance_only_phase(defer_notify=False)
    elif args.phase == "replay":
        run_replay_phase(defer_notify=False)
    elif args.phase == "scan":
        if REPLAY_CACHED:
            run_replay_phase(defer_notify=True)
        else:
            run_scan_phase(defer_notify=True)
    elif args.phase == "notify":
        run_notify_phase()
    else:
        if REPLAY_CACHED:
            run_replay_phase(defer_notify=False)
        else:
            run_scan_phase(defer_notify=False)


if __name__ == "__main__":
    main()
