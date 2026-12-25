"""
三平台实时数据采集引擎：
1. Apple Music / iTunes（日本 Top 50 RSS + 日区五大流派种子 Search + 30秒官方高清试听补全）
2. 网易云音乐（日本 Oricon 榜 + 云音乐 ACG 榜 + 日系五大流派精准搜索）
3. QQ 音乐（日本榜 topId=17 + 动漫音乐榜 topId=72）
"""

import json
import random
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Dict, List, Optional, Tuple

from .catalog import GENRE_SEEDS
from .config import HTTP_TIMEOUT, USER_AGENT


def _http_get_json(url: str, headers: Optional[Dict[str, str]] = None, timeout: int = HTTP_TIMEOUT) -> Any:
    req_headers = {"User-Agent": USER_AGENT}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="ignore"))


def _http_post_json(
    url: str, payload: Dict[str, Any], headers: Optional[Dict[str, str]] = None, timeout: int = HTTP_TIMEOUT
) -> Any:
    req_headers = {"User-Agent": USER_AGENT, "Content-Type": "application/json"}
    if headers:
        req_headers.update(headers)
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=req_headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="ignore"))


def _upgrade_itunes_cover(url: str) -> str:
    if not url:
        return ""
    return (
        url.replace("100x100bb", "600x600bb")
        .replace("170x170bb", "600x600bb")
        .replace("60x60bb", "600x600bb")
    )


def _select_daily_seed_artists(rng: random.Random) -> List[Tuple[str, str]]:
    """按当日确定性随机种子，从五大流派各抽取代表艺人做三端跨平台检索（支撑每日 30 首）。"""
    picked: List[Tuple[str, str]] = []
    counts = {
        "citypop": 9,
        "j_rnb": 7,
        "j_jazz": 5,
        "jpop": 7,
        "anisong": 7,
    }
    for genre, count in counts.items():
        pool = list(GENRE_SEEDS[genre])
        rng.shuffle(pool)
        for artist_name, _, _ in pool[:count]:
            picked.append((artist_name, genre))
    return picked


def _fetch_itunes_rss() -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    url = "https://itunes.apple.com/jp/rss/topsongs/limit=50/json"
    data = _http_get_json(url)
    entries = data.get("feed", {}).get("entry", [])
    for idx, e in enumerate(entries, start=1):
        title = e.get("im:name", {}).get("label", "").strip()
        artist = e.get("im:artist", {}).get("label", "").strip()
        if not title or not artist:
            continue
        images = e.get("im:image", [])
        cover = _upgrade_itunes_cover(images[-1].get("label", "")) if images else ""
        album = e.get("im:collection", {}).get("im:name", {}).get("label", "")
        rel = e.get("im:releaseDate", {}).get("label", "")[:4]
        category = e.get("category", {}).get("attributes", {}).get("label", "")

        track_url = ""
        preview_url = ""
        links = e.get("link", [])
        if isinstance(links, dict):
            links = [links]
        for lk in links:
            attrs = lk.get("attributes", {})
            if attrs.get("rel") == "alternate" and attrs.get("href"):
                track_url = attrs["href"]
            elif attrs.get("rel") == "enclosure" and attrs.get("href"):
                preview_url = attrs["href"]

        items.append(
            {
                "source": "apple",
                "rank": idx,
                "chart_name": "Apple Music JP Top",
                "title": title,
                "artist": artist,
                "album": album,
                "release_year": rel,
                "cover_url": cover,
                "preview_url": preview_url,
                "duration_ms": 0,
                "platform_url": track_url,
                "hint_genre": "",
                "source_category": category,
            }
        )
    return items


