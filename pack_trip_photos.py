#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
pack_trip_photos.py — 大量旅遊相片（如 380 張）一鍵轉輕量 WebP ＋ 自動依日期分天 ＋ 寫入 travelogues.json

適用情境：
- 單趟旅遊有 100～500 張照片，不想塞進單一 JSON 拖慢載入，也不想租付費圖床。
- 本腳本會將所有照片轉成高畫質輕量 WebP（長邊 1280px，約 60–90 KB/張，380 張合計約 25–32 MB），
  分別存入專案內的 photos/<trip_id>/ 資料夾，並自動讀取 EXIF 拍攝時間對應到 Day 1～Day N，
  直接寫入 travelogues.json。推上 GitHub 後，Cloudflare Pages 免費託管＋網頁自動分頁極速載入！

安裝相依套件（僅需執行一次）：
    pip install pillow pillow-heif

使用範例（以 2026 鹿兒島 380 張為例）：
    python pack_trip_photos.py --trip trip_2026_08_koj --src "D:\Photos\2026鹿兒島"

進階參數：
    --max-dim 1280      最長邊像素（預設 1280；手機＋電腦看都很清晰）
    --quality 78        WebP 品質（預設 78；想更省空間可設 70）
    --json travelogues.json  目標遊記 JSON 檔路徑
    --limit 0           限制張數（預設 0 表示全部打包；想只取每 N 張可改用 --every）
    --every 1           取樣間隔（例如設 2 可從 380 張精選一半 190 張）
