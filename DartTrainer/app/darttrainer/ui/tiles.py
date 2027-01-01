"""Kennzahl-Kacheln und scrollbare Seiten."""
from __future__ import annotations

from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import QFrame, QLabel, QScrollArea, QVBoxLayout, QWidget

from .charts import Sparkline


class Tile(QFrame):
    """Beschriftung, großer Wert, Zusatzzeile, optional Mini-Kurve. Anklickbar, wenn `key` gesetzt ist."""

    clicked = Signal(str)

    def __init__(self, label: str, key: str = "", spark: bool = False) -> None:
        super().__init__()
        self.key = key
        self.setObjectName("tile")
        lay = QVBoxLayout(self)
        lay.setContentsMargins(12, 9, 12, 9)
        lay.setSpacing(2)
        self.label = QLabel(label)
        self.value = QLabel("–")
        self.sub = QLabel()
        self.sub.setWordWrap(True)
        self.label.setStyleSheet("color:#a3adb8; font-size:12px;")
        self.value.setStyleSheet("font-size:24px; font-weight:600;")
        self.sub.setStyleSheet("color:#a3adb8; font-size:12px;")
        for w in (self.label, self.value):
            lay.addWidget(w)
        self.spark = Sparkline() if spark else None
        if self.spark:
            lay.addWidget(self.spark)
        lay.addWidget(self.sub)
        lay.addStretch(1)
        if key:
            self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.set_selected(False)

    def set_selected(self, on: bool) -> None:
        self.setStyleSheet("QFrame#tile { background:#232931; border:%s; border-radius:8px; } "
                           "QFrame#tile QLabel { background:transparent; }"
                           % ("2px solid #338ced" if on else "1px solid #333b45"))

    def show_value(self, value: str, sub: str = "") -> None:
        self.value.setText(value)
        self.sub.setText(sub)

    def mousePressEvent(self, e) -> None:
        if self.key:
            self.clicked.emit(self.key)
        super().mousePressEvent(e)


class SideColumn(QScrollArea):
    """Rechte Spalte neben dem Board: scrollt, statt das Fenster über den Bildschirm hinaus wachsen zu lassen."""

    def __init__(self, layout, width: int) -> None:
        super().__init__()
        inner = QWidget()
        inner.setLayout(layout)
        self.setWidget(inner)
        self.setWidgetResizable(True)
        self.setFrameShape(QFrame.Shape.NoFrame)
        self.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        self.setFixedWidth(width)


class ScrollPage(QScrollArea):
    """Seite mit senkrechtem Scrollbalken (kleine Bildschirme)."""

    def __init__(self) -> None:
        super().__init__()
        self.setWidgetResizable(True)
        self.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        self.body = QWidget()
        self.root = QVBoxLayout(self.body)
        self.root.setContentsMargins(14, 12, 14, 12)
        self.root.setSpacing(12)
        self.setWidget(self.body)


def heading(text: str) -> QLabel:
    lbl = QLabel(text)
    lbl.setStyleSheet("font-size:15px; font-weight:600;")
    return lbl


def hint(text: str = "") -> QLabel:
    lbl = QLabel(text)
    lbl.setObjectName("hint")
    lbl.setWordWrap(True)
    return lbl
