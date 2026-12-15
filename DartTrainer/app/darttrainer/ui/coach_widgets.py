"""Gemeinsame Anzeige von Coach-Tipps."""
from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QLabel, QScrollArea, QVBoxLayout, QWidget

KIND_STYLE = {
    "stark": ("#1f3d2b", "#2ecc71", "💪"),
    "hinweis": ("#2b2f3a", "#40c4ff", "💡"),
    "übung": ("#3a2f1f", "#f0a830", "🎯"),
}


class TipList(QScrollArea):
    def __init__(self) -> None:
        super().__init__()
        self.setWidgetResizable(True)
        self.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        self._inner = QWidget()
        self._inner.setObjectName("tipInner")
        self._inner.setStyleSheet("QWidget#tipInner { background: transparent; }")
        self._lay = QVBoxLayout(self._inner)
        self._lay.addStretch(1)
        self.setWidget(self._inner)

    def set_tips(self, tips, empty_text: str = "Noch keine Daten – starte ein Training.") -> None:
        while self._lay.count() > 1:
            item = self._lay.takeAt(0)
            w = item.widget()
            if w is not None:
                w.setParent(None)
                w.deleteLater()
        if not tips:
            tips_html = [f"<span style='color:#9aa'>{empty_text}</span>"]
            lbl = QLabel(tips_html[0])
            lbl.setWordWrap(True)
            self._lay.insertWidget(0, lbl)
            return
        for i, tip in enumerate(tips):
            bg, border, icon = KIND_STYLE.get(tip.kind, KIND_STYLE["hinweis"])
            lbl = QLabel(f"<b>{icon} {tip.title}</b><br><span style='color:#cfd6dd'>{tip.text}</span>")
            lbl.setWordWrap(True)
            lbl.setStyleSheet("QLabel { background:%s; border-left:4px solid %s; border-radius:5px; "
                              "padding:8px; }" % (bg, border))
            self._lay.insertWidget(i, lbl)
