"""Tägliche Sicherung des Trainingsstands – unabhängig davon, wo die DartTrainer.exe liegt.

Dokumente\\DartTrainer\\Backups\\DartTrainer_2027-01-31.db     eine Sicherung pro Tag
Dokumente\\DartTrainer\\Fortschritt.csv                       Tageswerte zum Öffnen in Excel

Aufbewahrt werden alle Sicherungen der letzten 60 Tage und danach die letzte jedes Monats (dauerhaft).
"""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import sqlite3
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from . import paths

log = logging.getLogger(__name__)
KEEP_DAYS = 60
_NAME = re.compile(r"^DartTrainer_(\d{4}-\d{2}-\d{2})(?:_(\d{6}))?\.db$")


def backup_dir() -> str:
    return os.path.join(paths.user_dir(), "Backups")


@dataclass
class DbInfo:
    path: str
    throws: int
    last: str              # Zeitpunkt des letzten Darts ("" = keiner)
    modified: float

    @property
    def text(self) -> str:
        when = f"{self.last[8:10]}.{self.last[5:7]}.{self.last[:4]}" if self.last else "–"
        return f"{self.throws:,}".replace(",", ".") + f" Darts, letztes Training {when}"


def _connect_ro(path: str) -> sqlite3.Connection:
    uri = "file:" + path.replace("\\", "/").replace("%", "%25").replace("?", "%3f").replace("#", "%23")
    return sqlite3.connect(uri + "?mode=ro", uri=True, timeout=2.0)


def inspect(path: str) -> DbInfo | None:
    """Kurzinfo zu einer Datenbank; None, wenn die Datei keine lesbare DartTrainer-Datenbank ist."""
    if not os.path.isfile(path) or os.path.getsize(path) == 0:
        return None
    try:
        con = _connect_ro(path)
        try:
            if con.execute("SELECT COUNT(*) FROM sqlite_master WHERE name='settings'").fetchone()[0] == 0:
                return None
            has = con.execute("SELECT COUNT(*) FROM sqlite_master WHERE name='throws'").fetchone()[0]
            n, last = con.execute("SELECT COUNT(*), MAX(thrown_at) FROM throws").fetchone() if has else (0, "")
            return DbInfo(path, n, last or "", os.path.getmtime(path))
        finally:
            con.close()
    except (sqlite3.Error, OSError):
        return None


def is_healthy(path: str) -> bool:
    try:
        con = _connect_ro(path)
        try:
            return con.execute("PRAGMA quick_check(1)").fetchone()[0] == "ok"
        finally:
            con.close()
    except sqlite3.DatabaseError as e:
        return "locked" in str(e)      # gesperrt ist nicht kaputt
    except OSError:
        return True


def copy_database(src: str, dst: str) -> None:
    """Konsistente Kopie (auch im laufenden Betrieb), erst fertig schreiben, dann austauschen."""
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    tmp = dst + ".tmp"
    if os.path.exists(tmp):
        os.remove(tmp)
    a = sqlite3.connect(src, timeout=5.0)
    try:
        b = sqlite3.connect(tmp)
        try:
            a.backup(b)
            b.execute("PRAGMA journal_mode = DELETE")
        finally:
            b.close()
    finally:
        a.close()
    if not is_healthy(tmp):             # eine gute Sicherung nie durch eine beschädigte ersetzen
        os.remove(tmp)
        raise sqlite3.DatabaseError("Die Datenbank ist beschädigt, die letzte gute Sicherung bleibt erhalten.")
    os.replace(tmp, dst)


def backup_today(db_file: str, today: date | None = None) -> str:
    """Sicherung von heute anlegen/auffrischen. Wirft OSError/sqlite3.Error, wenn es nicht klappt."""
    day = (today or date.today()).isoformat()
    dst = os.path.join(backup_dir(), f"DartTrainer_{day}.db")
    old, new = inspect(dst), inspect(db_file)
    if old and new and old.throws > new.throws + 30:
        # Die vorhandene Sicherung enthält deutlich mehr Darts (z. B. Programm heute mit leerer Datenbank
        # in einem neuen Ordner gestartet): niemals überschreiben, sondern daneben aufheben.
        stamp = datetime.fromtimestamp(old.modified).strftime("%H%M%S")
        os.replace(dst, os.path.join(backup_dir(), f"DartTrainer_{day}_{stamp}.db"))
    copy_database(db_file, dst)
    prune(today)
    return dst


