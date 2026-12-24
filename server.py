#!/usr/bin/env python3
"""
TOKYO VINYL DAILY · 日本 J-Pop / Jazz / R&B / City Pop / Anisong 每日推荐歌单站
零第三方依赖（仅 Python 3 标准库 + SQLite3），开箱即用。
"""

import json
import mimetypes
import os
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

from backend.aggregator import generate_daily_playlist
from backend.config import (
    DAILY_REFRESH_HOUR,
    DAILY_REFRESH_MINUTE,
    GEMINI_API_KEY,
    GENRE_META,
    HOST,
    MOOD_TAGS,
    PORT,
    PUBLIC_DIR,
    SOURCE_META,
    USER_AGENT,
)
from backend.db import get_latest_fetch_log, get_playlist, init_db, list_archives

# 防止多个请求同时触发同一日期的并发抓取
_GEN_LOCK = threading.Lock()

# 图片代理白名单域名（仅用于 Canvas 分享海报导出时避免跨域污染）
ALLOWED_IMAGE_HOSTS = {
    "is1-ssl.mzstatic.com",
    "is2-ssl.mzstatic.com",
    "is3-ssl.mzstatic.com",
    "is4-ssl.mzstatic.com",
    "is5-ssl.mzstatic.com",
    "p1.music.126.net",
    "p2.music.126.net",
    "p3.music.126.net",
    "p4.music.126.net",
    "y.gtimg.cn",
    "y.qq.com",
}


def _validate_date(date_str: str) -> str:
    if not date_str:
        return datetime.now().strftime("%Y-%m-%d")
    try:
        dt = datetime.strptime(date_str.strip(), "%Y-%m-%d")
        return dt.strftime("%Y-%m-%d")
    except ValueError:
        return datetime.now().strftime("%Y-%m-%d")


def ensure_playlist(date_str: str, force: bool = False, salt: str = "") -> Dict[str, Any]:
    date_str = _validate_date(date_str)
    if not force:
        existing = get_playlist(date_str)
        if existing and existing.get("tracks"):
            return existing
    with _GEN_LOCK:
        if not force:
            existing = get_playlist(date_str)
            if existing and existing.get("tracks"):
                return existing
        return generate_daily_playlist(date_str=date_str, salt=salt)


def _daily_scheduler_loop() -> None:
    """后台每日定时刷新线程（默认每天 08:00 自动生成当日最新歌单）。"""
    last_triggered_date = ""
    while True:
        try:
            now = datetime.now()
            today = now.strftime("%Y-%m-%d")
            if (
                now.hour == DAILY_REFRESH_HOUR
                and now.minute >= DAILY_REFRESH_MINUTE
                and last_triggered_date != today
            ):
                if not get_playlist(today):
                    print(f"[Scheduler] 每日定时刷新触发：{today}")
                    ensure_playlist(today, force=True)
                last_triggered_date = today
        except Exception as exc:
            print(f"[Scheduler] 定时刷新异常：{exc}")
        time.sleep(45)


class AppHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # 简洁请求日志
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {format % args}")

    def _send_json(self, data: Any, status: int = 200) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, content: bytes, content_type: str, status: int = 200, cache_sec: int = 0) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        if cache_sec > 0:
            self.send_header("Cache-Control", f"public, max-age={cache_sec}")
        else:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    def _handle_image_proxy(self, query: Dict[str, Any]) -> None:
        raw_url = (query.get("url") or [""])[0].strip()
        if not raw_url:
            self._send_json({"error": "missing url"}, status=400)
            return
        parsed = urllib.parse.urlparse(raw_url)
        if parsed.scheme not in ("http", "https") or parsed.hostname not in ALLOWED_IMAGE_HOSTS:
            self._send_json({"error": "host not allowed"}, status=403)
            return
        try:
            req = urllib.request.Request(raw_url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=8) as resp:
                img_bytes = resp.read()
                ctype = resp.headers.get("Content-Type", "image/jpeg")
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(img_bytes)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(img_bytes)
        except Exception as exc:
            self._send_json({"error": f"proxy failed: {exc}"}, status=502)

    def _serve_static(self, rel_path: str) -> None:
        if rel_path in ("", "/"):
            rel_path = "/index.html"
        clean = os.path.normpath(rel_path.lstrip("/"))
        if clean.startswith("..") or os.path.isabs(clean):
            self._send_json({"error": "forbidden"}, status=403)
            return
        file_path: Path = PUBLIC_DIR / clean
        if not file_path.exists() or not file_path.is_file():
            file_path = PUBLIC_DIR / "index.html"
        ctype, _ = mimetypes.guess_type(str(file_path))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype = f"{ctype}; charset=utf-8"
        self._send_bytes(file_path.read_bytes(), ctype)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            self._send_json({"ok": True, "today": datetime.now().strftime("%Y-%m-%d")})
            return

        if path == "/api/meta":
            self._send_json(
                {
                    "today": datetime.now().strftime("%Y-%m-%d"),
                    "genres": list(GENRE_META.values()),
                    "sources": list(SOURCE_META.values()),
                    "moods": MOOD_TAGS,
                    "ai_configured": bool(GEMINI_API_KEY),
                    "latest_fetch": get_latest_fetch_log(),
                    "refresh_schedule": f"{DAILY_REFRESH_HOUR:02d}:{DAILY_REFRESH_MINUTE:02d}",
                }
            )
            return

        if path == "/api/playlist":
            req_date = (query.get("date") or [""])[0]
            try:
                playlist = ensure_playlist(req_date, force=False)
                self._send_json(playlist)
            except Exception as exc:
                self._send_json({"error": str(exc)}, status=500)
            return

        if path == "/api/archives":
            self._send_json({"archives": list_archives(limit=60)})
            return

        if path == "/api/image-proxy":
            self._handle_image_proxy(query)
            return

        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw_body = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw_body.decode("utf-8"))
        except Exception:
            body = {}

        if path == "/api/playlist/refresh":
            req_date = _validate_date(body.get("date", ""))
            reshuffle = bool(body.get("reshuffle", True))
            salt = str(int(time.time())) if reshuffle else ""
            try:
                playlist = ensure_playlist(req_date, force=True, salt=salt)
                self._send_json(playlist)
            except Exception as exc:
                self._send_json({"error": str(exc)}, status=500)
            return

        if path == "/api/cron/daily":
            today = datetime.now().strftime("%Y-%m-%d")
            try:
                playlist = ensure_playlist(today, force=True)
                self._send_json({"ok": True, "date": today, "tracks": len(playlist.get("tracks", []))})
            except Exception as exc:
                self._send_json({"error": str(exc)}, status=500)
            return

        self._send_json({"error": "not found"}, status=HTTPStatus.NOT_FOUND)


def bootstrap_initial_data() -> None:
    """首次启动时，若数据库为空，自动为今天（以及昨日演示归档）预热一条高质量歌单。"""
    init_db()
    today = datetime.now().strftime("%Y-%m-%d")
    if not get_playlist(today):
        print(f"[Bootstrap] 正在从 Apple Music / 网易云 / QQ 音乐聚合今日 ({today}) 推荐歌单...")
        try:
            pl = ensure_playlist(today, force=True)
            stats = pl.get("source_stats", {})
            print(
                f"[Bootstrap] 今日歌单生成完毕：{len(pl.get('tracks', []))} 首 | "
                f"共振 {stats.get('resonance_tracks', 0)} 首 | 可试听 {stats.get('playable_previews', 0)} 首"
            )
        except Exception as exc:
            print(f"[Bootstrap] 初始化抓取失败（将在首次请求时重试）：{exc}")


def main() -> None:
    init_db()
    if os.environ.get("SKIP_BOOTSTRAP") != "1":
        threading.Thread(target=bootstrap_initial_data, daemon=True).start()

    # 启动每日定时自动刷新守护线程
    threading.Thread(target=_daily_scheduler_loop, daemon=True).start()

    server = ThreadingHTTPServer((HOST, PORT), AppHandler)
    print("============================================================")
    print("  TOKYO VINYL DAILY · 日系每日推荐歌单站已启动")
    print(f"  访问地址: http://{HOST}:{PORT}")
    print(f"  每日定时刷新: {DAILY_REFRESH_HOUR:02d}:{DAILY_REFRESH_MINUTE:02d}")
    print(f"  Gemini AI 乐评: {'已开启' if GEMINI_API_KEY else '未配置（已自动启用日系电台乐评引擎）'}")
    print("============================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭服务...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
