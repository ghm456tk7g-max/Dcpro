"""Trainingsspiele: Bob's 27, Around the Clock, Finish-Leiter, Catch 40, JDC Challenge.

Gespeichert werden nur die Aufnahmen (Listen von Feld-Codes: S20, D16, T19, SB, DB, M). Der Spielstand wird
daraus jedes Mal komplett neu berechnet – Rückgängig und Korrektur sind dadurch immer konsistent.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from . import x01


@dataclass
class DrillState:
    target: str                       # wohin der nächste Dart soll (Feld-Code, z. B. D7)
    target_text: str                  # Anzeige, z. B. "Doppel 7"
    score: int
    score_label: str                  # "Punkte" oder "Darts"
    round_no: int
    rounds: int
    over: bool = False
    visit_closed: bool = False        # laufende Aufnahme ist vorbei -> Darts ziehen
    info: str = ""
    log: list[str] = field(default_factory=list)
    hits: int = 0
    attempts: int = 0


def _number(code: str) -> int:
    if code in ("SB", "DB"):
        return 25
    return 0 if code == "M" else int(code[1:])


class Drill:
    key = ""
    name = ""
    description = ""
    higher_is_better = True
    pad_visits = True                 # nicht geworfene Darts einer Aufnahme zählen als Miss
    variants: dict[str, str] = {"standard": "Standard"}

    def __init__(self, variant: str = "") -> None:
        self.variant = variant if variant in self.variants else next(iter(self.variants))
        self.visits: list[list[str]] = [[]]

    # --- Eingabe ---
    @property
    def current(self) -> list[str]:
        return self.visits[-1]

    def add(self, code: str) -> bool:
        st = self.state()
        if st.over or st.visit_closed:
            return False
        self.current.append(code)
        return True

    def replace(self, index: int, code: str) -> None:
        self.current[index] = code

    def close_visit(self) -> None:
        """Aufnahme beenden (Darts gezogen / „Weiter“)."""
        if self.state().over or not self.current:
            return
        if self.pad_visits:
            self.current.extend(["M"] * (3 - len(self.current)))
        self.visits.append([])

    def undo(self) -> str | None:
        if not self.current and len(self.visits) > 1:
            self.visits.pop()
        return self.current.pop() if self.current else None

    @property
    def all_darts(self) -> list[str]:
        return [c for v in self.visits for c in v]

    def state(self) -> DrillState:
        raise NotImplementedError

    def result(self) -> dict:
        st = self.state()
        return {"score": st.score, "darts": len(self.all_darts), "hits": st.hits, "attempts": st.attempts,
                "finished": st.over, "variant": self.variant}


# --- Bob's 27 ------------------------------------------------------------------
class Bobs27(Drill):
    key = "bobs27"
    name = "Bob's 27"
    description = ("Start mit 27 Punkten. Pro Runde 3 Darts auf ein Doppel (D1 … D20, dann Bull). Jeder Treffer "
                   "bringt den Doppelwert, keine Treffer kosten ihn einmal. Unter 0 ist das Spiel vorbei.")
    variants = {"standard": "Standard (unter 0 = vorbei)", "full": "Bis zum Ende (auch im Minus)"}
    DOUBLES = list(range(1, 21)) + [25]

    def state(self) -> DrillState:
        score, log, hits, att = 27, [], 0, 0
        rounds = len(self.DOUBLES)
        for r, n in enumerate(self.DOUBLES):
            code, value = ("DB", 50) if n == 25 else (f"D{n}", 2 * n)
            text = "Bull" if n == 25 else f"Doppel {n}"
            visit = self.visits[r] if r < len(self.visits) else []
            closed = r < len(self.visits) - 1 or len(visit) >= 3
            if not closed:
                return DrillState(code, text, score, "Punkte", r + 1, rounds, info=f"Treffer +{value}, keiner −{value}",
                                  log=log, hits=hits + visit.count(code), attempts=att + len(visit))
            h = visit[:3].count(code)
            hits += h
            att += 3
            delta = h * value if h else -value
            score += delta
            log.append(f"{x01.code_label(code)}: {h}× → {'+' if delta > 0 else ''}{delta} = {score}")
            if score < 0 and self.variant == "standard":
                return DrillState(code, text, score, "Punkte", r + 1, rounds, True, info="Unter 0 – Spiel vorbei",
                                  log=log, hits=hits, attempts=att)
            if r == rounds - 1 or (r == len(self.visits) - 1 and len(visit) >= 3):
                if r == rounds - 1:
                    return DrillState(code, "Fertig", score, "Punkte", rounds, rounds, True, log=log, hits=hits,
                                      attempts=att)
                # Aufnahme voll, aber noch nicht gezogen
                return DrillState(code, text, score, "Punkte", r + 1, rounds, False, True,
                                  info="Darts ziehen", log=log, hits=hits, attempts=att)
        raise AssertionError("unreachable")


# --- Around the Clock ------------------------------------------------------------
class AroundTheClock(Drill):
    key = "atc"
    name = "Around the Clock"
    description = ("Die Zahlen 1 bis 20 der Reihe nach treffen, zum Schluss Bull. Gezählt werden die Darts – "
                   "je weniger, desto besser.")
    higher_is_better = False
    variants = {"any": "Jedes Feld der Zahl", "double": "Nur Doppel", "triple": "Nur Triple",
                "skip": "Doppel = 2, Triple = 3 Schritte weiter"}
    SEQ = list(range(1, 21)) + [25]

    def _target(self, n: int) -> tuple[str, str]:
        if n == 25:
            return ("DB", "Bullseye") if self.variant == "double" else ("SB", "Bull")
        if self.variant == "double":
            return f"D{n}", f"Doppel {n}"
        if self.variant == "triple":
            return f"T{n}", f"Triple {n}"
        return f"S{n}", f"Die {n}"

    def _step(self, code: str, n: int) -> int:
        if code == "M" or _number(code) != n:
            return 0
        if n == 25:
            return 1 if self.variant != "double" or code == "DB" else 0
        ring = code[0]
        if self.variant == "double":
            return int(ring == "D")
        if self.variant == "triple":
            return int(ring == "T")
        if self.variant == "skip":
            return {"S": 1, "D": 2, "T": 3}[ring]
        return 1

    def state(self) -> DrillState:
        idx, log, hits, count = 0, [], 0, 0
        for v in self.visits:
            for code in v:
                count += 1
                step = self._step(code, self.SEQ[idx])
                if step:
                    hits += 1
                    log.append(f"{self._target(self.SEQ[idx])[1]} nach {count} Darts")
                    idx = min(len(self.SEQ), idx + step)
                if idx >= len(self.SEQ):
                    return DrillState("SB", "Geschafft!", count, "Darts", len(self.SEQ), len(self.SEQ), True,
                                      log=log, hits=hits, attempts=count)
        code, text = self._target(self.SEQ[idx])
        return DrillState(code, text, count, "Darts", idx + 1, len(self.SEQ), False, len(self.current) >= 3,
                          info="Darts ziehen" if len(self.current) >= 3 else f"Trefferquote {hits / count:.0%}"
                          if count else "", log=log, hits=hits, attempts=count)


# --- Finish-Spiele: Catch 40 und Finish-Leiter ---------------------------------------
class _FinishDrill(Drill):
    """Mehrere Finishes nacheinander, je 6 Darts (2 Aufnahmen), Double Out."""

    pad_visits = False
    ROUNDS = 1

    def _finish(self, results: list[tuple[int, int]]) -> int:
        """Nächstes Finish. results: bisherige (Finish, gebrauchte Darts; 0 = nicht geschafft)."""
        raise NotImplementedError

    def _score(self, results: list[tuple[int, int]]) -> int:
        raise NotImplementedError

    def _gain(self, finish: int, darts: int) -> str:
        """Kurztext zum geschafften Finish."""
        return ""

    def state(self) -> DrillState:
        results: list[tuple[int, int]] = []
        log: list[str] = []
        vi = 0
        while len(results) < self.ROUNDS:
            no, fin = len(results) + 1, self._finish(results)
            hits = sum(1 for _, n in results if n)
            rem, thrown = fin, 0
            for _attempt in range(2):
                visit = self.visits[vi]
                r = x01.evaluate_visit(rem, visit)
                if vi == len(self.visits) - 1:          # laufende Aufnahme
                    if not r.complete:
                        left = 3 - len(visit)
                        route = x01.checkout(r.remaining, left)
                        tgt = route[0] if route else x01.suggest_target(r.remaining, left)
                        way = f" – Weg: {' · '.join(x01.code_label(c) for c in route)}" if route else ""
                        return DrillState(tgt, x01.code_label(tgt), self._score(results), "Punkte", no, self.ROUNDS,
                                          info=f"Finish {fin}: Rest {r.remaining}, Dart {thrown + len(visit) + 1} "
                                          f"von 6{way}", log=log, hits=hits, attempts=no)
                    if r.finished:
                        n = thrown + r.used
                        score, hits = self._score(results + [(fin, n)]), hits + 1
                        msg = f"Check mit {n} Darts{self._gain(fin, n)}! "
                    else:
                        score, msg = self._score(results), "Bust. " if r.bust else ""
                    return DrillState("T20", f"Finish {fin}", score, "Punkte", no, self.ROUNDS, False, True,
                                      info=msg + "Darts ziehen", log=log, hits=hits, attempts=no)
                vi += 1
                if r.finished:
                    n = thrown + r.used
                    log.append(f"{fin}: Check mit {n} Darts{self._gain(fin, n)}")
                    results.append((fin, n))
                    break
                rem = r.remaining
                thrown += 3
            else:
                log.append(f"{fin}: nicht geschafft")
                results.append((fin, 0))
        return DrillState("T20", "Fertig", self._score(results), "Punkte", self.ROUNDS, self.ROUNDS, True, log=log,
                          hits=sum(1 for _, n in results if n), attempts=self.ROUNDS)


class Catch40(_FinishDrill):
    key = "catch40"
    name = "Catch 40"
    description = ("Die Finishes 61 bis 100 auschecken (Double Out), je 6 Darts (2 Aufnahmen). Check mit 2 Darts = "
                   "3 Punkte, mit 3 Darts = 2 Punkte (die 99 zählt auch mit 3 Darts 3 Punkte), mit 4–6 Darts = 1 Punkt. "
                   "Maximal 120 Punkte.")
    ROUNDS = 40

    def _finish(self, results) -> int:
        return 61 + len(results)

    def _score(self, results) -> int:
        return sum(self._points(n, f) for f, n in results if n)

    def _gain(self, finish: int, darts: int) -> str:
        return f": +{self._points(darts, finish)}"

    @staticmethod
    def _points(darts: int, finish: int = 0) -> int:
        if darts <= 2 or (darts == 3 and finish == 99):     # 99 ist mit 2 Darts nicht checkbar
            return 3
        return 2 if darts == 3 else 1


class FinishLadder(_FinishDrill):
    key = "ladder"
    name = "Finish-Leiter"
    description = ("Zehn Finishes, je 6 Darts (2 Aufnahmen). Los geht es bei 32. Geschafft: Das nächste Finish ist 10 "
                   "höher. Nicht geschafft: 5 tiefer. Dein Ergebnis ist das höchste Finish, das du gecheckt hast. Die "
                   "Leiter pendelt sich auf deinem Niveau ein – so ist es nie zu leicht und nie zu schwer.")
    ROUNDS = 10
    START, UP, DOWN, LOWEST = 32, 10, 5, 12

    def _finish(self, results) -> int:
        fin = self.START
        for _, n in results:
            fin = fin + self.UP if n else max(self.LOWEST, fin - self.DOWN)
        return fin

    def _score(self, results) -> int:
        return max((f for f, n in results if n), default=0)


# --- JDC Challenge ------------------------------------------------------------------
class JDCChallenge(Drill):
    key = "jdc"
    name = "JDC Challenge"
    description = ("Teil 1: Shanghai 10–15 (3 Darts je Zahl, Punkte = Feldwert, Single+Double+Triple in einer "
                   "Aufnahme = +100). Teil 2: je 1 Dart auf D1 … D20 (Treffer = 50) und aufs Bullseye (50 + 50 Bonus). "
                   "Teil 3: Shanghai 15–20. Maximum 3.380 Punkte.")
    GRADES = [(850, "Schwarz"), (700, "Rot"), (600, "Blau"), (450, "Grün"), (300, "Gelb"), (150, "Lila"),
              (0, "Weiß")]

    @classmethod
    def grade(cls, score: int) -> str:
        return next(name for limit, name in cls.GRADES if score >= limit)

    def _slots(self) -> list[tuple[str, int]]:
        slots = []
        for n in range(10, 16):
            slots += [("shanghai", n)] * 3
        for n in list(range(1, 21)) + [25]:
            slots.append(("double", n))
        for n in range(15, 21):
            slots += [("shanghai", n)] * 3
        return slots

    def state(self) -> DrillState:
        slots = self._slots()
        darts = [c for v in self.visits[:-1] for c in v] + self.current
        score, log, hits, att = 0, [], 0, 0
        i = 0
        while i < len(darts) and i < len(slots):
            kind, n = slots[i]
            if kind == "shanghai":
                group = darts[i:i + 3]
                if len(group) < 3:
                    break
                pts, rings = 0, set()
                for c in group:
                    if _number(c) == n and c[0] in "SDT":
                        pts += x01.code_value(c)[0]
                        rings.add(c[0])
                        hits += 1
                bonus = 100 if rings == {"S", "D", "T"} else 0
                score += pts + bonus
                att += 3
                log.append(f"Shanghai {n}: {pts}" + (" + 100 Shanghai!" if bonus else ""))
                i += 3
            else:
                c = darts[i]
                code = "DB" if n == 25 else f"D{n}"
                hit = c == code
                pts = 100 if n == 25 else 50
                score += pts if hit else 0
                hits += hit
                att += 1
                if hit:
                    log.append(f"{x01.code_label(code)}: Treffer +{pts}")
                i += 1
        if i >= len(slots):
            return DrillState("T20", "Fertig", score, "Punkte", 3, 3, True, info=f"Stufe {self.grade(score)}",
                              log=log, hits=hits, attempts=att)
        kind, n = slots[i]
        part = 1 if i < 18 else 2 if i < 39 else 3
        if kind == "shanghai":
            done = darts[i:]
            have = {c[0] for c in done if _number(c) == n and c[0] in "SDT"}
            ring = next((r for r in "TDS" if r not in have), "T")
            code, text = f"{ring}{n}", f"Shanghai {n} ({len(done) + 1}. Dart)"
        else:
            code = "DB" if n == 25 else f"D{n}"
            text = "Bull" if n == 25 else f"Doppel {n}"
        closed = len(self.current) >= 3
        return DrillState(code, text, score, "Punkte", part, 3, False, closed,
                          info="Darts ziehen" if closed else f"Teil {part} von 3", log=log, hits=hits, attempts=att)


DRILLS: dict[str, type[Drill]] = {d.key: d for d in (Bobs27, AroundTheClock, FinishLadder, Catch40, JDCChallenge)}
