"""Level & Erfolge: Level-Leiter, was zum nächsten Level fehlt, Abzeichen und Turniere auf deinem Niveau."""
from __future__ import annotations

from dataclasses import replace

from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import (QComboBox, QDoubleSpinBox, QFrame, QGridLayout, QGroupBox, QHBoxLayout, QHeaderView, QLabel,
                               QPushButton, QSizePolicy, QSpinBox, QTableWidget, QTableWidgetItem, QVBoxLayout)

from ..core import levels, progress, training
from ..core.progress import METRICS
from .charts import LevelLadder, Meter
from .tiles import ScrollPage, heading, hint

BADGE_COLUMNS = 4
NEEDED = ("n20", "first9", "dbl", "checkout", "atc", "ladder", "jdc")


class BadgeCard(QFrame):
    """Ein Abzeichen: Symbol, Stufe, Wert und Balken bis zur nächsten Stufe."""

    def __init__(self, badge: levels.Badge) -> None:
        super().__init__()
        self.setObjectName("badge")
        self.setToolTip(badge.info)
        lay = QHBoxLayout(self)
        lay.setContentsMargins(10, 8, 10, 8)
        lay.setSpacing(10)
        self.icon = QLabel(badge.icon)
        self.icon.setFixedWidth(38)
        self.icon.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.title, self.sub, self.meter = QLabel(), QLabel(), Meter()
        self.sub.setStyleSheet("color:#a3adb8; font-size:12px;")
        for w in (self.title, self.sub):           # die Karte bestimmt die Breite, nicht der Text
            w.setSizePolicy(QSizePolicy.Policy.Ignored, QSizePolicy.Policy.Preferred)
        box = QVBoxLayout()
        box.setSpacing(3)
        for w in (self.title, self.sub, self.meter):
            box.addWidget(w)
        lay.addWidget(self.icon)
        lay.addLayout(box, 1)

    def show_state(self, s: levels.BadgeState) -> None:
        on = s.tier > 0
        self.setStyleSheet("QFrame#badge { background:%s; border:1px solid %s; border-radius:8px; } "
                           "QFrame#badge QLabel { background:transparent; }"
                           % (("#232931", "#4a5663") if on else ("#1f242a", "#2b323b")))
        self.icon.setStyleSheet(f"font-size:26px; color:{'#e6e6e6' if on else '#5c636b'};")
        self.icon.setText(s.badge.icon if on else "🔒")
        tier = f" <span style='color:#a3adb8'>· Stufe {s.tier}/{len(s.badge.tiers)}</span>" if on else ""
        self.title.setText(f"<b>{s.badge.name}</b>{tier}")
        rest = s.missing_text if not (s.value and on) else s.missing_text[0].lower() + s.missing_text[1:]
        self.sub.setText((f"{s.badge.fmt(s.value)} · " if s.value and on else "") + rest)
        self.meter.set_value(s.fraction)


