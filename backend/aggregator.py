"""
跨平台标准化去重、日系五大流派分类打分与每日 30 首精选编排引擎。
"""

import hashlib
import random
import re
import time
import unicodedata
import urllib.parse
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from .ai_curator import curate_playlist_editorial
from .catalog import (
    ANIME_TRACK_MAP,
    ARTIST_ALIASES,
    ARTIST_GENRE_INDEX,
    FALLBACK_TRACKS,
    NON_JAPANESE_HINTS,
)
from .config import DAILY_TOTAL, GENRE_QUOTAS
from .db import save_fetch_log, save_playlist
from .fetchers import enrich_selected_tracks, fetch_all_sources

KANA_RE = re.compile(r"[\u3040-\u309f\u30a0-\u30ff]")
BRACKET_NOISE_RE = re.compile(
    r"[\(\[（【][^)\]）】]*(feat|remaster|version|ver\.|edit|mix|live|tv size|single|from the first take|album|acoustic|movie|アニメ|ドラマ)[^)\]）】]*[\)\]）】]",
    re.IGNORECASE,
)
SIMPLE_PARENS_RE = re.compile(r"[\(\[（【].*?[\)\]）】]")
NON_WORD_RE = re.compile(r"[^\w\u3040-\u30ff\u4e00-\u9fff]+")


def canonicalize_artist(artist: str) -> str:
    primary = re.split(r"\s*[/,&、×]\s*|\s+[xX]\s+|\s+feat\.|\s+ft\.", artist, maxsplit=1, flags=re.IGNORECASE)[0].strip()
    norm = unicodedata.normalize("NFKC", primary).strip()
    low = norm.lower()
    if low in ARTIST_ALIASES:
        return ARTIST_ALIASES[low]
    # 部分匹配别名
    for alias, target in ARTIST_ALIASES.items():
        if alias == low:
            return target
    return norm


def canonicalize_title(title: str) -> str:
    s = unicodedata.normalize("NFKC", title).strip()
    s = BRACKET_NOISE_RE.sub("", s)
    # 去掉 " - Single" 或 " - From ..." 尾部标注
    s = re.split(r"\s+[-–—]\s+(?:from|remaster|single|tv|movie|when|ver)", s, maxsplit=1, flags=re.IGNORECASE)[0]
    s = SIMPLE_PARENS_RE.sub("", s)
    s = NON_WORD_RE.sub("", s).lower()
    return s


def make_track_key(title: str, artist: str) -> str:
    ca = canonicalize_artist(artist).lower()
    ct = canonicalize_title(title)
    return f"{ca}::{ct}"


def is_japanese_relevant(item: Dict[str, Any]) -> bool:
    title = item.get("title", "")
    artist = item.get("artist", "")
    combined_low = f"{title} {artist}".lower()

    # 黑名单拦截非日系热门
    for bad in NON_JAPANESE_HINTS:
        if bad in combined_low:
            return False

    canon_artist = canonicalize_artist(artist)
    if canon_artist.lower() in ARTIST_GENRE_INDEX:
        return True

    # 含平假名/片假名视为明确日系
    if KANA_RE.search(title) or KANA_RE.search(artist):
        return True

    # Apple Music 日本榜且非明显欧美/K-Pop
    cat = (item.get("source_category") or "").lower()
    if any(k in cat for k in ("j-pop", "anime", "アニメ", "歌謡曲", "city pop")):
        return True

    # 来自种子流派精准检索
    if item.get("hint_genre") in GENRE_QUOTAS and item.get("chart_name", "").endswith("流派精选"):
        return True

    return False


def detect_anime_title(title: str, artist: str, album: str) -> str:
    low_t = unicodedata.normalize("NFKC", title).lower().strip()
    clean_t = canonicalize_title(title)
    for kw, anime in ANIME_TRACK_MAP.items():
        # 短词或纯 ASCII 词需严格按去括号后的纯净歌名匹配，避免误伤 (Souvenir Live) 等副标题
        if kw.isascii() and len(kw) <= 10:
            if clean_t == re.sub(r"[^a-z0-9]+", "", kw):
                return anime
        elif len(kw) <= 2:
            if low_t == kw or clean_t == kw:
                return anime
        else:
            if kw in low_t:
                return anime
    low_all = f"{low_t} {album.lower()}"
    if any(k in low_all for k in ("tvアニメ", "劇場版", "anime", "オープニング", "エンディング", "soundtrack")):
        return "日本动画主题曲 / OST"
    return ""


