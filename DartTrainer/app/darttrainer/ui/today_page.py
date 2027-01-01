"""Startseite „Heute“: Level, Trainingsplan mit Werten zum Schlagen, Kalender, Schwerpunkt und Tagesnotiz."""
from __future__ import annotations

from datetime import date

from PySide6.QtCore import Qt, QTimer, Signal
from PySide6.QtWidgets import (QFrame, QGridLayout, QHBoxLayout, QLabel, QPlainTextEdit, QPushButton, QVBoxLayout,
                               QWidget)

from ..analysis import coach
from ..core import levels, progress, training
from ..core.progress import METRICS
from ..core.throws import ThrowStore
from .charts import CalendarHeat, LevelLadder, Meter
from .coach_widgets import TipList
from .tiles import ScrollPage, Tile, heading, hint

WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]


class BlockRow(QFrame):
    """Ein Trainingsblock: Status, Fortschritt und Start-Knopf."""

    def __init__(self, block: training.Block, done: int, beat: str, on_start) -> None:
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
        if beat:
            goal = QLabel(beat)
            goal.setWordWrap(True)
            goal.setStyleSheet("color:#e6e6e6; font-weight:600;")
            text.addWidget(goal)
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
    openPage = Signal(str)                 # "calibration" | "level" | "progress"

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
        self.ladder = LevelLadder()
        qs = QPushButton("Level && Erfolge →")
        qs.clicked.connect(lambda: self.openPage.emit("level"))
        top = QHBoxLayout()
        ht = QVBoxLayout()
        ht.setSpacing(0)
        ht.addWidget(self.hero)
        ht.addWidget(self.hero_sub)
        top.addLayout(ht, 1)
        top.addWidget(qs, 0, Qt.AlignmentFlag.AlignBottom)

        self.t_today, self.t_week = Tile("Heute"), Tile("Diese Woche")
        self.t_badge, self.t_last = Tile("Nächstes Abzeichen"), Tile("Zuletzt geschafft")
        tiles = QGridLayout()
        tiles.setSpacing(10)
        for i, t in enumerate((self.t_today, self.t_week, self.t_badge, self.t_last)):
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
        self.root.addWidget(self.ladder)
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
        training.plan_for(self.hub.db, self.hub.cfg, self.hub.days, self.hub.today, renew=True)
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
        self._show_level()

        # Kacheln
        snap = hub.snap
        n_days, n_weeks = progress.streaks(days, today, cfg.days_per_week)
        n_stars = len(snap.stars.get(today, []))
        self.t_today.show_value(f"{now.darts} Darts" + (f" · {n_stars} ⭐" if n_stars else ""),
                                f"{now.data.get('minutes', 0):.0f} min Wurfzeit"
                                + (f" · {n_days} Tage in Folge" if n_days > 1 else ""))
        week = progress.trained_days_in_week(days, today)
        ws = progress.week_start(today)
        week_stars = sum(len(v) for d, v in snap.stars.items() if d >= ws)
        self.t_week.show_value(f"{week} von {cfg.days_per_week} Tagen",
                               f"{week_stars} ⭐ diese Woche" + (f" · {n_weeks} Wochen in Folge geschafft" if n_weeks > 1 else
                                                               " · Wochenziel geschafft" if week >= cfg.days_per_week else ""))
        near = levels.nearest_badge(snap.badges)
        if near is None:
            self.t_badge.show_value("🎯 Dauerwerfer", "Wirf 100 Darts für die erste Stufe")
        else:
            self.t_badge.show_value(f"{near.badge.icon} {near.badge.name}", near.missing_text)
        got = [(s.dates[-1], s) for s in snap.badges if s.dates]
        if got:
            when, s = max(got, key=lambda x: x[0])
            self.t_last.show_value(f"{s.badge.icon} {s.badge.fmt(s.badge.tiers[s.tier - 1])}",
                                   f"{s.badge.name}, Stufe {s.tier} · {when:%d.%m.%Y}")
        else:
            self.t_last.show_value("–", "Hier steht bald dein erstes Abzeichen")

        # Plan
        plan = training.plan_for(hub.db, cfg, days, today)
        while self.plan_box.count():
            w = self.plan_box.takeAt(0).widget()
            if w is not None:
                w.setParent(None)
                w.deleteLater()
        done = [b.done(now.data) for b in plan.blocks]
        open_ = sum(1 for b, d in zip(plan.blocks, done) if d < b.goal)
        state = " – alles freiwillig" if plan.rest else " – geschafft ✓" if not open_ else f" – noch {open_} von {len(plan.blocks)}"
        self.plan_title.setText(f"{plan.title}{state}")
        self.plan_intro.setText(plan.intro)
        for b, d in zip(plan.blocks, done):
            beat = ("" if b.kind == "cup" or b.kind == "x01" and hub.snap.standing.now is None else
                    training.beat_text(b, levels.challenge(b.discipline, days, today)))
            self.plan_box.addWidget(BlockRow(b, d, beat, self.startBlock.emit))

        # Kalender
        cal = {}
        for d in days:
            avg = METRICS["avg"].value(d.data)
            cal[d.day] = (d.darts, f"{d.darts} Darts, {d.data.get('minutes', 0):.0f} min"
                          + (f"<br>X01-Average {METRICS['avg'].fmt(avg)}" if avg is not None else ""))
        self.calendar.set_data(cal, today)
        self._show_tips(days, today)
        self.backup.setText(hub.backup_text())

    def _show_level(self) -> None:
        st, today = self.hub.snap.standing, self.hub.today
        big = "<span style='font-size:34px; font-weight:600'>{}</span><span style='font-size:18px'> {}</span>"
        fmt = METRICS["avg"].fmt
        if st.now is None:
            self.hero.setText(big.format("Los geht's", f"· Ausgangspunkt Ø {self.hub.cfg.start_avg:.0f}"))
        else:
            self.hero.setText(big.format(st.name, f"· dein Stand Ø {fmt(st.now)}"))
        text = st.goal_text
        if st.now is not None and st.next and not st.held:
            text += (" So gut warst du noch nie!" if st.now >= st.best - 0.05 and st.measured > levels.FORM_DARTS else
                     f" Höchststand: Ø {fmt(st.best)}.")
        self.hero_sub.setText(f"{WEEKDAYS[today.weekday()]}, {today:%d.%m.%Y} · {text}")
        self.ladder.set_data(levels.LEVELS, st.index, st.fraction, {i: f"{d:%d.%m.%Y}" for i, d in st.reached.items()})

    def _show_tips(self, days, today: date) -> None:
        tips = coach.lever_tips(progress.form(days, METRICS["first9"], today),
                                progress.form(days, METRICS["checkout"], today), self.hub.average + 6)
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
