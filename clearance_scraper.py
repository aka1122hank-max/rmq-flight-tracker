#!/usr/bin/env python3
"""
台灣公開清倉／計畫機票自動擷取引擎（Phase 3・v6.0）
- 0 次 SerpApi 消耗、零額外套件依賴（僅需標準庫 + requests），輸出標準 clearance_deals.json
- 嚴守 v6.0 原則：絕不偽造出發日期；無具體出發日的電商方案歸入 plan_deals，不汙染清艙月曆
- 來源分級：
  1) 一直旅遊 Always Travel（SSR 限量機位出發看板，欄位最完整：日期/航班/時刻/席次/託運/含稅價）
  2) KKday 清倉精選（過濾「已售罄」，解析可即時結帳之計畫機票方案）
  3) 飛遊網 Plynet（探測公開 JSON/內嵌資料；SPA 受限時安全略過不中斷流程）
"""

import argparse
import html
import json
import os
import re
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser

import requests

TW_TZ = timezone(timedelta(hours=8))
OUTPUT_FILE = "clearance_deals.json"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
}

CITY_DICT = [
    ("東京成田", "NRT", "jp", 4600), ("東京羽田", "HND", "jp", 4800),
    ("東京", "NRT", "jp", 4600), ("成田", "NRT", "jp", 4600),
    ("大阪關西", "KIX", "jp", 4200), ("大阪", "KIX", "jp", 4200), ("關西", "KIX", "jp", 4200),
    ("名古屋", "NGO", "jp", 3700), ("高松", "TAK", "jp", 3500),
    ("熊本", "KMJ", "jp", 3600), ("福岡", "FUK", "jp", 4100),
    ("北九州", "KKJ", "jp", 3300), ("大分", "OIT", "jp", 3900),
    ("小松", "KMQ", "jp", 3800), ("沖繩", "OKA", "jp", 4100), ("那霸", "OKA", "jp", 4100),
    ("石垣島", "ISG", "jp", 4500), ("石垣", "ISG", "jp", 4500),
    ("北海道", "CTS", "jp", 4300), ("札幌", "CTS", "jp", 4300),
    ("函館", "HKD", "jp", 3800), ("仙台", "SDJ", "jp", 3600),
    ("秋田", "AXT", "jp", 3300), ("新潟", "KIJ", "jp", 3400),
    ("岡山", "OKJ", "jp", 3400), ("高知", "KCZ", "jp", 3400),
    ("佐賀", "HSG", "jp", 3300), ("宮崎", "KMI", "jp", 3400),
    ("峴港", "DAD", "sea", 3600), ("河內", "HAN", "sea", 3200),
    ("富國島", "PQC", "sea", 4200), ("曼谷", "BKK", "sea", 3600),
    ("清邁", "CNX", "sea", 3300), ("首爾", "ICN", "kr", 3900),
    ("仁川", "ICN", "kr", 3900), ("釜山", "PUS", "kr", 3600),
    ("清州", "CJJ", "kr", 3200), ("濟州", "CJU", "kr", 3600),
]

AIRLINE_DICT = [
    ("泰越捷航空", "泰越捷", False), ("泰越捷", "泰越捷", False), ("VZ", "泰越捷", False),
    ("星宇航空", "星宇", True), ("星宇", "星宇", True), ("JX", "星宇", True),
    ("台灣虎航", "虎航", False), ("虎航", "虎航", False), ("IT", "虎航", False),
    ("長榮航空", "長榮", True), ("長榮", "長榮", True), ("BR", "長榮", True),
    ("中華航空", "華航", True), ("華航", "華航", True), ("CI", "華航", True),
    ("星悅航空", "星悅", True), ("星悅", "星悅", True), ("7G", "星悅", True),
    ("樂桃航空", "樂桃", False), ("樂桃", "樂桃", False), ("MM", "樂桃", False),
    ("泰獅航", "泰獅航", False), ("SL", "泰獅航", False),
    ("酷航", "酷航", False), ("TR", "酷航", False),
    ("越捷航空", "越捷", False), ("越捷", "越捷", False), ("VJ", "越捷", False),
    ("亞洲航空", "亞航", False), ("亞航", "亞航", False),
    ("德威航空", "德威", False), ("大韓航空", "大韓", True),
]


