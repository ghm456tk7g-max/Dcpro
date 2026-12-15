"""Sektor-Training (z. B. 99 Darts auf T20). Eingabe vorerst per Klick aufs Board;
die Kamera-Erkennung liefert später dieselben Koordinaten automatisch."""
from __future__ import annotations

import math

from PySide6.QtCore import Signal
from PySide6.QtWidgets import (QComboBox, QFormLayout, QGroupBox, QHBoxLayout, QLabel, QPushButton,
                               QVBoxLayout, QWidget)

from ..analysis import coach
from ..core import board, targets
from ..core.throws import ThrowStore
from .board_widget import BoardWidget
from .coach_widgets import TipList


class TrainingPage(QWidget):
    showAnalysis = Signal(str)

    def __init__(self, db) -> None:
        super().__init__()
        self.store = ThrowStore(db)
        self.session_id: int | None = None
        self.target = "T20"
        self.total = 99
        self.darts: list[tuple[int, float, float, bool]] = []  # (id, x, y, Treffer)

        self.board = BoardWidget()
        self.board.clicked.connect(self._on_board)

        setup = QGroupBox("Sektor-Training")
        form = QFormLayout()
        self.target_box = QComboBox()
        for code in targets.TRAINING_TARGETS:
            self.target_box.addItem(f"{code} – {targets.label(code)}", code)
        self.count_box = QComboBox()
        for n in (33, 66, 99, 150):
            self.count_box.addItem(f"{n} Darts", n)
        self.count_box.setCurrentIndex(2)
        self.start_btn = QPushButton("Training starten")
        self.start_btn.setObjectName("primary")
        self.start_btn.clicked.connect(self.start)
        form.addRow("Ziel:", self.target_box)
        form.addRow("Umfang:", self.count_box)
        form.addRow(self.start_btn)
        setup.setLayout(form)

        self.progress = QLabel()
        self.progress.setObjectName("bigResult")
        self.progress.setWordWrap(True)
        self.visit = QLabel()
        self.visit.setObjectName("bigResult")
        self.undo_btn = QPushButton("Letzten Dart rückgängig")
        self.undo_btn.clicked.connect(self.undo)
        self.end_btn = QPushButton("Training beenden")
        self.end_btn.clicked.connect(self.finish)
        hint = QLabel("Eingabe: Klick auf die Stelle im Board, wo der Dart steckt. Daneben = Miss "
                      "(die Position zählt trotzdem für die Analyse). Die automatische Kamera-Erkennung "
                      "ersetzt diese Eingabe im nächsten Schritt.")
        hint.setWordWrap(True)
        hint.setObjectName("hint")
        self.tips = TipList()
        self.analysis_btn = QPushButton("Zur ausführlichen Analyse →")
        self.analysis_btn.clicked.connect(lambda: self.showAnalysis.emit(self.target))

        side = QVBoxLayout()
        side.addWidget(setup)
        side.addWidget(self.progress)
        side.addWidget(self.visit)
        row = QHBoxLayout()
        row.addWidget(self.undo_btn)
        row.addWidget(self.end_btn)
        side.addLayout(row)
        side.addWidget(QLabel("<b>Coach</b>"))
        side.addWidget(self.tips, 1)
        side.addWidget(self.analysis_btn)
        side.addWidget(hint)
        side_w = QWidget()
        side_w.setLayout(side)
        side_w.setFixedWidth(420)

        root = QHBoxLayout(self)
        root.addWidget(self.board, 1)
        root.addWidget(side_w)
        self._refresh()

    # --- Ablauf -------------------------------------------------------------
    def start(self) -> None:
        if self.session_id is not None:
            self.finish()
        self.target = self.target_box.currentData()
        self.total = self.count_box.currentData()
        self.session_id = self.store.start_session("sector", {"target": self.target, "darts": self.total})
        self.darts = []
        self.tips.set_tips([], "Los geht's – nach jeweils 33 Darts gibt der Coach eine Zwischenbilanz.")
        self._refresh()

    def _on_board(self, x: float, y: float) -> None:
        if self.session_id is None:
            return
        if math.hypot(x, y) > board.R_BOARD + 40:
            return
        n = len(self.darts)
        tid = self.store.add(self.session_id, n // 3 + 1, n % 3 + 1, x, y, self.target)
        self.darts.append((tid, x, y, targets.is_hit(self.target, x, y)))
        if len(self.darts) % 33 == 0 or len(self.darts) >= self.total:
            self._session_tips()
        if len(self.darts) >= self.total:
            self.finish()
        self._refresh()

    def undo(self) -> None:
        if self.session_id is None or not self.darts:
            return
        tid, *_ = self.darts.pop()
        self.store.delete(tid)
        self._refresh()

    def finish(self) -> None:
        if self.session_id is None:
            return
        sid = self.session_id
        self.session_id = None
        if self.darts:
            self.store.end_session(sid)
            self._session_tips(sid)
        else:
            self.store.delete_session_if_empty(sid)
        self._refresh()

    def _session_tips(self, sid: int | None = None) -> None:
        sid = sid if sid is not None else self.session_id
        report = coach.analyze(self.store.query(session_id=sid), drills=False)
        # in der Session-Bilanz keine Langzeit-Trends
        self.tips.set_tips([t for t in report.tips if "besser" not in t.title and "Rückgang" not in t.title])

    # --- Anzeige -------------------------------------------------------------
    def _refresh(self) -> None:
        running = self.session_id is not None
        self.start_btn.setText("Neu starten" if running else "Training starten")
        self.undo_btn.setEnabled(running and bool(self.darts))
        self.end_btn.setEnabled(running)
        self.board.aim = targets.aim_point(self.target) if (running or self.darts) else None
        self.board.hits = [(x, y) for _, x, y, _ in self.darts]
        self.board.update()
        n = len(self.darts)
        hits = sum(1 for d in self.darts if d[3])
        if not running and not n:
            self.progress.setText("Ziel und Umfang wählen und auf <b>Training starten</b> klicken.")
            self.visit.setText("")
            return
        sector = sum(1 for _, x, y, _ in self.darts if targets.is_sector_hit(self.target, x, y))
        rate = f"{hits / n:.0%}" if n else "–"
        state = f"Dart {min(n + 1, self.total)} / {self.total}" if running else f"Beendet nach {n} Darts"
        self.progress.setText(
            f"<span style='font-size:20px'><b>{targets.label(self.target)}</b> – {state}</span><br>"
            f"Treffer: <b>{hits}</b> ({rate})  ·  richtige Zahl: {sector}")
        start = (n // 3) * 3 if running else max(0, ((n - 1) // 3) * 3)
        current = self.darts[start:start + 3]
        boxes = []
        for i in range(3):
            if i < len(current):
                _, x, y, hit = current[i]
                code = board.score_point(x, y).code
                color = "#2ecc71" if hit else "#e6e6e6"
                boxes.append(f"<span style='color:{color}; font-size:20px'><b>{code}</b></span>")
            else:
                boxes.append("<span style='color:#5c636b; font-size:20px'>–</span>")
        self.visit.setText("Aufnahme: " + " &nbsp;│&nbsp; ".join(boxes))

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self._refresh()
