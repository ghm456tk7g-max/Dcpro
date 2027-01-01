"""Programmstart: Trainingsstand finden, prüfen und bei Bedarf aus der Sicherung wiederherstellen."""
from __future__ import annotations

import logging
import os

from . import backup
from .paths import db_path

log = logging.getLogger(__name__)


def prepare_database(ask, tell) -> None:
    """Vor dem Öffnen: vorhandenen Trainingsstand finden und beschädigte Dateien ersetzen – nie still bei null anfangen.

    ask(Text) -> bool und tell(Text) zeigen Dialoge (im Selbsttest durch einfache Funktionen ersetzt)."""
    path = db_path()
    if os.path.exists(path) and os.path.getsize(path) and not backup.is_healthy(path):
        aside = backup.set_aside(path, "defekt")
        log.error("Datenbank beschädigt, aufgehoben als %s", aside)
        good = backup.best_backup()
        if good is not None:
            backup.adopt(good, path)
            tell(f"Die Datenbank war beschädigt. Ich habe die letzte Sicherung eingespielt ({good.text}).\n\n"
                 f"Die beschädigte Datei liegt noch hier:\n{aside}")
        else:
            tell("Die Datenbank war beschädigt und es gibt noch keine Sicherung. Das Programm beginnt mit einer neuen "
                 f"Datenbank.\n\nDie alte Datei liegt noch hier:\n{aside}")
        return
    if os.path.exists(path):
        return
    found = backup.find_existing(path)
    if found is not None and found.throws > 0 and ask(
            "In diesem Ordner gibt es noch keinen Trainingsstand, ich habe aber deinen bisherigen gefunden:\n\n"
            f"{found.text}\n{found.path}\n\nDiesen Stand hierher übernehmen? (Das Original bleibt erhalten.)"):
        backup.adopt(found, path)
        log.info("Trainingsstand übernommen von %s", found.path)
