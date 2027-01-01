"""Weg zur PDC European Q School: Zielwerte, Jahresphasen, täglicher Trainingsplan und Turnier-Simulation.

Format 2027 (Stand der Recherche Januar 2027, für 2028 noch nicht veröffentlicht):
  First Stage  3 Tage, je ein K.-o.-Turnier, Best of 9 Legs – die letzten 16 jedes Tages kommen in die Final Stage
  Final Stage  4 Tage, 128 Spieler, Best of 11 Legs – die beiden Finalisten jedes Tages erhalten die Tour Card,
               weitere Tour Cards gehen über die Rangliste (ein Punkt pro Sieg) weg
Termin, Zielwerte und Umfang sind im Programm einstellbar.
"""
from __future__ import annotations

import json
import random
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta

from . import progress, targets
from .progress import METRICS, Day

# --- Richtwerte: gleichmäßig streuender Spieler, mit den Regeln dieses Programms simuliert -----------------
# Average -> (First 9, Checkout %, T20 %, Doppel %, Bob's 27, Catch 40, JDC)
_BENCH = [
    (40.4, (51.4, 13.6, 9.2, 12.8, 0, 14, 550)),
    (49.5, (60.4, 17.4, 13.7, 17.8, 16, 22, 720)),
    (57.1, (68.3, 21.5, 17.1, 21.2, 68, 28, 830)),
    (65.1, (77.2, 24.8, 22.0, 25.5, 128, 34, 1015)),
    (75.6, (88.4, 30.4, 28.4, 30.8, 261, 45, 1240)),
    (81.4, (95.3, 33.3, 32.2, 34.5, 327, 49, 1325)),
    (87.9, (101.4, 38.1, 37.2, 38.9, 439, 55, 1550)),
    (95.2, (109.4, 43.6, 42.6, 44.2, 519, 61, 1695)),
    (103.3, (118.7, 47.6, 49.3, 50.4, 657, 70, 1925)),
]
_BENCH_KEYS = ("first9", "checkout", "t20", "dbl", "bobs27", "catch40", "jdc")
GOAL_METRICS = ("avg",) + _BENCH_KEYS


def benchmark(average: float) -> dict[str, float]:
    """Welche Werte passen zu diesem X01-Average?"""
    pts = _BENCH
    a = min(max(average, pts[0][0]), pts[-1][0])
    for (a0, v0), (a1, v1) in zip(pts, pts[1:]):
        if a <= a1:
            f = (a - a0) / (a1 - a0)
            vals = [p + f * (q - p) for p, q in zip(v0, v1)]
            break
    return {"avg": average, **dict(zip(_BENCH_KEYS, vals))}


# Öffentlich berichtete Averages als Einordnung (Quellen stehen in der README)
REFERENCES = [(78.1, "Schnitt aller Spieler, European Q-School 2022"),
              (85.0, "Tour-Card-Gewinner Bissell 2025, Schnitt über 7 Spiele"),
              (91.3, "Lap im entscheidenden Spiel um die letzte Tour Card 2026")]


# --- Einstellungen ------------------------------------------------------------------
@dataclass
class Config:
    target_date: str = ""          # erster Turniertag
    start_date: str = ""           # Beginn der Vorbereitung
    goal_avg: float = 90.0
    days_per_week: int = 5
    minutes: int = 90
    baseline_avg: float | None = None      # Standortbestimmung (automatisch)

    @property
    def target(self) -> date:
        return date.fromisoformat(self.target_date)

    @property
    def start(self) -> date:
        return date.fromisoformat(self.start_date)


def default_target(today: date) -> date:
    """Die Q School begann zuletzt am ersten Montag ab dem 3. Januar (05.01.2026, 04.01.2027)."""
    for year in (today.year, today.year + 1, today.year + 2):
        d = date(year, 1, 3)
        d += timedelta(days=(7 - d.weekday()) % 7)
        if (d - today).days > 14:        # Anmeldeschluss ist Ende Dezember
            return d
    raise AssertionError("unreachable")


def load_config(db, today: date) -> Config:
    raw = db.get("qschool") or {}
    cfg = Config(**{k: v for k, v in raw.items() if k in Config.__dataclass_fields__})
    if not cfg.target_date or not cfg.start_date:
        cfg.target_date = cfg.target_date or default_target(today).isoformat()
        cfg.start_date = cfg.start_date or today.isoformat()
        save_config(db, cfg)
    return cfg


