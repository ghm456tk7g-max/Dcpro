"""X01-Spiel (301/501/701): Regeln, Checkout-Wege, Bot und Statistik – ohne Oberfläche, voll testbar.

Ein Dart wird als Feld-Code geführt: S20, D16, T19, SB (25), DB (Bullseye 50), M (Miss).
"""
from __future__ import annotations

import random
from dataclasses import dataclass, field
from functools import lru_cache

from . import board, targets

OUT_MODES = {"double": "Double Out", "single": "Single Out", "master": "Master Out"}
START_SCORES = (301, 501, 701)


# --- Felder -------------------------------------------------------------------
def code_value(code: str) -> tuple[int, int]:
    """'T20' -> (60, 3), 'DB' -> (50, 2), 'SB' -> (25, 1), 'M' -> (0, 0)."""
    code = code.upper()
    if code in ("M", "MISS", ""):
        return 0, 0
    if code == "DB":
        return 50, 2
    if code == "SB":
        return 25, 1
    mult = {"S": 1, "D": 2, "T": 3}[code[0]]
    return int(code[1:]) * mult, mult


def code_label(code: str) -> str:
    return {"M": "Miss", "SB": "25", "DB": "Bull"}.get(code, code)


def is_double(code: str) -> bool:
    return code == "DB" or code.startswith("D")


def can_finish(code: str, out: str) -> bool:
    if out == "single":
        return code != "M"
    if out == "master":
        return is_double(code) or code.startswith("T")
    return is_double(code)


ALL_CODES = ([f"S{n}" for n in range(1, 21)] + [f"D{n}" for n in range(1, 21)] + [f"T{n}" for n in range(1, 21)]
             + ["SB", "DB"])


# --- Checkout-Wege ------------------------------------------------------------
# Bevorzugte Doppel (bekannte Wege, gut teilbar: D16 -> D8 -> D4 ...)
_DOUBLE_PREF = {"D20": 0.1, "D16": 0.0, "D8": 0.6, "D10": 0.8, "D18": 1.0, "D12": 1.0, "D4": 1.5, "D6": 1.8,
                "D2": 2.2, "DB": 3.5, "D14": 1.5, "D5": 3.0, "D3": 3.0, "D1": 4.0}


def _setup_cost(code: str) -> float:
    if code == "SB":
        return 5.0
    if code == "DB":
        return 5.5
    if code.startswith("S"):
        return 1.0 if code in ("S20", "S19", "S18", "S16") else 1.5
    if code.startswith("T"):
        return {"T20": 2.6, "T19": 2.7, "T18": 3.0, "T17": 3.0, "T16": 2.95}.get(code, 3.6)
    return 4.5  # Doppel als Vorbereitung


def _finish_cost(code: str) -> float:
    if code == "SB":
        return 4.0
    if code.startswith("T"):
        return 3.0
    if code.startswith("S"):
        return 1.0
    return _DOUBLE_PREF.get(code, 2.5)


@lru_cache(maxsize=None)
def _tables(out: str):
    """best[n][v] = (Kosten, Weg) für Rest v mit genau n Darts."""
    one: dict[int, tuple[float, tuple[str, ...]]] = {}
    for c in ALL_CODES:
        if not can_finish(c, out):
            continue
        v, _ = code_value(c)
        cost = _finish_cost(c)
        if v not in one or cost < one[v][0]:
            one[v] = (cost, (c,))
    best = {1: one}
    for n in (2, 3):
        cur: dict[int, tuple[float, tuple[str, ...]]] = {}
        for c in ALL_CODES:
            a, _ = code_value(c)
            for rest, (cost, route) in best[n - 1].items():
                v = a + rest
                total = cost + _setup_cost(c)
                if v not in cur or total < cur[v][0]:
                    cur[v] = (total, (c,) + route)
        best[n] = cur
    return best


