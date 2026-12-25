"""
乐评与歌单卷首语策划模块：
- 当配置了 GEMINI_API_KEY 时，自动调用 Gemini REST API 为本期 30 首歌生成中文乐评、编曲亮点与氛围标签。
- 未配置 API Key 或接口异常时，自动降级为高品味日系电台乐评规则引擎，确保零门槛开箱即用。
"""

import hashlib
import json
import urllib.request
from typing import Any, Dict, List, Optional

from .catalog import ARTIST_GENRE_INDEX
from .config import GEMINI_API_KEY, GEMINI_MODEL, GENRE_META, MOOD_TAGS, USER_AGENT

EDITION_THEMES = [
    (
        "午夜涩谷的黑胶温度",
        "Tokyo Late-Night Vinyl Session",
        "今晚从 80 年代的霓虹海风切入，穿过涩谷爵士喫茶的微醺钢琴，再落进当代东京的 R&B 律动与高燃番剧记忆。",
    ),
    (
        "霓虹高架下的都市律动",
        "Metropolitan Expressway Groove",
        "汇集 Apple Music、网易云与 QQ 音乐三端日系信号，将 City Pop 的丝滑贝斯、都会灵魂乐与精致动漫名曲装进同一张黑胶。",
    ),
    (
        "东京雨夜与微醺留声机",
        "Rainy Tokyo Turntable",
        "适合戴上耳机慢行的 30 首歌：有昭和都会的浪漫回响、现代日系爵士的即兴火花，也有让人瞬间想起夏天的动漫旋律。",
    ),
    (
        "代官山唱片店今日推荐",
        "Daikanyama Listening Bar Picks",
        "跨平台筛除喧嚣，只保留经得起反复细听的日系好声音——从复古合成器到当代 J-Pop 与燃系番剧主题曲。",
    ),
    (
        "黄昏海岸线与深夜爵士",
        "Sunset Coastline & Midnight Jazz",
        "把东京的日落、海风、霓虹与二次元的热血收进今天的每日精选，陪你度过通勤、咖啡与深夜时刻。",
    ),
    (
        "下北泽与表参道的声景交错",
        "Shimokitazawa to Omotesando",
        "一边是独立乐队与动漫名曲的锋利吉他，一边是 City Pop 与日系 R&B 的丝绒低音，构成今日最迷人的日系听觉拼图。",
    ),
    (
        "青山唱片架上的五色光影",
        "Aoyama Five-Genre Selection",
        "五大日系流派按电台曲线精心排布，跨三端共振选曲，让每一次点击试听都像翻开一张陌生又惊喜的日版黑胶。",
    ),
]

GENRE_ARRANGEMENT_NOTES: Dict[str, List[str]] = {
    "citypop": [
        "清脆切分电吉他 · 暖色调 Rhodes 电钢",
        "放克 Slap 贝斯线 · 80s 复古合成器铜管",
        "丝滑都会和声 · 宽阔混响鼓组",
        "昭和海滨律动 · 轻盈弦乐点缀",
    ],
    "j_rnb": [
        "深沉 Sub-Bass · 慵懒切分鼓点",
        "丝滑 Neo-Soul 假音 · 温暖电钢铺底",
        "Acid Jazz 律动 · 克制精致的器乐留白",
        "深夜都会节奏 · 层次细腻的人声叠录",
    ],
    "j_jazz": [
        "钢琴三重奏即兴 · 凌厉清脆的触键",
        "日系融合爵士 · 丝滑贝斯与吉他对话",
        "温暖采样节拍 · 萨克斯与钢琴交织",
        "Club Jazz 疾走鼓点 · 鲜活现场空间感",
    ],
    "jpop": [
        "高密度现代编曲 · 抓耳转调副歌",
        "东京独立摇滚吉他 · 精致律动骨架",
        "细腻叙事人声 · 宏大弦乐与电子纹理",
        "复古律动融合 · 清晰通透的混音层次",
    ],
    "anisong": [
        "疾走钢琴与失真吉他 · 强情绪副歌爆发",
        "电影级管弦铺陈 · 番剧名场面画面感",
        "高能节拍切入 · 极具辨识度的日系人声张力",
        "热血摇滚编曲 · 令人上头的节奏钩子",
    ],
}

GENRE_DEFAULT_MOODS: Dict[str, List[str]] = {
    "citypop": ["都市兜风", "复古浪漫"],
    "j_rnb": ["深夜微醺", "雨夜漫步"],
    "j_jazz": ["深夜微醺", "午后咖啡"],
    "jpop": ["清晨通勤", "都市兜风"],
    "anisong": ["燃系番剧", "清晨通勤"],
}


