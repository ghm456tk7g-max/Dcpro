"""Widget zur Anzeige eines Kamerabilds mit Overlay, Punkten, Lupe und Maus-Interaktion."""
from __future__ import annotations

import numpy as np
from PySide6.QtCore import QPointF, QRectF, Qt, Signal
from PySide6.QtGui import QColor, QFont, QImage, QPainter, QPen, QPolygonF, QTransform
from PySide6.QtWidgets import QSizePolicy, QWidget

POINT_COLORS = [QColor("#ff5252"), QColor("#40c4ff"), QColor("#ffd740"), QColor("#69f0ae")]


def frame_to_qimage(frame: np.ndarray) -> QImage:
    if frame.ndim == 2:
        h, w = frame.shape
        return QImage(frame.data, w, h, frame.strides[0], QImage.Format.Format_Grayscale8).copy()
    h, w = frame.shape[:2]
    return QImage(frame.data, w, h, frame.strides[0], QImage.Format.Format_BGR888).copy()


class VideoView(QWidget):
    clicked = Signal(float, float)            # Bildkoordinaten (Pixel)
    pointMoved = Signal(int, float, float)    # Index, neue Bildkoordinaten
    pointSelected = Signal(int)

    def __init__(self, parent=None, magnifier: bool = False) -> None:
        super().__init__(parent)
        self.setMouseTracking(True)
        self.setFocusPolicy(Qt.FocusPolicy.StrongFocus)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Expanding)
        self.setMinimumSize(200, 120)
        self._img: QImage | None = None
        self.placeholder = "Keine Kamera zugewiesen"
        self.overlay: list[np.ndarray] = []
        self.numbers: list[tuple[int, tuple[float, float]]] = []
        self.points: list[tuple[float, float]] = []
        self.markers: list[tuple[float, float, str]] = []
        self.editable = False
        self.magnifier = magnifier
        self.selected = -1
        self._drag = -1
        self._mouse: QPointF | None = None

    # --- Daten ------------------------------------------------------------
    def set_frame(self, frame: np.ndarray | None) -> None:
        self._img = frame_to_qimage(frame) if frame is not None else None
        self.update()

    def image_size(self) -> tuple[int, int]:
        return (self._img.width(), self._img.height()) if self._img else (0, 0)

    # --- Geometrie --------------------------------------------------------
    def _transform(self) -> QTransform | None:
        if not self._img:
            return None
        iw, ih = self._img.width(), self._img.height()
        s = min(self.width() / iw, self.height() / ih)
        ox, oy = (self.width() - iw * s) / 2, (self.height() - ih * s) / 2
        return QTransform(s, 0, 0, s, ox, oy)

    def to_image(self, pos: QPointF) -> tuple[float, float] | None:
        t = self._transform()
        if t is None:
            return None
        inv, ok = t.inverted()
        p = inv.map(pos)
        if 0 <= p.x() < self._img.width() and 0 <= p.y() < self._img.height():
            return p.x(), p.y()
        return None

    def _hit_point(self, pos: QPointF) -> int:
        t = self._transform()
        if t is None:
            return -1
        for i, (x, y) in enumerate(self.points):
            wp = t.map(QPointF(x, y))
            if (wp - pos).manhattanLength() < 16:
                return i
        return -1

    # --- Zeichnen ---------------------------------------------------------
    def paintEvent(self, _event) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.fillRect(self.rect(), QColor("#111"))
        t = self._transform()
        if t is None:
            p.setPen(QColor("#888"))
            p.drawText(self.rect(), Qt.AlignmentFlag.AlignCenter, self.placeholder)
            return
        p.setTransform(t)
        p.drawImage(QPointF(0, 0), self._img)
        self._draw_annotations(p, t.m11())
        p.resetTransform()
        if self.magnifier and self._mouse is not None:
            self._draw_magnifier(p, t)

    def _draw_annotations(self, p: QPainter, scale: float) -> None:
        if self.overlay:
            pen = QPen(QColor(255, 235, 59, 200), 1.4)
            pen.setCosmetic(True)
            p.setPen(pen)
            for line in self.overlay:
                p.drawPolyline(QPolygonF([QPointF(float(x), float(y)) for x, y in line]))
        if self.numbers:
            f = QFont()
            f.setPixelSize(max(8, int(15 / scale)))
            f.setBold(True)
            p.setFont(f)
            p.setPen(QColor(255, 235, 59))
            r = 20 / scale
            for n, (x, y) in self.numbers:
                p.drawText(QRectF(x - r, y - r, 2 * r, 2 * r), Qt.AlignmentFlag.AlignCenter, str(n))
        rad = 7 / scale
        for i, (x, y) in enumerate(self.points):
            c = POINT_COLORS[i % 4]
            pen = QPen(c, 3 if i == self.selected else 2)
            pen.setCosmetic(True)
            p.setPen(pen)
            p.setBrush(Qt.BrushStyle.NoBrush)
            p.drawEllipse(QPointF(x, y), rad, rad)
            p.drawLine(QPointF(x - 2 * rad, y), QPointF(x - rad * 0.4, y))
            p.drawLine(QPointF(x + rad * 0.4, y), QPointF(x + 2 * rad, y))
            p.drawLine(QPointF(x, y - 2 * rad), QPointF(x, y - rad * 0.4))
            p.drawLine(QPointF(x, y + rad * 0.4), QPointF(x, y + 2 * rad))
            f = QFont()
            f.setPixelSize(max(8, int(14 / scale)))
            f.setBold(True)
            p.setFont(f)
            p.drawText(QPointF(x + 2.2 * rad, y - 1.2 * rad), str(i + 1))
        for x, y, text in self.markers:
            pen = QPen(QColor("#00e5ff"), 2)
            pen.setCosmetic(True)
            p.setPen(pen)
            p.setBrush(QColor(0, 229, 255, 90))
            p.drawEllipse(QPointF(x, y), rad, rad)
            if text:
                f = QFont()
                f.setPixelSize(max(8, int(15 / scale)))
                f.setBold(True)
                p.setFont(f)
                p.drawText(QPointF(x + 1.6 * rad, y + 1.6 * rad), text)

    def _draw_magnifier(self, p: QPainter, t: QTransform) -> None:
        pos = self.to_image(self._mouse)
        if pos is None:
            return
        zoom, half = 5.0, 22.0  # 44x44 Bildpixel -> 220x220 Lupe
        size = 2 * half * zoom
        x0 = 10 if self._mouse.x() > self.width() / 2 else self.width() - size - 10
        target = QRectF(x0, 10, size, size)
        src = QRectF(pos[0] - half, pos[1] - half, 2 * half, 2 * half)
        p.save()
        p.setClipRect(target)
        p.fillRect(target, QColor("#000"))
        p.setTransform(QTransform(zoom, 0, 0, zoom, target.x() - src.x() * zoom, target.y() - src.y() * zoom))
        p.drawImage(QPointF(0, 0), self._img)
        self._draw_annotations(p, zoom)
        p.restore()
        p.setPen(QPen(QColor("#fff"), 1))
        p.drawRect(target)
        c = target.center()
        p.setPen(QPen(QColor(255, 0, 0, 180), 1))
        p.drawLine(QPointF(c.x() - 12, c.y()), QPointF(c.x() + 12, c.y()))
        p.drawLine(QPointF(c.x(), c.y() - 12), QPointF(c.x(), c.y() + 12))

    # --- Maus / Tastatur --------------------------------------------------
    def mousePressEvent(self, e) -> None:
        if e.button() != Qt.MouseButton.LeftButton:
            return
        pos = e.position()
        if self.editable:
            hit = self._hit_point(pos)
            if hit >= 0:
                self._drag = hit
                self.selected = hit
                self.pointSelected.emit(hit)
                self.update()
                return
        ip = self.to_image(pos)
        if ip is not None:
            self.clicked.emit(*ip)

    def mouseMoveEvent(self, e) -> None:
        self._mouse = e.position()
        if self._drag >= 0:
            ip = self.to_image(self._mouse)
            if ip is not None:
                self.pointMoved.emit(self._drag, *ip)
        self.update()

    def mouseReleaseEvent(self, _e) -> None:
        self._drag = -1

    def leaveEvent(self, _e) -> None:
        self._mouse = None
        self.update()

    def keyPressEvent(self, e) -> None:
        """Pfeiltasten verschieben den ausgewählten Punkt um 0,5 Pixel (mit Shift 5 Pixel)."""
        if not self.editable or not (0 <= self.selected < len(self.points)):
            return super().keyPressEvent(e)
        step = 5.0 if e.modifiers() & Qt.KeyboardModifier.ShiftModifier else 0.5
        dx, dy = {Qt.Key.Key_Left: (-step, 0), Qt.Key.Key_Right: (step, 0),
                  Qt.Key.Key_Up: (0, -step), Qt.Key.Key_Down: (0, step)}.get(e.key(), (0, 0))
        if dx or dy:
            x, y = self.points[self.selected]
            self.pointMoved.emit(self.selected, x + dx, y + dy)
        else:
            super().keyPressEvent(e)
