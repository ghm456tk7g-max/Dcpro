"""Trainingsspiele: Bob's 27, Around the Clock, Catch 40, JDC Challenge.

Eingabe wie im Training/X01: automatisch über die Kameras (Aufnahme endet mit dem Ziehen) oder per Klick.
Korrektur: Dart der Aufnahme anklicken, dann die richtige Stelle im Board (oder „Miss“).
Jeder Dart wird mit Position und angepeiltem Feld gespeichert und fließt so in Heatmap und Coach ein.
"""
from __future__ import annotations

import math

from PySide6.QtCore import Qt, QTimer, Signal
from PySide6.QtGui import QKeySequence, QShortcut
from PySide6.QtWidgets import (QCheckBox, QComboBox, QFormLayout, QGridLayout, QGroupBox, QHBoxLayout, QLabel,
                               QListWidget, QPushButton, QVBoxLayout, QWidget)

from ..core import board, drills, targets, x01
from ..core.throws import ThrowStore
from ..core.training import Block
from .board_widget import BoardWidget
from .tiles import SideColumn

COMMIT_DELAY_MS = 900


class DrillsPage(QWidget):
    saved = Signal()                 # Session gespeichert -> Tageswerte auffrischen
    started = Signal()

    def __init__(self, db, engine=None) -> None:
        super().__init__()
        self.store = ThrowStore(db)
        self.engine = engine
        self.drill: drills.Drill | None = None
        self.session_id: int | None = None
        self.beat_hint = lambda block: ""      # setzt das Hauptfenster: „Zu schlagen: …“
        self.goal_text = ""
        self.selected = -1
        self.status_text = ""
        self.ids: list[list[int | None]] = [[]]          # DB-IDs je Aufnahme/Dart
        self.coords: list[list[tuple[float, float] | None]] = [[]]
        self.finished_id: int | None = None              # zuletzt fertiges Spiel (für „Rückgängig“ danach)
        self.unsure: set[int] = set()                    # unsicher erkannte Darts der laufenden Aufnahme
        self._close_timer = QTimer(self)
        self._close_timer.setSingleShot(True)
        self._close_timer.timeout.connect(self.close_visit)

        self.board = BoardWidget()
        self.board.clicked.connect(self._on_board)

        setup = self.setup_box = QGroupBox("Trainingsspiel")
        form = QFormLayout()
        self.game_box = QComboBox()
        for key, cls in drills.DRILLS.items():
            self.game_box.addItem(cls.name, key)
        self.game_box.currentIndexChanged.connect(self._game_changed)
        self.variant_box = QComboBox()
        self.variant_box.currentIndexChanged.connect(lambda _i: self._show_best())
        self.desc = QLabel()
        self.desc.setWordWrap(True)
        self.desc.setObjectName("hint")
        self.auto_cb = QCheckBox("Automatische Erkennung (Kameras)")
        self.auto_cb.setChecked(True)
        self.start_btn = QPushButton("Starten")
        self.start_btn.setObjectName("primary")
        self.start_btn.clicked.connect(self.start)
        form.addRow("Spiel:", self.game_box)
        form.addRow("Variante:", self.variant_box)
        form.addRow(self.desc)
        form.addRow(self.start_btn)
        setup.setLayout(form)

        self.headline = QLabel()
        self.headline.setObjectName("bigResult")
        self.headline.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.chips = []
        chip_row = QHBoxLayout()
        for i in range(3):
            b = QPushButton("–")
            b.setCheckable(True)
            b.setMinimumHeight(42)
            b.setToolTip("Anklicken und dann die richtige Stelle im Board wählen (oder „Miss“)")
            b.clicked.connect(lambda _c=False, i=i: self._select_chip(i))
            chip_row.addWidget(b)
            self.chips.append(b)
        self.status = QLabel()
        self.status.setObjectName("bigResult")
        self.status.setWordWrap(True)
        self.status.setMinimumHeight(48)
        btns = QGridLayout()
        self.miss_btn = QPushButton("Miss (daneben)")
        self.miss_btn.clicked.connect(self.miss)
        self.undo_btn = QPushButton("Rückgängig")
        self.undo_btn.clicked.connect(self.undo)
        self.next_btn = QPushButton("Weiter ⏎")
        self.next_btn.setToolTip("Aufnahme abschließen – nicht erkannte Darts zählen als Miss")
        self.next_btn.clicked.connect(self.next_pressed)
        self.end_btn = QPushButton("Beenden")
        self.end_btn.clicked.connect(self.finish)
        btns.addWidget(self.miss_btn, 0, 0)
        btns.addWidget(self.undo_btn, 0, 1)
        btns.addWidget(self.next_btn, 1, 0)
        btns.addWidget(self.end_btn, 1, 1)
        QShortcut(QKeySequence(Qt.Key.Key_Return), self, self.next_pressed)
        QShortcut(QKeySequence(Qt.Key.Key_Enter), self, self.next_pressed)
        self.log = QListWidget()
        self.best = QLabel()
        self.best.setObjectName("hint")
        self.best.setWordWrap(True)

        side = QVBoxLayout()
        side.addWidget(setup)
        side.addWidget(self.auto_cb)
        side.addWidget(self.headline)
        side.addLayout(chip_row)
        side.addWidget(self.status)
        side.addLayout(btns)
        side.addWidget(self.log, 1)
        side.addWidget(self.best)

        root = QHBoxLayout(self)
        root.addWidget(self.board, 1)
        root.addWidget(SideColumn(side, 460))
        self._game_changed()

    # --- Auswahl ---------------------------------------------------------------
    def _cls(self) -> type[drills.Drill]:
        return drills.DRILLS[self.game_box.currentData()]

    def _game_changed(self) -> None:
        cls = self._cls()
        self.variant_box.blockSignals(True)
        self.variant_box.clear()
        for k, v in cls.variants.items():
            self.variant_box.addItem(v, k)
        self.variant_box.blockSignals(False)
        self.variant_box.setEnabled(len(cls.variants) > 1)
        self.desc.setText(cls.description)
        self._show_best()

    def _show_best(self) -> None:
        cls = self._cls()
        variant = self.variant_box.currentData() or next(iter(cls.variants))
        res = [r for _, r in self.store.results(cls.key)
               if r.get("finished") and r.get("variant", next(iter(cls.variants))) == variant]
        if not res:
            self.best.setText(f"Noch keine Ergebnisse für {cls.name}.")
            return
        scores = [r["score"] for r in res]
        best = max(scores) if cls.higher_is_better else min(scores)
        unit = "" if cls is drills.FinishLadder else " Punkte" if cls.higher_is_better else " Darts"
        last = ", ".join(str(s) for s in scores[-5:])
        avg = sum(scores[-10:]) / len(scores[-10:])
        grade = f" (Stufe {cls.grade(best)})" if cls is drills.JDCChallenge else ""
        self.best.setText(f"<b>{cls.name}</b> – Bestwert: <b>{best}{unit}</b>{grade} · Schnitt zuletzt {avg:.0f} · "
                          f"{len(scores)} Spiele · zuletzt: {last}")

    # --- Ablauf -------------------------------------------------------------------
    def is_running(self) -> bool:
        return self.session_id is not None

    def stop_session(self) -> None:
        self.finish()

    def start_with(self, key: str) -> None:
        """Start aus dem Trainingsplan."""
        self.finish()
        self.game_box.setCurrentIndex(self.game_box.findData(key))
        self.variant_box.setCurrentIndex(0)
        self.start()

    def start(self) -> None:
        self.finish()
        cls = self._cls()
        self.drill = cls(self.variant_box.currentData() or "")
        self.finished_id = None
        self.started.emit()
        self.goal_text = self.beat_hint(Block("drill", "", "", 1, 0, cls.key))
        self.session_id = self.store.start_session(cls.key, {"variant": self.drill.variant})
        self.ids, self.coords = [[]], [[]]
        self.unsure = set()
        self.selected = -1
        self.status_text = ""
        if self._auto():
            self.engine.reset_board()
        self._refresh()

    def _score_text(self, st: drills.DrillState) -> str:
        return f"Höchstes Finish {st.score or '–'}" if self.drill.key == "ladder" else f"{st.score} {st.score_label}"

    def _running(self) -> bool:
        return self.drill is not None and self.session_id is not None and not self.drill.state().over

    def _auto(self) -> bool:
        return self.engine is not None and self.auto_cb.isChecked()

    def add_dart(self, x: float | None, y: float | None, code: str | None = None, unsure: bool = False) -> None:
        if not self._running():
            return
        st = self.drill.state()
        code = code or board.score_point(x, y).code
        aim = st.target
        if not self.drill.add(code):
            return
        visit_no = len(self.drill.visits)
        tid = self.store.add(self.session_id, visit_no, len(self.drill.current), x, y, aim,
                             corrected=x is None, code=code)
        self.ids[-1].append(tid)
        self.coords[-1].append((x, y) if x is not None else None)
        if unsure:
            self.unsure.add(len(self.drill.current) - 1)
        self._after_change()

    def _after_change(self) -> None:
        st = self.drill.state()
        self.status_text = st.info
        if st.over:
            self._complete()
        elif st.visit_closed:
            if self._auto():
                self.engine.expect_takeout()
            else:
                self._close_timer.start(COMMIT_DELAY_MS)
        else:
            self._close_timer.stop()
        self._refresh()

    def close_visit(self) -> None:
        self._close_timer.stop()
        if not self._running() or not self.drill.current:
            return
        if self.drill.pad_visits:
            # nicht erkannte Darts gingen daneben: als Fehlwurf auf das jeweilige Ziel speichern
            while len(self.drill.current) < 3:
                aim = self.drill.state().target
                if not self.drill.add("M"):
                    break
                self.ids[-1].append(self.store.add(self.session_id, len(self.drill.visits), len(self.drill.current),
                                                   None, None, aim, code="M"))
                self.coords[-1].append(None)
        if self.drill.state().over:
            self._complete()
            self._refresh()
            return
        self.drill.close_visit()
        self.ids.append([])
        self.coords.append([])
        self.unsure = set()
        self.selected = -1
        self.status_text = ""
        if self.drill.state().over:
            self._complete()
        self._refresh()

    def next_pressed(self) -> None:
        if not self._running():
            return
        if self._auto():
            self.engine.reset_board()
        self.close_visit()

    def _complete(self) -> None:
        if self.session_id is None:
            return
        res = self.drill.result()
        self.store.set_result(self.session_id, res)
        self.store.end_session(self.session_id)
        self.finished_id, self.session_id = self.session_id, None
        st = self.drill.state()
        self.status_text = (f"<span style='color:#2ecc71; font-size:18px'><b>Fertig: "
                            f"{self._score_text(st)}</b></span>" + (f" – {st.info}" if st.info else ""))
        self._show_best()
        self.saved.emit()

    def finish(self) -> None:
        """Abbrechen/Beenden: angefangenes Spiel speichern (ohne Bestwert-Wertung, wenn unvollständig)."""
        self._close_timer.stop()
        if self.session_id is not None:
            if self.drill is not None and self.drill.all_darts:
                self.store.set_result(self.session_id, self.drill.result())
            self.store.end_session(self.session_id)
            self.store.delete_session_if_empty(self.session_id)
            self.session_id = None
            self.status_text = "Beendet."
            self.saved.emit()
        self._show_best()
        self._refresh()

    # --- Eingaben -------------------------------------------------------------------
    def on_event(self, e) -> None:
        if not self._auto() or not self._running():
            return
        if e.kind == "dart":
            self.add_dart(e.dart.x, e.dart.y, unsure=not e.dart.confident)
        elif e.kind == "takeout_done" and self.drill.current:
            self.close_visit()

    def _on_board(self, x: float, y: float) -> None:
        if not self._running() or math.hypot(x, y) > board.R_BOARD + 40:
            return
        if 0 <= self.selected < len(self.drill.current):
            self._correct(self.selected, board.score_point(x, y).code, x, y)
            return
        self.add_dart(x, y)

    def miss(self) -> None:
        if not self._running():
            return
        if 0 <= self.selected < len(self.drill.current):
            self._correct(self.selected, "M", None, None)
            return
        self.add_dart(None, None, "M")

    def _correct(self, i: int, code: str, x: float | None, y: float | None) -> None:
        self.drill.replace(i, code)
        tid = self.ids[-1][i]
        if tid is not None:
            if x is None:
                self.store.update_code(tid, code)
            else:
                self.store.update(tid, x, y)
        self.coords[-1][i] = (x, y) if x is not None else None
        self.unsure.discard(i)
        self.selected = -1
        self._after_change()

    def undo(self) -> None:
        if self.session_id is None and self.finished_id is not None and self.drill is not None:
            # letzter Dart falsch erkannt und Spiel dadurch beendet: wieder öffnen
            self.started.emit()                 # anderes laufendes Training beenden
            self.store.reopen(self.finished_id)
            self.session_id, self.finished_id = self.finished_id, None
        elif not self._running():
            return
        self._close_timer.stop()
        if not self.drill.current and len(self.drill.visits) > 1:
            self.ids.pop()
            self.coords.pop()
        if self.drill.undo() is not None:
            self.unsure.discard(len(self.drill.current))
            tid = self.ids[-1].pop()
            self.coords[-1].pop()
            if tid is not None:
                self.store.delete(tid)
        self.selected = -1
        self.status_text = ""
        self._refresh()

    def _select_chip(self, i: int) -> None:
        if self._running() and i < len(self.drill.current) and self.selected != i:
            self.selected = i
            self._close_timer.stop()
        else:
            self.selected = -1
        self._refresh()

    # --- Anzeige ---------------------------------------------------------------------
    def _refresh(self) -> None:
        running = self._running()
        for w in (self.miss_btn, self.undo_btn, self.next_btn, self.end_btn):
            w.setEnabled(running)
        self.undo_btn.setEnabled(running or self.finished_id is not None)
        self.setup_box.setVisible(not running)          # beim Spielen zählt die Lesbarkeit von der Abwurflinie
        if self.drill is None:
            self.headline.setText("Spiel wählen und auf <b>Starten</b> klicken.")
            self.status.setText("")
            for b in self.chips:
                b.setText("–")
                b.setEnabled(False)
            self.board.hits, self.board.labels, self.board.aim = [], [], None
            self.board.update()
            return
        st = self.drill.state()
        progress = f"Runde {st.round_no} / {st.rounds}" if self.drill.key != "jdc" else f"Teil {st.round_no} / 3"
        if self.drill.key == "atc":
            progress = f"Ziel {st.round_no} / {st.rounds}"
        tgt = (f"<span style='font-size:13px; color:#9aa'>{self.drill.name} · {progress}</span><br>"
               f"<span style='font-size:44px; color:#2ecc71'><b>{st.target_text}</b></span>"
               if not st.over else f"<span style='font-size:22px'><b>{self.drill.name} beendet</b></span>")
        score = self._score_text(st)
        self.headline.setText(f"{tgt}<br><span style='font-size:30px'>{score}</span>"
                              f"<span style='color:#9aa'> · Treffer {st.hits}</span>"
                              + (f"<br>{self.goal_text}" if running and self.goal_text else ""))
        cur = self.drill.current
        for i, b in enumerate(self.chips):
            if i < len(cur):
                b.setText(x01.code_label(cur[i]) + (" ?" if i in self.unsure else ""))
                b.setStyleSheet("font-size: 18px; font-weight: bold;")
                b.setEnabled(running)
                b.setChecked(i == self.selected)
            else:
                b.setText("–")
                b.setStyleSheet("font-size: 18px; color: #5c636b;")
                b.setChecked(False)
                b.setEnabled(False)
        sel = ("<br><span style='color:#ffcc00'>Korrektur: richtige Stelle im Board anklicken oder „Miss“</span>"
               if self.selected >= 0 else "")
        self.status.setText((self.status_text or st.info) + sel)
        self.log.clear()
        for line in reversed(st.log):
            self.log.addItem(line)
        pts = [(i, c) for i, c in enumerate(self.coords[-1] if self.coords else []) if c is not None]
        self.board.hits = [c for _, c in pts]
        self.board.labels = [str(i + 1) for i, _ in pts]
        idx = [i for i, _ in pts]
        self.board.selected = idx.index(self.selected) if self.selected in idx else -1
        self.board.aim = targets.aim_point(st.target) if running and not st.visit_closed else None
        self.board.update()

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self._show_best()
        self._refresh()
