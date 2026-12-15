"""X01 (301/501/701) gegen dich selbst oder einen Bot – mit Checkout-Vorschlägen und Match-Statistik.

Eingabe automatisch über die Kamera-Erkennung (Aufnahme endet mit dem Ziehen der Darts) oder per Klick
aufs Board. Korrektur: Dart der Aufnahme anklicken, dann die richtige Stelle im Board (oder „Miss“).
"""
from __future__ import annotations

import math

from PySide6.QtCore import Qt, QTimer
from PySide6.QtGui import QKeySequence, QShortcut
from PySide6.QtWidgets import (QCheckBox, QComboBox, QFormLayout, QFrame, QGridLayout, QGroupBox, QHBoxLayout,
                               QLabel, QPushButton, QVBoxLayout, QWidget)

from ..core import board, targets, x01
from ..core.throws import ThrowStore
from .board_widget import BoardWidget

BOT_DART_MS = 650
COMMIT_DELAY_MS = 1200


class PlayerCard(QFrame):
    def __init__(self) -> None:
        super().__init__()
        self.setObjectName("playerCard")
        lay = QVBoxLayout(self)
        lay.setContentsMargins(12, 8, 12, 8)
        self.name = QLabel()
        self.rest = QLabel()
        self.rest.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.info = QLabel()
        self.info.setObjectName("hint")
        lay.addWidget(self.name)
        lay.addWidget(self.rest)
        lay.addWidget(self.info)

    def show_state(self, name: str, rest: int, info: str, active: bool) -> None:
        self.setStyleSheet("QFrame#playerCard { background: %s; border: 2px solid %s; border-radius: 8px; }"
                           " QLabel { background: transparent; }"
                           % ("#1f3d2b" if active else "#232931", "#2ecc71" if active else "#333b45"))
        self.name.setText(f"<b style='font-size:15px'>{'▶ ' if active else ''}{name}</b>")
        self.rest.setText(f"<span style='font-size:44px; font-weight:bold'>{rest}</span>")
        self.info.setText(info)


