"""Diagramme (QPainter): Verlaufskurve mit Ziellinie, Mini-Kurve, Trainingskalender, Level-Leiter, Messbalken.

Farben: eine Serie = ein Blau; Einzeltage treten zurück, der gleitende Durchschnitt trägt die Aussage.
Beschriftungen stehen immer in Textfarben, Statusfarben nur zusammen mit Symbol und Text.
"""
from __future__ import annotations

import math
from datetime import date, timedelta

from PySide6.QtCore import QPointF, QRectF, Qt, Signal
from PySide6.QtGui import QColor, QFont, QPainter, QPainterPath, QPen
from PySide6.QtWidgets import QSizePolicy, QToolTip, QWidget

SURFACE = QColor("#232931")
GRID = QColor("#343d48")
TEXT = QColor("#e6e6e6")
TEXT2 = QColor("#a3adb8")
SERIES = QColor("#338ced")
SERIES_DIM = QColor("#4f6f92")
# Kalender: eine Farbe, dunkel -> hell mit mehr Darts
HEAT = ["#2b323b", "#0f4a96", "#1b64be", "#338ced", "#84b9f3"]
MONTHS = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"]


def _font(px: int, bold: bool = False) -> QFont:
    f = QFont()
    f.setPixelSize(px)
    f.setBold(bold)
    return f


def nice_ticks(lo: float, hi: float, n: int = 5) -> list[float]:
    span = max(hi - lo, 1e-9)
    raw = span / n
    mag = 10 ** math.floor(math.log10(raw))
    step = next(m * mag for m in (1, 2, 2.5, 5, 10) if m * mag >= raw)
    first = math.ceil(lo / step - 1e-9) * step
    return [first + i * step for i in range(int((hi - first) / step + 1e-9) + 1)]