def list_backups() -> list[tuple[date, str]]:
    """Alle Sicherungen, neueste zuerst."""
    out = []
    try:
        names = os.listdir(backup_dir())
    except OSError:
        return []
    for n in names:
        m = _NAME.match(n)
        if m:
            out.append((date.fromisoformat(m.group(1)), m.group(2) or "999999", os.path.join(backup_dir(), n)))
    return [(d, p) for d, _, p in sorted(out, reverse=True)]


def best_backup(limit: int = 10) -> DbInfo | None:
    """Die Sicherung mit dem neuesten Trainingsstand (nicht einfach die neueste Datei – die könnte leer sein)."""
    infos = [i for _, p in list_backups()[:limit] if (i := inspect(p)) and is_healthy(p)]
    return max(infos, key=lambda i: (i.last, i.throws), default=None)


def prune(today: date | None = None) -> None:
    limit = (today or date.today()) - timedelta(days=KEEP_DAYS)
    months: set[str] = set()
    for d, path in list_backups():            # neueste zuerst -> die erste je Monat ist die letzte des Monats
        month = d.isoformat()[:7]
        if d < limit and month in months:
            try:
                os.remove(path)
            except OSError:
                log.warning("Alte Sicherung nicht löschbar: %s", path)
        months.add(month)


# --- Ort der Datenbank merken / wiederfinden -------------------------------------
def remember_location(db_file: str) -> None:
    try:
        os.makedirs(paths.state_dir(), exist_ok=True)
        with open(os.path.join(paths.state_dir(), "datenbank.json"), "w", encoding="utf-8") as f:
            json.dump({"path": os.path.abspath(db_file)}, f)
    except OSError:
        log.warning("Ort der Datenbank konnte nicht gemerkt werden")


def _remembered() -> str | None:
    try:
        with open(os.path.join(paths.state_dir(), "datenbank.json"), encoding="utf-8") as f:
            return json.load(f).get("path")
    except (OSError, ValueError, AttributeError):
        return None


def find_existing(new_db: str) -> DbInfo | None:
    """Trainingsstand suchen, wenn neben der exe noch keine Datenbank liegt (neue Version in neuem Ordner)."""
    candidates = [_remembered(), os.path.join(paths.user_dir(), "DartTrainer.db")]
    home = os.path.expanduser("~")
    docs = paths.documents_dir()
    roots = [docs]
    if not os.environ.get("DARTTRAINER_DOCS"):
        roots += [os.path.join(home, "Desktop"), os.path.join(home, "Downloads"), os.path.join(home, "OneDrive", "Desktop")]
    for root in roots:
        candidates.append(os.path.join(root, "DartTrainer.db"))
        try:
            candidates += [os.path.join(e.path, "DartTrainer.db") for e in os.scandir(root) if e.is_dir()]
        except OSError:
            pass
    candidates += [p for _, p in list_backups()[:5]]
    seen, best = set(), None
    for c in candidates:
        if not c:
            continue
        key = os.path.normcase(os.path.abspath(c))
        if key in seen or key == os.path.normcase(os.path.abspath(new_db)):
            continue
        seen.add(key)
        info = inspect(c)
        # der Stand mit dem jüngsten Dart gewinnt, bei Gleichstand der mit mehr Darts (Original vor Kopie)
        if info and (best is None or (info.last, info.throws) > (best.last, best.throws)):
            best = info
    return best


def adopt(info: DbInfo, new_db: str) -> None:
    """Gefundenen Stand an den neuen Ort kopieren (das Original bleibt unverändert liegen)."""
    for suffix in ("-wal", "-shm"):
        if os.path.exists(new_db + suffix):
            os.remove(new_db + suffix)
    copy_database(info.path, new_db)


def set_aside(db_file: str, label: str) -> str:
    """Datenbank umbenennen statt löschen (beschädigt oder vor dem Wiederherstellen)."""
    base, ext = os.path.splitext(db_file)
    dst = f"{base}_{label}_{datetime.now():%Y%m%d_%H%M%S}{ext}"
    shutil.move(db_file, dst)
    for suffix in ("-wal", "-shm"):
        if os.path.exists(db_file + suffix):
            shutil.move(db_file + suffix, dst + suffix)
    return dst