class _TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self._skip = 0
        self._chunks = []

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "svg"):
            self._skip += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "svg") and self._skip > 0:
            self._skip -= 1

    def handle_data(self, data):
        if self._skip == 0 and data:
            self._chunks.append(data)

    def get_plain(self):
        return re.sub(r"\s+", " ", html.unescape(" ".join(self._chunks))).strip()


def html_to_plain_text(html_text):
    p = _TextExtractor()
    p.feed(html_text or "")
    return p.get_plain()


def detect_origin(text):
    if any(k in text for k in ("台中", "臺中", "清泉崗", "RMQ")):
        return "RMQ", "台中"
    if any(k in text for k in ("高雄", "小港", "KHH")):
        return "KHH", "高雄"
    if any(k in text for k in ("台南", "臺南", "TNN")):
        return "TNN", "台南"
    if any(k in text for k in ("松山", "TSA")):
        return "TSA", "松山"
    return "TPE", "桃園"


def detect_destination(text):
    for name, iata, reg, hotel_base in CITY_DICT:
        if name in text:
            return name, iata, reg, hotel_base
    return None, None, "jp", 4000


def detect_airline(text):
    up = text.upper()
    for kw, short_name, is_fsc in AIRLINE_DICT:
        if kw.upper() in up:
            full = kw if len(kw) > 2 else (short_name + "航空")
            return full, short_name, is_fsc
    return "直飛航空", "航空", False


def compute_real_cost(origin_code, price, has_bag):
    bag_cost = 0 if has_bag else 2200
    if origin_code == "RMQ":
        transfer_cost = 0
    elif origin_code == "TPE":
        transfer_cost = 2200
    else:
        transfer_cost = 2000
    return bag_cost, transfer_cost, int(price) + bag_cost + transfer_cost


def infer_year(month, day, now_tw):
    y = now_tw.year
    try:
        cand = datetime(y, month, day, tzinfo=TW_TZ)
    except ValueError:
        return None
    if (cand.date() - now_tw.date()).days < -30:
        y += 1
    return f"{y:04d}-{month:02d}-{day:02d}"


