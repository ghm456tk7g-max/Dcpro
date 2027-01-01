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


def _code_score(code: str) -> int:
    code = code.upper()
    if code in ("M", ""):
        return 0
    if code == "SB":
        return 25
    if code == "DB":
        return 50
    return int(code[1:]) * {"S": 1, "D": 2, "T": 3}[code[0]]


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

    def add(self, session_id: int, visit: int, dart_no: int, x: float | None, y: float | None,
            target: str | None, corrected: bool = False, leg: int = 1, code: str | None = None) -> int:
        """Dart speichern. Ohne Koordinaten (Fehlwurf neben das Board, Eingabe per Taste) mit `code`."""
        if x is not None and y is not None:
            hit = board.score_point(x, y)
            code, score = hit.code, hit.score
        else:
            code = code or "M"
            score = _code_score(code)
        with self.db._lock, self.db.conn:
            cur = self.db.conn.execute(
                "INSERT INTO throws(session_id, leg, visit, dart_no, x_mm, y_mm, segment, score, target, corrected) "
                "VALUES(?,?,?,?,?,?,?,?,?,?)",
                (session_id, leg, visit, dart_no, x, y, code, score, target, int(corrected)))
            return int(cur.lastrowid)

    def set_result(self, session_id: int, result: dict) -> None:
        """Ergebnis/Zusammenfassung in den Session-Optionen ablegen (z. B. X01-Statistik)."""
        with self.db._lock, self.db.conn:
            row = self.db.conn.execute("SELECT options FROM sessions WHERE id=?", (session_id,)).fetchone()
            opts = json.loads(row[0]) if row else {}
            opts["result"] = result
            self.db.conn.execute("UPDATE sessions SET options=? WHERE id=?", (json.dumps(opts), session_id))

    def reopen(self, session_id: int) -> None:
        """Beendete Session wieder öffnen (letzte Aufnahme nach Spielende rückgängig gemacht)."""
        with self.db._lock, self.db.conn:
            row = self.db.conn.execute("SELECT options FROM sessions WHERE id=?", (session_id,)).fetchone()
            opts = json.loads(row[0]) if row else {}
            opts.pop("result", None)
            self.db.conn.execute("UPDATE sessions SET options=?, ended_at=NULL WHERE id=?",
                                 (json.dumps(opts), session_id))

    def results(self, mode: str) -> list[tuple[str, dict]]:
        """Abgeschlossene Sessions eines Modus mit gespeichertem Ergebnis: [(Startzeit, Ergebnis), …]."""
        with self.db._lock:
            rows = self.db.conn.execute("SELECT started_at, options FROM sessions WHERE mode=? ORDER BY id",
                                        (mode,)).fetchall()
        out = []
        for started, opts in rows:
            try:
                res = json.loads(opts).get("result")
            except ValueError:
                res = None
            if res:
                out.append((started, res))
        return out

    def update_code(self, throw_id: int, code: str) -> None:
        with self.db._lock, self.db.conn:
            self.db.conn.execute("UPDATE throws SET x_mm=NULL, y_mm=NULL, segment=?, score=?, corrected=1 WHERE id=?",
                                 (code, _code_score(code), throw_id))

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
              session_id: int | None = None, with_position: bool = True) -> list[Throw]:
        sql = ("SELECT id, session_id, visit, dart_no, x_mm, y_mm, segment, score, target, thrown_at "
               "FROM throws WHERE 1=1")
        if with_position:
            sql += " AND x_mm IS NOT NULL AND y_mm IS NOT NULL"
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