def _fetch_itunes_artist(artist_name: str, genre_hint: str) -> List[Dict[str, Any]]:
    url = (
        "https://itunes.apple.com/search?term="
        + urllib.parse.quote(artist_name)
        + "&country=jp&media=music&entity=song&limit=6"
    )
    data = _http_get_json(url)
    out: List[Dict[str, Any]] = []
    for idx, r in enumerate(data.get("results", []), start=1):
        title = (r.get("trackName") or "").strip()
        artist = (r.get("artistName") or "").strip()
        if not title or not artist:
            continue
        # 跳过纯伴奏 / Karaoke 版本
        low = title.lower()
        if any(k in low for k in ("instrumental", "karaoke", "カラオケ", "off vocal", "less vocal")):
            continue
        out.append(
            {
                "source": "apple",
                "rank": 15 + idx * 3,
                "chart_name": "Apple Music 流派精选",
                "title": title,
                "artist": artist,
                "album": (r.get("collectionName") or "").strip(),
                "release_year": (r.get("releaseDate") or "")[:4],
                "cover_url": _upgrade_itunes_cover(r.get("artworkUrl100", "")),
                "preview_url": r.get("previewUrl", "") or "",
                "duration_ms": int(r.get("trackTimeMillis", 0) or 0),
                "platform_url": r.get("trackViewUrl", "") or "",
                "hint_genre": genre_hint,
                "source_category": r.get("primaryGenreName", ""),
            }
        )
    return out


def fetch_apple_music(seed_artists: List[Tuple[str, str]]) -> Tuple[List[Dict[str, Any]], bool]:
    items: List[Dict[str, Any]] = []
    ok = False
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(_fetch_itunes_rss): "rss"}
        for artist_name, genre_hint in seed_artists:
            futures[pool.submit(_fetch_itunes_artist, artist_name, genre_hint)] = artist_name
        for fut in as_completed(futures):
            try:
                res = fut.result()
                if res:
                    items.extend(res)
                    ok = True
            except Exception:
                continue
    return items, ok


def _fetch_netease_playlist(playlist_id: int, chart_name: str, hint_genre: str = "") -> List[Dict[str, Any]]:
    url = f"https://music.163.com/api/v6/playlist/detail?id={playlist_id}"
    data = _http_get_json(url, headers={"Referer": "https://music.163.com/"})
    tracks = data.get("playlist", {}).get("tracks", []) or []
    out: List[Dict[str, Any]] = []
    for idx, t in enumerate(tracks[:50], start=1):
        title = (t.get("name") or "").strip()
        artists = t.get("ar") or []
        artist = " / ".join(a.get("name", "").strip() for a in artists[:2] if a.get("name"))
        if not title or not artist:
            continue
        low = title.lower()
        if any(k in low for k in ("instrumental", "伴奏", "off vocal", "karaoke")):
            continue
        al = t.get("al") or {}
        song_id = t.get("id")
        cover = (al.get("picUrl") or "").replace("http://", "https://")
        if cover:
            cover = cover + "?param=500y500"
        out.append(
            {
                "source": "netease",
                "rank": idx,
                "chart_name": chart_name,
                "title": title,
                "artist": artist,
                "album": (al.get("name") or "").strip(),
                "release_year": "",
                "cover_url": cover,
                "preview_url": "",
                "duration_ms": int(t.get("dt", 0) or 0),
                "platform_url": f"https://music.163.com/#/song?id={song_id}" if song_id else "",
                "hint_genre": hint_genre,
                "source_category": chart_name,
            }
        )
    return out