def _call_gemini_curator(date_str: str, tracks: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not GEMINI_API_KEY:
        return None

    brief_list = [
        {
            "idx": i,
            "title": t["title"],
            "artist": t["artist"],
            "genre": GENRE_META.get(t["genre"], {}).get("label", t["genre"]),
            "year": t.get("release_year", ""),
            "anime": t.get("anime_title", ""),
            "sources": t.get("sources", []),
        }
        for i, t in enumerate(tracks)
    ]

    prompt = (
        f"你是一位东京深夜黑胶唱片店的主理人兼日系音乐乐评人。请为 {date_str} 的每日推荐歌单撰写精炼、有质感的中文乐评。\n"
        f"歌曲列表（共 {len(brief_list)} 首）：\n{json.dumps(brief_list, ensure_ascii=False)}\n\n"
        f"请严格返回纯 JSON（不要 markdown 代码块），结构如下：\n"
        "{\n"
        '  "title": "8-14字极具东京黑胶质感的中文主标题",\n'
        '  "subtitle": "简短英文副标题",\n'
        '  "editorial_note": "45-70字本期歌单卷首语",\n'
        '  "tracks": [\n'
        '    {"idx": 0, "review": "35-55字中文推荐语，点出听感与情绪", "arrangement": "10-18字编曲亮点（用·分隔）", "moods": ["从以下选2个: 深夜微醺/都市兜风/雨夜漫步/午后咖啡/清晨通勤/燃系番剧/复古浪漫"]}\n'
        "  ]\n"
        "}"
    )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.75,
            "responseMimeType": "application/json",
        },
    }
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json", "User-Agent": USER_AGENT},
        )
        with urllib.request.urlopen(req, timeout=18) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="ignore"))
        text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
            .strip()
        )
        if text.startswith("```"):
            text = text.strip("`").lstrip("json").strip()
        parsed = json.loads(text)
        if isinstance(parsed, dict) and isinstance(parsed.get("tracks"), list):
            return parsed
    except Exception:
        return None
    return None


def _rule_based_track_copy(track: Dict[str, Any], idx: int) -> Dict[str, Any]:
    genre = track["genre"]
    artist = track["artist"]
    year = track.get("release_year", "")
    anime = track.get("anime_title", "")
    sources = track.get("sources", [])

    artist_info = ARTIST_GENRE_INDEX.get(artist.lower())
    if artist_info:
        _, moods, style_desc = artist_info
        moods = list(moods)
    else:
        moods = list(GENRE_DEFAULT_MOODS.get(genre, ["都市兜风", "深夜微醺"]))
        style_desc = GENRE_META.get(genre, {}).get("desc", "精致耐听的日系都市之声")

    if anime and "燃系番剧" not in moods:
        moods = ["燃系番剧", moods[0]]

    # 组合有层次且自然的推荐语
    parts: List[str] = []
    if anime:
        parts.append(f"{anime}代表曲目，")
    elif year and year.isdigit():
        y = int(year)
        if y < 1990:
            parts.append(f"{year} 年昭和黄金期经典，")
        elif y < 2005:
            parts.append(f"{year} 年世纪之交日系佳作，")
        elif y >= 2024:
            parts.append(f"{year} 年新鲜释出的热门新曲，")

    parts.append(f"{style_desc}。")

    if len(sources) >= 3:
        parts.append("三大平台同时上榜共振，今日必听。")
    elif len(sources) == 2:
        parts.append("双平台同步推荐的热门之选。")

    notes = GENRE_ARRANGEMENT_NOTES.get(genre, GENRE_ARRANGEMENT_NOTES["jpop"])
    arr_note = notes[idx % len(notes)]

    return {
        "review": "".join(parts),
        "arrangement": arr_note,
        "moods": moods[:2],
    }


def curate_playlist_editorial(date_str: str, tracks: List[Dict[str, Any]]) -> Dict[str, Any]:
    # 尝试使用 Gemini AI（仅在配置 GEMINI_API_KEY 时激活）
    ai_res = _call_gemini_curator(date_str, tracks)
    if ai_res:
        by_idx = {int(item["idx"]): item for item in ai_res.get("tracks", []) if "idx" in item}
        for i, t in enumerate(tracks):
            ai_t = by_idx.get(i)
            fallback = _rule_based_track_copy(t, i)
            if ai_t:
                t["review_text"] = (ai_t.get("review") or fallback["review"]).strip()
                t["arrangement_note"] = (ai_t.get("arrangement") or fallback["arrangement"]).strip()
                valid_moods = [m for m in (ai_t.get("moods") or []) if m in MOOD_TAGS]
                t["moods"] = valid_moods[:2] if valid_moods else fallback["moods"]
            else:
                t["review_text"] = fallback["review"]
                t["arrangement_note"] = fallback["arrangement"]
                t["moods"] = fallback["moods"]

        return {
            "title": (ai_res.get("title") or EDITION_THEMES[0][0]).strip(),
            "subtitle": (ai_res.get("subtitle") or EDITION_THEMES[0][1]).strip(),
            "editorial_note": (ai_res.get("editorial_note") or EDITION_THEMES[0][2]).strip(),
            "ai_powered": True,
        }

    # 默认高品味日系乐评规则引擎
    theme_idx = int(hashlib.md5(date_str.encode("utf-8")).hexdigest()[:8], 16) % len(EDITION_THEMES)
    title, subtitle, editorial_note = EDITION_THEMES[theme_idx]

    for i, t in enumerate(tracks):
        copy = _rule_based_track_copy(t, i)
        t["review_text"] = copy["review"]
        t["arrangement_note"] = copy["arrangement"]
        t["moods"] = copy["moods"]

    return {
        "title": title,
        "subtitle": subtitle,
        "editorial_note": editorial_note,
        "ai_powered": False,
    }