# Klassische Checkout-Tabelle (Double Out) – so, wie sie auf jedem Checkout-Chart steht
_STANDARD = {int(e.split()[0]): e.split()[1:] for e in (
    "170 T20 T20 DB|167 T20 T19 DB|164 T20 T18 DB|161 T20 T17 DB|160 T20 T20 D20|158 T20 T20 D19|157 T20 T19 D20|156 T20 T20 D18|155 T20 T19 D19|154 T20 T18 D20|153 T20 T19 D18|152 T20 T20 D16|151 T20 T17 D20|150 T20 T18 D18|149 T20 T19 D16|148 T20 T20 D14|147 T20 T17 D18|146 T20 T18 D16|145 T20 T15 D20|144 T20 T20 D12|143 T20 T17 D16|142 T20 T14 D20|141 T20 T19 D12|140 T20 T20 D10|139 T20 T13 D20|138 T20 T18 D12|137 T20 T19 D10|136 T20 T20 D8|135 T20 T17 D12|134 T20 T14 D16|133 T20 T19 D8|132 T20 T16 D12|131 T20 T13 D16|130 T20 T18 D8|129 T19 T16 D12|128 T18 T14 D16|127 T20 T17 D8|126 T19 T19 D6|125 SB T20 D20|124 T20 T16 D8|123 T19 T16 D9|122 T18 T20 D4|121 T20 T11 D14|120 T20 S20 D20|119 T19 T12 D13|118 T20 S18 D20|117 T20 S17 D20|116 T20 S16 D20|115 T20 S15 D20|114 T20 S14 D20|113 T20 S13 D20|112 T20 S12 D20|111 T20 S11 D20|110 T20 DB|109 T20 S9 D20|108 T20 S16 D16|107 T19 DB|106 T20 S10 D18|105 T20 S13 D16|104 T18 DB|103 T19 S6 D20|102 T20 S10 D16|101 T17 DB|100 T20 D20|99 T19 S10 D16|98 T20 D19|97 T19 D20|96 T20 D18|95 T19 D19|94 T18 D20|93 T19 D18|92 T20 D16|91 T17 D20|90 T18 D18|89 T19 D16|88 T16 D20|87 T17 D18|86 T18 D16|85 T15 D20|84 T20 D12|83 T17 D16|82 DB D16|81 T19 D12|80 T20 D10|79 T19 D11|78 T18 D12|77 T19 D10|76 T20 D8|75 T17 D12|74 T14 D16|73 T19 D8|72 T16 D12|71 T13 D16|70 T18 D8|69 T19 D6|68 T20 D4|67 T17 D8|66 T10 D18|65 T19 D4|64 T16 D8|63 T13 D12|62 T10 D16|61 T15 D8").split("|")}


def checkout(remaining: int, darts_left: int = 3, out: str = "double") -> list[str] | None:
    """Empfohlener Weg (so wenig Darts wie möglich), z. B. 100 -> ['T20', 'D20']; None = nicht checkbar."""
    if remaining <= 0 or darts_left <= 0:
        return None
    if out == "double" and remaining in _STANDARD and len(_STANDARD[remaining]) <= darts_left:
        return list(_STANDARD[remaining])
    if out == "double" and remaining == 50 and darts_left >= 2:
        return ["S10", "D20"]          # Bull nur mit dem letzten Dart
    tables = _tables(out)
    for n in range(1, darts_left + 1):
        if remaining in tables[n]:
            route = list(tables[n][remaining][1])
            # übliche Reihenfolge: erst Triple (große zuerst), dann Bull, dann Single, zuletzt das Finish
            rank = {"T": 0, "D": 1}
            setup = sorted(route[:-1], key=lambda c: (rank.get(c[0], 2) if c not in ("SB", "DB") else 1,
                                                       -code_value(c)[0]))
            return setup + route[-1:]
    return None