def classify_genre(item: Dict[str, Any], anime_title: str) -> Tuple[str, List[str]]:
    title = item.get("title", "")
    artist = item.get("artist", "")
    album = item.get("album", "")
    cat = (item.get("source_category") or "").lower()
    hint = item.get("hint_genre") or ""
    canon_artist = canonicalize_artist(artist)

    sub_genres: List[str] = []

    # 1. 强动漫信号优先识别为 anisong
    if anime_title and (
        anime_title.startswith("《")
        or "动画" in anime_title
        or hint == "anisong"
        or "acg" in cat
        or "动漫" in cat
        or "anime" in cat
        or "アニメ" in cat
    ):
        if canon_artist.lower() in ARTIST_GENRE_INDEX:
            artist_genre = ARTIST_GENRE_INDEX[canon_artist.lower()][0]
            if artist_genre != "anisong":
                sub_genres.append(artist_genre)
        return "anisong", sub_genres

    # 2. 权威日系艺人流派词库精确命中
    if canon_artist.lower() in ARTIST_GENRE_INDEX:
        primary_genre = ARTIST_GENRE_INDEX[canon_artist.lower()][0]
        if hint and hint != primary_genre and hint in GENRE_QUOTAS:
            sub_genres.append(hint)
        return primary_genre, sub_genres

    # 3. 分类/标题关键词规则
    text = f"{title} {album} {cat}".lower()
    if any(k in text for k in ("city pop", "citypop", "シティポップ", "80s", "plastic love", "stay with me")):
        return "citypop", sub_genres
    if any(k in text for k in ("jazz", "ジャズ", "trio", "bossa", "swing", "sax", "fusion")):
        return "j_jazz", sub_genres
    if any(k in text for k in ("r&b", "soul", "neo-soul", "groove", "funk", "chill")):
        return "j_rnb", sub_genres
    if any(k in text for k in ("acg", "动漫", "anime", "アニメ", "op", "ed", "ost")):
        return "anisong", sub_genres

    if hint in GENRE_QUOTAS:
        return hint, sub_genres

    return "jpop", sub_genres


def build_platform_links(
    title: str,
    artist: str,
    direct_urls: Dict[str, str],
) -> Dict[str, Any]:
    q = urllib.parse.quote(f"{title} {artist.split('/')[0].strip()}")
    apple_direct = bool(direct_urls.get("apple"))
    netease_direct = bool(direct_urls.get("netease"))
    qq_direct = bool(direct_urls.get("qq"))
    return {
        "apple": direct_urls.get("apple") or f"https://music.apple.com/jp/search?term={q}",
        "netease": direct_urls.get("netease") or f"https://music.163.com/#/search/m/?s={q}&type=1",
        "qq": direct_urls.get("qq") or f"https://y.qq.com/n/ryqq/search?w={q}",
        "apple_direct": apple_direct,
        "netease_direct": netease_direct,
        "qq_direct": qq_direct,
    }