class LineChart(QWidget):
    """Tageswerte (Punkte), gleitender Durchschnitt (Linie) und nächstes Ziel (gestrichelt), mit Ablesehilfe."""

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self.setMinimumHeight(260)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Expanding)
        self.setMouseTracking(True)
        self.points: list[tuple[date, float]] = []
        self.average: list[tuple[date, float]] = []
        self.target: list[tuple[date, float]] = []
        self.start = self.end = date.today()
        self.fmt = str
        self.target_name = "Nächstes Ziel"
        self.empty_text = ""
        self._hover: int | None = None

    def set_data(self, points, average, target, start: date, end: date, fmt, empty_text: str = "") -> None:
        self.points, self.average, self.target = points, average, target
        self.start, self.end, self.fmt, self.empty_text = start, max(end, start + timedelta(days=6)), fmt, empty_text
        self._hover = None
        self.update()

    def _plot(self) -> QRectF:
        return QRectF(52, 34, max(10, self.width() - 52 - 64), max(10, self.height() - 34 - 28))

    def _range(self) -> tuple[float, float]:
        vals = [v for s in (self.points, self.average, self.target) for _, v in s]
        if not vals:
            return 0.0, 1.0
        lo, hi = min(vals), max(vals)
        pad = max((hi - lo) * 0.12, abs(hi) * 0.02, 0.5)
        return (lo - pad if lo - pad > 0 or lo < 0 else 0.0), hi + pad

    def _x(self, d: date) -> float:
        r = self._plot()
        return r.left() + r.width() * (d - self.start).days / max(1, (self.end - self.start).days)

    def paintEvent(self, _e) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(SURFACE)
        p.drawRoundedRect(self.rect(), 6, 6)
        r = self._plot()
        if not self.points and not self.average:
            p.setPen(TEXT2)
            p.setFont(_font(14))
            p.drawText(QRectF(self.rect()).adjusted(30, 20, -30, -20),
                       Qt.AlignmentFlag.AlignCenter | Qt.TextFlag.TextWordWrap, self.empty_text)
            return
        lo, hi = self._range()

        def y(v: float) -> float:
            return r.bottom() - r.height() * (v - lo) / (hi - lo)

        p.setFont(_font(11))
        for t in nice_ticks(lo, hi):
            p.setPen(QPen(GRID, 1))
            p.drawLine(QPointF(r.left(), y(t)), QPointF(r.right(), y(t)))
            p.setPen(TEXT2)
            p.drawText(QRectF(0, y(t) - 9, r.left() - 8, 18), Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter,
                       f"{t:g}".replace(".", ","))
        self._draw_dates(p, r)

        if len(self.target) >= 2:
            p.setPen(QPen(TEXT2, 1.5, Qt.PenStyle.CustomDashLine))
            pen = p.pen()
            pen.setDashPattern([4, 3])
            p.setPen(pen)
            p.drawPath(self._path(self.target, y))
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(SERIES_DIM)
        for d, v in self.points:
            p.drawEllipse(QPointF(self._x(d), y(v)), 2.6, 2.6)
        if self.average:
            p.setBrush(Qt.BrushStyle.NoBrush)
            p.setPen(QPen(SERIES, 2, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap, Qt.PenJoinStyle.RoundJoin))
            p.drawPath(self._path(self.average, y))
            d, v = self.average[-1]
            p.setPen(QPen(SURFACE, 2))
            p.setBrush(SERIES)
            p.drawEllipse(QPointF(self._x(d), y(v)), 5, 5)
        self._end_labels(p, r, y)
        self._legend(p, r)
        if self._hover is not None and self._hover < len(self.points):
            d, v = self.points[self._hover]
            p.setPen(QPen(TEXT2, 1))
            p.drawLine(QPointF(self._x(d), r.top()), QPointF(self._x(d), r.bottom()))
            p.setPen(QPen(SURFACE, 2))
            p.setBrush(SERIES)
            p.drawEllipse(QPointF(self._x(d), y(v)), 5, 5)

    def _path(self, pts, y) -> QPainterPath:
        path = QPainterPath(QPointF(self._x(pts[0][0]), y(pts[0][1])))
        for d, v in pts[1:]:
            path.lineTo(QPointF(self._x(d), y(v)))
        return path

    def _end_labels(self, p: QPainter, r: QRectF, y) -> None:
        labels = []
        if self.average:
            d, v = self.average[-1]
            labels.append([y(v), self.fmt(v), TEXT, True, self._x(d)])
        if self.target:
            labels.append([y(self.target[-1][1]), self.fmt(self.target[-1][1]), TEXT2, False, r.right()])
        if len(labels) == 2 and abs(labels[0][0] - labels[1][0]) < 15 and r.right() - labels[0][4] < 50:
            labels = labels[:1]            # zu dicht: der eigene Wert zählt, das Soll steht in der Ablesehilfe
        for yy, text, col, bold, x in labels:
            p.setFont(_font(12, bold))
            p.setPen(col)
            p.drawText(QRectF(x + 9, yy - 9, 62, 18), Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignVCenter, text)

    def _legend(self, p: QPainter, r: QRectF) -> None:
        x = r.left()
        p.setFont(_font(12))
        items = [("dot", SERIES_DIM, "Einzelne Tage"), ("line", SERIES, "Schnitt über 14 Tage")]
        if self.target:
            items.append(("dash", TEXT2, self.target_name))
        for kind, col, text in items:
            if kind == "dot":
                p.setPen(Qt.PenStyle.NoPen)
                p.setBrush(col)
                p.drawEllipse(QPointF(x + 8, 17), 3.5, 3.5)
            else:
                pen = QPen(col, 2 if kind == "line" else 1.5)
                if kind == "dash":
                    pen.setDashPattern([4, 3])
                p.setPen(pen)
                p.drawLine(QPointF(x, 17), QPointF(x + 18, 17))
            p.setPen(TEXT2)
            w = p.fontMetrics().horizontalAdvance(text)
            p.drawText(QRectF(x + 24, 8, w + 4, 18), Qt.AlignmentFlag.AlignVCenter, text)
            x += w + 46

    def _draw_dates(self, p: QPainter, r: QRectF) -> None:
        days = (self.end - self.start).days
        p.setPen(TEXT2)
        ticks: list[tuple[date, str]] = []
        if days > 75:
            step = 1 if days < 420 else 3
            d = date(self.start.year, self.start.month, 1)
            while d <= self.end:
                if d >= self.start and (d.month - 1) % step == 0:
                    ticks.append((d, MONTHS[d.month - 1] + (f" {d.year % 100:02d}" if d.month == 1 else "")))
                d = date(d.year + d.month // 12, d.month % 12 + 1, 1)
        else:
            step = max(1, round(days / 7))
            ticks = [(self.start + timedelta(days=i), (self.start + timedelta(days=i)).strftime("%d.%m."))
                     for i in range(0, days + 1, step)]
        last = -1e9
        for d, text in ticks:
            x = self._x(d)
            if x - last < 44:
                continue
            last = x
            p.drawText(QRectF(x - 30, r.bottom() + 6, 60, 16), Qt.AlignmentFlag.AlignCenter, text)

    def mouseMoveEvent(self, e) -> None:
        if not self.points:
            return
        x = e.position().x()
        i = min(range(len(self.points)), key=lambda k: abs(self._x(self.points[k][0]) - x))
        if abs(self._x(self.points[i][0]) - x) > 40:
            self._set_hover(None)
            QToolTip.hideText()
            return
        self._set_hover(i)
        d, v = self.points[i]
        lines = [f"<b>{d.strftime('%d.%m.%Y')}</b>", f"Tag: {self.fmt(v)}"]
        avg = next((a for dd, a in self.average if dd == d), None)
        if avg is not None:
            lines.append(f"Schnitt 14 Tage: {self.fmt(avg)}")
        if len(self.target) >= 2:
            soll = self._interpolate(d)
            if soll is not None:
                lines.append(f"{self.target_name}: {self.fmt(soll)}")
        QToolTip.showText(e.globalPosition().toPoint(), "<br>".join(lines), self)

    def _interpolate(self, d: date) -> float | None:
        for (a, va), (b, vb) in zip(self.target, self.target[1:]):
            if a <= d <= b:
                return va + (vb - va) * (d - a).days / max(1, (b - a).days)
        return None

    def _set_hover(self, i: int | None) -> None:
        if i != self._hover:
            self._hover = i
            self.update()

    def leaveEvent(self, _e) -> None:
        self._set_hover(None)


class Sparkline(QWidget):
    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self.values: list[float] = []
        self.setFixedHeight(26)
        self.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)

    def set_values(self, values: list[float]) -> None:
        self.values = values[-24:]
        self.update()

    def paintEvent(self, _e) -> None:
        if len(self.values) < 2:
            return
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        lo, hi = min(self.values), max(self.values)
        w, h = self.width() - 10, self.height() - 10
        pts = [QPointF(5 + w * i / (len(self.values) - 1), 5 + h - h * (v - lo) / ((hi - lo) or 1))
               for i, v in enumerate(self.values)]
        path = QPainterPath(pts[0])
        for q in pts[1:]:
            path.lineTo(q)
        p.setPen(QPen(SERIES_DIM, 2, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap, Qt.PenJoinStyle.RoundJoin))
        p.drawPath(path)
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(SERIES)
        p.drawEllipse(pts[-1], 3.5, 3.5)