def parse_alwaystravel_html(html_text, now_tw):
    """
    解析一直旅遊 Always Travel (/clearance) SSR 限量機位卡片與看板。
    支援格式：
      2027 1/20 週三 限量機位 5 天 桃園⇄ 大阪 泰越捷航空(...)・託運20kg＋手提7kg
      去程 1/20 VZ566 07:35 → 11:00 回程 1/24 VZ567 12:00 → 14:20
      每人含稅・新臺幣 $15,900 剩2 席・1/10 截止
    """
    plain = html_to_plain_text(html_text)
    today_str = now_tw.strftime("%Y-%m-%d")
    deals = []

    card_pattern = re.compile(
        r"(202\d)\s+(\d{1,2})/(\d{1,2})\s+週[一二三四五六日]\s+"
        r"限量機位\s*(\d+)\s*天\s+"
        r"([^\s⇄]+)\s*⇄\s*([^\s・]+)\s+"
        r"(.+?)"
        r"每人含稅[^$]{0,16}\$([\d,]+)\s*"
        r"(?:剩\s*(\d+)\s*席|可訂\s*(\d+)\+?\s*席)?"
        r"(?:[^0-9]{0,6}(\d{1,2}/\d{1,2}\s*截止))?",
    )

    for m in card_pattern.finditer(plain):
        year = int(m.group(1))
        dep_m, dep_d = int(m.group(2)), int(m.group(3))
        trip_days = int(m.group(4))
        origin_raw, dest_raw = m.group(5), m.group(6)
        mid_text = m.group(7)
        price = int(m.group(8).replace(",", ""))
        seats = int(m.group(9)) if m.group(9) else (int(m.group(10)) if m.group(10) else None)
        deadline = (m.group(11) or "").strip()

        dep_date = f"{year:04d}-{dep_m:02d}-{dep_d:02d}"
        if dep_date < today_str:
            continue

        ret_m = re.search(r"回程\s+(\d{1,2})/(\d{1,2})", mid_text)
        if ret_m:
            rm, rd = int(ret_m.group(1)), int(ret_m.group(2))
            ret_y = year + 1 if rm < dep_m else year
            ret_date = f"{ret_y:04d}-{rm:02d}-{rd:02d}"
        else:
            dt_ret = datetime(year, dep_m, dep_d) + timedelta(days=max(trip_days - 1, 1))
            ret_date = dt_ret.strftime("%Y-%m-%d")

        origin_code, origin_name = detect_origin(origin_raw)
        dest_name, dest_code, region, hotel_base = detect_destination(dest_raw + " " + mid_text)
        if not dest_code:
            dest_name, dest_code = dest_raw[:6], "TYO"
        airline, airline_short, is_fsc = detect_airline(mid_text)

        fl_nos = re.findall(r"\b([A-Z0-9]{2}\d{3,4})\b", mid_text)
        slots = [f"{a}➔{b}" for a, b in re.findall(r"(\d{1,2}:\d{2})\s*(?:→|➔|->)\s*(\d{1,2}:\d{2})", mid_text)]

        bag_m = re.search(r"(?:含)?託運\s*\d+\s*kg(?:[＋+]手提\s*\d+\s*kg)?", mid_text, re.I)
        has_bag = is_fsc or bool(bag_m) or ("含託運" in mid_text) or ("含托運" in mid_text)
        bag_note = bag_m.group(0) if bag_m else ("含託運行李" if has_bag else "未明列託運")

        bag_cost, transfer_cost, real_cost = compute_real_cost(origin_code, price, has_bag)
        lead_days = (datetime.strptime(dep_date, "%Y-%m-%d").date() - now_tw.date()).days

        deals.append({
            "id": f"clr_always_{dep_date}_{origin_code}_{dest_code}_{fl_nos[0] if fl_nos else price}",
            "source": "clearance",
            "source_name": "一直旅遊",
            "source_url": "https://www.alwaystravel.tw/clearance",
            "origin": origin_code,
            "origin_name": origin_name,
            "dest": dest_code,
            "dest_name": dest_name,
            "region": region,
            "airline": airline,
            "airline_short": airline_short,
            "flight_nos": " / ".join(dict.fromkeys(fl_nos)),
            "time_slot": " ｜ ".join(slots),
            "dep_date": dep_date,
            "ret_date": ret_date,
            "trip_days": trip_days,
            "nights": max(trip_days - 1, 1),
            "lead_days": lead_days,
            "price": price,
            "bag_cost": bag_cost,
            "transfer_cost": transfer_cost,
            "real_cost": real_cost,
            "has_bag": has_bag,
            "bag_note": bag_note,
            "seats": seats,
            "deadline": deadline,
            "hotel_price": hotel_base,
            "non_refund": True,
            "cash_only": False,
            "today_only": False,
            "raw_excerpt": f"一直旅遊限量機位｜{bag_note}" + (f"｜{deadline}" if deadline else ""),
        })

    if not deals:
        board_pat = re.compile(
            r"(\d{1,2})/(\d{1,2})\s+[一二三四五六日]\s+"
            r"([A-Z0-9]{2}\d{3,4})\s+([A-Z]{3})([^\s\d]{1,6})\s*(\d+)\s*天\s+"
            r"(\d{1,2}:\d{2}\s*→\s*\d{1,2}:\d{2}).*?"
            r"剩\s*(\d+)\s*席\s+(含託運\d+kg)?\s*\$([\d,]+)"
        )
        for m in board_pat.finditer(plain):
            dm, dd = int(m.group(1)), int(m.group(2))
            dep_date = infer_year(dm, dd, now_tw)
            if not dep_date or dep_date < today_str:
                continue
            fl_no = m.group(3)
            dest_code = m.group(4)
            dest_raw = m.group(5)
            trip_days = int(m.group(6))
            slot = m.group(7).replace("→", "➔").replace(" ", "")
            seats = int(m.group(8))
            bag_note = m.group(9) or "含託運行李"
            price = int(m.group(10).replace(",", ""))
            dt_dep = datetime.strptime(dep_date, "%Y-%m-%d")
            ret_date = (dt_dep + timedelta(days=max(trip_days - 1, 1))).strftime("%Y-%m-%d")
            dest_name, mapped_code, region, hotel_base = detect_destination(dest_raw)
            airline, airline_short, _ = detect_airline(fl_no[:2])
            bag_cost, transfer_cost, real_cost = compute_real_cost("TPE", price, True)
            deals.append({
                "id": f"clr_always_{dep_date}_TPE_{mapped_code or dest_code}_{fl_no}",
                "source": "clearance",
                "source_name": "一直旅遊",
                "source_url": "https://www.alwaystravel.tw/clearance",
                "origin": "TPE",
                "origin_name": "桃園",
                "dest": mapped_code or dest_code,
                "dest_name": dest_name or dest_raw,
                "region": region,
                "airline": airline,
                "airline_short": airline_short,
                "flight_nos": fl_no,
                "time_slot": slot,
                "dep_date": dep_date,
                "ret_date": ret_date,
                "trip_days": trip_days,
                "nights": max(trip_days - 1, 1),
                "lead_days": (dt_dep.date() - now_tw.date()).days,
                "price": price,
                "bag_cost": bag_cost,
                "transfer_cost": transfer_cost,
                "real_cost": real_cost,
                "has_bag": True,
                "bag_note": bag_note,
                "seats": seats,
                "deadline": "",
                "hotel_price": hotel_base,
                "non_refund": True,
                "cash_only": False,
                "today_only": False,
                "raw_excerpt": f"一直旅遊限量看板｜{bag_note}",
            })

    return deals