def suggest_target(remaining: int, darts_left: int, out: str = "double", opened: bool = True) -> str:
    """Wohin mit dem nächsten Dart? Checkout-Weg, sonst Vorbereitung auf einen guten Rest, sonst T20."""
    if not opened:
        return "D20"
    route = checkout(remaining, darts_left, out)
    if route:
        return route[0]
    # Kein Finish mit den restlichen Darts. Viel Rest: Punkte machen (T20, Bogey-Reste vermeiden) …
    if remaining > 100:
        for c in ("T20", "T19", "T18"):
            left = remaining - code_value(c)[0]
            if not (left <= 170 and checkout(left, 3, out) is None):
                return c
        return "T20"
    # … wenig Rest: so stellen, dass ein gutes Finish bleibt (und kein Bust droht)
    best, best_score = "T20", -1e9
    for c in ("T20", "T19", "T18", "T17") + tuple(f"S{n}" for n in range(20, 0, -1)):
        left = remaining - code_value(c)[0]
        if left < 2 and out != "single" or left < 1:
            continue
        quality = 0
        for n in (1, 2, 3):
            r = checkout(left, n, out)
            if r:
                quality = 4 - n
                break
        finish = _finish_cost(checkout(left, 3, out)[-1]) if quality else 0.0
        score = 10 * quality - finish - _setup_cost(c)
        if score > best_score:
            best, best_score = c, score
    return best


def effective_target(target: str, x: float | None, y: float | None) -> str:
    """Beim Punkten wechseln Spieler oft auf T19/T17. Liegt ein „T20“-Dart klar dort, gilt dieses Feld als Ziel –
    sonst würden solche Darts die T20-Quote und die Tendenz im Coach verfälschen."""
    if target != "T20" or x is None or y is None:
        return target
    for other in ("T19", "T17"):
        ax, ay = targets.aim_point(other)
        if (x - ax) ** 2 + (y - ay) ** 2 < 55 ** 2:
            return other
    return target


# --- Regeln einer Aufnahme ------------------------------------------------------
@dataclass
class VisitResult:
    remaining: int        # Rest nach der Aufnahme (bei Bust: wie vorher)
    scored: int
    bust: bool
    finished: bool
    opened: bool          # Double-In: Spiel eröffnet
    complete: bool        # Aufnahme vorbei (3 Darts, Bust oder Checkout)
    used: int             # gewertete Darts (nach Bust/Checkout zählen weitere nicht)


def evaluate_visit(start: int, codes: list[str], out: str = "double", double_in: bool = False,
                   opened: bool = True) -> VisitResult:
    rem, op = start, opened or not double_in
    for i, c in enumerate(codes):
        v, _ = code_value(c)
        if not op:
            if not is_double(c):
                continue
            op = True
        new = rem - v
        if new < 0 or (new == 1 and out != "single") or (new == 0 and not can_finish(c, out)):
            return VisitResult(start, 0, True, False, opened or not double_in, True, i + 1)
        rem = new
        if rem == 0:
            return VisitResult(0, start, False, True, op, True, i + 1)
    n = min(len(codes), 3)
    return VisitResult(rem, start - rem, False, False, op, n >= 3, n)


# --- Bot ------------------------------------------------------------------------
# Streuung (mm, je Achse) -> erreichter 3-Dart-Average in ganzen 501-Legs (simuliert mit der Board-Geometrie)
_SIGMA_AVG = [(5.5, 108), (6, 103.3), (6.5, 99), (7, 95.2), (7.5, 92), (8, 87.9), (8.5, 84.7), (9, 81.4), (9.5, 78.3),
              (10, 75.6), (11, 70.3), (12, 65.1), (13, 61), (14, 57.1), (16, 49.5), (18, 44.4), (20, 40.4), (23, 35.2),
              (26, 30.7), (30, 26.7), (35, 21.9), (42, 16.5)]
BOT_LEVELS = (20, 25, 30, 33, 36, 39, 42, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100)


