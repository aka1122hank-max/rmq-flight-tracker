#!/usr/bin/env python3
"""
Daily live travel intelligence fetcher for Travel Intelligence OS v8.5.0.
Sources (all free, zero API keys):
1. Taiwan BOCA (Ministry of Foreign Affairs) public travel alerts (sp-trwa-list-1.html + detail pages)
2. Open-Meteo 7-day daily weather forecasts for tracked cities
3. open.er-api.com TWD reference FX rates (JPY, THB, KRW, VND, HKD, SGD, MYR)

Failure isolation: if any individual source fails, the previously cached section in
data/live_intel.json is preserved untouched.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import os
import re
import ssl
import sys
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DEST_INTEL_PATH = REPO_ROOT / "data" / "dest_intel_2027.json"
LIVE_INTEL_PATH = REPO_ROOT / "data" / "live_intel.json"

UA = "Mozilla/5.0 (compatible; RMQ-Travel-OS/8.5; +https://github.com/aka1122hank-max/rmq-flight-tracker)"
BOCA_LIST_URL = "https://www.boca.gov.tw/sp-trwa-list-1.html"
FX_API_URL = "https://open.er-api.com/v6/latest/TWD"

BOCA_COUNTRY_MAP = {
    "JP": {"id": "Japan", "name_zh": "日本", "match": ["日本 Japan"]},
    "KR": {"id": "Korea", "name_zh": "韓國", "match": ["韓國 Korea"]},
    "TH": {"id": "Thailand", "name_zh": "泰國", "match": ["泰國 Thailand"]},
    "VN": {"id": "Vietnam", "name_zh": "越南", "match": ["越南 Vietnam"]},
    "SG": {"id": "Singapore", "name_zh": "新加坡", "match": ["新加坡 Singapore"]},
    "MY": {"id": "Malaysia", "name_zh": "馬來西亞", "match": ["馬來西亞 Malaysia"]},
}

LEVEL_META = {
    "gray": {"num": 1, "label": "灰色提醒"},
    "yellow": {"num": 2, "label": "黃色注意"},
    "orange": {"num": 3, "label": "橙色避免前往"},
    "red": {"num": 4, "label": "紅色不宜前往"},
}


def http_get_text(url: str, timeout: int = 18) -> str:
    ctx = ssl.create_default_context()
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        if resp.status >= 400:
            raise RuntimeError(f"HTTP {resp.status} for {url}")
        return resp.read().decode("utf-8", errors="replace")


def load_existing() -> dict[str, Any]:
    if LIVE_INTEL_PATH.exists():
        try:
            return json.loads(LIVE_INTEL_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {
        "schema_version": "8.5.0",
        "updated_at": "",
        "sources_status": {},
        "boca_alerts": {},
        "weather_7d": {},
        "fx_to_twd": {},
    }


def _parse_level_from_cell(cell_html: str) -> str:
    if "redblock" in cell_html or "紅色" in cell_html:
        return "red"
    if "orangeblock" in cell_html or "橙色" in cell_html:
        return "orange"
    if "yellowblock" in cell_html or "黃色" in cell_html:
        return "yellow"
    return "gray"


def _clean_text(raw: str) -> str:
    txt = re.sub(r"<[^>]+>", " ", raw)
    txt = html.unescape(txt)
    return re.sub(r"\s+", " ", txt).strip()


def _fetch_boca_detail(rel_href: str) -> tuple[str, str]:
    if not rel_href:
        return "", ""
    url = rel_href if rel_href.startswith("http") else f"https://www.boca.gov.tw/{rel_href.lstrip('/')}"
    page = http_get_text(url, timeout=15)
    m_date = re.search(r"發布/更新日期\s*</t[hd]>\s*<td[^>]*>\s*([0-9]{4}-[0-9]{2}-[0-9]{2})", page, re.S)
    eff_date = m_date.group(1) if m_date else ""
    if not eff_date:
        m_d2 = re.search(r"(202[4-9]-\d{2}-\d{2})", page)
        eff_date = m_d2.group(1) if m_d2 else ""

    summary = ""
    m_desc = re.search(r"警示說明\s*</t[hd]>\s*<td[^>]*>(.*?)</td>", page, re.S)
    if m_desc:
        cleaned = _clean_text(m_desc.group(1))
        summary = cleaned[:150] + ("…" if len(cleaned) > 150 else "")
    return eff_date, summary


def fetch_boca_alerts() -> dict[str, Any]:
    page = http_get_text(BOCA_LIST_URL, timeout=20)
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S | re.I)
    parsed_rows = []
    for row in rows:
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S | re.I)
        if len(tds) < 3:
            continue
        href_m = re.search(r'href="([^"]+)"', tds[0])
        id_m = re.search(r'id="([^"]+)"', tds[0])
        parsed_rows.append({
            "id": id_m.group(1) if id_m else "",
            "href": href_m.group(1) if href_m else "",
            "col0": _clean_text(tds[0]),
            "col1": _clean_text(tds[1]),
            "level": _parse_level_from_cell(tds[2]),
        })

    if len(parsed_rows) < 10:
        raise RuntimeError(f"Unexpectedly few BOCA rows parsed: {len(parsed_rows)}")

    today_str = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime("%Y-%m-%d")
    alerts: dict[str, Any] = {}

    for cc, meta in BOCA_COUNTRY_MAP.items():
        # Primary nationwide entry matches both col0 and col1 closely (not a sub-region row)
        nationwide = None
        subregions = []
        for r in parsed_rows:
            if r["id"] == meta["id"] and any(m in r["col1"] for m in meta["match"]):
                # Distinguish nationwide vs sub-region row
                if r["col1"].startswith(meta["name_zh"]) and len(r["col1"]) <= len(meta["match"][0]) + 16:
                    if nationwide is None:
                        nationwide = r
                else:
                    subregions.append(r)
            elif r["col0"].startswith(meta["name_zh"]) and r["id"] == meta["id"]:
                subregions.append(r)

        if not nationwide:
            for r in parsed_rows:
                if r["id"] == meta["id"]:
                    nationwide = r
                    break

        if not nationwide:
            continue

        lvl = nationwide["level"]
        eff_date = today_str
        summary = f"{meta['name_zh']}全境目前為外交部「{LEVEL_META[lvl]['label']}」。"
        if lvl != "gray":
            try:
                d_date, d_sum = _fetch_boca_detail(nationwide["href"])
                if d_date:
                    eff_date = d_date
                if d_sum:
                    summary = d_sum
            except Exception:
                pass

        sub_notes = []
        for sr in subregions:
            if sr["level"] in ("orange", "red"):
                sub_notes.append(f"{sr['col1'][:36]}（{LEVEL_META[sr['level']]['label']}）")

        alerts[cc] = {
            "country": cc,
            "name_zh": meta["name_zh"],
            "level": lvl,
            "level_num": LEVEL_META[lvl]["num"],
            "label": LEVEL_META[lvl]["label"],
            "effective_date": eff_date,
            "summary": summary,
            "sub_alerts": sub_notes[:3],
            "source": "BOCA",
            "source_url": f"https://www.boca.gov.tw/{nationwide['href'].lstrip('/')}" if nationwide["href"] else BOCA_LIST_URL,
        }

    # Hong Kong & Macau alerts in Taiwan are published by MAC (大陸委員會), not BOCA.
    alerts["HK"] = {
        "country": "HK",
        "name_zh": "香港",
        "level": "orange",
        "level_num": 3,
        "label": "橙色（陸委會參考）",
        "effective_date": "2024-06-27",
        "summary": "陸委會旅遊警示為橙色（非 BOCA 清單），赴港前建議評估行程並至陸委會網站登錄。",
        "sub_alerts": [],
        "source": "MAC",
        "source_url": "https://www.mac.gov.tw/",
    }
    alerts["MO"] = {
        "country": "MO",
        "name_zh": "澳門",
        "level": "orange",
        "level_num": 3,
        "label": "橙色（陸委會參考）",
        "effective_date": "2024-06-27",
        "summary": "陸委會旅遊警示為橙色（非 BOCA 清單），赴澳前建議評估行程並至陸委會網站登錄。",
        "sub_alerts": [],
        "source": "MAC",
        "source_url": "https://www.mac.gov.tw/",
    }
    return alerts


def fetch_weather_7d() -> dict[str, Any]:
    dest_intel = json.loads(DEST_INTEL_PATH.read_text(encoding="utf-8"))
    cities = dest_intel.get("cities", {})
    city_keys = [k for k, v in cities.items() if "lat" in v and "lon" in v]
    if not city_keys:
        raise RuntimeError("No city coordinates found in dest_intel_2027.json")

    lats = ",".join(str(cities[k]["lat"]) for k in city_keys)
    lons = ",".join(str(cities[k]["lon"]) for k in city_keys)
    url = (
        f"https://api.open-meteo.com/v1/forecast?"
        f"latitude={lats}&longitude={lons}"
        f"&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
        f"&timezone=auto&forecast_days=7"
    )
    raw = json.loads(http_get_text(url, timeout=20))
    entries = raw if isinstance(raw, list) else [raw]
    if len(entries) != len(city_keys):
        raise RuntimeError(f"Open-Meteo batch mismatch: got {len(entries)} for {len(city_keys)} cities")

    out: dict[str, Any] = {}
    for k, item in zip(city_keys, entries):
        daily = item.get("daily") or {}
        times = daily.get("time") or []
        t_min = daily.get("temperature_2m_min") or []
        t_max = daily.get("temperature_2m_max") or []
        r_prob = daily.get("precipitation_probability_max") or []
        days = []
        for i in range(min(len(times), len(t_min), len(t_max))):
            lo = round(float(t_min[i])) if t_min[i] is not None else None
            hi = round(float(t_max[i])) if t_max[i] is not None else None
            rp = int(round(float(r_prob[i]))) if i < len(r_prob) and r_prob[i] is not None else 0
            days.append({"date": times[i], "t_min": lo, "t_max": hi, "rain_prob": rp})
        lo_vals = [d["t_min"] for d in days if d["t_min"] is not None]
        hi_vals = [d["t_max"] for d in days if d["t_max"] is not None]
        rp_vals = [d["rain_prob"] for d in days]
        out[k] = {
            "name_zh": cities[k].get("name_zh", k),
            "country": cities[k].get("country", ""),
            "min_7d": min(lo_vals) if lo_vals else None,
            "max_7d": max(hi_vals) if hi_vals else None,
            "max_rain_prob": max(rp_vals) if rp_vals else 0,
            "days": days,
        }
    return out


def fetch_fx_to_twd() -> dict[str, float]:
    data = json.loads(http_get_text(FX_API_URL, timeout=15))
    rates = data.get("rates") or {}
    targets = ["JPY", "THB", "KRW", "VND", "HKD", "SGD", "MYR"]
    out: dict[str, float] = {}
    for cur in targets:
        per_twd = rates.get(cur)
        if per_twd and float(per_twd) > 0:
            val = 1.0 / float(per_twd)
            digits = 5 if cur in ("VND", "KRW") else 4
            out[cur] = round(val, digits)
    if len(out) < 4:
        raise RuntimeError(f"FX API returned insufficient currencies: {out}")
    return out


def main() -> int:
    dry_run = "--dry-run" in sys.argv
    prev = load_existing()
    now_iso = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime("%Y-%m-%dT%H:%M:%S+08:00")

    result = {
        "schema_version": "8.5.0",
        "updated_at": now_iso,
        "sources_status": dict(prev.get("sources_status") or {}),
        "boca_alerts": dict(prev.get("boca_alerts") or {}),
        "weather_7d": dict(prev.get("weather_7d") or {}),
        "fx_to_twd": dict(prev.get("fx_to_twd") or {}),
    }

    for key, fn, label in [
        ("boca_alerts", fetch_boca_alerts, "boca"),
        ("weather_7d", fetch_weather_7d, "open_meteo"),
        ("fx_to_twd", fetch_fx_to_twd, "fx_er_api"),
    ]:
        try:
            fresh = fn()
            if fresh:
                result[key] = fresh
                result["sources_status"][label] = {"ok": True, "updated_at": now_iso, "count": len(fresh)}
                print(f"[OK] {label}: {len(fresh)} entries")
        except Exception as exc:
            result["sources_status"][label] = {
                "ok": False,
                "last_error": str(exc)[:140],
                "kept_cached": bool(result[key]),
            }
            print(f"[WARN] {label} failed ({exc}); preserved cached {len(result[key])} entries")

    if dry_run:
        print(json.dumps({"updated_at": result["updated_at"], "sources_status": result["sources_status"]}, ensure_ascii=False, indent=2))
        return 0

    LIVE_INTEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    LIVE_INTEL_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {LIVE_INTEL_PATH} ({os.path.getsize(LIVE_INTEL_PATH)} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
