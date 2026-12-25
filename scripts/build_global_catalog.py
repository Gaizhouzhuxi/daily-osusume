#!/usr/bin/env python3
"""
构建全网 14 大曲风同源静态曲库（public/static-data/global-catalog.json）：
用于在手机端直连国内网络、海外 Apple iTunes API 较慢或超时时，
依然能够 0 延迟、100% 稳定推荐华语、港乐、欧美、K-Pop、摇滚、说唱、爵士、电子、民谣、古典、Lo-Fi、City Pop、动漫 OST 等全网曲目。
"""

import json
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "public" / "static-data" / "global-catalog.json"
CN_TZ = timezone(timedelta(hours=8))
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
NOISE_RE = re.compile(r"(karaoke|カラオケ|off vocal|less vocal|backing track|伴奏|minus one)", re.IGNORECASE)

# (检索词, 区域, 归属全网曲风, 语义标签列表)
CATALOG_SEEDS: List[Tuple[str, str, str, List[str]]] = [
    # 华语流行
    ("周杰倫", "tw", "华语流行", ["华语流行", "华语", "周杰伦", "国语", "中文", "青春", "怀旧"]),
    ("陶喆", "tw", "华语流行", ["华语流行", "华语", "R&B / Soul", "陶喆", "深夜"]),
    ("方大同", "tw", "华语流行", ["华语流行", "华语", "R&B / Soul", "方大同", "灵魂乐", "咖啡"]),
    ("林俊傑", "tw", "华语流行", ["华语流行", "华语", "林俊杰", "情歌", "伤感"]),
    ("孫燕姿", "tw", "华语流行", ["华语流行", "华语", "孙燕姿", "治愈", "青春"]),
    ("薛之謙", "tw", "华语流行", ["华语流行", "华语", "薛之谦", "伤感", "情歌"]),
    ("鄧紫棋", "tw", "华语流行", ["华语流行", "华语", "邓紫棋", "燃", "流行"]),
    ("五月天", "tw", "华语流行", ["华语流行", "华语", "摇滚 Rock", "五月天", "青春", "燃"]),
    # 港乐经典
    ("陳奕迅", "hk", "港乐经典", ["港乐经典", "港乐", "粤语", "陈奕迅", "伤感", "经典"]),
    ("張國榮", "hk", "港乐经典", ["港乐经典", "港乐", "粤语", "张国荣", "复古", "经典"]),
    ("王菲", "hk", "港乐经典", ["港乐经典", "港乐", "华语流行", "王菲", "空灵", "雨夜"]),
    ("Beyond", "hk", "港乐经典", ["港乐经典", "港乐", "粤语", "摇滚 Rock", "燃", "经典"]),
    ("張學友", "hk", "港乐经典", ["港乐经典", "港乐", "粤语", "张学友", "老歌", "情歌"]),
    # 欧美流行
    ("The Weeknd", "us", "欧美流行", ["欧美流行", "欧美", "R&B / Soul", "深夜", "车载", "电子"]),
    ("Billie Eilish", "us", "欧美流行", ["欧美流行", "欧美", "深夜", "微醺", "emo"]),
    ("Dua Lipa", "us", "欧美流行", ["欧美流行", "欧美", "舞曲", "健身", "通勤", "兜风"]),
    ("Taylor Swift", "us", "欧美流行", ["欧美流行", "欧美", "流行", "兜风", "浪漫"]),
    ("Bruno Mars", "us", "欧美流行", ["欧美流行", "欧美", "R&B / Soul", "复古", "律动"]),
    ("Lana Del Rey", "us", "欧美流行", ["欧美流行", "欧美", "独立 / 民谣", "复古", "雨夜", "伤感"]),
    # K-Pop
    ("NewJeans", "us", "K-Pop", ["K-Pop", "韩流", "韩国", "R&B / Soul", "通勤", "夏日"]),
    ("IU", "us", "K-Pop", ["K-Pop", "韩流", "治愈", "温柔", "咖啡"]),
    ("aespa", "us", "K-Pop", ["K-Pop", "韩流", "电子 EDM", "赛博朋克", "健身", "燃"]),
    ("LE SSERAFIM", "us", "K-Pop", ["K-Pop", "韩流", "健身", "燃", "舞曲"]),
    ("BTS", "us", "K-Pop", ["K-Pop", "韩流", "流行", "Hip-Hop 说唱"]),
    # R&B / Soul
    ("Frank Ocean", "us", "R&B / Soul", ["R&B / Soul", "欧美", "深夜", "微醺", "雨夜"]),
    ("SZA", "us", "R&B / Soul", ["R&B / Soul", "欧美", "深夜", "灵魂乐", "chill"]),
    ("Daniel Caesar", "us", "R&B / Soul", ["R&B / Soul", "欧美", "浪漫", "温柔", "深夜"]),
    ("藤井風", "jp", "R&B / Soul", ["R&B / Soul", "日系", "藤井风", "深夜", "咖啡"]),
    # Hip-Hop 说唱
    ("Kendrick Lamar", "us", "Hip-Hop 说唱", ["Hip-Hop 说唱", "说唱", "嘻哈", "欧美", "燃"]),
    ("Tyler, The Creator", "us", "Hip-Hop 说唱", ["Hip-Hop 说唱", "说唱", "爵士 Jazz", "潮流"]),
    ("Travis Scott", "us", "Hip-Hop 说唱", ["Hip-Hop 说唱", "说唱", "健身", "车载", "燃"]),
    ("Nujabes", "jp", "Hip-Hop 说唱", ["Hip-Hop 说唱", "爵士 Jazz", "Lo-Fi 轻音乐", "雨夜", "学习"]),
    # 摇滚 Rock
    ("Radiohead", "us", "摇滚 Rock", ["摇滚 Rock", "摇滚", "英伦", "雨夜", "emo", "深夜"]),
    ("Arctic Monkeys", "us", "摇滚 Rock", ["摇滚 Rock", "摇滚", "英伦", "车载", "兜风"]),
    ("Oasis", "us", "摇滚 Rock", ["摇滚 Rock", "摇滚", "英伦", "经典", "青春"]),
    ("Coldplay", "us", "摇滚 Rock", ["摇滚 Rock", "欧美流行", "治愈", "星空", "通勤"]),
    ("Queen", "us", "摇滚 Rock", ["摇滚 Rock", "摇滚", "经典", "燃"]),
    # 爵士 Jazz
    ("Bill Evans", "us", "爵士 Jazz", ["爵士 Jazz", "爵士", "钢琴", "深夜", "雨夜", "咖啡"]),
    ("Chet Baker", "us", "爵士 Jazz", ["爵士 Jazz", "爵士", "微醺", "雨夜", "浪漫"]),
    ("Miles Davis", "us", "爵士 Jazz", ["爵士 Jazz", "爵士", "深夜", "经典"]),
    ("Laufey", "us", "爵士 Jazz", ["爵士 Jazz", "爵士", "浪漫", "咖啡", "治愈", "复古"]),
    ("Norah Jones", "us", "爵士 Jazz", ["爵士 Jazz", "咖啡", "午后", "温柔", "放松"]),
    ("Ryo Fukui", "jp", "爵士 Jazz", ["爵士 Jazz", "福居良", "钢琴", "深夜", "日系"]),
    # 电子 EDM
    ("Daft Punk", "us", "电子 EDM", ["电子 EDM", "电子", "法语", "兜风", "车载", "健身"]),
    ("Fred again..", "us", "电子 EDM", ["电子 EDM", "电子", "舞曲", "深夜", "emo"]),
    ("Disclosure", "us", "电子 EDM", ["电子 EDM", "电子", "舞曲", "健身", "律动"]),
    ("Kavinsky", "us", "电子 EDM", ["电子 EDM", "赛博朋克", "复古", "车载", "深夜"]),
    # 独立 / 民谣
    ("Sunset Rollercoaster", "tw", "独立 / 民谣", ["独立 / 民谣", "落日飞车", "台湾独立", "浪漫", "微醺"]),
    ("Cigarettes After Sex", "us", "独立 / 民谣", ["独立 / 民谣", "深夜", "失眠", "emo", "温柔"]),
    ("趙雷", "tw", "独立 / 民谣", ["独立 / 民谣", "民谣", "华语", "赵雷", "吉他", "温柔"]),
    ("陳粒", "tw", "独立 / 民谣", ["独立 / 民谣", "民谣", "华语", "陈粒", "古风"]),
    ("Indila", "us", "独立 / 民谣", ["法语", "法国", "香颂", "欧美流行", "浪漫"]),
    # 古典钢琴
    ("Ryuichi Sakamoto", "jp", "古典钢琴", ["古典钢琴", "古典", "坂本龙一", "钢琴", "雨夜", "学习"]),
    ("Ludovico Einaudi", "us", "古典钢琴", ["古典钢琴", "古典", "钢琴", "治愈", "学习", "助眠"]),
    ("久石譲", "jp", "古典钢琴", ["古典钢琴", "久石让", "宫崎骏", "吉卜力", "动漫", "治愈"]),
    ("Max Richter", "us", "古典钢琴", ["古典钢琴", "古典", "助眠", "深夜", "电影原声"]),
    # Lo-Fi 轻音乐
    ("Khruangbin", "us", "Lo-Fi 轻音乐", ["Lo-Fi 轻音乐", "chill", "咖啡", "放松", "学习", "兜风"]),
    ("Tom Misch", "us", "Lo-Fi 轻音乐", ["Lo-Fi 轻音乐", "爵士 Jazz", "R&B / Soul", "咖啡", "午后"]),
    ("Joji", "us", "Lo-Fi 轻音乐", ["Lo-Fi 轻音乐", "R&B / Soul", "深夜", "emo", "失眠"]),
    # City Pop
    ("山下達郎", "jp", "City Pop", ["City Pop", "山下达郎", "80s 东京", "复古", "海边", "兜风"]),
    ("竹内まりや", "jp", "City Pop", ["City Pop", "竹内玛丽亚", "80s 东京", "复古", "浪漫"]),
    ("松原みき", "jp", "City Pop", ["City Pop", "松原美纪", "80s 东京", "深夜", "兜风"]),
    ("杏里", "jp", "City Pop", ["City Pop", "杏里", "夏日", "海边", "兜风"]),
    # 日系动漫 OST
    ("YOASOBI", "jp", "日系动漫 OST", ["日系动漫 OST", "动漫", "燃", "二次元", "日系"]),
    ("RADWIMPS", "jp", "日系动漫 OST", ["日系动漫 OST", "动漫", "新海诚", "你的名字", "治愈"]),
    ("Hans Zimmer", "us", "日系动漫 OST", ["日系动漫 OST", "电影原声", "配乐", "古典钢琴", "燃"]),
    ("Seatbelts", "jp", "日系动漫 OST", ["日系动漫 OST", "星际牛仔", "爵士 Jazz", "菅野洋子", "动漫"]),
    ("結束バンド", "jp", "日系动漫 OST", ["日系动漫 OST", "孤独摇滚", "摇滚 Rock", "动漫", "燃"]),
]