def sigma_for_average(avg: float) -> float:
    pts = _SIGMA_AVG
    if avg >= pts[0][1]:
        return pts[0][0]
    for (s0, a0), (s1, a1) in zip(pts, pts[1:]):
        if a1 <= avg <= a0:
            return s0 + (s1 - s0) * (a0 - avg) / (a0 - a1)
    return pts[-1][0]


class Bot:
    def __init__(self, average: float, seed: int | None = None) -> None:
        self.average = average
        self.sigma = sigma_for_average(average)
        self.rng = random.Random(seed)

    def throw(self, target: str) -> tuple[str, float, float]:
        ax, ay = targets.aim_point(target)
        x, y = ax + self.rng.gauss(0, self.sigma), ay + self.rng.gauss(0, self.sigma)
        return board.score_point(x, y).code, x, y


# --- Spielstand ------------------------------------------------------------------
@dataclass
class Dart:
    code: str
    x: float | None = None
    y: float | None = None
    target: str = ""
    db_id: int | None = None


@dataclass
class Visit:
    player: int
    leg: int
    start: int
    darts: list[Dart] = field(default_factory=list)
    opened_before: bool = True

    def result(self, out: str, double_in: bool) -> VisitResult:
        return evaluate_visit(self.start, [d.code for d in self.darts], out, double_in, self.opened_before)


@dataclass
class Player:
    name: str
    bot: Bot | None = None
    legs: int = 0


@dataclass
class X01Settings:
    start: int = 501
    out: str = "double"
    double_in: bool = False
    legs_to_win: int = 1