class LevelPage(ScrollPage):
    playMatch = Signal(float, int, str)        # Gegner-Average, Legs zum Sieg, Name

    def __init__(self, hub) -> None:
        super().__init__()
        self.hub = hub
        self.tournament = training.active_tournament(hub.db)
        self._last_played: training.Tournament | None = None     # Turnier des zuletzt beendeten Matches

        self.title = QLabel()
        self.title.setTextFormat(Qt.TextFormat.RichText)
        self.title_sub = hint()
        self.ladder = LevelLadder()

        self.need_title = heading("")
        self.table = QTableWidget(0, 4)
        self.table.verticalHeader().setVisible(False)
        self.table.setEditTriggers(QTableWidget.EditTrigger.NoEditTriggers)
        self.table.horizontalHeader().setSectionResizeMode(QHeaderView.ResizeMode.Stretch)
        self.need_hint = hint("Die Vergleichswerte stammen aus einer Simulation: So wirft ein gleichmäßig streuender Spieler "
                              "mit diesem Average. Du musst nicht alle erreichen.")

        self.badge_title = heading("")
        grid = QGridLayout()
        grid.setSpacing(8)
        self.cards: dict[str, BadgeCard] = {}
        for i, b in enumerate(levels.BADGES):
            self.cards[b.key] = BadgeCard(b)
            grid.addWidget(self.cards[b.key], i // BADGE_COLUMNS, i % BADGE_COLUMNS)
            grid.setColumnStretch(i % BADGE_COLUMNS, 1)

        # --- Turnier
        self.cup_box = QGroupBox("Turnier")
        sim = QVBoxLayout(self.cup_box)
        self.sim_text = QLabel()
        self.sim_text.setWordWrap(True)
        self.sim_rounds = QLabel()
        self.sim_rounds.setTextFormat(Qt.TextFormat.RichText)
        self.match_btn = QPushButton()
        self.match_btn.setObjectName("primary")
        self.match_btn.clicked.connect(self.play)
        self.level_btn = QPushButton("Turnier auf meinem Niveau starten")
        self.level_btn.setObjectName("primary")
        self.level_btn.clicked.connect(lambda: self.start("level"))
        self.first_btn = QPushButton("Q School, First Stage (Gegner Ø 73–84)")
        self.final_btn = QPushButton("Q School, Final Stage (Gegner Ø 81–91)")
        self.first_btn.clicked.connect(lambda: self.start("first"))
        self.final_btn.clicked.connect(lambda: self.start("final"))
        self.drop_btn = QPushButton("Turnier aufgeben")
        self.drop_btn.clicked.connect(self.drop)
        btns = QHBoxLayout()
        for b in (self.match_btn, self.level_btn, self.first_btn, self.final_btn, self.drop_btn):
            btns.addWidget(b)
        btns.addStretch(1)
        self.history = hint()
        for w in (self.sim_text, self.sim_rounds):
            sim.addWidget(w)
        sim.addLayout(btns)
        sim.addWidget(self.history)

        # --- Einstellungen
        self.avg_label = QLabel("Mein Average zurzeit:")
        self.avg_box = QDoubleSpinBox()
        self.avg_box.setRange(15, 100)
        self.avg_box.setDecimals(0)
        self.avg_box.setPrefix("Ø ")
        self.days_box = QSpinBox()
        self.days_box.setRange(1, 7)
        self.days_box.setSuffix(" Trainingstage pro Woche")
        self.min_box = QComboBox()
        for n in (20, 30, 45, 60, 90, 120, 150, 180):
            self.min_box.addItem(f"{n} Minuten pro Tag", n)
        self.avg_box.setValue(hub.cfg.start_avg)
        self.days_box.setValue(hub.cfg.days_per_week)
        if self.min_box.findData(hub.cfg.minutes) < 0:
            self.min_box.addItem(f"{hub.cfg.minutes} Minuten pro Tag", hub.cfg.minutes)
        self.min_box.setCurrentIndex(self.min_box.findData(hub.cfg.minutes))
        self.avg_box.valueChanged.connect(self._settings_changed)
        self.days_box.valueChanged.connect(self._settings_changed)
        self.min_box.currentIndexChanged.connect(self._settings_changed)
        row = QHBoxLayout()
        for w in (self.avg_label, self.avg_box, self.days_box, self.min_box):
            row.addWidget(w)
        row.addStretch(1)

        for w in (self.title, self.title_sub, self.ladder, self.need_title, self.table, self.need_hint, self.badge_title):
            self.root.addWidget(w)
        self.root.addLayout(grid)
        self.root.addWidget(self.cup_box)
        self.root.addWidget(heading("Dein Trainingsumfang"))
        self.root.addLayout(row)
        self.root.addStretch(1)
        hub.changed.connect(self.show_data)

    def _settings_changed(self, *_a) -> None:
        self.hub.set_config(replace(self.hub.cfg, start_avg=self.avg_box.value(), days_per_week=self.days_box.value(),
                                    minutes=self.min_box.currentData()))
        if not self.hub.day().darts:           # noch nichts geworfen? dann gilt der neue Umfang schon heute
            training.plan_for(self.hub.db, self.hub.cfg, self.hub.days, self.hub.today, renew=True)

    # --- Turnier ----------------------------------------------------------------------
    def start(self, stage: str) -> None:
        self.tournament = training.Tournament.new(stage, self.hub.average)
        self.tournament.save(self.hub.db)
        self.show_data()

    def play(self) -> None:
        t = self.tournament
        if t is not None and not t.over:
            self.playMatch.emit(t.opponents[t.round], t.info.legs_to_win, f"Gegner ({t.info.rounds[t.round]})")

    def match_finished(self, result: dict) -> None:
        if self.tournament is None or self.tournament.over:
            return
        self._last_played = self.tournament
        self.tournament.results.append(result)
        self.tournament.save(self.hub.db)
        self.show_data()

    def match_undone(self) -> None:
        """Letztes Match wurde nach einer Fehlerkennung wieder geöffnet."""
        t = self._last_played
        if t is not None and t.results:
            if self.tournament not in (None, t) and not self.tournament.results:
                training.drop_tournament(self.hub.db, self.tournament)    # inzwischen neu begonnen, noch ohne Match
            self.tournament, self._last_played = t, None
            t.results.pop()
            t.save(self.hub.db)
            self.hub.db.execute("UPDATE tournaments SET ended_at=NULL WHERE id=?", (t.id,))
            self.show_data()

    def drop(self) -> None:
        if self.tournament is not None:
            training.drop_tournament(self.hub.db, self.tournament)
            self.tournament = None
            self.show_data()

    # --- Anzeige ------------------------------------------------------------------------
    def show_data(self) -> None:
        snap, fmt = self.hub.snap, METRICS["avg"].fmt
        st = snap.standing
        big = "<span style='font-size:26px; font-weight:600'>{}</span><span style='font-size:16px'> {}</span>"
        if st.now is None:
            self.title.setText(big.format("Noch kein Level", f"· Ausgangspunkt Ø {self.hub.cfg.start_avg:.0f}"))
            left = max(1, levels.FORM_MIN - st.measured)
            self.title_sub.setText(f"Noch rund {left} Darts im 501 (Double Out), dann steht dein Startlevel fest.")
        else:
            self.title.setText(big.format(st.name, f"· dein Stand Ø {fmt(st.now)} · Höchststand Ø {fmt(st.best)}"))
            how = (f"Dein Stand ist der Average deiner letzten rund {levels.FORM_DARTS} Darts im 501."
                   if st.measured >= levels.FORM_DARTS else
                   f"Bis {levels.FORM_DARTS} Darts im 501 zusammen sind ({st.measured} bisher), zählt deine Angabe "
                   f"Ø {self.hub.cfg.start_avg:.0f} noch mit.")
            self.title_sub.setText(f"{st.goal_text} {how} Ein Level ist geschafft, wenn du es {levels.CONFIRM_DAYS} "
                                   "Trainingstage hältst – danach bleibt es dir, auch wenn es mal schlechter läuft.")
        self.ladder.set_data(levels.LEVELS, st.index, st.fraction, {i: f"{d:%d.%m.%Y}" for i, d in st.reached.items()})
        self._show_needed(st)
        tiers = sum(s.tier for s in snap.badges)
        self.badge_title.setText(f"Abzeichen: {tiers} von {sum(len(b.tiers) for b in levels.BADGES)} Stufen · "
                                 f"{snap.star_count} Sterne")
        for s in snap.badges:
            self.cards[s.badge.key].show_state(s)
        measured = st.now is not None
        self.avg_label.setVisible(not measured)
        self.avg_box.setVisible(not measured)
        self._show_cup()

    def _show_needed(self, st: levels.Standing) -> None:
        days, today = self.hub.days, self.hub.today
        rows = []
        if st.now is not None and st.next:
            bench = levels.benchmark(st.next[0])
            for key in NEEDED:
                m = METRICS[key]
                form = progress.form(days, m, today)
                if form is None or not bench[key]:
                    continue
                gap = (form - bench[key]) if m.lower else (bench[key] - form)
                if gap <= 0:
                    state = "✓ passt schon"
                elif m.unit == "%":
                    state = f"noch {m.fmt_diff(max(1, gap))}"
                else:
                    state = f"noch {m.fmt(gap)}" + (" Darts weniger" if m.lower else "")
                rows.append((gap > 0, (m.name, m.fmt(form), m.fmt(bench[key]), state), m.info))
        for w in (self.need_title, self.table, self.need_hint):
            w.setVisible(bool(rows))
        if not rows:
            return
        self.need_title.setText(f"Was dich auf {st.next[1]} bringt")
        self.table.setHorizontalHeaderLabels(["Kennzahl", "Du (14 Tage)", f"Typisch für Ø {st.next[0]}", "Stand"])
        self.table.setRowCount(len(rows))
        for r, (_, texts, info) in enumerate(rows):
            for c, text in enumerate(texts):
                item = QTableWidgetItem(text)
                item.setToolTip(info)
                if 0 < c < 3:
                    item.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
                self.table.setItem(r, c, item)
        self.table.setFixedHeight(32 + 30 * len(rows))

    def _show_cup(self) -> None:
        t = self.tournament
        running = t is not None and not t.over
        self.match_btn.setVisible(running)
        self.drop_btn.setVisible(running)
        for b in (self.level_btn, self.first_btn, self.final_btn):
            b.setVisible(not running)
        if t is None:
            self.sim_text.setText("Viertelfinale, Halbfinale, Finale – je Best of 3, 501 Double Out. Die Gegner sind auf "
                                  "deinem Niveau und werden von Runde zu Runde stärker. Drei Siege bringen einen Pokal. "
                                  "Das Fernziel Q School kannst du hier auch jederzeit ausprobieren.")
            self.sim_rounds.setText("")
        else:
            info = t.info
            self.match_btn.setText(f"{info.rounds[t.round]} spielen" if running else "")
            if t.passed:
                self.sim_text.setText(f"<b style='font-size:16px'>🏆 {info.success}</b>")
            elif t.lost:
                won = f"{t.wins} {'Siege' if t.wins != 1 else 'Sieg'}"
                self.sim_text.setText(f"<b>{info.name}: Schluss in der Runde „{info.rounds[t.round - 1]}“</b> nach {won}. "
                                      "Nächster Versuch?")
            else:
                self.sim_text.setText(f"<b>{info.name}</b> – Best of {2 * info.legs_to_win - 1}. Du kannst das Programm "
                                      "zwischen den Matches beenden.")
            rows = []
            for i, name in enumerate(info.rounds):
                opp = f"{t.opponents[i]:.0f}"
                if i < len(t.results):
                    res = t.results[i]
                    mark = "✓ gewonnen" if res["won"] else "✗ verloren"
                    detail = (f"{res['legs'][0]}:{res['legs'][1]} · dein Average {res['average']:.1f}, Gegner "
                              f"{res['opp_average']:.1f}").replace(".", ",")
                elif i == t.round and running:
                    mark, detail = "▶ als Nächstes", f"Gegner mit Average um {opp}"
                else:
                    mark, detail = "", "–" if t.over else f"Gegner mit Average um {opp}"
                rows.append(f"<tr><td style='padding:3px 18px 3px 0'>{name}</td><td style='padding:3px 18px 3px 0'>"
                            f"<b>{mark}</b></td><td style='padding:3px 0; color:#a3adb8'>{detail}</td></tr>")
            self.sim_rounds.setText(f"<table>{''.join(rows)}</table>")
        past = [x for x in training.tournaments(self.hub.db) if x.results and (t is None or x.id != t.id)]
        lines = []
        for x in past[:5]:
            avg = f"{sum(r['average'] for r in x.results) / len(x.results):.1f}".replace(".", ",")
            end = "🏆 gewonnen" if x.passed else f"{x.wins} {'Siege' if x.wins != 1 else 'Sieg'}"
            lines.append(f"{x.started_at[8:10]}.{x.started_at[5:7]}.{x.started_at[:4]} {x.info.name}: {end}, Ø {avg}")
        self.history.setText("Bisherige Turniere:<br>" + "<br>".join(lines) if lines else "")

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self.hub.reload()
        self.show_data()
