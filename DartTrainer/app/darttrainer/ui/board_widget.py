"""Virtuelles Dartboard (QPainter). Wird für Kalibrier-Hilfe, Trefferanzeige und
später für manuelle Korrekturen per Klick verwendet."""
from __future__ import annotations

import math

import numpy as np
from PySide6.QtCore import QPointF, QRectF, Qt, Signal
from PySide6.QtGui import QColor, QFont, QPainter, QPen, QPolygonF
from PySide6.QtWidgets import QSizePolicy, QWidget

from ..core import board
from .video_view import POINT_COLORS

BLACK, CREAM = QColor("#1e1e1e"), QColor("#ebe1be")
RED, GREEN = QColor("#c8302d"), QColor("#2e8c3c")


class BoardWidget(QWidget):
    clicked = Signal(float, float)  # Board-mm

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self.setMinimumSize(220, 220)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Expanding)
        self.highlight_calibration = -1      # Index des Kalibrierpunkts, -1 = keiner
        self.show_calibration_points = False
        self.hits: list[tuple[float, float]] = []
        self.cameras: list[tuple[float, str, bool]] = []  # (Winkel, Beschriftung, hervorgehoben)
        self.heat = None             # QImage (heatmap.heat_image), deckt ±R_BOARD ab
        self.aim: tuple[float, float] | None = None       # Zielpunkt (mm)
        self.group: tuple[float, float, list] | None = None  # Mittelpunkt + Kovarianz (Streu-Ellipse)
        self.dim_board = False       # Board abdunkeln, damit die Heatmap besser sichtbar ist
        self.selected = -1           # Index in hits, der gerade korrigiert wird
        self.labels: list[str] = []  # optionale Beschriftung je Treffer (z. B. "1", "2", "3")

    def _geom(self) -> tuple[float, float, float]:
        side = min(self.width(), self.height())
        s = side / (2 * (board.R_BOARD + (60 if self.cameras else 8)))
        return self.width() / 2, self.height() / 2, s

    def _m(self, x: float, y: float) -> QPointF:
        cx, cy, s = self._geom()
        return QPointF(cx + x * s, cy - y * s)

    def _band(self, a0: float, a1: float, r0: float, r1: float) -> QPolygonF:
        steps = 10
        pts = [self._m(*board.polar_mm(a0 + (a1 - a0) * k / steps, r1)) for k in range(steps + 1)]
        pts += [self._m(*board.polar_mm(a1 - (a1 - a0) * k / steps, r0)) for k in range(steps + 1)]
        return QPolygonF(pts)

    def paintEvent(self, _e) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        cx, cy, s = self._geom()
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor("#151515"))
        p.drawEllipse(QPointF(cx, cy), board.R_BOARD * s, board.R_BOARD * s)
        for i, number in enumerate(board.SECTORS):
            a = board.sector_angle_deg(number)
            single = BLACK if i % 2 == 0 else CREAM
            ring = RED if i % 2 == 0 else GREEN
            for r0, r1, col in ((board.R_BULL, board.R_TRIPLE_IN, single),
                                (board.R_TRIPLE_IN, board.R_TRIPLE_OUT, ring),
                                (board.R_TRIPLE_OUT, board.R_DOUBLE_IN, single),
                                (board.R_DOUBLE_IN, board.R_DOUBLE_OUT, ring)):
                p.setBrush(col)
                p.drawPolygon(self._band(a - 9, a + 9, r0, r1))
        p.setBrush(GREEN)
        p.drawEllipse(QPointF(cx, cy), board.R_BULL * s, board.R_BULL * s)
        p.setBrush(RED)
        p.drawEllipse(QPointF(cx, cy), board.R_BULLSEYE * s, board.R_BULLSEYE * s)

        f = QFont()
        f.setPixelSize(max(9, int(20 * s)))
        f.setBold(True)
        p.setFont(f)
        p.setPen(QColor("#f0f0f0"))
        for number in board.SECTORS:
            c = self._m(*board.polar_mm(board.sector_angle_deg(number), 197))
            r = 22 * s
            p.drawText(QRectF(c.x() - r, c.y() - r, 2 * r, 2 * r), Qt.AlignmentFlag.AlignCenter, str(number))

        if self.dim_board:
            p.setPen(Qt.PenStyle.NoPen)
            p.setBrush(QColor(0, 0, 0, 120))
            p.drawEllipse(QPointF(cx, cy), board.R_BOARD * s, board.R_BOARD * s)
        if self.heat is not None:
            r = board.R_BOARD * s
            p.drawImage(QRectF(cx - r, cy - r, 2 * r, 2 * r), self.heat)
        if self.aim is not None:
            a = self._m(*self.aim)
            p.setPen(QPen(QColor("#ffffff"), 2))
            p.setBrush(Qt.BrushStyle.NoBrush)
            p.drawLine(QPointF(a.x() - 8, a.y()), QPointF(a.x() + 8, a.y()))
            p.drawLine(QPointF(a.x(), a.y() - 8), QPointF(a.x(), a.y() + 8))
        if self.group is not None:
            gx, gy, cov = self.group
            vals, vecs = np.linalg.eigh(np.array(cov, float))
            vals = np.sqrt(np.maximum(vals, 0))
            ang = math.degrees(math.atan2(vecs[1, 1], vecs[0, 1]))
            c = self._m(gx, gy)
            p.save()
            p.translate(c)
            p.rotate(-ang)
            p.setPen(QPen(QColor("#ff4081"), 2, Qt.PenStyle.DashLine))
            p.drawEllipse(QPointF(0, 0), vals[1] * s, vals[0] * s)
            p.restore()
            p.setPen(QPen(QColor("#000"), 1))
            p.setBrush(QColor("#ff4081"))
            p.drawEllipse(c, 5, 5)

        if self.show_calibration_points:
            for i, (_, (x, y)) in enumerate(board.CALIBRATION_POINTS):
                active = i == self.highlight_calibration
                col = POINT_COLORS[i]
                p.setPen(QPen(QColor("#ffffff") if active else col, 3 if active else 2))
                p.setBrush(col)
                rad = (9 if active else 6)
                p.drawEllipse(self._m(x, y), rad, rad)
                lbl = self._m(x * 1.2, y * 1.2)
                p.setPen(col)
                p.drawText(QRectF(lbl.x() - 14, lbl.y() - 14, 28, 28), Qt.AlignmentFlag.AlignCenter, str(i + 1))

        for angle, label, active in self.cameras:
            c = self._m(*board.polar_mm(angle, board.R_BOARD + 30))
            size = 30 * s
            p.setPen(QPen(QColor("#ffffff") if active else QColor("#7a5a1a"), 2))
            p.setBrush(QColor("#f0a830"))
            p.save()
            p.translate(c)
            p.rotate(-angle)
            p.drawRect(QRectF(-size / 2, -size / 2, size, size))
            p.restore()
            p.setPen(QColor("#1b1f24"))
            f2 = QFont()
            f2.setPixelSize(max(9, int(20 * s)))
            f2.setBold(True)
            p.setFont(f2)
            p.drawText(QRectF(c.x() - size, c.y() - size, 2 * size, 2 * size), Qt.AlignmentFlag.AlignCenter, label)

        for i, (x, y) in enumerate(self.hits):
            latest = i == len(self.hits) - 1
            p.setPen(QPen(QColor("#000"), 1.5))
            p.setBrush(QColor("#00e5ff") if latest else QColor(0, 229, 255, 120))
            p.drawEllipse(self._m(x, y), 6 if latest else 4, 6 if latest else 4)
            if i == self.selected:
                p.setPen(QPen(QColor("#ffcc00"), 2.5))
                p.setBrush(Qt.BrushStyle.NoBrush)
                p.drawEllipse(self._m(x, y), 11, 11)
            if i < len(self.labels) and self.labels[i]:
                p.setPen(QColor("#ffffff"))
                f3 = QFont()
                f3.setPixelSize(12)
                f3.setBold(True)
                p.setFont(f3)
                c = self._m(x, y)
                p.drawText(QPointF(c.x() + 8, c.y() - 8), self.labels[i])

    def mousePressEvent(self, e) -> None:
        cx, cy, s = self._geom()
        x = (e.position().x() - cx) / s
        y = (cy - e.position().y()) / s
        self.clicked.emit(x, y)
