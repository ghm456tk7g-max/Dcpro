"""Einblendung für Erfolge: neues Level, Abzeichen, Rekorde und Sterne – groß genug für die Abwurflinie."""
from __future__ import annotations

from PySide6.QtCore import Qt, QTimer
from PySide6.QtWidgets import QFrame, QLabel, QVBoxLayout

SHOW_MS = 12000
MAX_LINES = 4


class Banner(QFrame):
    """Liegt über der aktuellen Seite, verschwindet von selbst oder per Klick und blockiert nichts."""

    def __init__(self, parent) -> None:
        super().__init__(parent)
        self.setObjectName("banner")
        self.setStyleSheet("QFrame#banner { background:#1d3a2a; border:2px solid #2ecc71; border-radius:12px; } "
                           "QFrame#banner QLabel { background:transparent; }")
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.text = QLabel()
        self.text.setTextFormat(Qt.TextFormat.RichText)
        self.text.setWordWrap(True)
        self.text.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(22, 14, 22, 14)
        lay.addWidget(self.text)
        self._timer = QTimer(self)
        self._timer.setSingleShot(True)
        self._timer.timeout.connect(self.hide)
        self.hide()

    def show_news(self, news: list) -> None:
        parts = []
        for n in news[:MAX_LINES]:
            size = 30 if n.big else 21
            parts.append(f"<div style='font-size:{size}px'>{n.icon} <b>{n.title}</b></div>"
                         f"<div style='font-size:15px; color:#cfd8d2; margin-bottom:6px'>{n.text}</div>")
        if len(news) > MAX_LINES:
            parts.append(f"<div style='font-size:14px; color:#cfd8d2'>und {len(news) - MAX_LINES} weitere auf der Seite "
                         "„Level &amp; Erfolge“</div>")
        self.text.setText("".join(parts))
        self.place()
        self.show()
        self.raise_()
        self._timer.start(SHOW_MS)

    def place(self) -> None:
        """Oben in der Mitte des Inhaltsbereichs."""
        area = self.parentWidget().rect()
        w = min(620, area.width() - 40)
        self.setFixedWidth(w)
        self.adjustSize()
        self.move(area.left() + (area.width() - w) // 2, 16)

    def mousePressEvent(self, e) -> None:
        self.hide()
