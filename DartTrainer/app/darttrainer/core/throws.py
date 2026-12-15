"""Speicherung von Sessions und einzelnen Darts (mit exakten X/Y-Koordinaten)."""
from __future__ import annotations

import json
from dataclasses import dataclass

from . import board


@dataclass
class Throw:
    id: int
    session_id: int
    visit: int
    dart_no: int
    x: float | None
    y: float | None
    segment: str
    score: int
    target: str | None
    thrown_at: str


class ThrowStore:
    def __init__(self, db) -> None:
        self.db = db

    def start_session(self, mode: str, options: dict) -> int:
        with self.db._lock, self.db.conn:
            cur = self.db.conn.execute("INSERT INTO sessions(mode, options) VALUES(?, ?)",
                                       (mode, json.dumps(options)))
            return int(cur.lastrowid)

    def end_session(self, session_id: int) -> None:
        with self.db._lock, self.db.conn:
            self.db.conn.execute("UPDATE sessions SET ended_at=datetime('now','localtime') WHERE id=?",
                                 (session_id,))

    def delete_session_if_empty(self, session_id: int) -> None:
        with self.db._lock, self.db.conn:
            n = self.db.conn.execute("SELECT COUNT(*) FROM throws WHERE session_id=?", (session_id,)).fetchone()[0]
            if n == 0:
                self.db.conn.execute("DELETE FROM sessions WHERE id=?", (session_id,))

    def add(self, session_id: int, visit: int, dart_no: int, x: float, y: float, target: str | None,
            corrected: bool = False) -> int:
        hit = board.score_point(x, y)
        with self.db._lock, self.db.conn:
            cur = self.db.conn.execute(
                "INSERT INTO throws(session_id, visit, dart_no, x_mm, y_mm, segment, score, target, corrected) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (session_id, visit, dart_no, x, y, hit.code, hit.score, target, int(corrected)))
            return int(cur.lastrowid)

    def update(self, throw_id: int, x: float, y: float) -> None:
        """Position korrigieren (Klick aufs Board nach falscher/fehlender Erkennung)."""
        hit = board.score_point(x, y)
        with self.db._lock, self.db.conn:
            self.db.conn.execute("UPDATE throws SET x_mm=?, y_mm=?, segment=?, score=?, corrected=1 WHERE id=?",
                                 (x, y, hit.code, hit.score, throw_id))

    def delete(self, throw_id: int) -> None:
        with self.db._lock, self.db.conn:
            self.db.conn.execute("DELETE FROM throws WHERE id=?", (throw_id,))

    def query(self, days: int | None = None, target: str | None = None,
              session_id: int | None = None) -> list[Throw]:
        sql = ("SELECT id, session_id, visit, dart_no, x_mm, y_mm, segment, score, target, thrown_at "
               "FROM throws WHERE 1=1")
        args: list = []
        if days:
            sql += " AND thrown_at >= datetime('now','localtime', ?)"
            args.append(f"-{int(days)} days")
        if target:
            sql += " AND target = ?"
            args.append(target)
        if session_id is not None:
            sql += " AND session_id = ?"
            args.append(session_id)
        sql += " ORDER BY id"
        with self.db._lock:
            rows = self.db.conn.execute(sql, args).fetchall()
        return [Throw(*r) for r in rows]

    def targets_used(self) -> list[str]:
        with self.db._lock:
            rows = self.db.conn.execute(
                "SELECT target, COUNT(*) FROM throws WHERE target IS NOT NULL GROUP BY target "
                "ORDER BY COUNT(*) DESC").fetchall()
        return [r[0] for r in rows]