GENRE_COLORS = {
    "华语流行": "#ff7b72",
    "港乐经典": "#f2a65a",
    "欧美流行": "#60a5fa",
    "K-Pop": "#f472b6",
    "R&B / Soul": "#da8cff",
    "Hip-Hop 说唱": "#fbbf24",
    "摇滚 Rock": "#ef4444",
    "爵士 Jazz": "#d4a656",
    "电子 EDM": "#38bdf8",
    "独立 / 民谣": "#6ee7b7",
    "古典钢琴": "#cbd5e1",
    "Lo-Fi 轻音乐": "#a78bfa",
    "City Pop": "#ff9f7f",
    "日系动漫 OST": "#ff6b81",
}


def _upgrade_cover(url: str) -> str:
    if not url:
        return ""
    return (
        url.replace("100x100bb", "600x600bb")
        .replace("170x170bb", "600x600bb")
        .replace("60x60bb", "600x600bb")
    )


def _make_key(title: str, artist: str) -> str:
    clean = lambda s: re.sub(
        r"[^\w\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+",
        "",
        re.sub(r"[\(\[（【].*?[\)\]）】]", "", str(s or "")).lower(),
    )
    a = re.split(r"[/,&、×]", str(artist or ""))[0]
    return f"{clean(a)}::{clean(title)}"


