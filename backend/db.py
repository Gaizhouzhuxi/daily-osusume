import json
import sqlite3
from datetime import datetime
from typing import Any, Dict, List, Optional

from .config import DATA_DIR, DB_PATH


def get_connection() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS daily_playlists (
                date TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                subtitle TEXT NOT NULL,
                editorial_note TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                source_stats_json TEXT NOT NULL,
                ai_powered INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS playlist_tracks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                playlist_date TEXT NOT NULL,
                position INTEGER NOT NULL,
                track_key TEXT NOT NULL,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                album TEXT NOT NULL DEFAULT '',
                release_year TEXT NOT NULL DEFAULT '',
                genre TEXT NOT NULL,
                sub_genres_json TEXT NOT NULL DEFAULT '[]',
                moods_json TEXT NOT NULL DEFAULT '[]',
                sources_json TEXT NOT NULL DEFAULT '[]',
                source_ranks_json TEXT NOT NULL DEFAULT '{}',
                resonance_score REAL NOT NULL DEFAULT 0,
                cover_url TEXT NOT NULL DEFAULT '',
                preview_url TEXT NOT NULL DEFAULT '',
                duration_ms INTEGER NOT NULL DEFAULT 0,
                links_json TEXT NOT NULL DEFAULT '{}',
                review_text TEXT NOT NULL DEFAULT '',
                arrangement_note TEXT NOT NULL DEFAULT '',
                anime_title TEXT NOT NULL DEFAULT '',
                FOREIGN KEY (playlist_date) REFERENCES daily_playlists(date) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_tracks_date
                ON playlist_tracks(playlist_date, position);

            CREATE TABLE IF NOT EXISTS fetch_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fetched_at TEXT NOT NULL,
                target_date TEXT NOT NULL,
                apple_count INTEGER NOT NULL DEFAULT 0,
                netease_count INTEGER NOT NULL DEFAULT 0,
                qq_count INTEGER NOT NULL DEFAULT 0,
                apple_ok INTEGER NOT NULL DEFAULT 0,
                netease_ok INTEGER NOT NULL DEFAULT 0,
                qq_ok INTEGER NOT NULL DEFAULT 0,
                duration_ms INTEGER NOT NULL DEFAULT 0,
                note TEXT NOT NULL DEFAULT ''
            );
            """
        )


def save_playlist(playlist: Dict[str, Any]) -> None:
    now = datetime.now().isoformat(timespec="seconds")
    date_str = playlist["date"]
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT created_at FROM daily_playlists WHERE date = ?", (date_str,)
        ).fetchone()
        created_at = existing["created_at"] if existing else now

        conn.execute(
            """
            INSERT OR REPLACE INTO daily_playlists
            (date, title, subtitle, editorial_note, created_at, updated_at, source_stats_json, ai_powered)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                date_str,
                playlist["title"],
                playlist["subtitle"],
                playlist["editorial_note"],
                created_at,
                now,
                json.dumps(playlist.get("source_stats", {}), ensure_ascii=False),
                1 if playlist.get("ai_powered") else 0,
            ),
        )

        conn.execute("DELETE FROM playlist_tracks WHERE playlist_date = ?", (date_str,))

        for idx, track in enumerate(playlist.get("tracks", []), start=1):
            conn.execute(
                """
                INSERT INTO playlist_tracks (
                    playlist_date, position, track_key, title, artist, album,
                    release_year, genre, sub_genres_json, moods_json,
                    sources_json, source_ranks_json, resonance_score,
                    cover_url, preview_url, duration_ms, links_json,
                    review_text, arrangement_note, anime_title
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    date_str,
                    idx,
                    track["track_key"],
                    track["title"],
                    track["artist"],
                    track.get("album", ""),
                    str(track.get("release_year", "")),
                    track["genre"],
                    json.dumps(track.get("sub_genres", []), ensure_ascii=False),
                    json.dumps(track.get("moods", []), ensure_ascii=False),
                    json.dumps(track.get("sources", []), ensure_ascii=False),
                    json.dumps(track.get("source_ranks", {}), ensure_ascii=False),
                    float(track.get("resonance_score", 0.0)),
                    track.get("cover_url", ""),
                    track.get("preview_url", ""),
                    int(track.get("duration_ms", 0) or 0),
                    json.dumps(track.get("links", {}), ensure_ascii=False),
                    track.get("review_text", ""),
                    track.get("arrangement_note", ""),
                    track.get("anime_title", ""),
                ),
            )


def get_playlist(date_str: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM daily_playlists WHERE date = ?", (date_str,)
        ).fetchone()
        if not row:
            return None

        track_rows = conn.execute(
            "SELECT * FROM playlist_tracks WHERE playlist_date = ? ORDER BY position ASC",
            (date_str,),
        ).fetchall()

        tracks = []
        for t in track_rows:
            tracks.append(
                {
                    "position": t["position"],
                    "track_key": t["track_key"],
                    "title": t["title"],
                    "artist": t["artist"],
                    "album": t["album"],
                    "release_year": t["release_year"],
                    "genre": t["genre"],
                    "sub_genres": json.loads(t["sub_genres_json"]),
                    "moods": json.loads(t["moods_json"]),
                    "sources": json.loads(t["sources_json"]),
                    "source_ranks": json.loads(t["source_ranks_json"]),
                    "resonance_score": t["resonance_score"],
                    "cover_url": t["cover_url"],
                    "preview_url": t["preview_url"],
                    "duration_ms": t["duration_ms"],
                    "links": json.loads(t["links_json"]),
                    "review_text": t["review_text"],
                    "arrangement_note": t["arrangement_note"],
                    "anime_title": t["anime_title"],
                }
            )

        return {
            "date": row["date"],
            "title": row["title"],
            "subtitle": row["subtitle"],
            "editorial_note": row["editorial_note"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "source_stats": json.loads(row["source_stats_json"]),
            "ai_powered": bool(row["ai_powered"]),
            "tracks": tracks,
        }


def list_archives(limit: int = 60) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT p.date, p.title, p.subtitle, p.updated_at, p.ai_powered,
                   COUNT(t.id) AS track_count,
                   (SELECT cover_url FROM playlist_tracks pt
                    WHERE pt.playlist_date = p.date AND pt.cover_url != ''
                    ORDER BY pt.position ASC LIMIT 1) AS lead_cover
            FROM daily_playlists p
            LEFT JOIN playlist_tracks t ON p.date = t.playlist_date
            GROUP BY p.date
            ORDER BY p.date DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [
            {
                "date": r["date"],
                "title": r["title"],
                "subtitle": r["subtitle"],
                "updated_at": r["updated_at"],
                "ai_powered": bool(r["ai_powered"]),
                "track_count": r["track_count"],
                "lead_cover": r["lead_cover"] or "",
            }
            for r in rows
        ]


def save_fetch_log(log: Dict[str, Any]) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO fetch_logs (
                fetched_at, target_date, apple_count, netease_count, qq_count,
                apple_ok, netease_ok, qq_ok, duration_ms, note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                datetime.now().isoformat(timespec="seconds"),
                log.get("target_date", ""),
                int(log.get("apple_count", 0)),
                int(log.get("netease_count", 0)),
                int(log.get("qq_count", 0)),
                1 if log.get("apple_ok") else 0,
                1 if log.get("netease_ok") else 0,
                1 if log.get("qq_ok") else 0,
                int(log.get("duration_ms", 0)),
                log.get("note", ""),
            ),
        )


def get_latest_fetch_log() -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM fetch_logs ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if not row:
            return None
        return dict(row)