class X01Game:
    """Ablauf: add_dart() bis current.result().complete, dann commit(). Danach ist der nächste Spieler dran."""

    def __init__(self, settings: X01Settings, players: list[Player]) -> None:
        self.s = settings
        self.players = players
        self.history: list[Visit] = []      # abgeschlossene Aufnahmen
        self.leg = 1
        self.leg_starter = 0
        self.winner: int | None = None
        self.leg_winners: list[int] = []
        self.current = self._new_visit(0)

    # --- Zustand ---
    def remaining(self, player: int) -> int:
        rem = self.s.start
        for v in self.history:
            if v.player == player and v.leg == self.leg:
                rem = v.result(self.s.out, self.s.double_in).remaining
        return rem

    def opened(self, player: int) -> bool:
        if not self.s.double_in:
            return True
        op = False
        for v in self.history:
            if v.player == player and v.leg == self.leg:
                op = v.result(self.s.out, self.s.double_in).opened
        return op

    def _new_visit(self, player: int) -> Visit:
        return Visit(player, self.leg, self.remaining(player), [], self.opened(player))

    @property
    def over(self) -> bool:
        return self.winner is not None

    def live_remaining(self) -> int:
        return self.current.result(self.s.out, self.s.double_in).remaining

    def darts_left(self) -> int:
        r = self.current.result(self.s.out, self.s.double_in)
        return 0 if r.complete else 3 - len(self.current.darts)

    def suggestion(self) -> list[str] | None:
        """Checkout-Weg für den aktuellen Spieler mit den verbleibenden Darts."""
        r = self.current.result(self.s.out, self.s.double_in)
        if r.complete or not r.opened:
            return None
        return checkout(r.remaining, 3 - len(self.current.darts), self.s.out)

    def next_target(self) -> str:
        r = self.current.result(self.s.out, self.s.double_in)
        return suggest_target(r.remaining, max(1, 3 - len(self.current.darts)), self.s.out, r.opened)

    # --- Eingabe ---
    def add_dart(self, dart: Dart) -> VisitResult:
        if self.over or self.current.result(self.s.out, self.s.double_in).complete:
            raise ValueError("Aufnahme ist bereits vorbei")
        if not dart.target:
            dart.target = self.next_target()
        self.current.darts.append(dart)
        return self.current.result(self.s.out, self.s.double_in)

    def replace_dart(self, index: int, code: str, x: float | None = None, y: float | None = None) -> VisitResult:
        v = self.current
        d = v.darts[index]
        d.code, d.x, d.y = code, x, y
        # spätere Darts, die nach Korrektur gar nicht mehr geworfen worden wären, bleiben erhalten –
        # die Auswertung ignoriert sie (used). Ihre Ziele ergeben sich aus dem neuen Rest.
        for i in range(index + 1, len(v.darts)):
            r = evaluate_visit(v.start, [x_.code for x_ in v.darts[:i]], self.s.out, self.s.double_in,
                               v.opened_before)
            if r.complete:
                break
            v.darts[i].target = suggest_target(r.remaining, 3 - i, self.s.out, r.opened)
        return v.result(self.s.out, self.s.double_in)

    def undo_dart(self) -> Dart | None:
        return self.current.darts.pop() if self.current.darts else None

    def undo_visit(self, player: int) -> Visit | None:
        """Letzte abgeschlossene Aufnahme von `player` wieder öffnen (spätere Aufnahmen des Gegners verfallen).
        Auch über Leg- und Matchende hinweg – Legstand und Anwurf werden aus dem Verlauf neu berechnet."""
        idx = next((i for i in range(len(self.history) - 1, -1, -1) if self.history[i].player == player), None)
        if idx is None:
            return None
        visit = self.history[idx]
        del self.history[idx:]
        for p in self.players:
            p.legs = 0
        self.leg_winners = []
        for v in self.history:
            if v.result(self.s.out, self.s.double_in).finished:
                self.players[v.player].legs += 1
                self.leg_winners.append(v.player)
        self.leg = len(self.leg_winners) + 1
        self.leg_starter = len(self.leg_winners) % len(self.players)
        self.winner = None
        self.current = visit
        return visit

    def commit(self) -> dict:
        """Aufnahme abschließen (auch mit < 3 Darts, z. B. Fehlwürfe neben das Board). Gibt Ereignisse zurück."""
        r = self.current.result(self.s.out, self.s.double_in)
        if r.complete:
            self.current.darts = self.current.darts[:r.used]   # nur die gewerteten Darts behalten
        self.history.append(self.current)
        info = {"player": self.current.player, "result": r, "leg_won": False, "game_won": False}
        if r.finished:
            p = self.current.player
            self.players[p].legs += 1
            self.leg_winners.append(p)
            info["leg_won"] = True
            if self.players[p].legs >= self.s.legs_to_win:
                self.winner = p
                info["game_won"] = True
                self.current = Visit(p, self.leg, 0)
                return info
            self.leg += 1
            self.leg_starter = (self.leg_starter + 1) % len(self.players)
            self.current = self._new_visit(self.leg_starter)
            return info
        self.current = self._new_visit((self.current.player + 1) % len(self.players))
        return info

    def bot_visit(self) -> list[Dart]:
        """Lässt den Bot (aktueller Spieler) eine Aufnahme werfen – ohne commit."""
        bot = self.players[self.current.player].bot
        assert bot is not None
        thrown = []
        while not self.current.result(self.s.out, self.s.double_in).complete and len(self.current.darts) < 3:
            target = self.next_target()
            code, x, y = bot.throw(target)
            d = Dart(code, x, y, target)
            self.current.darts.append(d)
            thrown.append(d)
        return thrown

    # --- Statistik ---
    def stats(self, player: int) -> "X01Stats":
        return compute_stats([v for v in self.history if v.player == player], self.s)