def _fetch_netease_artist(artist_name: str, genre_hint: str) -> List[Dict[str, Any]]:
    url = (
        "https://music.163.com/api/cloudsearch/pc?s="
        + urllib.parse.quote(artist_name)
        + "&type=1&limit=5"
    )
    data = _http_get_json(url, headers={"Referer": "https://music.163.com/"})
    songs = data.get("result", {}).get("songs", []) or []
    out: List[Dict[str, Any]] = []
    for idx, t in enumerate(songs, start=1):
        title = (t.get("name") or "").strip()
        artists = t.get("ar") or []
        artist = " / ".join(a.get("name", "").strip() for a in artists[:2] if a.get("name"))
        if not title or not artist:
            continue
        low = title.lower()
        if any(k in low for k in ("instrumental", "伴奏", "off vocal", "karaoke", "翻唱", "cover")):
            continue
        al = t.get("al") or {}
        song_id = t.get("id")
        cover = (al.get("picUrl") or "").replace("http://", "https://")
        if cover:
            cover = cover + "?param=500y500"
        out.append(
            {
                "source": "netease",
                "rank": 16 + idx * 3,
                "chart_name": "网易云流派精选",
                "title": title,
                "artist": artist,
                "album": (al.get("name") or "").strip(),
                "release_year": "",
                "cover_url": cover,
                "preview_url": "",
                "duration_ms": int(t.get("dt", 0) or 0),
                "platform_url": f"https://music.163.com/#/song?id={song_id}" if song_id else "",
                "hint_genre": genre_hint,
                "source_category": "网易云日系推荐",
            }
        )
    return out


def fetch_netease_music(seed_artists: List[Tuple[str, str]]) -> Tuple[List[Dict[str, Any]], bool]:
    items: List[Dict[str, Any]] = []
    ok = False
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [
            pool.submit(_fetch_netease_playlist, 60131, "网易云日本Oricon榜", "jpop"),
            pool.submit(_fetch_netease_playlist, 71385702, "网易云ACG音乐榜", "anisong"),
        ]
        # 抽样检索流派代表音乐人，形成真正的三平台交叉共振
        for artist_name, genre_hint in seed_artists[:22]:
            futures.append(pool.submit(_fetch_netease_artist, artist_name, genre_hint))
        for fut in as_completed(futures):
            try:
                res = fut.result()
                if res:
                    items.extend(res)
                    ok = True
            except Exception:
                continue
    return items, ok


def fetch_qq_music() -> Tuple[List[Dict[str, Any]], bool]:
    """批量拉取 QQ 音乐日本榜（topId=17）与动漫音乐榜（topId=72）。"""
    payload = {
        "comm": {
            "cv": 4747474,
            "ct": 24,
            "format": "json",
            "inCharset": "utf-8",
            "outCharset": "utf-8",
            "uin": 0,
        },
        "jp_chart": {
            "module": "musicToplist.ToplistInfoServer",
            "method": "GetDetail",
            "param": {"topId": 17, "offset": 0, "num": 50, "period": ""},
        },
        "anime_chart": {
            "module": "musicToplist.ToplistInfoServer",
            "method": "GetDetail",
            "param": {"topId": 72, "offset": 0, "num": 50, "period": ""},
        },
    }
    try:
        data = _http_post_json(
            "https://u.y.qq.com/cgi-bin/musicu.fcg",
            payload,
            headers={"Referer": "https://y.qq.com/"},
        )
    except Exception:
        return [], False

    items: List[Dict[str, Any]] = []
    charts = [
        ("jp_chart", "QQ音乐日本榜", "jpop"),
        ("anime_chart", "QQ音乐动漫榜", "anisong"),
    ]
    for key, chart_name, hint_genre in charts:
        songs = data.get(key, {}).get("data", {}).get("songInfoList", []) or []
        for idx, s in enumerate(songs, start=1):
            title = (s.get("name") or "").strip()
            singers = s.get("singer") or []
            artist = " / ".join(sg.get("name", "").strip() for sg in singers[:2] if sg.get("name"))
            if not title or not artist:
                continue
            low = title.lower()
            if any(k in low for k in ("instrumental", "伴奏", "off vocal", "karaoke")):
                continue
            mid = s.get("mid", "")
            album_obj = s.get("album") or {}
            album_mid = album_obj.get("mid", "")
            cover = (
                f"https://y.gtimg.cn/music/photo_new/T002R500x500M000{album_mid}.jpg"
                if album_mid
                else ""
            )
            pub = (s.get("time_public") or "")[:4]
            items.append(
                {
                    "source": "qq",
                    "rank": idx,
                    "chart_name": chart_name,
                    "title": title,
                    "artist": artist,
                    "album": (album_obj.get("name") or "").strip(),
                    "release_year": pub,
                    "cover_url": cover,
                    "preview_url": "",
                    "duration_ms": int(s.get("interval", 0) or 0) * 1000,
                    "platform_url": f"https://y.qq.com/n/ryqq/songDetail/{mid}" if mid else "",
                    "hint_genre": hint_genre,
                    "source_category": chart_name,
                }
            )
    return items, bool(items)


