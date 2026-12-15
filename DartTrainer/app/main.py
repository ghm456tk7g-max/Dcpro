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

    db = Database()
    cameras = CameraManager(db)
    devices = list_cameras()
    log.info("Gefundene Kameras: %s", [str(d) for d in devices])
    cameras.reconcile_devices(devices)
    cameras.save()
    cameras.start_all()

    win = MainWindow(cameras)
    win.settings.set_devices(devices)
    win.show()
    code = app.exec()
    cameras.stop_all()
    db.close()
    return code


if __name__ == "__main__":
    sys.exit(main())
