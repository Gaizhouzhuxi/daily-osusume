import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
PUBLIC_DIR = BASE_DIR / "public"
DB_PATH = DATA_DIR / "jpop_daily.db"

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8787"))

# 每日推荐歌曲总数及五大流派配比（总计 30 首）
DAILY_TOTAL = 30
GENRE_QUOTAS = {
    "citypop": 8,   # City Pop (~27%)
    "j_rnb": 6,     # 日系 R&B (20%)
    "j_jazz": 4,    # 日系 Jazz (~13%)
    "jpop": 6,      # 优质 J-Pop (20%)
    "anisong": 6,   # 日本动漫 Anisong (20%)
}

GENRE_META = {
    "citypop": {
        "id": "citypop",
        "label": "City Pop",
        "jp": "シティ・ポップ",
        "accent": "#e8a87c",
        "desc": "80s 东京都市浪漫、霓虹海风与放克律动",
    },
    "j_rnb": {
        "id": "j_rnb",
        "label": "日系 R&B",
        "jp": "ジャパニーズ R&B",
        "accent": "#c87d98",
        "desc": "丝滑节奏布鲁斯、都会灵魂与深夜松弛感",
    },
    "j_jazz": {
        "id": "j_jazz",
        "label": "日系 Jazz",
        "jp": "和ジャズ / Nu-Jazz",
        "accent": "#d4a656",
        "desc": "涩谷爵士喫茶、融合爵士与钢琴三重奏",
    },
    "jpop": {
        "id": "jpop",
        "label": "优质 J-Pop",
        "jp": "J-POP",
        "accent": "#7ab8a8",
        "desc": "精致编曲、东京当代流行与独立都市之声",
    },
    "anisong": {
        "id": "anisong",
        "label": "动漫 Anisong",
        "jp": "アニソン / ACG",
        "accent": "#e06c75",
        "desc": "高音乐性番剧主题曲、剧场版插曲与燃系名曲",
    },
}

SOURCE_META = {
    "apple": {"id": "apple", "label": "Apple Music", "short": "Apple", "color": "#fc3c44"},
    "netease": {"id": "netease", "label": "网易云音乐", "short": "网易云", "color": "#e60026"},
    "qq": {"id": "qq", "label": "QQ 音乐", "short": "QQ音乐", "color": "#31c27c"},
}

MOOD_TAGS = [
    "深夜微醺",
    "都市兜风",
    "雨夜漫步",
    "午后咖啡",
    "清晨通勤",
    "燃系番剧",
    "复古浪漫",
]

DAILY_REFRESH_HOUR = int(os.environ.get("DAILY_REFRESH_HOUR", "8"))
DAILY_REFRESH_MINUTE = int(os.environ.get("DAILY_REFRESH_MINUTE", "0"))

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip()

HTTP_TIMEOUT = 10
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