def save_config(db, cfg: Config) -> None:
    db.set("qschool", asdict(cfg))


def update_baseline(db, cfg: Config, days: list[Day]) -> None:
    """Startwert einmalig festhalten: Average der ersten 14 Trainingstage mit mindestens 300 Darts im X01."""
    if cfg.baseline_avg is not None:
        return
    with_x01 = [d for d in days if METRICS["avg"].value(d.data) is not None][:14]
    s = sum(METRICS["avg"].parts(d.data)[0] for d in with_x01)
    w = sum(METRICS["avg"].parts(d.data)[1] for d in with_x01)
    if w >= 300:
        cfg.baseline_avg = round(s / w, 1)
        save_config(db, cfg)


# --- Phasen ---------------------------------------------------------------------------
@dataclass
class Phase:
    key: str
    name: str
    start: date
    end: date              # einschließlich
    focus: str


def phases(cfg: Config) -> list[Phase]:
    """Vorbereitung rückwärts vom Turnier: 2 Wochen Zuspitzen, davor 10 Wochen Wettkampf, Rest Grundlagen/Aufbau.
    Bei kurzer Vorbereitung werden alle Phasen anteilig verkürzt."""
    total = max(4, (cfg.target - cfg.start).days)
    taper = min(14, max(1, total // 8))
    match = min(70, max(1, total // 3))
    base = max(1, int((total - taper - match) * 0.45))
    d1 = cfg.start + timedelta(days=base)
    d3 = cfg.target - timedelta(days=taper)
    d2 = d3 - timedelta(days=match)
    return [
        Phase("base", "Grundlagen", cfg.start, d1 - timedelta(days=1),
              "Ruhiger, immer gleicher Wurf: enge Gruppen auf T20/T19 und alle Doppel über Bob's 27."),
        Phase("build", "Aufbau", d1, d2 - timedelta(days=1),
              "Mehr Scoring-Umfang, Wechsel auf T19/T18, hohe Finishes – X01 gegen stärkere Bots."),
        Phase("match", "Wettkampf", d2, d3 - timedelta(days=1),
              "Spielen wie in Kalkar: Best of 9 und Best of 11, jede Woche ein simulierter Q-School-Tag."),
        Phase("taper", "Zuspitzen", d3, cfg.target - timedelta(days=1),
              "Halber Umfang, volle Qualität. Ausgeruht ankommen, nichts mehr umstellen."),
    ]


def phase_at(cfg: Config, day: date) -> Phase:
    ps = phases(cfg)
    for p in ps:
        if day <= p.end:
            return p
    return ps[-1]


def expected(cfg: Config, metric: str, day: date) -> float | None:
    """Soll-Wert an diesem Tag: gerade Linie vom Startwert zum Ziel, erreicht zwei Wochen vor dem Turnier."""
    if cfg.baseline_avg is None or metric not in GOAL_METRICS:
        return None
    end = cfg.target - timedelta(days=14)
    f = (day - cfg.start).days / max(1, (end - cfg.start).days)
    f = min(1.0, max(0.0, f))
    a = cfg.baseline_avg + f * max(0.0, cfg.goal_avg - cfg.baseline_avg)
    return benchmark(a)[metric]


def goal(cfg: Config, metric: str) -> float | None:
    return benchmark(cfg.goal_avg)[metric] if metric in GOAL_METRICS else None


# --- Hebel: was bringt am meisten? --------------------------------------------------------
def model_average(first9: float, checkout: float) -> float:
    """Näherung: 461 Punkte mit First-9-Tempo, dann 1/Quote Darts aufs Doppel, rund ein Dart zum Stellen."""
    darts = 461 / max(first9 / 3, 1) + 1 / max(checkout / 100, 0.02) + 0.9
    return 1503 / darts


def levers(first9: float, checkout: float, goal_avg: float) -> dict[str, float]:
    """Gewinn an Average, wenn nur das Scoring bzw. nur die Checkout-Quote auf Zielniveau kommt."""
    b = benchmark(goal_avg)
    now = model_average(first9, checkout)
    return {"first9": model_average(max(first9, b["first9"]), checkout) - now,
            "checkout": model_average(first9, max(checkout, b["checkout"])) - now}


# --- Tagesplan ----------------------------------------------------------------------------
MATCH_LEG_MIN = 3.6            # Minuten pro Leg gegen den Bot (ca. 20 eigene Darts plus Bot)
DARTS_PER_MIN = 6.5
IMPORTANT_DOUBLES = ["D16", "D20", "D8", "D10", "D18", "D12", "D4", "D6", "D14", "D2"]


@dataclass
class Block:
    kind: str                  # "sector" | "drill" | "x01" | "qsday"
    title: str
    why: str
    goal: int                  # Darts, Spiele, Legs bzw. Matches
    minutes: int
    target: str = ""           # Ziel (sector) bzw. Schlüssel des Trainingsspiels (drill)
    bot: int = 0
    legs_to_win: int = 5

    def done(self, d: dict) -> int:
        if self.kind == "sector":
            return d.get("sector", {}).get(self.target, 0)
        if self.kind == "drill":
            return len(d.get("drills", {}).get(self.target, []))
        if self.kind == "qsday":
            return d.get("qs_matches", 0)
        return d.get("legs_played", 0)

    @property
    def unit(self) -> str:
        return {"sector": "Darts", "drill": "Spiele" if self.goal > 1 else "Spiel", "x01": "Legs",
                "qsday": "Matches" if self.goal > 1 else "Match"}[self.kind]


@dataclass
class Plan:
    day: str
    title: str
    intro: str
    blocks: list[Block] = field(default_factory=list)
    rest: bool = False

    def to_json(self) -> str:
        return json.dumps(asdict(self), ensure_ascii=False)

    @classmethod
    def from_json(cls, text: str) -> "Plan":
        raw = json.loads(text)
        raw["blocks"] = [Block(**b) for b in raw["blocks"]]
        return cls(**raw)


def weak_doubles(days: list[Day], today: date, count: int = 2) -> list[str]:
    """Die schwächsten wichtigen Doppel der letzten 60 Tage; ohne Daten die klassischen der Reihe nach."""
    agg: dict[str, list[int]] = {}
    for d in days:
        if (today - d.day).days <= 60:
            for t, (h, n) in d.data.get("targets", {}).items():
                if t in IMPORTANT_DOUBLES:
                    a = agg.setdefault(t, [0, 0])
                    a[0] += h
                    a[1] += n
    # Laplace-geglättet, damit 0 von 5 nicht als „0 %“ gilt; wichtigere Doppel leicht bevorzugt
    score = {t: (agg.get(t, [0, 0])[0] + 2.5) / (agg.get(t, [0, 0])[1] + 10) + 0.006 * i
             for i, t in enumerate(IMPORTANT_DOUBLES)}
    return sorted(IMPORTANT_DOUBLES, key=lambda t: score[t])[:count]


def _sector(target: str, darts: int, why: str) -> Block:
    return Block("sector", f"{darts} Darts auf {targets.label(target)}", why, darts, round(darts / DARTS_PER_MIN), target)


def _drill(key: str, n: int, why: str) -> Block:
    name, minutes = {"bobs27": ("Bob's 27", 9), "catch40": ("Catch 40", 28), "jdc": ("JDC Challenge", 9),
                     "atc": ("Around the Clock zum Einwerfen", 6)}[key]
    return Block("drill", f"{n}× {name}" if n > 1 else name, why, n, n * minutes, key)


def _x01(legs: int, bot: int, legs_to_win: int, why: str) -> Block:
    fmt = f"Best of {2 * legs_to_win - 1}"
    return Block("x01", f"X01: {legs} Legs gegen Bot Ø {bot}", f"{why} Format {fmt}, 501 Double Out.", legs,
                 round(legs * MATCH_LEG_MIN), bot=bot, legs_to_win=legs_to_win)


def bot_level(avg: float | None, plus: float = 3) -> int:
    return int(min(100, max(30, round((avg or 55) + plus))))


def make_plan(cfg: Config, days: list[Day], today: date) -> Plan:
    iso = today.isoformat()
    before = [d for d in days if d.day < today]
    done_week = progress.trained_days_in_week(before, today)
    phase = phase_at(cfg, today)
    avg = progress.form(before, METRICS["avg"], today)
    if today >= cfg.target:
        return Plan(iso, "Q School", "Es ist so weit – die Vorbereitung ist abgeschlossen. Viel Erfolg! Danach auf der "
                    "Seite „Q School“ den nächsten Termin eintragen.", rest=True)
    if (cfg.target - today).days == 1:
        return Plan(iso, "Ruhetag vor dem Turnier", "Heute höchstens ein paar Minuten locker einwerfen.", rest=True)
    if done_week >= cfg.days_per_week:
        return Plan(iso, "Erholungstag", f"Wochenziel erreicht ({done_week} Trainingstage). Pause gehört zum Training – "
                    "wer trotzdem werfen will: locker und ohne Druck.", rest=True)

    weak = weak_doubles(before, today)
    minutes = cfg.minutes * (0.5 if phase.key == "taper" else 1)
    warm = _drill("atc", 1, "Locker in den Rhythmus kommen, jede Zahl einmal.")
    if avg is None:
        blocks = [warm,
                  _drill("jdc", 1, "Test für Scoring und Doppel – der Wert ist ab heute dein Vergleich."),
                  _drill("bobs27", 1, "Zeigt deine Doppel der Reihe nach."),
                  _x01(12, bot_level(None, 0), 5, "Daraus entsteht dein Startwert für die Soll-Kurve.")]
        return Plan(iso, "Standortbestimmung", "Zum Start misst das Programm, wo du stehst. Spiel ganz normal – je "
                    "ehrlicher die Werte, desto besser passt der Plan.", blocks)

    near, up = bot_level(avg, 2), bot_level(avg, 6)
    t20 = _sector("T20", 99, "Gruppieren: erst der Rhythmus, dann das Triple.")
    t19 = _sector("T19", 66, "Zweites Standbein, wenn die T20 zugestellt ist.")
    t18 = _sector("T18", 66, "Für Bogey-Reste und hohe Finishes.")
    d1 = _sector(weak[0], 33, "Zurzeit dein schwächstes wichtiges Doppel.")
    d2 = _sector(weak[1], 33, "Zweitschwächstes wichtiges Doppel.")
    bob = _drill("bobs27", 1, "Doppel unter Druck – ein Fehler kostet Punkte.")
    c40 = _drill("catch40", 1, "40 Finishes von 61 bis 100, die entscheiden Legs.")
    jdc = _drill("jdc", 1, "Wöchentlicher Test, immer gleich – gut vergleichbar.")

    def legs_block(used: float, bot: int, ltw: int, why: str) -> Block:
        legs = round((minutes - used) / MATCH_LEG_MIN)
        return _x01(max(ltw, min(40, legs)), bot, ltw, why)

    if phase.key == "base":
        weeks = [("Scoring", [warm, t20, t19]), ("Doppel", [warm, bob, d1, d2]), ("Test & Spiel", [warm, jdc, bob]),
                 ("Finishing", [warm, c40]), ("Scoring & Doppel", [warm, t20, d1]), ("Gruppieren", [warm, t20, t18]),
                 ("Locker spielen", [warm, d1])]
        ltw, bot, why = 5, near, "Gelerntes sofort im Spiel anwenden."
    elif phase.key == "build":
        weeks = [("Scoring", [warm, t20, t19]), ("Finishing", [warm, c40, d1]), ("Test & Spiel", [warm, jdc, bob]),
                 ("Scoring-Wechsel", [warm, t19, t18]), ("Doppel & Match", [warm, bob, d1, d2]),
                 ("Scoring", [warm, t20, bob]), ("Match", [warm, d1])]
        ltw, bot, why = 5, up, "Gegen einen Gegner, der dich fordert."
    elif phase.key == "match":
        weeks = [("Match-Scoring", [warm, _sector("T20", 66, "Kurz und scharf."), bob]), ("Q-School-Tag", [warm]),
                 ("Finishing", [warm, c40]), ("Match", [warm, d1]), ("Test & Match", [warm, jdc, bob]),
                 ("Q-School-Tag", [warm]), ("Match", [warm, d1, d2])]
        ltw, bot, why = 6, up, "Final-Stage-Länge."
    else:
        weeks = [("Rhythmus", [warm, _sector("T20", 33, "Nur das Gefühl.")]), ("Match", [warm, bob]),
                 ("Doppel", [warm, d1]), ("Match", [warm]), ("Rhythmus", [warm, bob]), ("Match", [warm]), ("Locker", [warm])]
        ltw, bot, why = 5, near, "Turniertempo, feste Routine vor jedem Wurf."
    title, blocks = weeks[done_week % len(weeks)]
    # Blöcke nach Zeitbudget: mindestens ein Drittel der Zeit wird gespielt
    chosen, used = [], 0.0
    for b in blocks:
        if used + b.minutes <= minutes * 0.67 or not chosen:
            chosen.append(b)
            used += b.minutes
    if title == "Q-School-Tag":
        chosen.append(Block("qsday", "Simulierter Q-School-Tag", "K.-o.-Turnier über die Seite „Q School“: verlieren heißt "
                            "raus, wie in Kalkar.", 1, round(minutes - used)))
    else:
        chosen.append(legs_block(used, bot, ltw, why))
    intro = f"Phase {phase.name}: {phase.focus}"
    return Plan(iso, title, intro, chosen)


def plan_for(db, cfg: Config, days: list[Day], today: date, renew: bool = False) -> Plan:
    """Plan des Tages – einmal erstellt, bleibt er bis zum nächsten Tag gleich."""
    if not renew:
        row = db.rows("SELECT data FROM plans WHERE day=?", (today.isoformat(),))
        if row:
            try:
                return Plan.from_json(row[0][0])
            except (ValueError, TypeError, KeyError):
                pass
    plan = make_plan(cfg, days, today)
    db.execute("INSERT INTO plans(day, data) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET data=excluded.data",
               (today.isoformat(), plan.to_json()))
    return plan


# --- Simulation eines Q-School-Tages --------------------------------------------------------
@dataclass
class Stage:
    key: str
    name: str
    legs_to_win: int
    rounds: list[str]
    averages: list[float]         # mittlere Gegnerstärke je Runde (Annahme, siehe README)
    success: str


STAGES = {
    "first": Stage("first", "First Stage", 5, ["1. Runde", "2. Runde", "3. Runde", "4. Runde", "5. Runde"],
                   [73, 76, 79, 82, 84], "Letzte 16 – du stehst in der Final Stage!"),
    "final": Stage("final", "Final Stage", 6, ["Letzte 128", "Letzte 64", "Letzte 32", "Achtelfinale", "Viertelfinale",
                                               "Halbfinale"],
                   [81, 84, 86, 88, 90, 91], "Im Finale des Tages – das ist die Tour Card!"),
}


@dataclass
class Tournament:
    stage: str
    opponents: list[float]
    results: list[dict] = field(default_factory=list)     # {"won", "legs": [du, Gegner], "average", "opp_average"}
    id: int | None = None
    started_at: str = ""

    @classmethod
    def new(cls, stage: str, rng: random.Random | None = None) -> "Tournament":
        rng = rng or random.Random()
        # Tagesform und Auslosung: jeder Gegner streut um die typische Stärke seiner Runde
        return cls(stage, [round(min(104.0, max(60.0, rng.gauss(a, 4.5))), 1) for a in STAGES[stage].averages])

    @property
    def info(self) -> Stage:
        return STAGES[self.stage]

    @property
    def lost(self) -> bool:
        return any(not r["won"] for r in self.results)

    @property
    def passed(self) -> bool:
        return not self.lost and len(self.results) >= len(self.info.rounds)

    @property
    def over(self) -> bool:
        return self.lost or self.passed

    @property
    def round(self) -> int:
        return len(self.results)

    @property
    def wins(self) -> int:
        return sum(1 for r in self.results if r["won"])

    def save(self, db) -> None:
        data = json.dumps({"stage": self.stage, "opponents": self.opponents, "results": self.results})
        if self.id is None:
            self.id = db.execute("INSERT INTO tournaments(data) VALUES(?)", (data,))
        else:
            db.execute("UPDATE tournaments SET data=? WHERE id=?", (data, self.id))
        if self.over:
            db.execute("UPDATE tournaments SET ended_at=datetime('now','localtime') WHERE id=? AND ended_at IS NULL",
                       (self.id,))


def tournaments(db) -> list[Tournament]:
    """Alle Simulationen, neueste zuerst."""
    out = []
    for tid, started, data in db.rows("SELECT id, started_at, data FROM tournaments ORDER BY id DESC"):
        raw = json.loads(data)
        out.append(Tournament(raw["stage"], raw["opponents"], raw["results"], tid, started))
    return out


def drop_tournament(db, t: Tournament) -> None:
    """Laufende Simulation aufgeben: ohne gespieltes Match spurlos, sonst als beendet stehen lassen."""
    if t.id is None:
        return
    if not t.results:
        db.execute("DELETE FROM tournaments WHERE id=?", (t.id,))
    else:
        db.execute("UPDATE tournaments SET ended_at=datetime('now','localtime') WHERE id=? AND ended_at IS NULL", (t.id,))


def active_tournament(db) -> Tournament | None:
    rows = db.rows("SELECT id FROM tournaments WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1")
    if not rows:
        return None
    return next((t for t in tournaments(db) if t.id == rows[0][0] and not t.over), None)