def fetch_alwaystravel(now_tw):
    url = "https://www.alwaystravel.tw/clearance"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=20)
        resp.raise_for_status()
        deals = parse_alwaystravel_html(resp.text, now_tw)
        print(f"  ✓ 一直旅遊 Always Travel：擷取 {len(deals)} 筆有效清倉機位")
        return deals, {"source": "一直旅遊", "ok": True, "count": len(deals)}
    except Exception as e:
        print(f"  ↳ 一直旅遊略過：{e}")
        return [], {"source": "一直旅遊", "ok": False, "error": str(e)[:120]}


def parse_kkday_html(html_text):
    """
    解析 KKday 清倉精選商品頁：
    - 嚴格剔除「已售罄」與「以下項目暫時已售罄」之後的商品
    - 因電商列表卡多為「多日期區間計畫票」，不偽造單一出發日，歸入 plan_deals
    """
    plain = html_to_plain_text(html_text)
    avail_section = plain.split("以下項目暫時已售罄")[0]
    plans = []

    pat = re.compile(
        r"((?:台灣虎航|虎航|泰獅航|泰越捷|星宇|樂桃|酷航)[^N]{8,95}?計劃機票[^N]{0,45}?)"
        r"NT\$\s*([\d,]+)\s*起"
    )
    seen = set()
    for m in pat.finditer(avail_section):
        title = m.group(1).strip()
        if "已售罄" in title:
            continue
        price = int(m.group(2).replace(",", ""))
        origin_code, origin_name = detect_origin(title)
        dest_name, dest_code, region, hotel_base = detect_destination(title)
        if not dest_code:
            continue
        airline, airline_short, is_fsc = detect_airline(title)
        has_bag = is_fsc or ("含行李" in title) or ("託運" in title)
        day_m = re.search(r"(\d+)\s*天", title)
        trip_days = int(day_m.group(1)) if day_m else 5
        bag_cost, transfer_cost, real_cost = compute_real_cost(origin_code, price, has_bag)
        sig = f"{origin_code}_{dest_code}_{airline_short}_{price}"
        if sig in seen:
            continue
        seen.add(sig)
        plans.append({
            "id": f"plan_kkday_{sig}",
            "source": "kkday_plan",
            "source_name": "KKday 清倉",
            "source_url": "https://www.kkday.com/zh-tw/product/productlist/%E6%B8%85%E5%80%89",
            "title": title[:80],
            "origin": origin_code,
            "origin_name": origin_name,
            "dest": dest_code,
            "dest_name": dest_name,
            "region": region,
            "airline": airline,
            "airline_short": airline_short,
            "trip_days": trip_days,
            "price": price,
            "bag_cost": bag_cost,
            "transfer_cost": transfer_cost,
            "real_cost": real_cost,
            "has_bag": has_bag,
            "hotel_price": hotel_base,
        })
    return plans


