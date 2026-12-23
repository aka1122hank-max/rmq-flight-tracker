#!/usr/bin/env python3
"""日雜選物雷達 weekly RSS fetcher (stdlib only).
Updates only `auto_feed` and `updated_at` of trends_data.json. Never touches `items`.
Failed sources are skipped; existing auto_feed is never replaced by an empty list.
"""
import argparse, html, json, re, sys, urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone, timedelta

DATA = "trends_data.json"
MAX_PER_SOURCE = 8
MAX_TOTAL = 60
UA = "Mozilla/5.0 (compatible; RMQTrendRadar/7.3)"
# (media, track, url) — 360LiFE / GO OUT have no verified public feed; kept so they are tried and skipped with a log if unavailable.
SOURCES = [
    ("MonoMax", "limited", "https://monomax.jp/feed"),
    ("CAMP HACK", "outdoor", "https://camphack.nap-camp.com/feed"),
    ("BE-PAL", "outdoor", "https://www.bepal.net/feed"),
    ("360LiFE", "bestbuy", "https://360life.shopping.yahoo.co.jp/feed"),
    ("GO OUT WEB", "outdoor", "https://www.goout.jp/feed"),
]
NS = {"atom": "http://www.w3.org/2005/Atom"}

def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s or ""))).strip()

def to_date(s):
    if not s: return ""
    try: return parsedate_to_datetime(s).astimezone(timezone.utc).strftime("%Y-%m-%d")
    except Exception:
        m = re.match(r"(\d{4}-\d{2}-\d{2})", s.strip())
        return m.group(1) if m else ""

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=15) as r:
        return r.read()

def parse(raw, media, track):
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        # tolerate undeclared namespace prefixes (e.g. CAMP HACK): drop prefixed tags/attrs
        txt = raw.decode("utf-8", "replace")
        declared = set(re.findall(r"xmlns:(\w+)=", txt))
        def drop(m): return m.group(0) if m.group(2) in declared or m.group(2) == "xml" else m.group(1) + "x_" + m.group(3)
        txt = re.sub(r"(</?)(\w+):(\w+)", lambda m: m.group(0) if m.group(2) in declared else m.group(1) + m.group(3), txt)
        txt = re.sub(r"\s(\w+):(\w+)=", lambda m: m.group(0) if m.group(1) in declared or m.group(1) in ("xml", "xmlns") else " " + m.group(2) + "=", txt)
        txt = re.sub(r"^<\?xml[^>]*\?>", "", txt.lstrip("\ufeff").strip())
        root = ET.fromstring(txt)
    out = []
    for it in root.iter("item"):
        link = clean(it.findtext("link"))
        out.append(dict(title=clean(it.findtext("title")), link=link, date=to_date(it.findtext("pubDate")), media=media, track=track))
    for e in root.findall("atom:entry", NS):
        l = e.find("atom:link", NS)
        out.append(dict(title=clean(e.findtext("atom:title", "", NS)), link=(l.get("href") if l is not None else ""),
                        date=to_date(e.findtext("atom:updated", "", NS) or e.findtext("atom:published", "", NS)), media=media, track=track))
    return [x for x in out if x["title"] and x["link"].startswith("https://")][:MAX_PER_SOURCE]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    with open(DATA, encoding="utf-8") as f: data = json.load(f)
    old = data.get("auto_feed") or []
    new, status = [], {}
    for media, track, url in SOURCES:
        try:
            got = parse(fetch(url), media, track)
            if not got: raise ValueError("no entries parsed")
            new += got; status[media] = f"OK ({len(got)})"
        except Exception as e:
            status[media] = f"SKIP ({type(e).__name__}: {e})"
        print(f"[{media}] {status[media]}  {url}")
    if not new:
        print("No source succeeded; keeping existing auto_feed unchanged."); return 0
    # keep old entries from failed sources
    ok = {m for m, s in status.items() if s.startswith("OK")}
    merged = new + [x for x in old if x.get("media") not in ok]
    seen, final = set(), []
    for x in sorted(merged, key=lambda x: x.get("date", ""), reverse=True):
        if x["link"] in seen: continue
        seen.add(x["link"]); final.append(x)
    final = final[:MAX_TOTAL]
    if not final:
        print("Empty result; keeping existing."); return 0
    print(f"auto_feed: {len(old)} -> {len(final)} entries")
    if a.dry_run:
        print("--dry-run: not writing."); return 0
    if final != old:
        data["auto_feed"] = final
        data["updated_at"] = (datetime.now(timezone.utc) + timedelta(hours=8)).strftime("%Y-%m-%d")
        with open(DATA, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1); f.write("\n")
    return 0

if __name__ == "__main__":
    sys.exit(main())
