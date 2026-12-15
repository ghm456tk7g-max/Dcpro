"""Hauptfenster mit Navigation links und Seiten rechts."""
from __future__ import annotations

from PySide6.QtCore import QSize, Qt, QTimer
from PySide6.QtWidgets import (QHBoxLayout, QLabel, QListWidget, QListWidgetItem, QMainWindow,
                               QStackedWidget, QTabWidget, QVBoxLayout, QWidget)

from .. import __version__
from ..core.paths import db_path
from .auto_calibration_page import AutoCalibrationPage
from .calibration_page import CalibrationPage
from .live_page import LivePage
from .settings_page import SettingsPage

STYLE = """
QWidget { background: #1b1f24; color: #e6e6e6; font-size: 13px; }
QListWidget#nav { background: #14171b; border: none; padding-top: 8px; }
QListWidget#nav::item { padding: 12px 16px; border-left: 3px solid transparent; }
QListWidget#nav::item:selected { background: #232931; border-left: 3px solid #2ecc71; color: #fff; }
QListWidget#nav::item:disabled { color: #5c636b; }
QLabel#logo { font-size: 19px; font-weight: bold; color: #2ecc71; padding: 14px 16px 6px 16px;
              background: #14171b; }
QLabel#camTitle { color: #b8c2cc; font-size: 12px; }
QLabel#info, QLabel#hint { color: #b8c2cc; }
QLabel#bigResult { background: #232931; border-radius: 6px; padding: 10px; }
QPushButton { background: #2b323b; border: 1px solid #3a434e; border-radius: 5px; padding: 7px 12px; }
QPushButton:hover { background: #343d48; }
QPushButton:checked { background: #1f6f43; border-color: #2ecc71; }
QPushButton#primary { background: #1f8f52; border-color: #2ecc71; font-weight: bold; }
QTabBar::tab { background: #232931; padding: 8px 16px; border: 1px solid #333b45; }
QTabBar::tab:selected { background: #1f6f43; }
QPushButton#primary:disabled { background: #2b323b; color: #6b737c; border-color: #3a434e; }
QGroupBox { border: 1px solid #333b45; border-radius: 6px; margin-top: 14px; padding-top: 8px; }
QGroupBox::title { subcontrol-origin: margin; left: 10px; color: #2ecc71; }
QComboBox, QSpinBox { background: #232931; border: 1px solid #3a434e; border-radius: 4px; padding: 4px; }
QCheckBox::indicator { width: 15px; height: 15px; border: 1px solid #5a6570; border-radius: 3px; background: #232931; }
QCheckBox::indicator:checked { background: #2ecc71; border-color: #2ecc71; }
QStatusBar { background: #14171b; color: #8a949e; }
"""

class CalibrationTabs(QTabWidget):
    """Kalibrierung: automatisch (alle 3 Kameras) oder manuell/Feinjustierung (pro Kamera)."""

    def __init__(self, cameras) -> None:
        super().__init__()
        self.auto = AutoCalibrationPage(cameras)
        self.manual = CalibrationPage(cameras)
        self.addTab(self.auto, "Automatisch (alle 3 Kameras)")
        self.addTab(self.manual, "Manuell / Feinjustierung")
        self.auto.fineTuneRequested.connect(self.fine_tune)
        self.currentChanged.connect(lambda _i: self.currentWidget().activate())

    def fine_tune(self, slot: int) -> None:
        self.setCurrentWidget(self.manual)
        self.manual.select_slot(slot)

    def tick(self) -> None:
        self.currentWidget().tick()

    def activate(self) -> None:
        self.currentWidget().activate()


PAGES = [
    ("Live-Kameras", True),
    ("Kalibrierung", True),
    ("Einstellungen", True),
    ("Training (Schritt 3)", False),
    ("Statistik (Schritt 4)", False),
]


class MainWindow(QMainWindow):
    def __init__(self, cameras) -> None:
        super().__init__()
        self.cameras = cameras
        self.setWindowTitle(f"DartTrainer {__version__}")
        self.resize(1400, 860)
        self.setStyleSheet(STYLE)

        self.live = LivePage(cameras)
        self.calibration = CalibrationTabs(cameras)
        self.settings = SettingsPage(cameras)
        self.pages = [self.live, self.calibration, self.settings]

        self.stack = QStackedWidget()
        for p in self.pages:
            self.stack.addWidget(p)
        placeholder = QLabel("Kommt in den nächsten Ausbaustufen.")
        placeholder.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.stack.addWidget(placeholder)

        self.nav = QListWidget()
        self.nav.setObjectName("nav")
        self.nav.setFixedWidth(200)
        self.nav.setIconSize(QSize(0, 0))
        for title, enabled in PAGES:
            item = QListWidgetItem(title)
            if not enabled:
                item.setFlags(Qt.ItemFlag.NoItemFlags)
            self.nav.addItem(item)
        self.nav.currentRowChanged.connect(self._switch)

        logo = QLabel("🎯 DartTrainer")
        logo.setObjectName("logo")
        left = QVBoxLayout()
        left.setContentsMargins(0, 0, 0, 0)
        left.setSpacing(0)
        left.addWidget(logo)
        left.addWidget(self.nav, 1)
        left_w = QWidget()
        left_w.setLayout(left)
        left_w.setFixedWidth(200)

        central = QWidget()
        lay = QHBoxLayout(central)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.addWidget(left_w)
        lay.addWidget(self.stack, 1)
        self.setCentralWidget(central)
        self.statusBar().showMessage(f"Datenbank: {db_path()}")

        self.timer = QTimer(self)
        self.timer.timeout.connect(self._tick)
        self.timer.start(33)  # ~30 Bilder/s in der Anzeige

        # Ohne zugewiesene Kamera direkt in die Einstellungen
        start = 0 if any(c.assigned for c in cameras.configs) else 2
        self.nav.setCurrentRow(start)

    def _switch(self, row: int) -> None:
        if 0 <= row < len(self.pages):
            self.stack.setCurrentIndex(row)
            self.pages[row].activate()

    def _tick(self) -> None:
        page = self.stack.currentWidget()
        if hasattr(page, "tick"):
            page.tick()

    def closeEvent(self, e) -> None:
        self.timer.stop()
        self.cameras.stop_all()
        super().closeEvent(e)
