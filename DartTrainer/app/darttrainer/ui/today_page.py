"""Startseite „Heute“: Countdown zur Q School, Trainingsplan zum Abhaken, Kalender, Schwerpunkt und Tagesnotiz."""
from __future__ import annotations

from datetime import date

from PySide6.QtCore import Qt, QTimer, Signal
from PySide6.QtWidgets import (QFrame, QGridLayout, QHBoxLayout, QLabel, QPlainTextEdit, QPushButton, QVBoxLayout,
                               QWidget)

from ..analysis import coach
from ..core import progress, qschool
from ..core.progress import METRICS
from ..core.throws import ThrowStore
from .charts import CalendarHeat, Meter
from .coach_widgets import TipList
from .tiles import ScrollPage, Tile, heading, hint

WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]


class BlockRow(QFrame):
    """Ein Trainingsblock: Status, Fortschritt und Start-Knopf."""

    def __init__(self, block: qschool.Block, done: int, on_start) -> None:
        super().__init__()
        self.setObjectName("block")
        finished = done >= block.goal
        self.setStyleSheet("QFrame#block { background:#232931; border:1px solid #333b45; border-radius:8px; } "
                           "QFrame#block QLabel { background:transparent; }")
        lay = QHBoxLayout(self)
        lay.setContentsMargins(12, 9, 12, 9)
        lay.setSpacing(12)
        mark = QLabel("✓" if finished else "○")
        mark.setStyleSheet(f"font-size:22px; font-weight:bold; color:{'#0aac23' if finished else '#6b7682'};")
        mark.setFixedWidth(22)
        text = QVBoxLayout()
        text.setSpacing(3)
        title = QLabel(f"<b>{block.title}</b> <span style='color:#a3adb8'>· ca. {block.minutes} min</span>")
        why = QLabel(block.why)
        why.setWordWrap(True)
        why.setStyleSheet("color:#a3adb8;")
        meter = Meter()
        meter.set_value(done / max(1, block.goal))
        text.addWidget(title)
        text.addWidget(why)
        text.addWidget(meter)
        right = QVBoxLayout()
        right.setSpacing(4)
        count = QLabel(f"{min(done, block.goal)} / {block.goal} {block.unit}")
        count.setAlignment(Qt.AlignmentFlag.AlignRight)
        self.button = QPushButton("Nochmal" if finished else "Weiter" if done else "Starten")
        if not finished:
            self.button.setObjectName("primary")
        self.button.setFixedWidth(104)
        self.button.clicked.connect(lambda: on_start(block))
        right.addWidget(count)
        right.addWidget(self.button)
        lay.addWidget(mark)
        lay.addLayout(text, 1)
        lay.addLayout(right)


