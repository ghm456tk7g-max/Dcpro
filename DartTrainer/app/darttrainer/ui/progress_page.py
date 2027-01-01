"""Fortschritt: Kennzahlen mit Verlauf und nächstem Ziel, Bestleistungen und Tagestabelle."""
from __future__ import annotations

from datetime import date, timedelta

from PySide6.QtCore import QUrl, Qt
from PySide6.QtGui import QDesktopServices
from PySide6.QtWidgets import (QComboBox, QGridLayout, QHBoxLayout, QHeaderView, QLabel, QPushButton, QTableWidget,
                               QTableWidgetItem, QTabWidget)

from ..core import levels, paths, progress
from ..core.progress import METRICS
from .charts import LineChart
from .tiles import ScrollPage, Tile, heading, hint

RANGES = [("Letzte 30 Tage", 30), ("Letzte 90 Tage", 90), ("Letzte 12 Monate", 365), ("Gesamter Zeitraum", None)]
WINDOW = 14
COLUMNS = 6
ALWAYS = ("avg", "first9", "n20", "dbl", "checkout", "darts")      # übrige Kacheln erst, wenn es Werte gibt


class ProgressPage(ScrollPage):
    def __init__(self, hub) -> None:
        super().__init__()
        self.hub = hub
        self.current_key = "avg"

        self.range = QComboBox()
        for text, n in RANGES:
            self.range.addItem(text, n)
        self.range.setCurrentIndex(1)
        self.range.currentIndexChanged.connect(self.show_data)
        folder = QPushButton("Tabelle und Sicherungen öffnen")
        folder.setToolTip("Öffnet Dokumente\\DartTrainer mit „Fortschritt.csv“ (Excel) und den täglichen Sicherungen")
        folder.clicked.connect(self._open_folder)
        top = QHBoxLayout()
        top.addWidget(QLabel("Zeitraum:"))
        top.addWidget(self.range)
        self.message = hint()
        top.addWidget(self.message, 1)
        top.addWidget(folder)

        grid = QGridLayout()
        grid.setSpacing(8)
        self.tiles: dict[str, Tile] = {}
        for m in METRICS.values():
            t = Tile(m.name, m.key, spark=True)
            t.setToolTip(m.info)
            t.clicked.connect(self.select)
            t.setParent(self.widget())         # sonst blitzt die Kachel beim Einblenden als eigenes Fenster auf
            self.tiles[m.key] = t
        self.grid, self._shown = grid, []
        for c in range(COLUMNS):
            grid.setColumnStretch(c, 1)

        self.title = heading("")
        self.info = hint()
        self.chart = LineChart()
        self.chart.setMinimumHeight(300)

        self.bests = QTableWidget(0, 3)
        self.bests.setHorizontalHeaderLabels(["Bestleistung", "Wert", "Datum"])
        self.table = QTableWidget(0, 0)
        for t in (self.bests, self.table):
            t.verticalHeader().setVisible(False)
            t.setEditTriggers(QTableWidget.EditTrigger.NoEditTriggers)
            t.horizontalHeader().setSectionResizeMode(QHeaderView.ResizeMode.Stretch)
        self.tabs = QTabWidget()
        self.tabs.addTab(self.table, "Tagestabelle")
        self.tabs.addTab(self.bests, "Bestleistungen")
        self.tabs.setMinimumHeight(290)

        self.root.addLayout(top)
        self.root.addLayout(grid)
        self.root.addWidget(self.title)
        self.root.addWidget(self.info)
        self.root.addWidget(self.chart, 1)
        self.root.addWidget(self.tabs)
        hub.changed.connect(self.show_data)

    def _open_folder(self) -> None:
        self.hub.save_async()
        QDesktopServices.openUrl(QUrl.fromLocalFile(paths.user_dir()))

    def select(self, key: str) -> None:
        self.current_key = key
        self.show_data()

    def _start(self) -> date:
        n = self.range.currentData()
        if n:
            return self.hub.today - timedelta(days=n - 1)
        return min((d.day for d in self.hub.days), default=self.hub.today - timedelta(days=29))

    def show_data(self) -> None:
        days, today = self.hub.days, self.hub.today
        start = self._start()
        span = (today - start).days + 1
        keys = [k for k, m in METRICS.items() if k in ALWAYS or any(m.parts(d.data)[1] for d in days)]
        if keys != self._shown:
            for t in self.tiles.values():
                self.grid.removeWidget(t)
                t.setVisible(t.key in keys)
            for i, k in enumerate(keys):
                self.grid.addWidget(self.tiles[k], i // COLUMNS, i % COLUMNS)
            self._shown = keys
        for key, tile in self.tiles.items():
            m = METRICS[key]
            now = progress.aggregate(days, m, start, today)
            before = progress.aggregate(days, m, start - timedelta(days=span), start - timedelta(days=1))
            series = [v for d, v in progress.rolling(days, m, WINDOW) if d >= start]
            tile.show_value(m.fmt(now), self._delta(m, now, before, bool(self.range.currentData())))
            tile.spark.set_values(series)
            tile.set_selected(key == self.current_key)

        m = METRICS[self.current_key]
        self.title.setText(m.name)
        points = [(d.day, v) for d in days if d.day >= start and (v := m.value(d.data)) is not None]
        avg = [(d, v) for d, v in progress.rolling(days, m, WINDOW) if d >= start]
        goal = self._goal(m.key)
        target = [(start, goal), (max(today, start + timedelta(days=1)), goal)] if goal is not None and points else []
        self.chart.set_data(points, avg, target, start, today, m.fmt,
                            f"Noch keine Werte für „{m.name}“ in diesem Zeitraum.")
        self.info.setText(m.info + "." + self._outlook(m, days, today))
        self._fill_tables([d for d in days if d.day >= start], days)

    @staticmethod
    def _delta(m: progress.Metric, now, before, has_previous: bool) -> str:
        if now is None:
            return "keine Daten"
        if before is None or not has_previous:
            return "erste Werte"
        diff = now - before
        if abs(diff) < 0.5 * 10 ** -m.decimals:
            return "= wie davor"
        arrow = "▲ +" if diff > 0 else "▼ −"
        color = "#a3adb8" if m.key in ("darts", "minutes") else "#4cc76a" if (diff > 0) != m.lower else "#f18a59"
        return f"<span style='color:{color}'>{arrow}{m.fmt(abs(diff))}</span> zu davor"

    def _goal(self, key: str) -> float | None:
        """Nächstes Ziel: der typische Wert fürs nächste Level, sobald er über deiner Form liegt."""
        nxt = self.hub.snap.standing.next
        bench = levels.benchmark(nxt[0]) if nxt else {}
        if key not in bench or self.hub.snap.standing.now is None:
            return None
        return bench[key] or None

    def _outlook(self, m: progress.Metric, days, today: date) -> str:
        """Was fehlt bis zum nächsten Level, und wohin zeigt der Trend der letzten 8 Wochen?"""
        goal, nxt = self._goal(m.key), self.hub.snap.standing.next
        trend, form = progress.trend_per_week(days, m, today), progress.form(days, m, today)
        if goal is None or form is None:
            return ""
        sign = -1 if m.lower else 1
        text = f" Form der letzten 14 Tage: {m.fmt(form)}."
        gap = sign * (goal - form)
        if gap <= 0:
            return text + f" Damit bist du hier schon auf dem Niveau von {nxt[1]}."
        text += f" Typisch für {nxt[1]}: {m.fmt(goal)}."
        if trend is None or sign * trend <= 0.004 * abs(goal):
            return text
        weeks = gap / (sign * trend)
        if weeks > 26:
            return text + f" Es geht aufwärts: {'−' if m.lower else '+'}{m.fmt_diff(abs(trend) * 4.3)} pro Monat."
        return text + f" Bei deinem Tempo bist du in rund {max(1, round(weeks))} Wochen dort."

    def _fill_tables(self, shown, days) -> None:
        cols = [METRICS[k] for k in ("darts", "minutes", "avg", "first9", "n20", "dbl", "checkout", "atc", "ladder", "jdc")]
        notes, stars = progress.notes(self.hub.db), self.hub.snap.stars
        heads = ["Datum", "Darts", "Zeit", "Average", "First 9", "20er-Feld", "Doppel", "Checkout", "Around", "Leiter", "JDC",
                 "Sterne", "Notiz"]
        self.table.setColumnCount(len(heads))
        self.table.setHorizontalHeaderLabels(heads)
        self.table.setRowCount(len(shown))
        right = Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter
        for r, d in enumerate(reversed(shown)):
            texts = [d.day.strftime("%d.%m.%Y")] + [m.fmt(m.value(d.data)) for m in cols]
            texts += [str(len(stars.get(d.day, [])) or "–"), notes.get(d.day.isoformat(), "")]
            for c, text in enumerate(texts):
                item = QTableWidgetItem(text)
                if 0 < c < len(texts) - 1:
                    item.setTextAlignment(right)
                if c == len(texts) - 1:
                    item.setToolTip(text)
                self.table.setItem(r, c, item)
        rows = progress.personal_bests(days)
        self.bests.setRowCount(len(rows))
        for r, b in enumerate(rows):
            for c, text in enumerate((b.name, b.value, b.day.strftime("%d.%m.%Y") if b.day else "–")):
                self.bests.setItem(r, c, QTableWidgetItem(text))

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self.hub.reload()
        self.show_data()
