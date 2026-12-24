#!/usr/bin/env python3
"""
静态化导出脚本（用于 GitHub Pages / Cloudflare Pages / Vercel 零服务器托管）：
1. 按北京时间 (UTC+8) 采集并生成当日 15 首日系五大流派推荐歌单
2. 支持 --backfill N 一次补齐最近 N 天归档
3. 扫描 public/static-data/YYYY-MM-DD.json 完整保留历期归档，输出 meta.json / latest.json / pool.json
"""

import argparse
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.aggregator import generate_daily_playlist
from backend.config import (
    DAILY_REFRESH_HOUR,
    DAILY_REFRESH_MINUTE,
    GENRE_META,
    MOOD_TAGS,
    PUBLIC_DIR,
    SOURCE_META,
)
from backend.db import init_db

CN_TZ = timezone(timedelta(hours=8))
DATE_FILE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}\.json$")


def rebuild_indexes(out_dir: Path, latest_date: str) -> None:
    """扫描所有日期 JSON，生成全量 archives 索引（meta.json）、latest.json 和曲库漫游池（pool.json）。"""
    date_files = sorted(
        [p for p in out_dir.iterdir() if p.is_file() and DATE_FILE_RE.match(p.name)],
        key=lambda p: p.name,
        reverse=True,
    )

    archives: List[Dict[str, Any]] = []
    pool_map: Dict[str, Dict[str, Any]] = {}
    latest_payload: Dict[str, Any] = {}

    for p in date_files[:90]:
        try:
            pl = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            continue
        tracks = pl.get("tracks") or []
        if not tracks:
            continue

        lead_cover = next((t.get("cover_url", "") for t in tracks if t.get("cover_url")), "")
        archives.append(
            {
                "date": pl["date"],
                "title": pl.get("title", "TOKYO VINYL DAILY"),
                "subtitle": pl.get("subtitle", ""),
                "updated_at": pl.get("updated_at", ""),
                "ai_powered": bool(pl.get("ai_powered")),
                "track_count": len(tracks),
                "lead_cover": lead_cover,
            }
        )

        if not latest_payload or pl["date"] == latest_date:
            if not latest_payload:
                latest_payload = pl
            elif pl["date"] == latest_date:
                latest_payload = pl

        for t in tracks:
            key = t.get("track_key")
            if key and key not in pool_map:
                pool_map[key] = t

    if latest_payload:
        (out_dir / "latest.json").write_text(
            json.dumps(latest_payload, ensure_ascii=False, indent=2), encoding="utf-8"
        )

    effective_today = latest_payload.get("date") if latest_payload else latest_date
    meta = {
        "today": effective_today,
        "genres": list(GENRE_META.values()),
        "sources": list(SOURCE_META.values()),
        "moods": MOOD_TAGS,
        "refresh_schedule": f"{DAILY_REFRESH_HOUR:02d}:{DAILY_REFRESH_MINUTE:02d}",
        "archives": archives,
    }
    (out_dir / "meta.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    pool_payload = {
        "updated_at": datetime.now(CN_TZ).isoformat(timespec="seconds"),
        "count": len(pool_map),
        "tracks": list(pool_map.values()),
    }
    (out_dir / "pool.json").write_text(
        json.dumps(pool_payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="生成 TOKYO VINYL DAILY 静态托管数据")
    parser.add_argument("--date", help="指定生成日期 (YYYY-MM-DD)，默认为北京时间今日")
    parser.add_argument("--backfill", type=int, default=1, help="向前补齐天数（默认仅生成当天 1 天）")
    parser.add_argument("--force", action="store_true", help="即使目标日期 JSON 已存在也强制重新抓取")
    args = parser.parse_args()

    init_db()
    out_dir = PUBLIC_DIR / "static-data"
    out_dir.mkdir(parents=True, exist_ok=True)

    base_dt = (
        datetime.strptime(args.date, "%Y-%m-%d").replace(tzinfo=CN_TZ)
        if args.date
        else datetime.now(CN_TZ)
    )
    latest_date = base_dt.strftime("%Y-%m-%d")

    days = max(1, args.backfill)
    for offset in range(days - 1, -1, -1):
        target_date = (base_dt - timedelta(days=offset)).strftime("%Y-%m-%d")
        target_file = out_dir / f"{target_date}.json"
        if target_file.exists() and not args.force and offset > 0:
            print(f"[Static Export] 跳过已存在归档：{target_date}")
            continue
        print(f"[Static Export] 正在采集并生成 {target_date} 歌单...")
        pl = generate_daily_playlist(date_str=target_date)
        pl["updated_at"] = datetime.now(CN_TZ).isoformat(timespec="seconds")
        target_file.write_text(
            json.dumps(pl, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        stats = pl.get("source_stats", {})
        print(
            f"[Static Export] {target_date} 完成：{len(pl.get('tracks', []))} 首 | "
            f"共振 {stats.get('resonance_tracks', 0)} 首 | 可试听 {stats.get('playable_previews', 0)} 首"
        )

    rebuild_indexes(out_dir, latest_date)
    print(f"[Static Export] 已更新索引 meta.json / latest.json / pool.json -> {out_dir}")


if __name__ == "__main__":
    main()