def _fetch_seed(seed: Tuple[str, str, str, List[str]]) -> List[Dict[str, Any]]:
    term, country, genre_label, tags = seed
    url = (
        "https://itunes.apple.com/search?term="
        + urllib.parse.quote(term)
        + f"&country={country}&media=music&entity=song&limit=7"
    )
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
    except Exception:
        return []

    out: List[Dict[str, Any]] = []
    for r in data.get("results", []):
        title = (r.get("trackName") or "").strip()
        artist = (r.get("artistName") or "").strip()
        if not title or not artist or NOISE_RE.search(title):
            continue
        q = urllib.parse.quote(f"{title} {artist.split('/')[0].strip()}")
        apple_url = r.get("trackViewUrl") or ""
        out.append(
            {
                "track_key": _make_key(title, artist),
                "title": title,
                "artist": artist,
                "album": (r.get("collectionName") or "").strip(),
                "release_year": (r.get("releaseDate") or "")[:4],
                "genre": genre_label,
                "genre_label": genre_label,
                "genre_color": GENRE_COLORS.get(genre_label, "#fa243c"),
                "moods": tags[:4],
                "tags": tags,
                "sources": ["apple"],
                "source_ranks": {"apple": {"rank": 1, "chart": f"全网精选 · {genre_label}"}},
                "cover_url": _upgrade_cover(r.get("artworkUrl100", "")),
                "preview_url": r.get("previewUrl") or "",
                "duration_ms": int(r.get("trackTimeMillis", 0) or 0),
                "links": {
                    "apple": apple_url or f"https://music.apple.com/search?term={q}",
                    "netease": f"https://music.163.com/#/search/m/?s={q}&type=1",
                    "qq": f"https://y.qq.com/n/ryqq/search?w={q}",
                    "apple_direct": bool(apple_url),
                    "netease_direct": False,
                    "qq_direct": False,
                },
                "review_text": f"全网 {genre_label} 精选曲目 · {artist}",
                "arrangement_note": f"{r.get('primaryGenreName') or genre_label} · {country.upper()}",
                "anime_title": "",
            }
        )
    return out


def main() -> None:
    dedup: Dict[str, Dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(_fetch_seed, s) for s in CATALOG_SEEDS]
        for fut in as_completed(futs):
            for item in fut.result():
                k = item["track_key"]
                if not k or k.endswith("::"):
                    continue
                if k not in dedup:
                    dedup[k] = item
                else:
                    # 合并语义标签
                    existing_tags = set(dedup[k].get("tags", []))
                    for tg in item.get("tags", []):
                        if tg not in existing_tags:
                            dedup[k]["tags"].append(tg)
                            existing_tags.add(tg)

    tracks = list(dedup.values())
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "updated_at": datetime.now(CN_TZ).isoformat(timespec="seconds"),
        "count": len(tracks),
        "tracks": tracks,
    }
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(f"[Global Catalog] 已生成全网 14 大曲风同源静态曲库：{len(tracks)} 首 -> {OUT_PATH} ({OUT_PATH.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