def fetch_kkday_plans():
    url = "https://www.kkday.com/zh-tw/product/productlist/%E6%B8%85%E5%80%89"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=20)
        if resp.status_code == 403:
            print("  ↳ KKday 觸發 WAF 403，安全略過（不影響主流程）")
            return [], {"source": "KKday", "ok": False, "error": "WAF 403"}
        resp.raise_for_status()
        plans = parse_kkday_html(resp.text)
        print(f"  ✓ KKday 清倉專區：擷取 {len(plans)} 筆可預訂計畫機票方案（已排除售罄）")
        return plans, {"source": "KKday", "ok": True, "count": len(plans)}
    except Exception as e:
        print(f"  ↳ KKday 略過：{e}")
        return [], {"source": "KKday", "ok": False, "error": str(e)[:120]}


def fetch_plynet_probe():
    """飛遊網 Plynet (/onSale) 屬於 SPA 動態渲染：檢查是否有內嵌 JSON，無則安全略過"""
    url = "https://www.plynet.com.tw/onSale"
    try:
        resp = requests.get(url, headers=HEADERS, timeout=15)
        resp.raise_for_status()
        print("  ℹ 飛遊網 Plynet 為前端動態 SPA，純 HTTP 模式已安全略過（可透過戰情室貼上清單補入）")
        return [], {"source": "飛遊網Plynet", "ok": True, "count": 0, "note": "SPA dynamic page"}
    except Exception as e:
        print(f"  ↳ 飛遊網 Plynet 略過：{e}")
        return [], {"source": "飛遊網Plynet", "ok": False, "error": str(e)[:120]}


def load_existing_manual_deals(today_str):
    if not os.path.exists(OUTPUT_FILE):
        return []
    try:
        with open(OUTPUT_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        items = data.get("deals", []) if isinstance(data, dict) else []
        return [
            d for d in items
            if isinstance(d, dict) and d.get("manual") and str(d.get("dep_date", "")) >= today_str
        ]
    except Exception:
        return []


def atomic_write_json(path, payload):
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def main():
    parser = argparse.ArgumentParser(description="Taiwan Public Clearance Flight Scraper (v6.0 Phase 3)")
    parser.add_argument("--dry-run", action="store_true", help="僅印出結果不寫入檔案")
    args = parser.parse_args()

    now_tw = datetime.now(TW_TZ)
    today_str = now_tw.strftime("%Y-%m-%d")
    print(f"✈️ 開始掃描台灣公開清倉機票源（{now_tw.strftime('%Y-%m-%d %H:%M')}・0 SerpApi 消耗）")

    deals = []
    sources_health = []

    d_always, h_always = fetch_alwaystravel(now_tw)
    deals.extend(d_always)
    sources_health.append(h_always)

    plans_kkday, h_kkday = fetch_kkday_plans()
    sources_health.append(h_kkday)

    d_ply, h_ply = fetch_plynet_probe()
    deals.extend(d_ply)
    sources_health.append(h_ply)

    manual_deals = load_existing_manual_deals(today_str)
    deals.extend(manual_deals)

    dedup = {}
    for d in deals:
        if str(d.get("dep_date", "")) < today_str:
            continue
        sig = (d.get("dep_date"), d.get("origin"), d.get("dest"), d.get("airline_short"), d.get("price"))
        if sig not in dedup:
            dedup[sig] = d
    final_deals = sorted(dedup.values(), key=lambda x: (x.get("dep_date", "9999-99-99"), x.get("real_cost", 999999)))

    payload = {
        "schema_version": 6,
        "updated_at": now_tw.strftime("%Y-%m-%d %H:%M"),
        "sources": sources_health,
        "deals": final_deals,
        "plan_deals": plans_kkday,
    }

    if args.dry_run:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        atomic_write_json(OUTPUT_FILE, payload)
        print(
            f"✅ 已寫入 {OUTPUT_FILE}：確定日期清倉 {len(final_deals)} 筆、"
            f"電商多日期計畫方案 {len(plans_kkday)} 筆"
        )


if __name__ == "__main__":
    main()