@dataclass
class X01Stats:
    darts: int = 0
    points: int = 0
    first9_points: int = 0
    first9_darts: int = 0
    checkout_attempts: int = 0
    checkouts: int = 0
    highest_finish: int = 0
    best_leg: int = 0              # wenigste Darts für ein gewonnenes Leg
    tons: int = 0                  # 100+
    ton40: int = 0                 # 140+
    max180: int = 0

    legs: int = 0                  # gewonnene Legs

    def add(self, o: "X01Stats") -> None:
        """Andere Statistik dazurechnen (mehrere Spiele eines Tages)."""
        for f in ("darts", "points", "first9_points", "first9_darts", "checkout_attempts", "checkouts",
                  "tons", "ton40", "max180", "legs"):
            setattr(self, f, getattr(self, f) + getattr(o, f))
        self.highest_finish = max(self.highest_finish, o.highest_finish)
        self.best_leg = min(x for x in (self.best_leg, o.best_leg) if x) if self.best_leg or o.best_leg else 0

    @property
    def average(self) -> float:
        return 3 * self.points / self.darts if self.darts else 0.0

    @property
    def first9(self) -> float:
        return 3 * self.first9_points / self.first9_darts if self.first9_darts else 0.0

    @property
    def checkout_rate(self) -> float:
        return self.checkouts / self.checkout_attempts if self.checkout_attempts else 0.0


def _is_attempt(remaining: int, darts_left: int, out: str) -> bool:
    """Dart aufs Finish: der empfohlene Weg ist genau dieser eine Dart (z. B. Rest 40, oder 50 mit dem letzten)."""
    route = checkout(remaining, darts_left, out)
    return route is not None and len(route) == 1


def compute_stats(visits: list[Visit], s: X01Settings) -> X01Stats:
    st = X01Stats()
    per_leg: dict[int, list[Visit]] = {}
    for v in visits:
        per_leg.setdefault(v.leg, []).append(v)
    for leg_visits in per_leg.values():
        leg_darts = 0
        for i, v in enumerate(leg_visits):
            r = v.result(s.out, s.double_in)
            n = r.used if r.complete else len(v.darts)
            n = max(n, 3) if not r.finished else n   # eine Aufnahme zählt 3 Darts, außer beim Checkout
            st.darts += n
            leg_darts += n
            st.points += r.scored
            if i < 3:
                st.first9_points += r.scored
                st.first9_darts += n
            if r.scored >= 180:
                st.max180 += 1
            elif r.scored >= 140:
                st.ton40 += 1
            elif r.scored >= 100:
                st.tons += 1
            # Checkout-Versuche: jeder Dart, der bei einem 1-Dart-Finish geworfen wurde
            rem, op = v.start, v.opened_before or not s.double_in
            thrown = v.darts[:r.used if r.complete else len(v.darts)]
            for k, d in enumerate(thrown):
                finishing = r.finished and k == len(thrown) - 1
                if op and (finishing or _is_attempt(rem, 3 - k, s.out)):
                    st.checkout_attempts += 1
                val, _ = code_value(d.code)
                if not op:
                    if is_double(d.code):
                        op = True
                    else:
                        continue
                rem -= val
                if rem < 0 or (rem == 1 and s.out != "single"):
                    break
            if r.finished:
                st.checkouts += 1
                st.legs += 1
                st.highest_finish = max(st.highest_finish, v.start)
                st.best_leg = leg_darts if not st.best_leg else min(st.best_leg, leg_darts)
    return st


def bogey(remaining: int, out: str = "double") -> bool:
    """Kein 3-Dart-Finish möglich (z. B. 169, 168, 166, 165, 163, 162, 159)."""
    return remaining <= 170 and checkout(remaining, 3, out) is None


def rebuild_visits(rows, s: X01Settings) -> list[Visit]:
    """Gespeicherte Darts [(Leg, Aufnahme, Feld, Ziel), …] wieder in Aufnahmen mit Restständen verwandeln."""
    visits: list[Visit] = []
    key, rem, opened, leg = None, s.start, not s.double_in, None
    for leg_no, visit_no, code, target in rows:
        if (leg_no, visit_no) != key:
            if visits and leg_no == leg:
                r = visits[-1].result(s.out, s.double_in)
                rem, opened = r.remaining, r.opened
            else:
                rem, opened = s.start, not s.double_in
            leg = leg_no
            visits.append(Visit(0, leg_no, rem, [], opened))
            key = (leg_no, visit_no)
        visits[-1].darts.append(Dart(code, target=target or ""))
    return visits