def _lookup_itunes_single(title: str, artist: str) -> Optional[Dict[str, Any]]:
    query = f"{title} {artist.split('/')[0].strip()}"
    url = (
        "https://itunes.apple.com/search?term="
        + urllib.parse.quote(query)
        + "&country=jp&media=music&entity=song&limit=3"
    )
    try:
        data = _http_get_json(url, timeout=6)
        results = data.get("results", [])
        if not results:
            return None
        best = results[0]
        return {
            "cover_url": _upgrade_itunes_cover(best.get("artworkUrl100", "")),
            "preview_url": best.get("previewUrl", "") or "",
            "release_year": (best.get("releaseDate") or "")[:4],
            "album": (best.get("collectionName") or "").strip(),
            "duration_ms": int(best.get("trackTimeMillis", 0) or 0),
            "apple_url": best.get("trackViewUrl", "") or "",
        }
    except Exception:
        return None


def enrich_selected_tracks(tracks: List[Dict[str, Any]]) -> None:
    """为入选的最终歌单并发补全官方 30 秒高清试听、600x600 封面与 Apple Music 直链。"""
    targets = [t for t in tracks if not t.get("preview_url") or not t.get("cover_url")]
    if not targets:
        return
    with ThreadPoolExecutor(max_workers=8) as pool:
        future_map = {
            pool.submit(_lookup_itunes_single, t["title"], t["artist"]): t for t in targets
        }
        for fut in as_completed(future_map):
            track = future_map[fut]
            try:
                info = fut.result()
            except Exception:
                continue
            if not info:
                continue
            if not track.get("preview_url") and info.get("preview_url"):
                track["preview_url"] = info["preview_url"]
            if not track.get("cover_url") and info.get("cover_url"):
                track["cover_url"] = info["cover_url"]
            if not track.get("release_year") and info.get("release_year"):
                track["release_year"] = info["release_year"]
            if not track.get("album") and info.get("album"):
                track["album"] = info["album"]
            if not track.get("duration_ms") and info.get("duration_ms"):
                track["duration_ms"] = info["duration_ms"]
            if info.get("apple_url") and not track["links"].get("apple_direct"):
                track["links"]["apple"] = info["apple_url"]
                track["links"]["apple_direct"] = True


def fetch_all_sources(rng: random.Random) -> Dict[str, Any]:
    """并行执行三大平台数据采集，返回各平台数据与实时健康状态。"""
    seed_artists = _select_daily_seed_artists(rng)
    results: Dict[str, Tuple[List[Dict[str, Any]], bool]] = {}

    with ThreadPoolExecutor(max_workers=3) as pool:
        futs = {
            pool.submit(fetch_apple_music, seed_artists): "apple",
            pool.submit(fetch_netease_music, seed_artists): "netease",
            pool.submit(fetch_qq_music): "qq",
        }
        for fut in as_completed(futs):
            src = futs[fut]
            try:
                results[src] = fut.result()
            except Exception:
                results[src] = ([], False)

    apple_items, apple_ok = results.get("apple", ([], False))
    netease_items, netease_ok = results.get("netease", ([], False))
    qq_items, qq_ok = results.get("qq", ([], False))

    return {
        "items": apple_items + netease_items + qq_items,
        "stats": {
            "apple": {"count": len(apple_items), "ok": apple_ok},
            "netease": {"count": len(netease_items), "ok": netease_ok},
            "qq": {"count": len(qq_items), "ok": qq_ok},
        },
    }
