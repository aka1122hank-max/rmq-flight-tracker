#!/usr/bin/env python3
"""日雜選物雷達 weekly RSS/Atom/RDF fetcher (stdlib only).
Updates only `auto_feed` and `updated_at` of trends_data.json. Never touches `items`.
Failed sources are skipped; existing auto_feed is never replaced by an empty list.
"""
import argparse, html, json, re, sys, urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime

DATA = "trends_data.json"
MAX_PER_SOURCE = 6
MAX_TOTAL = 72
UA = "Mozilla/5.0 (compatible; RMQTrendRadar/7.4)"

# (media, track, url) — all 11 URLs verified HTTP 200 & parseable across 4 tracks
SOURCES = [
    # bestbuy: 生活實測／家電／日常好物
    ("ROOMIE", "bestbuy", "https://www.roomie.jp/feed/"),
    ("GetNavi web", "bestbuy", "https://getnavi.jp/feed/"),
    ("家電 Watch", "bestbuy", "https://kaden.watch.impress.co.jp/data/rss/1.0/kdw/feed.rdf"),
    # fashion: 都會潮流／服飾選物
    ("POPEYE Web", "fashion", "https://popeyemagazine.jp/feed/"),
    ("FUDGE.jp", "fashion", "https://fudge.jp/feed/"),
    ("FASHIONSNAP", "fashion", "https://www.fashionsnap.com/rss.xml"),
    # outdoor: 硬派戶外／機能裝備
    ("GO OUT WEB", "outdoor", "https://web.goout.jp/feed/"),
    ("CAMP HACK", "outdoor", "https://camphack.nap-camp.com/feed"),
    ("BE-PAL", "outdoor", "https://www.bepal.net/feed"),
    # limited: 新鮮獵奇／限定 TOP
    ("MonoMax", "limited", "https://monomax.jp/feed"),
    ("BRUTUS", "limited", "https://brutus.jp/feed/"),
]

NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "rdf": "http://purl.org/rss/1.0/",
    "dc": "http://purl.org/dc/elements/1.1/",
}


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s or ""))).strip()


def to_date(s):
    if not s:
        return ""
    try:
        return parsedate_to_datetime(s).astimezone(timezone.utc).strftime("%Y-%m-%d")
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
        # Tolerate undeclared namespace prefixes (e.g. CAMP HACK)
        txt = raw.decode("utf-8", "replace")
        declared = set(re.findall(r"xmlns:(\w+)=", txt))
        txt = re.sub(
            r"(</?)(\w+):(\w+)",
            lambda m: m.group(0) if m.group(2) in declared else m.group(1) + m.group(3),
            txt,
        )
        txt = re.sub(
            r"\s(\w+):(\w+)=",
            lambda m: m.group(0) if m.group(1) in declared or m.group(1) in ("xml", "xmlns") else " " + m.group(2) + "=",
            txt,
        )
        txt = re.sub(r"^<\?xml[^>]*\?>", "", txt.lstrip("\ufeff").strip())
        root = ET.fromstring(txt)

    out = []
    # RSS 2.0 items
    for it in root.iter("item"):
        link = clean(it.findtext("link"))
        date_txt = it.findtext("pubDate") or it.findtext("dc:date", "", NS) or it.findtext("date")
        out.append({
            "title": clean(it.findtext("title")),
            "link": link,
            "date": to_date(date_txt),
            "media": media,
            "track": track,
        })

    # RSS 1.0 (RDF) items (e.g. 家電 Watch)
    for it in root.iter("{http://purl.org/rss/1.0/}item"):
        link = clean(it.findtext("rdf:link", "", NS))
        date_txt = it.findtext("dc:date", "", NS)
        out.append({
            "title": clean(it.findtext("rdf:title", "", NS)),
            "link": link,
            "date": to_date(date_txt),
            "media": media,
            "track": track,
        })

    # Atom entries
    for e in root.findall("atom:entry", NS):
        l = e.find("atom:link", NS)
        date_txt = e.findtext("atom:updated", "", NS) or e.findtext("atom:published", "", NS)
        out.append({
            "title": clean(e.findtext("atom:title", "", NS)),
            "link": l.get("href") if l is not None else "",
            "date": to_date(date_txt),
            "media": media,
            "track": track,
        })

    valid = [x for x in out if x["title"] and x["link"].startswith("https://")]
    # Deduplicate within same feed
    seen_local, dedup = set(), []
    for x in valid:
        if x["link"] in seen_local:
            continue
        seen_local.add(x["link"])
        dedup.append(x)
    return dedup[:MAX_PER_SOURCE]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    with open(DATA, encoding="utf-8") as f:
        data = json.load(f)
    old = data.get("auto_feed") or []
    new, status = [], {}
    for media, track, url in SOURCES:
        try:
            got = parse(fetch(url), media, track)
            if not got:
                raise ValueError("no entries parsed")
            new += got
            status[media] = f"OK ({len(got)})"
        except Exception as e:
            status[media] = f"SKIP ({type(e).__name__}: {e})"
        print(f"[{track:7s}] [{media}] {status[media]}  {url}")
    if not new:
        print("No source succeeded; keeping existing auto_feed unchanged.")
        return 0
    # Keep old entries from failed sources so outages never erase data
    ok = {m for m, s in status.items() if s.startswith("OK")}
    merged = new + [x for x in old if x.get("media") not in ok]
    seen, final = set(), []
    for x in sorted(merged, key=lambda x: x.get("date", ""), reverse=True):
        if x["link"] in seen:
            continue
        seen.add(x["link"])
        final.append(x)
    final = final[:MAX_TOTAL]
    if not final:
        print("Empty result; keeping existing.")
        return 0
    by_track = Counter(x.get("track", "unknown") for x in final)
    print("Track summary:", {t: by_track.get(t, 0) for t in ("bestbuy", "fashion", "outdoor", "limited")})
    print(f"auto_feed: {len(old)} -> {len(final)} entries")
    if a.dry_run:
        print("--dry-run: not writing.")
        return 0
    if final != old:
        data["auto_feed"] = final
        data["updated_at"] = (datetime.now(timezone.utc) + timedelta(hours=8)).strftime("%Y-%m-%d")
        with open(DATA, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