def _merge_raw_items(raw_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """将三平台抓取到的原始条目按标准化 Key 合并，计算共振来源与最佳元信息。"""
    merged: Dict[str, Dict[str, Any]] = {}

    for item in raw_items:
        if not is_japanese_relevant(item):
            continue

        title = item["title"]
        artist = item["artist"]
        key = make_track_key(title, artist)
        if not key or key.endswith("::"):
            continue

        src = item["source"]
        rank = int(item.get("rank", 50) or 50)
        anime_title = detect_anime_title(title, artist, item.get("album", ""))
        genre, sub_genres = classify_genre(item, anime_title)

        if key not in merged:
            merged[key] = {
                "track_key": key,
                "title": title,
                "artist": canonicalize_artist(artist),
                "display_artist": artist,
                "album": item.get("album", ""),
                "release_year": item.get("release_year", ""),
                "genre": genre,
                "sub_genres": list(sub_genres),
                "sources": [src],
                "source_ranks": {src: {"rank": rank, "chart": item.get("chart_name", "")}},
                "direct_urls": {src: item.get("platform_url", "")} if item.get("platform_url") else {},
                "cover_url": item.get("cover_url", ""),
                "preview_url": item.get("preview_url", ""),
                "duration_ms": int(item.get("duration_ms", 0) or 0),
                "anime_title": anime_title,
            }
        else:
            rec = merged[key]
            if src not in rec["sources"]:
                rec["sources"].append(src)
            prev_rank = rec["source_ranks"].get(src, {}).get("rank", 999)
            if rank < prev_rank:
                rec["source_ranks"][src] = {"rank": rank, "chart": item.get("chart_name", "")}
            if item.get("platform_url") and src not in rec["direct_urls"]:
                rec["direct_urls"][src] = item["platform_url"]
            # 优先使用 Apple 600x600 高清封面和官方 30 秒试听
            if item.get("preview_url") and not rec["preview_url"]:
                rec["preview_url"] = item["preview_url"]
            if item.get("cover_url") and (not rec["cover_url"] or src == "apple"):
                rec["cover_url"] = item["cover_url"]
            if item.get("release_year") and not rec["release_year"]:
                rec["release_year"] = item["release_year"]
            if item.get("album") and not rec["album"]:
                rec["album"] = item["album"]
            if item.get("duration_ms") and not rec["duration_ms"]:
                rec["duration_ms"] = int(item["duration_ms"])
            if anime_title and not rec["anime_title"]:
                rec["anime_title"] = anime_title
            # 若原先是 jpop，新来源给出了更精准流派（如 citypop/j_rnb/j_jazz/anisong），则升级流派
            if rec["genre"] == "jpop" and genre != "jpop":
                rec["genre"] = genre
            for sg in sub_genres:
                if sg not in rec["sub_genres"] and sg != rec["genre"]:
                    rec["sub_genres"].append(sg)

    out = list(merged.values())
    for rec in out:
        rec["links"] = build_platform_links(rec["title"], rec["artist"], rec["direct_urls"])
        rec.pop("direct_urls", None)
    return out


def _score_track(rec: Dict[str, Any], rng: random.Random) -> float:
    src_count = len(rec["sources"])
    score = 40.0
    # 多平台共振强加权
    if src_count >= 3:
        score += 75.0
    elif src_count == 2:
        score += 38.0

    # 榜单最高排名分
    best_rank = min((v.get("rank", 50) for v in rec["source_ranks"].values()), default=50)
    score += max(0.0, 32.0 - best_rank * 0.7)

    # 命中精选艺人库加权
    if rec["artist"].lower() in ARTIST_GENRE_INDEX:
        score += 22.0

    # 试听与封面完整度加权
    if rec.get("preview_url"):
        score += 10.0
    if rec.get("cover_url"):
        score += 5.0

    # 日期确定性轮换扰动，让每天歌单都具有新鲜感
    score += rng.uniform(0.0, 18.0)
    return round(score, 2)


def _interleave_radio_flow(selected_by_genre: Dict[str, List[Dict[str, Any]]]) -> List[Dict[str, Any]]:
    """按深夜东京电台听感曲线交替排布五大流派，而非呆板分段堆砌（30 首双段曲线）。"""
    single_wave = [
        "citypop", "j_rnb", "jpop", "anisong", "j_jazz",
        "citypop", "j_rnb", "anisong", "jpop", "citypop",
        "j_jazz", "j_rnb", "anisong", "jpop", "citypop",
    ]
    pattern = single_wave * 2
    queues = {g: list(lst) for g, lst in selected_by_genre.items()}
    ordered: List[Dict[str, Any]] = []
    for g in pattern:
        if queues.get(g):
            ordered.append(queues[g].pop(0))
    # 补全剩余（若有配额微调）
    for g in ("citypop", "j_rnb", "j_jazz", "jpop", "anisong"):
        while queues.get(g):
            ordered.append(queues[g].pop(0))
    return ordered[:DAILY_TOTAL]


def _build_fallback_candidates() -> List[Dict[str, Any]]:
    out = []
    for idx, f in enumerate(FALLBACK_TRACKS, start=1):
        key = make_track_key(f["title"], f["artist"])
        out.append(
            {
                "track_key": key,
                "title": f["title"],
                "artist": f["artist"],
                "album": f["album"],
                "release_year": f["release_year"],
                "genre": f["genre"],
                "sub_genres": [],
                "sources": list(f["sources"]),
                "source_ranks": {s: {"rank": idx, "chart": "精选兜底库"} for s in f["sources"]},
                "cover_url": "",
                "preview_url": "",
                "duration_ms": 215000,
                "anime_title": f.get("anime_title", ""),
                "links": build_platform_links(f["title"], f["artist"], {}),
            }
        )
    return out


def generate_daily_playlist(date_str: Optional[str] = None, salt: str = "") -> Dict[str, Any]:
    """
    核心入口：并行采集 Apple Music / 网易云 / QQ 音乐 -> 合并共振 -> 五大流派精选 30 首
    -> iTunes 试听/封面补全 -> AI 或高品味规则生成乐评 -> 持久化 SQLite。
    """
    started = time.time()
    target_date = date_str or datetime.now().strftime("%Y-%m-%d")

    seed_int = int(hashlib.sha256(f"tokyo-vinyl::{target_date}::{salt}".encode("utf-8")).hexdigest()[:12], 16)
    rng = random.Random(seed_int)

    fetched = fetch_all_sources(rng)
    raw_items = fetched["items"]
    stats = fetched["stats"]

    candidates = _merge_raw_items(raw_items)
    used_fallback = False

    # 如果某流派候选极少（例如断网），补入高品味离线兜底曲库
    if len(candidates) < DAILY_TOTAL:
        used_fallback = True
        existing_keys = {c["track_key"] for c in candidates}
        for fb in _build_fallback_candidates():
            if fb["track_key"] not in existing_keys:
                candidates.append(fb)
                existing_keys.add(fb["track_key"])

    for c in candidates:
        c["resonance_score"] = _score_track(c, rng)

    candidates.sort(key=lambda x: x["resonance_score"], reverse=True)

    # 按五大流派配额选曲，同一艺人当日最多入选 1 首
    selected_by_genre: Dict[str, List[Dict[str, Any]]] = {g: [] for g in GENRE_QUOTAS}
    used_artists = set()
    used_keys = set()

    for genre, quota in GENRE_QUOTAS.items():
        pool = [c for c in candidates if c["genre"] == genre]
        for c in pool:
            if len(selected_by_genre[genre]) >= quota:
                break
            artist_key = c["artist"].lower()
            if artist_key in used_artists or c["track_key"] in used_keys:
                continue
            selected_by_genre[genre].append(c)
            used_artists.add(artist_key)
            used_keys.add(c["track_key"])

    # 如果个别流派不够配额，先从兜底库补对应流派，再从同流派候补补足
    fb_pool = _build_fallback_candidates()
    for genre, quota in GENRE_QUOTAS.items():
        if len(selected_by_genre[genre]) < quota:
            for fb in fb_pool:
                if fb["genre"] != genre:
                    continue
                if len(selected_by_genre[genre]) >= quota:
                    break
                if fb["artist"].lower() in used_artists or fb["track_key"] in used_keys:
                    continue
                fb["resonance_score"] = 68.0
                selected_by_genre[genre].append(fb)
                used_artists.add(fb["artist"].lower())
                used_keys.add(fb["track_key"])

    ordered = _interleave_radio_flow(selected_by_genre)

    # 补满 30 首（优先不重复艺人，若不足再允许同一艺人第 2 首）
    if len(ordered) < DAILY_TOTAL:
        for c in candidates:
            if len(ordered) >= DAILY_TOTAL:
                break
            if c["track_key"] in used_keys or c["artist"].lower() in used_artists:
                continue
            ordered.append(c)
            used_artists.add(c["artist"].lower())
            used_keys.add(c["track_key"])
    if len(ordered) < DAILY_TOTAL:
        for c in candidates:
            if len(ordered) >= DAILY_TOTAL:
                break
            if c["track_key"] in used_keys:
                continue
            ordered.append(c)
            used_keys.add(c["track_key"])

    # 为缺少官方 30 秒试听或高清封面的入选曲目并发补全 iTunes 信息
    enrich_selected_tracks(ordered)

    # 生成中文乐评、编曲亮点、氛围标签与当期卷首语（支持 Gemini AI + 规则无缝兜底）
    editorial = curate_playlist_editorial(target_date, ordered)

    resonance_count = sum(1 for t in ordered if len(t.get("sources", [])) >= 2)
    preview_count = sum(1 for t in ordered if t.get("preview_url"))

    source_stats = {
        "apple": stats["apple"],
        "netease": stats["netease"],
        "qq": stats["qq"],
        "merged_candidates": len(candidates),
        "resonance_tracks": resonance_count,
        "playable_previews": preview_count,
        "used_fallback": used_fallback,
    }

    playlist_obj = {
        "date": target_date,
        "title": editorial["title"],
        "subtitle": editorial["subtitle"],
        "editorial_note": editorial["editorial_note"],
        "source_stats": source_stats,
        "ai_powered": editorial["ai_powered"],
        "tracks": ordered,
    }

    save_playlist(playlist_obj)

    duration_ms = int((time.time() - started) * 1000)
    save_fetch_log(
        {
            "target_date": target_date,
            "apple_count": stats["apple"]["count"],
            "netease_count": stats["netease"]["count"],
            "qq_count": stats["qq"]["count"],
            "apple_ok": stats["apple"]["ok"],
            "netease_ok": stats["netease"]["ok"],
            "qq_ok": stats["qq"]["ok"],
            "duration_ms": duration_ms,
            "note": f"selected={len(ordered)}, resonance={resonance_count}, previews={preview_count}",
        }
    )

    return playlist_obj
