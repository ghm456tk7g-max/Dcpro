"""Zentrale für den Trainingsstand: Tageswerte, Q-School-Einstellungen und automatische Sicherung."""
from __future__ import annotations

import logging
import os
import sqlite3
import threading
from datetime import date, datetime

from PySide6.QtCore import QObject, QTimer, Signal

from ..core import backup, paths, progress, qschool

log = logging.getLogger(__name__)
AUTOSAVE_MS = 10 * 60 * 1000


class Hub(QObject):
    changed = Signal()                 # Tageswerte oder Einstellungen neu
    backupFinished = Signal()

    def __init__(self, db) -> None:
        super().__init__()
        self.db = db
        self.today = date.today()
        self.cfg = qschool.load_config(db, self.today)
        self.days: list[progress.Day] = []
        self.backup_error = ""
        self.backup_time: datetime | None = None
        self._running = threading.Lock()
        self._last_throw = -1
        self._timer = QTimer(self)
        self._timer.timeout.connect(self._autosave)
        self._timer.start(AUTOSAVE_MS)
        self.reload()

    # --- Tageswerte ---------------------------------------------------------------
    def reload(self) -> None:
        self.today = date.today()
        self.days = progress.load(self.db)
        qschool.update_baseline(self.db, self.cfg, self.days)

    def refresh(self) -> None:
        """Nach jeder Session: Tageswerte neu berechnen, anzeigen und sichern."""
        self.reload()
        self.changed.emit()
        self.save_async()

    def day(self, d: date | None = None) -> progress.Day:
        d = d or self.today
        return next((x for x in reversed(self.days) if x.day == d), progress.Day(d, {}))

    def set_config(self, cfg: qschool.Config) -> None:
        self.cfg = cfg
        qschool.save_config(self.db, cfg)
        qschool.update_baseline(self.db, cfg, self.days)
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
        if not self._running.acquire(blocking=False):
            return

        def work() -> None:
            try:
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
