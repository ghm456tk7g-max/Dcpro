"""DartTrainer – Startpunkt."""
from __future__ import annotations

import logging
import os
import sys
import traceback
from logging.handlers import RotatingFileHandler

from darttrainer import __version__
from darttrainer.core.paths import log_path


def setup_logging() -> None:
    handlers: list[logging.Handler] = [RotatingFileHandler(log_path(), maxBytes=1_000_000, backupCount=1,
                                                           encoding="utf-8")]
    if sys.stderr is not None:  # in der .exe (ohne Konsole) gibt es kein stderr
        handlers.append(logging.StreamHandler())
    logging.basicConfig(level=logging.INFO, handlers=handlers,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def main() -> int:
    setup_logging()
    log = logging.getLogger("main")
    log.info("DartTrainer %s startet (Python %s)", __version__, sys.version.split()[0])

    if "--selftest" in sys.argv:
        from darttrainer import selftest
        return selftest.run()

    from PySide6.QtWidgets import QApplication, QMessageBox

    from darttrainer.core.database import Database
    from darttrainer.core.paths import data_location, db_path
    from darttrainer.core.startup import prepare_database
    from darttrainer.ui.main_window import MainWindow
    from darttrainer.vision.camera import CameraManager
    from darttrainer.vision.devices import list_cameras

    if sys.platform == "win32":  # eigenes Taskleisten-Symbol statt Python-Symbol
        import ctypes
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("DartTrainer.App")

    app = QApplication(sys.argv)
    app.setApplicationName("DartTrainer")
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    icon = os.path.join(base, "assets", "darttrainer.ico")
    if os.path.exists(icon):
        from PySide6.QtGui import QIcon
        app.setWindowIcon(QIcon(icon))

    def excepthook(etype, value, tb):
        text = "".join(traceback.format_exception(etype, value, tb))
        log.error("Unbehandelter Fehler:\n%s", text)
        QMessageBox.critical(None, "DartTrainer – Fehler",
                             f"{value}\n\nDetails stehen in:\n{log_path()}")

    sys.excepthook = excepthook

    # Zwei Fenster gleichzeitig würden sich um Kameras und Datenbank streiten
    from PySide6.QtCore import QLockFile
    lock = QLockFile(db_path() + ".lock")
    lock.setStaleLockTime(0)
    if not lock.tryLock(200):
        QMessageBox.information(None, "DartTrainer", "DartTrainer läuft bereits.")
        return 0

    def ask(text: str) -> bool:
        box = QMessageBox(QMessageBox.Icon.Question, "DartTrainer", text)
        yes = box.addButton("Übernehmen", QMessageBox.ButtonRole.AcceptRole)
        box.addButton("Neu beginnen", QMessageBox.ButtonRole.RejectRole)
        box.setDefaultButton(yes)
        box.exec()
        return box.clickedButton() is yes

    prepare_database(ask, lambda text: QMessageBox.warning(None, "DartTrainer", text))
    folder, reason = data_location()
    db = Database()
    db.close_open_sessions()
    log.info("Datenbank: %s", db.path)
    cameras = CameraManager(db)
    devices = list_cameras()
    log.info("Gefundene Kameras: %s", [str(d) for d in devices])
    cameras.reconcile_devices(devices)
    cameras.save()
    cameras.start_all()

    win = MainWindow(cameras)
    win.settings.set_devices(devices)
    win.show()
    if reason:
        QMessageBox.information(win, "DartTrainer", (
            "DartTrainer.exe läuft gerade aus einer ZIP-Datei oder einem temporären Ordner." if reason == "temp" else
            "Der Ordner der DartTrainer.exe ist schreibgeschützt.")
            + f"\n\nDamit nichts verloren geht, liegt dein Trainingsstand hier:\n{folder}")
    code = app.exec()
    cameras.stop_all()
    db.close()
    lock.unlock()
    return code


if __name__ == "__main__":
    sys.exit(main())
