"""Lokale SQLite-Datenbank (DartTrainer.db neben der .exe).

Schema-Versionierung über PRAGMA user_version: spätere Module (Würfe, Spiele,
Statistiken) hängen einfach weitere Migrationen an MIGRATIONS an.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from typing import Any

from .paths import db_path

MIGRATIONS: list[str] = [
    # v1: Einstellungen (Kameras, Kalibrierung, ...)
    """
    CREATE TABLE IF NOT EXISTS settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    """,
    # v2: Grundtabellen für Sessions und einzelne Darts (werden ab Schritt 2 befüllt)
    """
    CREATE TABLE IF NOT EXISTS sessions (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        mode        TEXT NOT NULL,
        options     TEXT NOT NULL DEFAULT '{}',
        started_at  TEXT NOT NULL DEFAULT (datetime('now','localtime')),
        ended_at    TEXT
    );
    CREATE TABLE IF NOT EXISTS throws (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id  INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
        leg         INTEGER NOT NULL DEFAULT 1,
        visit       INTEGER NOT NULL DEFAULT 1,
        dart_no     INTEGER NOT NULL DEFAULT 1,
        x_mm        REAL,
        y_mm        REAL,
        segment     TEXT NOT NULL,
        score       INTEGER NOT NULL,
        target      TEXT,
        corrected   INTEGER NOT NULL DEFAULT 0,
        thrown_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_throws_session ON throws(session_id);
    CREATE INDEX IF NOT EXISTS idx_throws_time ON throws(thrown_at);
    """,
]


class Database:
    def __init__(self, path: str | None = None) -> None:
        self.path = path or db_path()
        self._lock = threading.Lock()
        self.conn = sqlite3.connect(self.path, check_same_thread=False)
        self.conn.execute("PRAGMA foreign_keys = ON")
        self.conn.execute("PRAGMA journal_mode = WAL")
        self._migrate()

    def _migrate(self) -> None:
        version = self.conn.execute("PRAGMA user_version").fetchone()[0]
        for i, sql in enumerate(MIGRATIONS[version:], start=version + 1):
            with self.conn:
                self.conn.executescript(sql)
                self.conn.execute(f"PRAGMA user_version = {i}")

    # --- Einstellungen (JSON-Werte) ---------------------------------------
    def get(self, key: str, default: Any = None) -> Any:
        with self._lock:
            row = self.conn.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
        if row is None:
            return default
        try:
            return json.loads(row[0])
        except ValueError:
            return default

    def set(self, key: str, value: Any) -> None:
        with self._lock, self.conn:
            self.conn.execute(
                "INSERT INTO settings(key, value) VALUES(?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (key, json.dumps(value)),
            )

    def close(self) -> None:
        with self._lock:
            self.conn.close()