"""

import argparse
import csv
import json
import os
import re
from datetime import datetime
from pathlib import Path

from PIL import ExifTags, Image, ImageOps

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except Exception:
    pass

SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".bmp"}


def natural_key(text: str):
    return [int(c) if c.isdigit() else c.lower() for c in re.split(r"(\d+)", text)]


def _dms_to_deg(dms, ref):
    try:
        d = float(dms[0])
        m = float(dms[1])
        s = float(dms[2])
        val = d + m / 60.0 + s / 3600.0
        if ref in ("S", "W"):
            val = -val
        return round(val, 6)
    except Exception:
        return None


def extract_exif_meta(img: Image.Image):
    """Extract shooting timestamp (datetime) and GPS (lat, lon) if present."""
    shot_dt = None
    lat, lon = None, None
    try:
        exif = img.getexif()
        if not exif:
            return None, None, None
        tag_map = {ExifTags.TAGS.get(k, k): v for k, v in exif.items()}
        # Check DateTimeOriginal in EXIF IFD (0x8769) first
        dt_str = None
        try:
            exif_ifd = exif.get_ifd(0x8769)
            dt_str = exif_ifd.get(36867) or exif_ifd.get(36868)
        except Exception:
            pass
        if not dt_str:
            dt_str = tag_map.get("DateTimeOriginal") or tag_map.get("DateTime")
        if dt_str and isinstance(dt_str, str):
            dt_str = dt_str.strip().replace("-", ":")
            try:
                shot_dt = datetime.strptime(dt_str[:19], "%Y:%m:%d %H:%M:%S")
            except Exception:
                pass

        # GPS IFD (0x8825)
        try:
            gps_ifd = exif.get_ifd(0x8825)
            if gps_ifd:
                gps = {ExifTags.GPSTAGS.get(k, k): v for k, v in gps_ifd.items()}
                if "GPSLatitude" in gps and "GPSLatitudeRef" in gps:
                    lat = _dms_to_deg(gps["GPSLatitude"], gps["GPSLatitudeRef"])
                if "GPSLongitude" in gps and "GPSLongitudeRef" in gps:
                    lon = _dms_to_deg(gps["GPSLongitude"], gps["GPSLongitudeRef"])
        except Exception:
            pass
    except Exception:
        pass
    return shot_dt, lat, lon


def infer_day_label(shot_dt, start_date_str: str, total_days: int, idx: int, total_files: int):
    """Map photo to Day 1..Day N using EXIF date if available, else proportional fallback."""
    if shot_dt and start_date_str:
        try:
            start_dt = datetime.strptime(start_date_str[:10], "%Y-%m-%d").date()
            diff = (shot_dt.date() - start_dt).days + 1
            if 1 <= diff <= max(total_days, 1):
                return f"Day {diff}"
        except Exception:
            pass
    # Fallback when LINE strips EXIF: keep natural order & group evenly only if no EXIF at all
    return ""


def main():
    parser = argparse.ArgumentParser(description="批次壓縮旅遊相片為輕量 WebP 並寫入 travelogues.json")
    parser.add_argument("--trip", required=True, help="目標遊記 ID（例如 trip_2026_08_koj）")
    parser.add_argument("--src", required=True, help="本機原始相片資料夾路徑")
    parser.add_argument("--json", default="travelogues.json", help="travelogues.json 路徑（預設同目錄）")
    parser.add_argument("--out-root", default="photos", help="輸出相片根目錄（預設 ./photos）")
    parser.add_argument("--max-dim", type=int, default=1280, help="最長邊像素（預設 1280）")
    parser.add_argument("--quality", type=int, default=78, help="WebP 品質 50-90（預設 78）")
    parser.add_argument("--every", type=int, default=1, help="取樣間隔（預設 1＝全部保留；設 2＝每隔一張取一張）")
    parser.add_argument("--limit", type=int, default=0, help="最多打包幾張（0＝不限）")
    args = parser.parse_args()

    src_dir = Path(args.src)
    if not src_dir.is_dir():
        raise SystemExit(f"[錯誤] 找不到來源資料夾：{src_dir}")

    json_path = Path(args.json)
    if not json_path.is_file():
        raise SystemExit(f"[錯誤] 找不到 {json_path}，請確認目前目錄是否為倉庫根目錄。")

    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    trips = data["trips"] if isinstance(data, dict) else data
    target_trip = next((t for t in trips if t.get("id") == args.trip), None)
    if not target_trip:
        avail = ", ".join(t.get("id", "") for t in trips[:10])
        raise SystemExit(f"[錯誤] 找不到 trip id={args.trip}。可用 ID 範例：{avail}")

    raw_files = sorted(
        [p for p in src_dir.rglob("*") if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS],
        key=lambda p: natural_key(str(p.relative_to(src_dir))),
    )
    if not raw_files:
        raise SystemExit(f"[錯誤] 資料夾內沒有支援的相片檔案：{src_dir}")

    # First pass: read EXIF timestamps so photos sort strictly chronologically when EXIF exists
    records = []
    exif_hits = 0
    for p in raw_files:
        try:
            with Image.open(p) as im:
                shot_dt, lat, lon = extract_exif_meta(im)
                if shot_dt:
                    exif_hits += 1
                records.append((shot_dt, lat, lon, p))
        except Exception as exc:
            print(f"[略過損壞檔] {p.name}: {exc}")

    if exif_hits >= len(records) * 0.5:
        records.sort(key=lambda r: (r[0] or datetime.max, natural_key(r[3].name)))
        print(f"[排序] 偵測到 {exif_hits}/{len(records)} 張含 EXIF 拍攝時間，已依精準時間軸排序！")
    else:
        print(f"[排序] EXIF 較少（{exif_hits}/{len(records)}，推測來自 LINE 相簿），維持原始檔名順序。")

    if args.every > 1:
        records = records[:: args.every]
    if args.limit > 0:
        records = records[: args.limit]

    out_dir = Path(args.out_root) / args.trip
    out_dir.mkdir(parents=True, exist_ok=True)

    start_date_str = str(target_trip.get("dates", ""))[:10]
    total_days = int(target_trip.get("days", 1) or 1)

    photo_entries = []
    timeline_rows = []
    total_bytes = 0

    for idx, (shot_dt, lat, lon, src_path) in enumerate(records, start=1):
        out_name = f"{idx:03d}.webp"
        out_file = out_dir / out_name
        with Image.open(src_path) as im:
            im = ImageOps.exif_transpose(im)
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGB")
            w, h = im.size
            if max(w, h) > args.max_dim:
                im.thumbnail((args.max_dim, args.max_dim), Image.Resampling.LANCZOS)
            im.save(out_file, "WEBP", quality=args.quality, method=6)

        size_bytes = out_file.stat().st_size
        total_bytes += size_bytes
        kb = max(1, round(size_bytes / 1024))
        day_lbl = infer_day_label(shot_dt, start_date_str, total_days, idx, len(records))
        time_str = shot_dt.strftime("%m/%d %H:%M") if shot_dt else ""
        caption = f"{time_str}" if time_str else f"旅途記憶 #{idx:03d}"

        entry = {
            "id": f"ph_{args.trip}_{idx:03d}",
            "src": f"./{args.out_root}/{args.trip}/{out_name}",
            "caption": caption,
            "kb": kb,
        }
        if day_lbl:
            entry["day"] = day_lbl
        photo_entries.append(entry)
        timeline_rows.append({
            "seq": idx,
            "file": out_name,
            "orig_name": src_path.name,
            "day": day_lbl,
            "shot_time": shot_dt.strftime("%Y-%m-%d %H:%M:%S") if shot_dt else "",
            "lat": lat if lat is not None else "",
            "lon": lon if lon is not None else "",
            "kb": kb,
        })

    target_trip["photos"] = photo_entries
    target_trip["photo_total_hint"] = len(photo_entries)

    if isinstance(data, dict):
        data["updated_at"] = datetime.now().strftime("%Y-%m-%d")

    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    csv_path = out_dir / "photo_timeline.csv"
    with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["seq", "file", "orig_name", "day", "shot_time", "lat", "lon", "kb"])
        writer.writeheader()
        writer.writerows(timeline_rows)

    mb = total_bytes / (1024 * 1024)
    print(f"\n[完成] 共打包 {len(photo_entries)} 張 WebP 至 {out_dir}/")
    print(f"       總容量約 {mb:.2f} MB（平均 {total_bytes / max(len(photo_entries), 1) / 1024:.1f} KB/張）")
    print(f"       已自動寫入 {json_path}，並輸出時間軌跡表：{csv_path}")
    print("       下一步：git add photos/ travelogues.json && git commit -m \"Add trip photos\" && git push")


if __name__ == "__main__":
    main()
