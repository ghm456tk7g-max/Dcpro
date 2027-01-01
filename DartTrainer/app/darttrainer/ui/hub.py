"""Zentrale für den Trainingsstand: Tageswerte, Level und Abzeichen, Einstellungen und automatische Sicherung."""
from __future__ import annotations

import logging
import os
import sqlite3
import threading
from datetime import date, datetime

from PySide6.QtCore import QObject, QTimer, Signal

from ..core import backup, levels, paths, progress, training

log = logging.getLogger(__name__)
AUTOSAVE_MS = 10 * 60 * 1000


class Hub(QObject):
    changed = Signal()                 # Tageswerte oder Einstellungen neu
    backupFinished = Signal()
    celebrate = Signal(list)           # neue Level, Abzeichen, Rekorde und Sterne (levels.News)

    def __init__(self, db) -> None:
        super().__init__()
        self.db = db
        self.today = date.today()
        self.cfg = training.load_config(db, self.today)
        self.days: list[progress.Day] = []
        self.backup_error = ""
        self.backup_time: datetime | None = None
        self._running = threading.Lock()
        self._again = False
        self._last_throw = -1
        self._timer = QTimer(self)
        self._timer.timeout.connect(self._autosave)
        self._timer.start(AUTOSAVE_MS)
        self.reload()
        self._known = self.snap

    # --- Tageswerte ---------------------------------------------------------------
    def reload(self) -> None:
        self.today = date.today()
        self.days = progress.load(self.db)
        self.snap = levels.snapshot(self.days, self.cfg.days_per_week, training.cups(self.db),
                                    self.cfg.start_avg)

    def refresh(self) -> None:
        """Nach jeder Session: Tageswerte neu berechnen, anzeigen und sichern."""
        self.reload()
        self.changed.emit()
        self.save_async()
        fresh, self._known = levels.news(self._known, self.snap, self.today), self.snap
        if fresh:
            self.celebrate.emit(fresh)

    def day(self, d: date | None = None) -> progress.Day:
        d = d or self.today
        return next((x for x in reversed(self.days) if x.day == d), progress.Day(d, {}))

    @property
    def average(self) -> float:
        """Dein Stand: gemessen, sonst die eigene Angabe."""
        now = self.snap.standing.now
        return now if now is not None else self.cfg.start_avg

    def set_config(self, cfg: training.Config) -> None:
        self.cfg = cfg
        training.save_config(self.db, cfg)
        self.reload()
        self._known = self.snap            # ein anderes Wochenziel ist kein neuer Erfolg
        self.changed.emit()

    # --- Sicherung ------------------------------------------------------------------
    def _save(self) -> None:
        try:
            backup.backup_today(self.db.path)
            backup.remember_location(self.db.path)
            self.backup_error, self.backup_time = "", datetime.now()
        except (OSError, sqlite3.Error) as e:
            log.exception("Sicherung fehlgeschlagen")
            self.backup_error = str(e)
            return
        try:
            progress.export_csv(list(self.days), self.csv_path, progress.notes(self.db))
        except OSError:                    # z. B. gerade in Excel geöffnet – beim nächsten Mal wieder
            log.warning("Fortschritt.csv ist gerade gesperrt")

    @property
    def csv_path(self) -> str:
        return os.path.join(paths.user_dir(), "Fortschritt.csv")

    def save_async(self) -> None:
        self._again = True
        if not self._running.acquire(blocking=False):
            return                         # die laufende Sicherung hängt gleich noch eine an

        def work() -> None:
            try:
                while self._again:
                    self._again = False
                    self._save()
            finally:
                self._running.release()
            try:
                self.backupFinished.emit()
            except RuntimeError:           # Programm wird gerade beendet
                pass
        threading.Thread(target=work, name="backup", daemon=True).start()

    def save_now(self) -> None:
        """Beim Beenden: auf eine laufende Sicherung warten, dann den letzten Stand sichern."""
        self._timer.stop()
        with self._running:
            self.days = progress.load(self.db)
            self._save()

    def _autosave(self) -> None:
        last = self.db.rows("SELECT COALESCE(MAX(id), 0) FROM throws")[0][0]
        if last != self._last_throw or date.today() != self.today:
            self._last_throw = last
            self.refresh()

    def backup_text(self) -> str:
        if self.backup_error:
            return (f"<span style='color:#f18a59'>⚠ Sicherung fehlgeschlagen:</span> {self.backup_error}<br>"
                    "Die Datenbank neben der exe ist davon nicht betroffen.")
        files = backup.list_backups()
        if not files and not self.backup_time:
            return "✓ Deine Darts werden laufend gespeichert. Die erste Sicherung folgt nach dem ersten Training."
        when = (f"heute {self.backup_time:%H:%M} Uhr" if self.backup_time
                else files[0][0].strftime("%d.%m.%Y") if files else "noch keine")
        return f"✓ Deine Darts werden laufend gespeichert. Letzte Sicherung: {when} ({len(files)} {'Tag' if len(files) == 1 else 'Tage'} gesichert)"
