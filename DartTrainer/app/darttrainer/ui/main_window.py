"""Hauptfenster mit Navigation links und Seiten rechts."""
from __future__ import annotations

import sqlite3

from PySide6.QtCore import QSize, Qt, QTimer
from PySide6.QtWidgets import (QHBoxLayout, QLabel, QListWidget, QListWidgetItem, QMainWindow,
                               QMessageBox, QStackedWidget, QTabWidget, QVBoxLayout, QWidget)

from .. import __version__
from ..core import backup, levels, training
from ..core.paths import db_path
from ..vision.engine import STATE_TEXT, DetectionEngine
from .analysis_page import AnalysisPage
from .auto_calibration_page import AutoCalibrationPage
from .calibration_page import CalibrationPage
from .live_page import LivePage
from .settings_page import SettingsPage
from .training_page import TrainingPage
from .drills_page import DrillsPage
from .hub import Hub
from .progress_page import ProgressPage
from .banner import Banner
from .level_page import LevelPage
from .today_page import TodayPage
from .x01_page import X01Page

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
QTableWidget { background: #232931; gridline-color: #333b45; border: 1px solid #333b45; }
QHeaderView::section { background: #2b323b; color: #b8c2cc; border: none; padding: 5px; }
QScrollArea { border: none; }
QScrollBar:vertical { background: transparent; width: 11px; margin: 0; }
QScrollBar:horizontal { background: transparent; height: 11px; margin: 0; }
QScrollBar::handle { background: #3a434e; border-radius: 4px; margin: 2px; min-height: 28px; min-width: 28px; }
QScrollBar::handle:hover { background: #4c5763; }
QScrollBar::add-line, QScrollBar::sub-line, QScrollBar::add-page, QScrollBar::sub-page { background: none; border: none;
              width: 0; height: 0; }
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
QComboBox, QSpinBox, QDoubleSpinBox, QDateEdit { background: #232931; border: 1px solid #3a434e; border-radius: 4px; padding: 4px; }
QCheckBox::indicator { width: 15px; height: 15px; border: 1px solid #5a6570; border-radius: 3px; background: #232931; }
QCheckBox::indicator:checked { background: #2ecc71; border-color: #2ecc71; }
QToolTip { background: #14171b; color: #e6e6e6; border: 1px solid #3a434e; padding: 4px; }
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


PAGES = ["Heute", "Training", "Trainingsspiele", "X01", "Level & Erfolge", "Fortschritt", "Analyse & Coach", "Live-Kameras",
         "Kalibrierung", "Einstellungen"]


class MainWindow(QMainWindow):
    def __init__(self, cameras) -> None:
        super().__init__()
        self.cameras = cameras
        self._restoring = False
        self.setWindowTitle(f"DartTrainer {__version__}")
        self.resize(1400, 860)
        self.setStyleSheet(STYLE)

        self.engine = DetectionEngine(cameras)
        self.live = LivePage(cameras, self.engine)
        self.calibration = CalibrationTabs(cameras)
        self.settings = SettingsPage(cameras)
        self.training = TrainingPage(cameras.db, self.engine)
        self.x01 = X01Page(cameras.db, self.engine)
        self.drills = DrillsPage(cameras.db, self.engine)
        self.analysis = AnalysisPage(cameras.db)
        self.hub = Hub(cameras.db)
        self.today = TodayPage(self.hub, cameras)
        self.progress = ProgressPage(self.hub)
        self.level = LevelPage(self.hub)
        self.training.showAnalysis.connect(self.open_analysis)
        self.today.startBlock.connect(self.start_block)
        self.today.openPage.connect(lambda name: self.show_page(getattr(self, name)))
        self.level.playMatch.connect(self.play_cup)
        self.x01.eventFinished.connect(self._cup_result)
        self.x01.eventUndone.connect(self.level.match_undone)
        self.settings.restore.connect(self.restore_backup)
        for page in (self.training, self.x01, self.drills):
            page.saved.connect(self.hub.refresh)
            page.started.connect(lambda p=page: self._game_started(p))
        self.active_game = self.training       # nur diese Seite bekommt die erkannten Darts
        self.pages = [self.today, self.training, self.drills, self.x01, self.level, self.progress, self.analysis,
                      self.live, self.calibration, self.settings]

        self.stack = QStackedWidget()
        for p in self.pages:
            self.stack.addWidget(p)

        self.nav = QListWidget()
        self.nav.setObjectName("nav")
        self.nav.setFixedWidth(200)
        self.nav.setIconSize(QSize(0, 0))
        self.nav.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        for title in PAGES:
            self.nav.addItem(QListWidgetItem(title))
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
        self.banner = Banner(self.stack)
        self.hub.celebrate.connect(self.banner.show_news)
        self.x01.suggest_bot(self.hub.average)
        for page in (self.training, self.drills, self.x01):
            page.beat_hint = self._beat_hint
        self.statusBar().showMessage(f"Datenbank: {db_path()}")
        self.engine_label = QLabel()
        self.statusBar().addPermanentWidget(self.engine_label)
        self.engine.start()

        self.timer = QTimer(self)
        self.timer.timeout.connect(self._tick)
        self.timer.start(33)  # ~30 Bilder/s in der Anzeige

        self.show_page(self.today)
        if self.hub.days:                 # Stand vor dem heutigen Training sichern
            self.hub.save_async()

    def resizeEvent(self, e) -> None:
        super().resizeEvent(e)
        if self.banner.isVisible():
            self.banner.place()

    def show_page(self, page) -> None:
        self.nav.setCurrentRow(self.pages.index(page))

    def open_analysis(self, target: str) -> None:
        self.show_page(self.analysis)
        self.analysis.select_target(target)

    # --- Training aus Plan und Simulation starten -----------------------------------
    def _game_started(self, page) -> None:
        """Nur ein Spiel gleichzeitig: sonst würde jeder erkannte Dart doppelt gezählt."""
        self.active_game = page
        for other in (self.training, self.x01, self.drills):
            if other is not page and other.is_running():
                other.stop_session()

    def start_block(self, block) -> None:
        if block.kind == "sector":
            self.show_page(self.training)
            self.training.start_with(block.target, block.goal)
        elif block.kind == "drill":
            self.show_page(self.drills)
            self.drills.start_with(block.target)
        elif block.kind == "x01":
            self.show_page(self.x01)
            self.x01.start_match(block.bot, block.legs_to_win)
        else:
            self.show_page(self.level)
            if self.level.tournament is None or self.level.tournament.over:
                self.level.start("level")

    def _beat_hint(self, block) -> str:
        """Was es in diesem Training zu schlagen gibt – steht beim Werfen auf dem Bildschirm."""
        if block.kind == "x01" and self.hub.snap.standing.now is None:
            return ""
        return training.live_text(block, levels.challenge(block.discipline, self.hub.days, self.hub.today))

    def play_cup(self, average: float, legs_to_win: int, name: str) -> None:
        self.show_page(self.x01)
        self.x01.start_match(average, legs_to_win, "qschool", name)

    def _cup_result(self, result: dict) -> None:
        self.level.match_finished(result)
        self.hub.refresh()                 # ein Turniersieg zählt als Abzeichen
        self.statusBar().showMessage("Ergebnis eingetragen – weiter auf der Seite „Level & Erfolge“.", 15000)

    def _switch(self, row: int) -> None:
        if 0 <= row < len(self.pages):
            self.stack.setCurrentIndex(row)
            self.pages[row].activate()

    def _tick(self) -> None:
        # Ereignisse der automatischen Erkennung an die Seiten verteilen
        while not self.engine.events.empty():
            e = self.engine.events.get_nowait()
            self.live.on_event(e)
            self.active_game.on_event(e)
            if e.kind == "dart":
                self.statusBar().showMessage(f"Erkannt: {e.hit.label}  (Kameras {', '.join(str(s + 1) for s in e.dart.used)})"
                                             + ("" if e.dart.confident else " – unsicher, bitte prüfen"), 5000)
        self.engine_label.setText("Erkennung: " + STATE_TEXT.get(self.engine.state, self.engine.state))
        page = self.stack.currentWidget()
        if hasattr(page, "tick"):
            page.tick()

    def restore_backup(self, path: str) -> None:
        """Jetzigen Stand aufheben, gewählte Sicherung an seine Stelle setzen, Programm beenden."""
        for page in (self.training, self.x01, self.drills):
            if page.is_running():
                page.stop_session()
        self.hub.save_now()
        db = self.cameras.db
        self._restoring = True
        self.close()
        db.close()
        try:
            backup.set_aside(db.path, "vor_Wiederherstellung")
            backup.adopt(backup.DbInfo(path, 0, "", 0.0), db.path)
        except (OSError, sqlite3.Error) as err:
            QMessageBox.critical(None, "DartTrainer", f"Einspielen fehlgeschlagen: {err}")

    def closeEvent(self, e) -> None:
        self.timer.stop()
        for page in (self.training, self.x01, self.drills):     # laufendes Spiel abschließen, nichts geht verloren
            if page.is_running():
                page.stop_session()
        self.today._save_note()
        if not self._restoring:
            self.hub.save_now()
        self.engine.stop()
        self.cameras.stop_all()
        super().closeEvent(e)
