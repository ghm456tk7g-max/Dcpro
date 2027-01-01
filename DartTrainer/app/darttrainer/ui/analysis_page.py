"""Analyse & Coach: Heatmap, Streu-Ellipse, Kennzahlen pro Ziel und Tipps."""
from __future__ import annotations

from PySide6.QtWidgets import (QComboBox, QHBoxLayout, QHeaderView, QLabel, QTableWidget, QTableWidgetItem,
                               QVBoxLayout, QWidget)

from ..analysis import coach
from ..core import targets
from ..core.throws import ThrowStore
from .board_widget import BoardWidget
from .coach_widgets import TipList
from .heatmap import heat_image

PERIODS = [("Letzte 7 Tage", 7), ("Letzte 30 Tage", 30), ("Letzte 90 Tage", 90), ("Gesamter Zeitraum", None)]


def _trend_text(st: coach.TargetStats) -> str:
    parts = []
    if abs(st.mean_dx) >= 3:
        parts.append(f"{abs(st.mean_dx):.0f} mm {'rechts' if st.mean_dx > 0 else 'links'}")
    if abs(st.mean_dy) >= 3:
        parts.append(f"{abs(st.mean_dy):.0f} mm {'hoch' if st.mean_dy > 0 else 'tief'}")
    return ", ".join(parts) or "mittig"


class AnalysisPage(QWidget):
    def __init__(self, db) -> None:
        super().__init__()
        self.store = ThrowStore(db)

        self.period = QComboBox()
        for label, days in PERIODS:
            self.period.addItem(label, days)
        self.period.setCurrentIndex(3)
        self.target = QComboBox()
        self.period.currentIndexChanged.connect(self.refresh)
        self.target.currentIndexChanged.connect(self.refresh)
        filters = QHBoxLayout()
        filters.addWidget(QLabel("Zeitraum:"))
        filters.addWidget(self.period)
        filters.addSpacing(20)
        filters.addWidget(QLabel("Ziel:"))
        filters.addWidget(self.target)
        filters.addStretch(1)

        self.board = BoardWidget()
        self.board.dim_board = True
        self.legend = QLabel()
        self.legend.setObjectName("hint")
        self.legend.setWordWrap(True)
        left = QVBoxLayout()
        left.addWidget(self.board, 1)
        left.addWidget(self.legend)

        self.table = QTableWidget(0, 6)
        self.table.setHorizontalHeaderLabels(["Ziel", "Darts", "Treffer", "richtige Zahl", "Streuung", "Tendenz"])
        self.table.verticalHeader().setVisible(False)
        self.table.horizontalHeader().setSectionResizeMode(QHeaderView.ResizeMode.Stretch)
        self.table.setEditTriggers(QTableWidget.EditTrigger.NoEditTriggers)
        self.table.setMaximumHeight(190)
        self.tips = TipList()
        right = QVBoxLayout()
        right.addWidget(self.table)
        right.addWidget(QLabel("<b>Coach-Tipps</b>"))
        right.addWidget(self.tips, 1)
        right_w = QWidget()
        right_w.setLayout(right)
        right_w.setMinimumWidth(480)

        body = QHBoxLayout()
        body.addLayout(left, 1)
        body.addWidget(right_w, 1)
        root = QVBoxLayout(self)
        root.addLayout(filters)
        root.addLayout(body, 1)

    def _fill_targets(self) -> None:
        current = self.target.currentData()
        self.target.blockSignals(True)
        self.target.clear()
        self.target.addItem("Alle Ziele", None)
        for code in self.store.targets_used():
            self.target.addItem(f"{code} – {targets.label(code)}", code)
        idx = self.target.findData(current)
        self.target.setCurrentIndex(max(idx, 0))
        self.target.blockSignals(False)

    def select_target(self, code: str) -> None:
        self._fill_targets()
        idx = self.target.findData(code)
        if idx >= 0:
            self.target.setCurrentIndex(idx)
        self.refresh()

    def refresh(self) -> None:
        days = self.period.currentData()
        code = self.target.currentData()
        throws = self.store.query(days=days, target=code, with_position=False)
        report = coach.analyze(throws, drills=code is None)

        self.board.heat = heat_image(report.points)
        self.board.aim, self.board.group = None, None
        if code and report.stats:
            st = report.stats[0]
            ax, ay = targets.aim_point(code)
            self.board.aim = (ax, ay)
            if st.n >= 3:
                self.board.group = (ax + st.mean_dx, ay + st.mean_dy, st.cov)
        self.board.update()
        self.legend.setText(
            f"{report.n_total} Darts. Farben: Häufigkeit (rot = am meisten). "
            + ("Weißes Kreuz = Zielpunkt, pinker Punkt = Mitte deines Trefferbilds, "
               "gestrichelte Ellipse = typische Streuung (1 σ)." if code else "Wähle ein Ziel für Zielpunkt "
                                                                                 "und Streu-Ellipse."))

        self.table.setRowCount(len(report.stats))
        for row, st in enumerate(report.stats):
            values = [st.target, str(st.n), f"{st.rate:.0%}", f"{st.sector_rate:.0%}", f"{st.spread:.0f} mm",
                      _trend_text(st)]
            for col, v in enumerate(values):
                self.table.setItem(row, col, QTableWidgetItem(v))
        self.tips.set_tips(report.tips)

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self._fill_targets()
        self.refresh()