class CalendarHeat(QWidget):
    """Trainingskalender: eine Spalte je Woche, eine Zeile je Wochentag, heller = mehr Darts."""

    dayClicked = Signal(object)
    LIMITS = (1, 90, 180, 300)          # Darts: ab hier jeweils die nächste Stufe

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self.data: dict[date, tuple[int, str]] = {}      # Tag -> (Darts, Tooltip)
        self.today = date.today()
        self.setMouseTracking(True)
        self.setMinimumHeight(158)
        self.setMaximumHeight(190)

    def set_data(self, data: dict[date, tuple[int, str]], today: date) -> None:
        self.data, self.today = data, today
        self.update()

    def _layout(self) -> tuple[float, int, date]:
        cell = min(20.0, (self.height() - 20 - 22) / 7)
        weeks = max(4, int((self.width() - 28) / cell))
        first = self.today - timedelta(days=self.today.weekday() + 7 * (weeks - 1))
        return cell, weeks, first

    def paintEvent(self, _e) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        cell, weeks, first = self._layout()
        p.setFont(_font(11))
        p.setPen(TEXT2)
        for row, name in ((0, "Mo"), (2, "Mi"), (4, "Fr"), (6, "So")):
            p.drawText(QRectF(0, 18 + row * cell, 24, cell), Qt.AlignmentFlag.AlignVCenter, name)
        last_label = -100.0
        for w in range(weeks):
            x = 28 + w * cell
            monday = first + timedelta(days=7 * w)
            if (w == 0 or monday.day <= 7) and x - last_label > 34:
                p.setPen(TEXT2)
                p.drawText(QRectF(x, 0, 44, 16), Qt.AlignmentFlag.AlignVCenter, MONTHS[monday.month - 1])
                last_label = x
            for row in range(7):
                d = monday + timedelta(days=row)
                if d > self.today:
                    continue
                n = self.data.get(d, (0, ""))[0]
                p.setPen(QPen(TEXT, 1.4) if d == self.today else Qt.PenStyle.NoPen)
                p.setBrush(QColor(HEAT[sum(1 for lim in self.LIMITS if n >= lim)]))
                p.drawRoundedRect(QRectF(x + 1, 19 + row * cell, cell - 2, cell - 2), 3, 3)
        y = 18 + 7 * cell + 6
        p.setPen(TEXT2)
        p.drawText(QRectF(28, y, 60, 14), Qt.AlignmentFlag.AlignVCenter, "0 Darts")
        for i, c in enumerate(HEAT):
            p.setPen(Qt.PenStyle.NoPen)
            p.setBrush(QColor(c))
            p.drawRoundedRect(QRectF(80 + i * 15, y + 1, 12, 12), 3, 3)
        p.setPen(TEXT2)
        p.drawText(QRectF(80 + len(HEAT) * 15 + 6, y, 80, 14), Qt.AlignmentFlag.AlignVCenter, "300+")

    def _day_at(self, pos) -> date | None:
        cell, weeks, first = self._layout()
        col, row = int((pos.x() - 28) // cell), int((pos.y() - 18) // cell)
        if not (0 <= col < weeks and 0 <= row < 7):
            return None
        d = first + timedelta(days=7 * col + row)
        return d if d <= self.today else None

    def mouseMoveEvent(self, e) -> None:
        d = self._day_at(e.position())
        if d is None:
            QToolTip.hideText()
            return
        text = self.data.get(d, (0, "Kein Training"))[1]
        QToolTip.showText(e.globalPosition().toPoint(), f"<b>{d.strftime('%d.%m.%Y')}</b><br>{text}", self)

    def mousePressEvent(self, e) -> None:
        d = self._day_at(e.position())
        if d is not None:
            self.dayClicked.emit(d)


class LevelLadder(QWidget):
    """Alle Level von links nach rechts: erreichte gefüllt, das nächste mit deinem Fortschritt, Ränge beschriftet."""

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self.levels: list[tuple[int, str]] = []
        self.reached, self.fraction = -1, 0.0
        self.dates: dict[int, str] = {}
        self.setFixedHeight(66)
        self.setMouseTracking(True)

    def set_data(self, levels, reached: int | None, fraction: float, dates: dict[int, str]) -> None:
        self.levels, self.reached = levels, -1 if reached is None else reached
        self.fraction, self.dates = fraction, dates
        self.update()

    def _cell(self, i: int) -> QRectF:
        w = (self.width() - 2) / max(1, len(self.levels))
        return QRectF(1 + i * w + 1, 22, w - 2, 22)

    def paintEvent(self, _e) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        last = ""
        for i, (limit, name) in enumerate(self.levels):
            r = self._cell(i)
            p.setPen(Qt.PenStyle.NoPen)
            p.setBrush(SERIES if i <= self.reached else QColor("#2b323b"))
            p.drawRoundedRect(r, 3, 3)
            if i == self.reached + 1 and self.reached >= 0:
                if self.fraction > 0.02:
                    p.setBrush(QColor("#1b64be"))
                    p.drawRoundedRect(QRectF(r.left(), r.top(), max(4.0, r.width() * self.fraction), r.height()), 3, 3)
                p.setBrush(Qt.BrushStyle.NoBrush)
                p.setPen(QPen(TEXT, 1.4))
                p.drawRoundedRect(r, 3, 3)
            rank = name.split(" ")[0]
            p.setFont(_font(11, i == self.reached))
            p.setPen(TEXT if i <= self.reached else TEXT2)
            if limit:
                p.drawText(QRectF(r.left() - 6, 47, r.width() + 12, 15), Qt.AlignmentFlag.AlignCenter, str(limit))
            if rank != last:
                here = self.reached >= 0 and rank == self.levels[self.reached][1].split(" ")[0]
                text = "Q School" if i == len(self.levels) - 1 else rank
                p.setFont(_font(11, here))
                p.setPen(TEXT if here else TEXT2)
                box = QRectF(r.left(), 2, r.width() * 3 + 4, 17)
                if i == len(self.levels) - 1:
                    box = QRectF(r.right() - 90, 2, 90, 17)
                    p.drawText(box, Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter, text)
                elif i:
                    p.drawText(box, Qt.AlignmentFlag.AlignVCenter, text)
                last = rank

    def mouseMoveEvent(self, e) -> None:
        for i, (limit, name) in enumerate(self.levels):
            if self._cell(i).adjusted(-1, -20, 1, 20).contains(e.position()):
                state = f"erreicht am {self.dates[i]}" if i in self.dates else "erreicht" if i <= self.reached else "noch offen"
                QToolTip.showText(e.globalPosition().toPoint(), f"<b>{name}</b><br>" + (f"ab Ø {limit}, " if limit else "")
                                  + state, self)
                return


class Meter(QWidget):
    """Schmaler Fortschrittsbalken (0..1)."""

    def __init__(self, parent=None) -> None:
        super().__init__(parent)
        self.value = 0.0
        self.setFixedHeight(8)

    def set_value(self, v: float) -> None:
        self.value = min(1.0, max(0.0, v))
        self.update()

    def paintEvent(self, _e) -> None:
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QColor("#1d3c62"))
        p.drawRoundedRect(QRectF(self.rect()), 4, 4)
        if self.value > 0:
            p.setBrush(SERIES)
            p.drawRoundedRect(QRectF(0, 0, max(8.0, self.width() * self.value), self.height()), 4, 4)