class X01Page(QWidget):
    def __init__(self, db, engine=None) -> None:
        super().__init__()
        self.store = ThrowStore(db)
        self.engine = engine
        self.game: x01.X01Game | None = None
        self.session_id: int | None = None
        self.human = 0
        self.selected = -1
        self.status_text = ""
        self.visit_counter: dict[int, int] = {}       # Leg -> Anzahl eigener Aufnahmen
        self._bot_timer = QTimer(self)
        self._bot_timer.setSingleShot(True)
        self._bot_timer.timeout.connect(self._bot_step)
        self._commit_timer = QTimer(self)
        self._commit_timer.setSingleShot(True)
        self._commit_timer.timeout.connect(self.commit)

        self.board = BoardWidget()
        self.board.clicked.connect(self._on_board)

        # --- Einstellungen ---
        setup = QGroupBox("X01")
        form = QFormLayout()
        self.start_box = QComboBox()
        for s in x01.START_SCORES:
            self.start_box.addItem(str(s), s)
        self.start_box.setCurrentIndex(1)
        self.out_box = QComboBox()
        for k, v in x01.OUT_MODES.items():
            self.out_box.addItem(v, k)
        self.din_cb = QCheckBox("Double In")
        self.legs_box = QComboBox()
        for n in (1, 2, 3, 4, 5, 6, 7):
            self.legs_box.addItem(f"First to {n}" if n > 1 else "1 Leg", n)
        self.opp_box = QComboBox()
        self.opp_box.addItem("Solo (ohne Gegner)", 0)
        for lvl in x01.BOT_LEVELS:
            self.opp_box.addItem(f"Bot – Average ≈ {lvl}", lvl)
        self.opp_box.setCurrentIndex(4)
        self.first_box = QComboBox()
        self.first_box.addItem("Ich beginne", 0)
        self.first_box.addItem("Bot beginnt", 1)
        self.auto_cb = QCheckBox("Automatische Erkennung (Kameras)")
        self.auto_cb.setChecked(True)
        self.start_btn = QPushButton("Spiel starten")
        self.start_btn.setObjectName("primary")
        self.start_btn.clicked.connect(self.start)
        row = QHBoxLayout()
        row.addWidget(self.start_box)
        row.addWidget(self.out_box)
        row.addWidget(self.din_cb)
        form.addRow("Modus:", row)
        form.addRow("Legs:", self.legs_box)
        form.addRow("Gegner:", self.opp_box)
        form.addRow("Anwurf:", self.first_box)
        form.addRow(self.auto_cb)
        form.addRow(self.start_btn)
        setup.setLayout(form)

        # --- Spielstand ---
        self.cards = [PlayerCard(), PlayerCard()]
        cards = QHBoxLayout()
        for c in self.cards:
            cards.addWidget(c)
        self.checkout = QLabel()
        self.checkout.setObjectName("bigResult")
        self.checkout.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.status = QLabel()
        self.status.setObjectName("bigResult")
        self.status.setWordWrap(True)
        self.status.setMinimumHeight(48)
        self.chips = []
        chip_row = QHBoxLayout()
        for i in range(3):
            b = QPushButton("–")
            b.setCheckable(True)
            b.setMinimumHeight(42)
            b.setToolTip("Anklicken und dann die richtige Stelle im Board wählen (oder „Miss“)")
            b.clicked.connect(lambda _c=False, i=i: self._select_chip(i))
            chip_row.addWidget(b)
            self.chips.append(b)
        btns = QGridLayout()
        self.miss_btn = QPushButton("Miss (daneben)")
        self.miss_btn.clicked.connect(self.miss)
        self.undo_btn = QPushButton("Rückgängig")
        self.undo_btn.clicked.connect(self.undo)
        self.next_btn = QPushButton("Weiter ⏎")
        self.next_btn.setToolTip("Aufnahme abschließen (z. B. wenn Darts danebengingen und nichts erkannt wurde)")
        self.next_btn.clicked.connect(self.next_pressed)
        self.end_btn = QPushButton("Spiel abbrechen")
        self.end_btn.clicked.connect(self.abort)
        btns.addWidget(self.miss_btn, 0, 0)
        btns.addWidget(self.undo_btn, 0, 1)
        btns.addWidget(self.next_btn, 1, 0)
        btns.addWidget(self.end_btn, 1, 1)
        QShortcut(QKeySequence(Qt.Key.Key_Return), self, self.next_pressed)
        QShortcut(QKeySequence(Qt.Key.Key_Enter), self, self.next_pressed)

        self.stats = QLabel()
        self.stats.setObjectName("bigResult")
        self.stats.setWordWrap(True)
        self.stats.setTextFormat(Qt.TextFormat.RichText)

        side = QVBoxLayout()
        side.addWidget(setup)
        side.addLayout(cards)
        side.addWidget(self.checkout)
        side.addLayout(chip_row)
        side.addWidget(self.status)
        side.addLayout(btns)
        side.addWidget(self.stats, 1)
        side_w = QWidget()
        side_w.setLayout(side)
        side_w.setFixedWidth(460)

        root = QHBoxLayout(self)
        root.addWidget(self.board, 1)
        root.addWidget(side_w)
        self._refresh()

    # --- Spielablauf ---------------------------------------------------------
    def start(self) -> None:
        self.abort()
        settings = x01.X01Settings(self.start_box.currentData(), self.out_box.currentData(),
                                   self.din_cb.isChecked(), self.legs_box.currentData())
        level = self.opp_box.currentData()
        players = [x01.Player("Du")]
        if level:
            players.append(x01.Player(f"Bot ≈ {level}", x01.Bot(level)))
            if self.first_box.currentData() == 1:
                players.reverse()
        self.human = next(i for i, p in enumerate(players) if p.bot is None)
        self.game = x01.X01Game(settings, players)
        self.session_id = self.store.start_session("x01", {
            "start": settings.start, "out": settings.out, "double_in": settings.double_in,
            "legs": settings.legs_to_win, "bot": level or None})
        self.visit_counter = {}
        self.selected = -1
        self.status_text = "Game on!"
        if self.engine is not None and self.auto_cb.isChecked():
            self.engine.reset_board()
        self._refresh()
        self._maybe_bot()

    def _human_turn(self) -> bool:
        return self.game is not None and not self.game.over and self.game.current.player == self.human

    def _visit_complete(self) -> bool:
        g = self.game
        return g is not None and g.current.result(g.s.out, g.s.double_in).complete

    def add_dart(self, code: str, x: float | None, y: float | None) -> None:
        if not self._human_turn() or self._visit_complete():
            return
        r = self.game.add_dart(x01.Dart(code, x, y))
        if r.bust:
            self.status_text = "<span style='color:#e74c3c'><b>BUST</b></span> – " + self._pull_hint()
        elif r.finished:
            self.status_text = "<span style='color:#2ecc71'><b>CHECK!</b></span> – " + self._pull_hint()
        elif r.complete:
            self.status_text = f"<b>{r.scored}</b> – " + self._pull_hint()
        else:
            self.status_text = ""
        if r.complete and not self._auto():
            self._commit_timer.start(COMMIT_DELAY_MS)
        elif r.complete:
            self.engine.expect_takeout()
        self._refresh()

    def _pull_hint(self) -> str:
        return "Darts ziehen" if self._auto() else "weiter mit ⏎"

    def _auto(self) -> bool:
        return self.engine is not None and self.auto_cb.isChecked()

    def next_pressed(self) -> None:
        if not self._human_turn():
            return
        if self._auto():
            self.engine.reset_board()
        self.commit()

    def commit(self) -> None:
        self._commit_timer.stop()
        g = self.game
        if g is None or g.over:
            return
        visit = g.current
        if visit.player == self.human:
            self._store_visit(visit)
        info = g.commit()
        self.selected = -1
        r = info["result"]
        name = g.players[info["player"]].name
        if info["game_won"]:
            self.status_text = f"<span style='color:#2ecc71; font-size:18px'><b>Game shot! {name} gewinnt "
            self.status_text += f"({r.scored} Checkout)</b></span>"
            self._finish_session()
        elif info["leg_won"]:
            self.status_text = f"<span style='color:#2ecc71'><b>Leg für {name}</b></span> ({r.scored} Checkout)"
        elif r.bust:
            self.status_text = f"{name}: Bust"
        else:
            self.status_text = f"{name}: {r.scored}"
        self._refresh()
        self._maybe_bot()

    def _store_visit(self, visit: x01.Visit) -> None:
        if self.session_id is None:
            return
        n = self.visit_counter.get(visit.leg, 0) + 1
        self.visit_counter[visit.leg] = n
        for i, d in enumerate(visit.darts):
            self.store.add(self.session_id, n, i + 1, d.x, d.y, d.target or None,
                           corrected=d.x is None, leg=visit.leg, code=d.code)

    def _maybe_bot(self) -> None:
        g = self.game
        if g is None or g.over or self._human_turn():
            return
        self._bot_timer.start(BOT_DART_MS)

    def _bot_step(self) -> None:
        g = self.game
        if g is None or g.over or self._human_turn():
            return
        if self._visit_complete() or len(g.current.darts) >= 3:
            self.commit()
            return
        bot = g.players[g.current.player].bot
        target = g.next_target()
        code, x, y = bot.throw(target)
        g.current.darts.append(x01.Dart(code, x, y, target))
        self._refresh()
        done = self._visit_complete()
        self._bot_timer.start(COMMIT_DELAY_MS if done else BOT_DART_MS)

    def _finish_session(self) -> None:
        g = self.game
        if self.session_id is None or g is None:
            return
        st = g.stats(self.human)
        self.store.set_result(self.session_id, {
            "won": g.winner == self.human, "legs": [p.legs for p in g.players],
            "average": round(st.average, 2), "first9": round(st.first9, 2), "darts": st.darts,
            "checkout_attempts": st.checkout_attempts, "checkouts": st.checkouts,
            "highest_finish": st.highest_finish, "best_leg": st.best_leg,
            "tons": st.tons, "ton40": st.ton40, "max180": st.max180})
        self.store.end_session(self.session_id)
        self.session_id = None

    def abort(self) -> None:
        self._bot_timer.stop()
        self._commit_timer.stop()
        if self.session_id is not None:
            self.store.end_session(self.session_id)
            self.store.delete_session_if_empty(self.session_id)
            self.session_id = None
        if self.game is not None and not self.game.over:
            self.game = None
            self.status_text = "Spiel abgebrochen."
        self._refresh()

    # --- Eingaben ------------------------------------------------------------
    def on_event(self, e) -> None:
        if not self._auto() or not self._human_turn():
            return
        if e.kind == "dart":
            hit = e.hit
            self.add_dart(hit.code, e.dart.x, e.dart.y)
        elif e.kind == "takeout_done" and self.game.current.darts:
            self.commit()

    def _on_board(self, x: float, y: float) -> None:
        if not self._human_turn() or math.hypot(x, y) > board.R_BOARD + 40:
            return
        code = board.score_point(x, y).code
        if 0 <= self.selected < len(self.game.current.darts):
            self.game.replace_dart(self.selected, code, x, y)
            self._after_correction()
            return
        self.add_dart(code, x, y)

    def miss(self) -> None:
        if not self._human_turn():
            return
        if 0 <= self.selected < len(self.game.current.darts):
            self.game.replace_dart(self.selected, "M")
            self._after_correction()
            return
        self.add_dart("M", None, None)

    def _after_correction(self) -> None:
        self.selected = -1
        r = self.game.current.result(self.game.s.out, self.game.s.double_in)
        self.status_text = "Korrigiert." + (" Bust!" if r.bust else " Check!" if r.finished else "")
        if r.complete and not self._auto():
            self._commit_timer.start(COMMIT_DELAY_MS)
        else:
            self._commit_timer.stop()
        self._refresh()

    def undo(self) -> None:
        if not self._human_turn():
            return
        self._commit_timer.stop()
        self.game.undo_dart()
        self.selected = -1
        self.status_text = ""
        self._refresh()

    def _select_chip(self, i: int) -> None:
        if self._human_turn() and i < len(self.game.current.darts) and self.selected != i:
            self.selected = i
            self._commit_timer.stop()
        else:
            self.selected = -1
        self._refresh()

    # --- Anzeige ---------------------------------------------------------------
    def _refresh(self) -> None:
        g = self.game
        running = g is not None and not g.over
        for w in (self.miss_btn, self.undo_btn, self.next_btn, self.end_btn):
            w.setEnabled(running and self._human_turn())
        self.end_btn.setEnabled(running)
        if g is None:
            for c in self.cards:
                c.hide()
            self.checkout.setText("Modus wählen und auf <b>Spiel starten</b> klicken.")
            self.status.setText(self.status_text)
            for b in self.chips:
                b.setText("–")
                b.setEnabled(False)
                b.setChecked(False)
            self.board.hits, self.board.labels, self.board.aim = [], [], None
            self.board.update()
            self.stats.setText("")
            return
        cur = g.current
        live = g.live_remaining()
        for i, card in enumerate(self.cards):
            if i >= len(g.players):
                card.hide()
                continue
            card.show()
            p = g.players[i]
            st = g.stats(i)
            rest = live if (i == cur.player and running) else g.remaining(i)
            legs = f"Legs {p.legs}" + (f" / {g.s.legs_to_win}" if g.s.legs_to_win > 1 else "")
            card.show_state(p.name, rest, f"{legs} · Ø {st.average:.1f}", running and i == cur.player)
        # Checkout / Ziel
        if not running:
            self.checkout.setText("Spiel beendet")
        else:
            route = g.suggestion()
            r = cur.result(g.s.out, g.s.double_in)
            if r.complete:
                self.checkout.setText("Aufnahme beendet")
            elif route:
                self.checkout.setText("<span style='font-size:13px; color:#9aa'>Checkout</span><br>"
                                      f"<span style='font-size:26px; color:#2ecc71'><b>"
                                      f"{' · '.join(x01.code_label(c) for c in route)}</b></span>")
            elif not r.opened:
                self.checkout.setText("<span style='font-size:22px'>Double In: <b>ein Doppel treffen</b></span>")
            else:
                tgt = g.next_target()
                bogey = " (kein Finish möglich)" if x01.bogey(r.remaining, g.s.out) else ""
                self.checkout.setText(f"<span style='font-size:22px'>Ziel: <b>{x01.code_label(tgt)}</b></span>"
                                      f"<span style='color:#9aa'>{bogey}</span>")
        # Aufnahme
        darts = cur.darts
        for i, b in enumerate(self.chips):
            if i < len(darts):
                b.setText(x01.code_label(darts[i].code))
                b.setStyleSheet("font-size: 18px; font-weight: bold;")
                b.setEnabled(self._human_turn())
                b.setChecked(i == self.selected)
            else:
                b.setText("–")
                b.setStyleSheet("font-size: 18px; color: #5c636b;")
                b.setChecked(False)
                b.setEnabled(False)
        who = g.players[cur.player].name if running else ""
        sel = ("<br><span style='color:#ffcc00'>Korrektur: richtige Stelle im Board anklicken oder „Miss“</span>"
               if self.selected >= 0 else "")
        self.status.setText((f"{who} am Wurf. " if running and not self.status_text else "")
                            + self.status_text + sel)
        with_pos = [i for i, d in enumerate(darts) if d.x is not None]
        self.board.hits = [(darts[i].x, darts[i].y) for i in with_pos]
        self.board.labels = [str(i + 1) for i in with_pos]
        self.board.selected = with_pos.index(self.selected) if self.selected in with_pos else -1
        self.board.aim = targets.aim_point(g.next_target()) if running and not self._visit_complete() else None
        self.board.update()
        self._show_stats()

    def _show_stats(self) -> None:
        g = self.game
        rows = ["Average", "First 9", "Checkout", "Höchstes Finish", "Bestes Leg", "100+ / 140+ / 180"]
        cols = []
        for i, p in enumerate(g.players):
            st = g.stats(i)
            co = f"{st.checkout_rate:.0%} ({st.checkouts}/{st.checkout_attempts})" if st.checkout_attempts else "–"
            cols.append([f"{st.average:.1f}", f"{st.first9:.1f}" if st.first9_darts else "–", co,
                         str(st.highest_finish or "–"), f"{st.best_leg} Darts" if st.best_leg else "–",
                         f"{st.tons} / {st.ton40} / {st.max180}"])
        head = "".join(f"<th align='right'>&nbsp;{p.name}</th>" for p in g.players)
        body = "".join("<tr><td style='color:#9aa'>" + r + "</td>"
                       + "".join(f"<td align='right'>&nbsp;&nbsp;{c[k]}</td>" for c in cols) + "</tr>"
                       for k, r in enumerate(rows))
        self.stats.setText(f"<table width='100%'><tr><th></th>{head}</tr>{body}</table>")

    def tick(self) -> None:
        pass

    def activate(self) -> None:
        self._refresh()