class TodayPage(ScrollPage):
    startBlock = Signal(object)
    openPage = Signal(str)                 # "calibration" | "qschool" | "progress"

    def __init__(self, hub, cameras) -> None:
        super().__init__()
        self.hub, self.cameras = hub, cameras
        self.store = ThrowStore(hub.db)
        self._note_day = hub.today

        self.camera_hint = QFrame()
        self.camera_hint.setObjectName("camHint")
        self.camera_hint.setStyleSheet("QFrame#camHint { background:#3a2f1f; border-left:4px solid #fbb315; "
                                       "border-radius:5px; } QFrame#camHint QLabel { background:transparent; }")
        ch = QHBoxLayout(self.camera_hint)
        self.camera_text = QLabel()
        self.camera_text.setWordWrap(True)
        cal = QPushButton("Kameras kalibrieren")
        cal.clicked.connect(lambda: self.openPage.emit("calibration"))
        ch.addWidget(self.camera_text, 1)
        ch.addWidget(cal)

        self.hero = QLabel()
        self.hero.setTextFormat(Qt.TextFormat.RichText)
        self.hero_sub = hint()
        qs = QPushButton("Zielwerte und Jahresplan →")
        qs.clicked.connect(lambda: self.openPage.emit("qschool"))
        top = QHBoxLayout()
        ht = QVBoxLayout()
        ht.setSpacing(0)
        ht.addWidget(self.hero)
        ht.addWidget(self.hero_sub)
        top.addLayout(ht, 1)
        top.addWidget(qs, 0, Qt.AlignmentFlag.AlignBottom)

        self.t_today, self.t_week = Tile("Heute"), Tile("Diese Woche")
        self.t_avg, self.t_dbl = Tile("X01-Average, letzte 14 Tage"), Tile("Checkout-Quote, letzte 14 Tage")
        tiles = QGridLayout()
        tiles.setSpacing(10)
        for i, t in enumerate((self.t_today, self.t_week, self.t_avg, self.t_dbl)):
            tiles.addWidget(t, 0, i)
            tiles.setColumnStretch(i, 1)

        self.plan_title = heading("")
        self.plan_intro = hint()
        self.plan_box = QVBoxLayout()
        self.plan_box.setSpacing(8)
        self.renew = QPushButton("Plan neu berechnen")
        self.renew.setToolTip("Erstellt den heutigen Plan mit den aktuellen Einstellungen und Daten neu")
        self.renew.clicked.connect(self._renew)
        head = QHBoxLayout()
        head.addWidget(self.plan_title, 1)
        head.addWidget(self.renew)
        left = QVBoxLayout()
        left.addLayout(head)
        left.addWidget(self.plan_intro)
        left.addLayout(self.plan_box)
        left.addStretch(1)

        self.calendar = CalendarHeat()
        self.tips = TipList()
        self.tips.setMinimumHeight(230)
        self.note = QPlainTextEdit()
        self.note.setPlaceholderText("Wie lief es? Gefühl, Stand, Material, Schlaf …")
        self.note.setFixedHeight(72)
        self.note.setStyleSheet("QPlainTextEdit { background:#232931; border:1px solid #333b45; border-radius:6px; }")
        self._note_timer = QTimer(self)
        self._note_timer.setSingleShot(True)
        self._note_timer.timeout.connect(self._save_note)
        self.note.textChanged.connect(lambda: self._note_timer.start(800))
        right = QVBoxLayout()
        right.addWidget(heading("Trainingskalender"))
        right.addWidget(self.calendar)
        right.addWidget(heading("Schwerpunkt"))
        right.addWidget(self.tips, 1)
        right.addWidget(heading("Notiz zum heutigen Tag"))
        right.addWidget(self.note)
        body = QHBoxLayout()
        body.setSpacing(18)
        lw, rw = QWidget(), QWidget()
        lw.setLayout(left)
        rw.setLayout(right)
        left.setContentsMargins(0, 0, 0, 0)
        right.setContentsMargins(0, 0, 0, 0)
        body.addWidget(lw, 6)
        body.addWidget(rw, 5)

        self.backup = hint()
        self.root.addWidget(self.camera_hint)
        self.root.addLayout(top)
        self.root.addLayout(tiles)
        self.root.addLayout(body, 1)
        self.root.addWidget(self.backup)
        hub.changed.connect(self.show_data)
        hub.backupFinished.connect(lambda: self.backup.setText(hub.backup_text()))
        self._load_note()

    # --- Notiz -------------------------------------------------------------------
    def _load_note(self) -> None:
        self._note_day = self.hub.today
        self.note.blockSignals(True)
        self.note.setPlainText(progress.notes(self.hub.db).get(self._note_day.isoformat(), ""))
        self.note.blockSignals(False)

    def hideEvent(self, e) -> None:
        if self._note_timer.isActive():          # Seite gewechselt, bevor die Notiz gespeichert war
            self._save_note()
        super().hideEvent(e)

    def _save_note(self) -> None:
        self._note_timer.stop()
        progress.set_note(self.hub.db, self._note_day, self.note.toPlainText())

    # --- Anzeige -------------------------------------------------------------------
    def _renew(self) -> None:
        qschool.plan_for(self.hub.db, self.hub.cfg, self.hub.days, self.hub.today, renew=True)
        self.show_data()

    def show_data(self) -> None:
        hub, today = self.hub, self.hub.today
        cfg, days, now = hub.cfg, hub.days, hub.day()
        if self._note_day != today:
            self._save_note()
            self._load_note()
        missing = [str(c.slot + 1) for c in self.cameras.configs if not (c.assigned and c.calib().complete)]
        self.camera_hint.setVisible(bool(missing))
        who = f"Kamera {missing[0]} ist" if len(missing) == 1 else f"Kameras {', '.join(missing)} sind"
        self.camera_text.setText(f"{who} noch nicht eingerichtet. Ohne Kalibrierung kannst du "
                                 "Darts nur per Klick eintragen.")
        left = (cfg.target - today).days
        phase = qschool.phase_at(cfg, today)
        if left > 0:
            self.hero.setText(f"<span style='font-size:42px; font-weight:600'>{left}</span>"
                              f"<span style='font-size:20px'> {'Tage' if left != 1 else 'Tag'} bis zur Q School</span>")
            self.hero_sub.setText(f"{WEEKDAYS[today.weekday()]}, {today:%d.%m.%Y} · Phase {phase.name} bis "
                                  f"{phase.end:%d.%m.%Y} · Turnierstart {cfg.target:%d.%m.%Y}")
        else:
            self.hero.setText("<span style='font-size:30px; font-weight:600'>Q School</span>")
            self.hero_sub.setText("Der eingetragene Termin ist erreicht. Den nächsten trägst du auf der Seite „Q School“ ein.")

        # Kacheln
        n_days, n_weeks = progress.streaks(days, today, cfg.days_per_week)
        self.t_today.show_value(f"{now.darts} Darts", f"{now.data.get('minutes', 0):.0f} min Wurfzeit"
                                + (f" · {n_days} Tage in Folge" if n_days > 1 else ""))
        week = progress.trained_days_in_week(days, today)
        self.t_week.show_value(f"{week} von {cfg.days_per_week} Tagen",
                               f"Wochenziel {n_weeks}× in Folge erreicht" if n_weeks else
                               f"Ein Trainingstag zählt ab {progress.TRAINED_MIN} Darts")
        for tile, key in ((self.t_avg, "avg"), (self.t_dbl, "checkout")):
            m = METRICS[key]
            v, soll = progress.form(days, m, today), qschool.expected(cfg, key, today)
            sub = ("Noch keine X01-Legs" if v is None else
                   f"Ziel {m.fmt(qschool.goal(cfg, key))}" if soll is None else
                   f"Soll heute {m.fmt(soll)} · Ziel {m.fmt(qschool.goal(cfg, key))}")
            tile.show_value(m.fmt(v), sub)

        # Plan
        plan = qschool.plan_for(hub.db, cfg, days, today)
        while self.plan_box.count():
            w = self.plan_box.takeAt(0).widget()
            if w is not None:
                w.setParent(None)
                w.deleteLater()
        done = [b.done(now.data) for b in plan.blocks]
        open_ = sum(1 for b, d in zip(plan.blocks, done) if d < b.goal)
        state = "" if plan.rest else " – geschafft ✓" if not open_ else f" – noch {open_} von {len(plan.blocks)}"
        self.plan_title.setText(f"Plan für heute: {plan.title}{state}")
        self.plan_intro.setText(plan.intro)
        for b, d in zip(plan.blocks, done):
            self.plan_box.addWidget(BlockRow(b, d, self.startBlock.emit))

        # Kalender
        cal = {}
        for d in days:
            avg = METRICS["avg"].value(d.data)
            cal[d.day] = (d.darts, f"{d.darts} Darts, {d.data.get('minutes', 0):.0f} min"
                          + (f"<br>X01-Average {METRICS['avg'].fmt(avg)}" if avg is not None else ""))
        self.calendar.set_data(cal, today)
        self._show_tips(days, today)
        self.backup.setText(hub.backup_text())

    def _show_tips(self, days, today: date) -> None:
        cfg = self.hub.cfg
        tips = coach.lever_tips(progress.form(days, METRICS["first9"], today),
                                progress.form(days, METRICS["checkout"], today), cfg.goal_avg)
        report = coach.analyze(self.store.query(days=30, with_position=False))
        fixes = [t for t in report.tips if t.priority in (5, 15, 20, 25, 30, 35, 40)]
        self.tips.set_tips(tips + fixes[:3], "Nach den ersten Trainingseinheiten steht hier, woran du am meisten "
                                             "gewinnst.")

    def tick(self) -> None:
        if date.today() != self.hub.today:         # Programm lief über Mitternacht
            self.hub.refresh()

    def activate(self) -> None:
        self.hub.reload()
        self.show_data()
