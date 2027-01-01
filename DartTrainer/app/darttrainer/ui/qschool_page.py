"""Q School: Termin und Ziele, Jahresphasen, Soll-Ist-Vergleich und Turnier-Simulation."""
from __future__ import annotations

from dataclasses import replace
from datetime import date

from PySide6.QtCore import QDate, Qt, Signal
from PySide6.QtWidgets import (QComboBox, QDateEdit, QDoubleSpinBox, QGroupBox, QHBoxLayout, QHeaderView, QLabel,
                               QPushButton, QSpinBox, QTableWidget, QTableWidgetItem, QVBoxLayout)

from ..core import progress, qschool
from ..core.progress import METRICS
from .charts import PhaseBar
from .tiles import ScrollPage, heading, hint


class QSchoolPage(ScrollPage):
    playMatch = Signal(float, int, str)        # Gegner-Average, Legs zum Sieg, Name

    def __init__(self, hub) -> None:
        super().__init__()
        self.hub = hub
        self.tournament = qschool.active_tournament(hub.db)
        self._last_played: qschool.Tournament | None = None     # Turnier des zuletzt beendeten Matches

        # --- Einstellungen
        self.date_edit = QDateEdit()
        self.date_edit.setCalendarPopup(True)
        self.date_edit.setDisplayFormat("dd.MM.yyyy")
        self.goal_box = QDoubleSpinBox()
        self.goal_box.setRange(50, 105)
        self.goal_box.setDecimals(0)
        self.goal_box.setPrefix("Ø ")
        self.days_box = QSpinBox()
        self.days_box.setRange(2, 7)
        self.days_box.setSuffix(" Tage pro Woche")
        self.min_box = QComboBox()
        for n in (30, 45, 60, 90, 120, 150, 180, 240):
            self.min_box.addItem(f"{n} Minuten pro Tag", n)
        self._load_settings()
        self.date_edit.dateChanged.connect(self._settings_changed)
        self.goal_box.valueChanged.connect(self._settings_changed)
        self.days_box.valueChanged.connect(self._settings_changed)
        self.min_box.currentIndexChanged.connect(self._settings_changed)
        row = QHBoxLayout()
        for text, w in (("Turnierstart:", self.date_edit), ("Ziel-Average:", self.goal_box), ("Training:", self.days_box),
                        ("", self.min_box)):
            if text:
                row.addWidget(QLabel(text))
            row.addWidget(w)
            row.addSpacing(10)
        row.addStretch(1)
        self.settings_hint = hint()

        # --- Phasen
        self.phase_bar = PhaseBar()
        self.phase_text = QLabel()
        self.phase_text.setWordWrap(True)

        # --- Soll/Ist
        self.table = QTableWidget(0, 6)
        self.table.setHorizontalHeaderLabels(["Kennzahl", "Startwert", "Form (14 Tage)", "Soll heute", "Ziel", "Stand"])
        self.table.verticalHeader().setVisible(False)
        self.table.setEditTriggers(QTableWidget.EditTrigger.NoEditTriggers)
        self.table.horizontalHeader().setSectionResizeMode(QHeaderView.ResizeMode.Stretch)
        self.table.setMinimumHeight(282)
        refs = " · ".join(f"Ø {a:.1f}".replace(".", ",") + f": {t}" for a, t in qschool.REFERENCES)
        self.refs = hint(f"Zur Einordnung – {refs}. Die übrigen Zielwerte stammen aus einer Simulation: So wirft ein "
                         "gleichmäßig streuender Spieler mit deinem Ziel-Average.")

        # --- Simulation
        self.sim_box = QGroupBox("Q-School-Simulation")
        sim = QVBoxLayout(self.sim_box)
        self.sim_text = QLabel()
        self.sim_text.setWordWrap(True)
        self.sim_rounds = QLabel()
        self.sim_rounds.setTextFormat(Qt.TextFormat.RichText)
        self.first_btn = QPushButton("First Stage starten (Best of 9)")
        self.final_btn = QPushButton("Final Stage starten (Best of 11)")
        self.first_btn.clicked.connect(lambda: self.start("first"))
        self.final_btn.clicked.connect(lambda: self.start("final"))
        self.match_btn = QPushButton("Nächstes Match spielen")
        self.match_btn.setObjectName("primary")
        self.match_btn.clicked.connect(self.play)
        self.drop_btn = QPushButton("Turnier aufgeben")
        self.drop_btn.clicked.connect(self.drop)
        btns = QHBoxLayout()
        for b in (self.match_btn, self.first_btn, self.final_btn, self.drop_btn):
            btns.addWidget(b)
        btns.addStretch(1)
        self.history = hint()
        sim.addWidget(self.sim_text)
        sim.addWidget(self.sim_rounds)
        sim.addLayout(btns)
        sim.addWidget(self.history)

        self.root.addLayout(row)
        self.root.addWidget(self.settings_hint)
        self.root.addWidget(heading("Jahresplan"))
        self.root.addWidget(self.phase_bar)
        self.root.addWidget(self.phase_text)
        self.root.addWidget(heading("Wo du stehst"))
        self.root.addWidget(self.table)
        self.root.addWidget(self.refs)
        self.root.addWidget(self.sim_box)
        self.root.addStretch(1)
        hub.changed.connect(self.show_data)

    # --- Einstellungen ---------------------------------------------------------------
    def _load_settings(self) -> None:
        cfg = self.hub.cfg
        t = cfg.target
        for w in (self.date_edit, self.goal_box, self.days_box, self.min_box):
            w.blockSignals(True)
        self.date_edit.setDate(QDate(t.year, t.month, t.day))
        self.goal_box.setValue(cfg.goal_avg)
        self.days_box.setValue(cfg.days_per_week)
        self.min_box.setCurrentIndex(max(0, self.min_box.findData(cfg.minutes)))
        for w in (self.date_edit, self.goal_box, self.days_box, self.min_box):
            w.blockSignals(False)

    def _settings_changed(self, *_a) -> None:
        q = self.date_edit.date()
        target = date(q.year(), q.month(), q.day())
        cfg = replace(self.hub.cfg, target_date=target.isoformat(), goal_avg=self.goal_box.value(),
                      days_per_week=self.days_box.value(), minutes=self.min_box.currentData())
        if target <= cfg.start:                         # neuer Anlauf nach der Q School
            cfg.start_date = self.hub.today.isoformat()
        self.hub.set_config(cfg)
        # noch nichts trainiert? dann gilt der neue Umfang schon heute
        if not self.hub.day().darts:
            qschool.plan_for(self.hub.db, cfg, self.hub.days, self.hub.today, renew=True)

    # --- Simulation --------------------------------------------------------------------
    def start(self, stage: str) -> None:
        self.tournament = qschool.Tournament.new(stage)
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
                qschool.drop_tournament(self.hub.db, self.tournament)    # inzwischen neu begonnen, noch ohne Match
            self.tournament, self._last_played = t, None
            t.results.pop()
            t.save(self.hub.db)
            self.hub.db.execute("UPDATE tournaments SET ended_at=NULL WHERE id=?", (t.id,))
            self.show_data()

    def drop(self) -> None:
        if self.tournament is not None:
            qschool.drop_tournament(self.hub.db, self.tournament)
            self.tournament = None
            self.show_data()

    # --- Anzeige ------------------------------------------------------------------------
    def show_data(self) -> None:
        cfg, days, today = self.hub.cfg, self.hub.days, self.hub.today
        self.settings_hint.setText(
            f"{(cfg.target - today).days} Tage bis zum Turnierstart. Der Termin ist vorbelegt nach dem Muster der letzten "
            "Jahre (erster Montag ab dem 3. Januar); trag ihn ein, sobald die PDC ihn bestätigt. "
            "Anmeldeschluss war für 2027 der 28. Dezember.")
        ps = qschool.phases(cfg)
        self.phase_bar.set_data(ps, cfg.target, today)
        now = qschool.phase_at(cfg, today)
        self.phase_text.setText(f"<b>{now.name}</b> (bis {now.end:%d.%m.%Y}): {now.focus}")

        keys = qschool.GOAL_METRICS
        self.table.setRowCount(len(keys))
        for r, key in enumerate(keys):
            m = METRICS[key]
            form, soll = progress.form(days, m, today), qschool.expected(cfg, key, today)
            goal = qschool.goal(cfg, key)
            base = None if cfg.baseline_avg is None else qschool.benchmark(cfg.baseline_avg)[key]
            if form is None:
                state = "– noch keine Werte"
            elif form >= goal:
                state = "★ Ziel erreicht"
            elif soll is None:
                state = "– Startwert fehlt noch"
            elif form >= soll * 0.95:
                state = "✓ im Plan"
            else:
                state = f"▼ {m.fmt_diff(soll - form)} unter Soll"
            for c, text in enumerate((m.name, m.fmt(base), m.fmt(form), m.fmt(soll), m.fmt(goal), state)):
                item = QTableWidgetItem(text)
                if 0 < c < 5:
                    item.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
                self.table.setItem(r, c, item)
        self._show_sim()

    def _show_sim(self) -> None:
        t = self.tournament
        running = t is not None and not t.over
        self.match_btn.setVisible(running)
        self.drop_btn.setVisible(running)
        self.first_btn.setVisible(not running)
        self.final_btn.setVisible(not running)
        if t is None:
            self.sim_text.setText(
                "Ein kompletter Turniertag im K.-o.-Modus, 501 Double Out. <b>First Stage:</b> 5 Siege bringen dich unter "
                "die letzten 16. <b>Final Stage:</b> 128 Spieler, 6 Siege bis ins Finale bedeuten die Tour Card. Die "
                "Gegner werden von Runde zu Runde stärker; ihre Averages sind Annahmen auf Basis berichteter Werte.")
            self.sim_rounds.setText("")
        else:
            info = t.info
            self.match_btn.setText(f"{info.rounds[t.round]} spielen" if running else "")
            if t.passed:
                self.sim_text.setText(f"<b style='font-size:16px'>★ {info.success}</b>")
            elif t.lost:
                self.sim_text.setText(f"<b>{info.name}: ausgeschieden in „{info.rounds[t.round - 1]}“</b> nach {t.wins} "
                                      f"Sieg{'en' if t.wins != 1 else ''}. Neuer Tag, neue Chance.")
            else:
                self.sim_text.setText(f"<b>{info.name} läuft</b> – Best of {2 * info.legs_to_win - 1}. Verlieren heißt "
                                      "raus. Du kannst das Programm zwischen den Matches beenden.")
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
        past = [x for x in qschool.tournaments(self.hub.db) if x.results and (t is None or x.id != t.id)]
        if past:
            lines = []
            for x in past[:6]:
                avg = sum(r["average"] for r in x.results) / len(x.results)
                end = x.info.success.split(" – ")[0] if x.passed else f"{x.wins} Sieg{'e' if x.wins != 1 else ''}"
                lines.append(f"{x.started_at[8:10]}.{x.started_at[5:7]}.{x.started_at[:4]} {x.info.name}: {end}, "
                             f"Ø {avg:.1f}".replace(f"{avg:.1f}", f"{avg:.1f}".replace(".", ",")))
            self.history.setText("Bisherige Turniertage:<br>" + "<br>".join(lines))
        else:
            self.history.setText("")

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self.hub.reload()
        self.show_data()
