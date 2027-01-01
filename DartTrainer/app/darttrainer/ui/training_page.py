"""Sektor-Training (z. B. 99 Darts auf T20).

Eingabe automatisch über die Kamera-Erkennung (eine Aufnahme endet mit dem Ziehen der Darts)
oder per Klick aufs Board. Korrektur: Dart der Aufnahme anklicken, dann die richtige Stelle im Board.
Werden nach weniger als 3 erkannten Darts die Darts gezogen, zählen die fehlenden als Fehlwurf (neben dem
Board) – sonst wäre die Trefferquote geschönt."""
from __future__ import annotations

import math

from PySide6.QtCore import Signal
from PySide6.QtWidgets import (QCheckBox, QComboBox, QFormLayout, QGroupBox, QHBoxLayout, QLabel,
                               QPushButton, QVBoxLayout, QWidget)

from ..analysis import coach
from ..core import board, targets
from ..core.throws import ThrowStore
from ..core.training import Block
from .board_widget import BoardWidget
from .coach_widgets import TipList
from .tiles import SideColumn


class TrainingPage(QWidget):
    showAnalysis = Signal(str)
    saved = Signal()                 # Session gespeichert -> Tageswerte auffrischen
    started = Signal()

    def __init__(self, db, engine=None) -> None:
        super().__init__()
        self.store = ThrowStore(db)
        self.engine = engine
        self.session_id: int | None = None
        self.beat_hint = lambda block: ""      # setzt das Hauptfenster: „Zu schlagen: …“
        self.goal_text = ""
        self.target = "T20"
        self.total = 99
        self.darts: list[list] = []      # [id, x, y, Treffer, Aufnahme, unsicher]; x/y = None: neben dem Board
        self.visit_no = 1
        self.selected = -1               # Index in darts, der korrigiert wird

        self.board = BoardWidget()
        self.board.clicked.connect(self._on_board)

        setup = self.setup_box = QGroupBox("Sektor-Training")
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
        self.auto_cb = QCheckBox("Automatische Erkennung (Kameras)")
        self.auto_cb.setChecked(True)
        form.addRow(self.start_btn)
        setup.setLayout(form)

        self.progress = QLabel()
        self.progress.setObjectName("bigResult")
        self.progress.setWordWrap(True)
        self.visit = QLabel()
        self.visit.setObjectName("bigResult")
        self.chips = []
        chip_row = QHBoxLayout()
        for i in range(3):
            b = QPushButton("–")
            b.setCheckable(True)
            b.setMinimumHeight(40)
            b.setToolTip("Anklicken und dann die richtige Stelle im Board wählen, um den Dart zu korrigieren")
            b.clicked.connect(lambda _c=False, i=i: self._select_chip(i))
            chip_row.addWidget(b)
            self.chips.append(b)
        self.miss_btn = QPushButton("Miss (daneben)")
        self.miss_btn.clicked.connect(self.miss)
        self.undo_btn = QPushButton("Rückgängig")
        self.undo_btn.clicked.connect(self.undo)
        self.end_btn = QPushButton("Beenden")
        self.end_btn.clicked.connect(self.finish)
        hint = QLabel("Automatisch: einfach werfen, nach 3 Darts ziehen – die nächste Aufnahme beginnt. "
                      "Falsch erkannt? Dart oben anklicken, dann die richtige Stelle im Board. "
                      "Fehlende Darts zählen beim Ziehen als Miss.")
        hint.setWordWrap(True)
        hint.setObjectName("hint")
        self.tips = TipList()
        self.analysis_btn = QPushButton("Zur ausführlichen Analyse →")
        self.analysis_btn.clicked.connect(lambda: self.showAnalysis.emit(self.target))

        side = QVBoxLayout()
        side.addWidget(setup)
        side.addWidget(self.auto_cb)
        side.addWidget(self.progress)
        side.addWidget(self.visit)
        side.addLayout(chip_row)
        row = QHBoxLayout()
        row.addWidget(self.miss_btn)
        row.addWidget(self.undo_btn)
        row.addWidget(self.end_btn)
        side.addLayout(row)
        side.addWidget(QLabel("<b>Coach</b>"))
        side.addWidget(self.tips, 1)
        side.addWidget(self.analysis_btn)
        side.addWidget(hint)

        root = QHBoxLayout(self)
        root.addWidget(self.board, 1)
        root.addWidget(SideColumn(side, 420))
        self._refresh()

    # --- Ablauf -------------------------------------------------------------
    def is_running(self) -> bool:
        return self.session_id is not None

    def stop_session(self) -> None:
        self.finish()

    def start_with(self, target: str, darts: int) -> None:
        """Start aus dem Trainingsplan."""
        self.finish()
        idx = self.target_box.findData(target)
        if idx < 0:
            self.target_box.addItem(f"{target} – {targets.label(target)}", target)
            idx = self.target_box.count() - 1
        self.target_box.setCurrentIndex(idx)
        if self.count_box.findData(darts) < 0:
            self.count_box.addItem(f"{darts} Darts", darts)
        self.count_box.setCurrentIndex(self.count_box.findData(darts))
        self.start()

    def start(self) -> None:
        if self.session_id is not None:
            self.finish()
        self.target = self.target_box.currentData()
        self.total = self.count_box.currentData()
        self.started.emit()
        self.goal_text = self.beat_hint(Block("sector", "", "", self.total, 0, self.target))
        self.session_id = self.store.start_session("sector", {"target": self.target, "darts": self.total})
        self.darts = []
        self.visit_no = 1
        self.selected = -1
        if self.engine is not None and self.auto_cb.isChecked():
            self.engine.reset_board()
        self.tips.set_tips([], "Los geht's – nach jeweils 33 Darts gibt der Coach eine Zwischenbilanz.")
        self._refresh()

    # --- Erkennung -----------------------------------------------------------
    def on_event(self, e) -> None:
        if self.session_id is None or not self.auto_cb.isChecked():
            return
        if e.kind == "dart":
            self._add(e.dart.x, e.dart.y, corrected=False, unsure=not e.dart.confident)
        elif e.kind == "takeout_done":
            n = len(self._visit_darts(self.visit_no))
            if not n:
                return
            for _ in range(3 - n):       # nicht erkannte Darts gingen neben das Board
                if self.session_id is not None:
                    self._add(None, None, corrected=False)
            self.visit_no += 1
            self.selected = -1
            self._refresh()

    def _visit_darts(self, visit: int) -> list[int]:
        return [i for i, d in enumerate(self.darts) if d[4] == visit]

    def _select_chip(self, i: int) -> None:
        idx = self._shown_visit()
        if i < len(idx) and self.selected != idx[i]:
            self.selected = idx[i]
        else:
            self.selected = -1
        self._refresh()

    def _shown_visit(self) -> list[int]:
        cur = self._visit_darts(self.visit_no)
        if cur or not self.darts:
            return cur
        return self._visit_darts(self.darts[-1][4])

    def _on_board(self, x: float, y: float) -> None:
        if self.session_id is None:
            return
        if math.hypot(x, y) > board.R_BOARD + 40:
            return
        if 0 <= self.selected < len(self.darts):
            d = self.darts[self.selected]
            self.store.update(d[0], x, y)
            d[1], d[2], d[3], d[5] = x, y, targets.is_hit(self.target, x, y), False
            self.selected = -1
            self._refresh()
            return
        self._add(x, y, corrected=True)

    def miss(self) -> None:
        if self.session_id is None:
            return
        if 0 <= self.selected < len(self.darts):
            d = self.darts[self.selected]
            self.store.update_code(d[0], "M")
            d[1:4], d[5] = [None, None, False], False
            self.selected = -1
            self._refresh()
            return
        self._add(None, None, corrected=True)

    def _add(self, x: float | None, y: float | None, corrected: bool, unsure: bool = False) -> None:
        if len(self._visit_darts(self.visit_no)) >= 3:
            self.visit_no += 1
        dart_no = len(self._visit_darts(self.visit_no)) + 1
        tid = self.store.add(self.session_id, self.visit_no, dart_no, x, y, self.target, corrected)
        hit = x is not None and targets.is_hit(self.target, x, y)
        self.darts.append([tid, x, y, hit, self.visit_no, unsure])
        if not self.auto_cb.isChecked() and dart_no == 3:
            self.visit_no += 1
        if len(self.darts) % 33 == 0 or len(self.darts) >= self.total:
            self._session_tips()
        if len(self.darts) >= self.total:
            self.finish()
        self._refresh()

    def undo(self) -> None:
        if self.session_id is None or not self.darts:
            return
        last = self.darts.pop()
        self.store.delete(last[0])
        self.visit_no = last[4]
        self.selected = -1
        self._refresh()

    def finish(self) -> None:
        if self.session_id is None:
            return
        sid = self.session_id
        self.session_id = None
        if self.darts:
            self.store.set_result(sid, {"target": self.target, "darts": len(self.darts),
                                        "hits": sum(1 for d in self.darts if d[3]),
                                        "finished": len(self.darts) >= self.total})
            self.store.end_session(sid)
            self._session_tips(sid)
            self.saved.emit()
        else:
            self.store.delete_session_if_empty(sid)
        self._refresh()

    def _session_tips(self, sid: int | None = None) -> None:
        sid = sid if sid is not None else self.session_id
        report = coach.analyze(self.store.query(session_id=sid, with_position=False), drills=False)
        # in der Session-Bilanz keine Langzeit-Trends
        self.tips.set_tips([t for t in report.tips if "besser" not in t.title and "Rückgang" not in t.title])

    # --- Anzeige -------------------------------------------------------------
    def _refresh(self) -> None:
        running = self.session_id is not None
        self.setup_box.setVisible(not running)          # beim Werfen zählt die Lesbarkeit von der Abwurflinie
        self.undo_btn.setEnabled(running and bool(self.darts))
        self.miss_btn.setEnabled(running)
        self.end_btn.setEnabled(running)
        self.board.aim = targets.aim_point(self.target) if (running or self.darts) else None
        shown = [i for i, d in enumerate(self.darts) if d[1] is not None]
        self.board.hits = [(self.darts[i][1], self.darts[i][2]) for i in shown]
        self.board.selected = shown.index(self.selected) if self.selected in shown else -1
        self.board.update()
        n = len(self.darts)
        hits = sum(1 for d in self.darts if d[3])
        if not running and not n:
            self.progress.setText("Ziel und Umfang wählen und auf <b>Training starten</b> klicken.")
            self.visit.setText("")
            for b in self.chips:
                b.setText("–")
                b.setChecked(False)
                b.setEnabled(False)
            return
        sector = sum(1 for d in self.darts if d[1] is not None and targets.is_sector_hit(self.target, d[1], d[2]))
        rate = f"{hits / n:.0%}" if n else "–"
        state = f"Dart {min(n + 1, self.total)} / {self.total}" if running else f"Beendet nach {n} Darts"
        self.progress.setText(
            f"<span style='font-size:34px'><b>{targets.label(self.target)}</b></span><br>"
            f"<span style='font-size:20px'>{state} · Treffer <b>{hits}</b> ({rate})</span><br>"
            + (self.goal_text if running and self.goal_text else f"richtige Zahl: {sector}"))
        idx = self._shown_visit()
        visit = self.darts[idx[0]][4] if idx else self.visit_no
        self.visit.setText(f"Aufnahme {visit}" + ("  –  <span style='color:#ffcc00'>Korrektur: richtige Stelle "
                                                  "im Board anklicken</span>" if self.selected >= 0 else ""))
        for i, b in enumerate(self.chips):
            if i < len(idx):
                _, x, y, hit, _v, unsure = self.darts[idx[i]]
                b.setText(("Miss" if x is None else board.score_point(x, y).code) + (" ?" if unsure else ""))
                b.setStyleSheet("color: #2ecc71; font-size: 18px; font-weight: bold;" if hit
                                else "font-size: 18px; font-weight: bold;")
                b.setEnabled(running)
                b.setChecked(idx[i] == self.selected)
            else:
                b.setText("–")
                b.setStyleSheet("font-size: 18px; color: #5c636b;")
                b.setChecked(False)
                b.setEnabled(False)

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self._refresh()
