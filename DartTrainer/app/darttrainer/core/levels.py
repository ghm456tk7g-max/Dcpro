"""Anreize: Level nach X01-Average, Sterne für geschlagene eigene Durchschnitte, Abzeichen in Stufen.

Alles wird aus den gespeicherten Tageswerten berechnet – nichts davon kann verloren gehen oder falsch gezählt werden.
Verglichen wird immer nur mit dir selbst. Ein einmal erreichtes Level bleibt.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from . import progress, targets
from .drills import DRILLS
from .progress import Day

# --- Richtwerte: gleichmäßig streuender Spieler, mit den Regeln dieses Programms simuliert -----------------
_BENCH_KEYS = ("first9", "checkout", "n20", "t20", "dbl", "atc", "ladder", "bobs27", "catch40", "jdc")
_BENCH = [      # Average -> First 9, Checkout %, 20er-Feld %, T20 %, Doppel %, Around the Clock, Leiter, Bob's, C40, JDC
    (16.8, (35.6, 3.7, 27, 2.3, 3.5, 86, 16, 0, 2, 218)),
    (21.9, (38.7, 4.9, 34, 3.3, 4.8, 66, 20, 0, 4, 275)),
    (26.1, (40.6, 6.4, 40, 4.4, 6.5, 53, 26, 0, 6, 330)),
    (30.3, (43.1, 8.7, 46, 6.0, 8.6, 44, 30, 0, 8, 405)),
    (34.9, (48.2, 10.9, 52, 7.3, 10.7, 39, 37, 0, 10, 465)),
    (40.4, (52.0, 13.5, 58, 9.1, 12.7, 33, 48, 0, 14, 545)),
    (49.5, (60.4, 17.4, 68, 13.6, 17.6, 27, 62, 16, 22, 720)),
    (57.1, (68.3, 21.5, 74, 16.9, 21.3, 25.5, 72, 68, 28, 860)),
    (65.1, (77.2, 25.0, 82, 21.6, 25.5, 23.6, 80, 128, 36, 1030)),
    (75.6, (88.4, 30.4, 89, 28.0, 30.7, 22, 91, 261, 45, 1250)),
    (81.4, (95.3, 33.5, 93, 31.8, 34.1, 21.5, 95, 327, 51, 1350)),
    (87.9, (101.4, 38.1, 96, 36.6, 38.5, 21.2, 102, 439, 56, 1550)),
    (95.2, (109.4, 43.3, 98, 42.2, 43.6, 21.1, 108, 519, 61, 1690)),
    (103.3, (118.7, 48.0, 99, 49.3, 50.0, 21, 113, 657, 70, 1950)),
]


def benchmark(average: float) -> dict[str, float]:
    """Welche Werte passen zu diesem X01-Average?"""
    a = min(max(average, _BENCH[0][0]), _BENCH[-1][0])
    for (a0, v0), (a1, v1) in zip(_BENCH, _BENCH[1:]):
        if a <= a1:
            f = (a - a0) / (a1 - a0)
            return {"avg": average, **{k: p + f * (q - p) for k, p, q in zip(_BENCH_KEYS, v0, v1)}}
    raise AssertionError("unreachable")


# --- Hebel: was bringt am meisten? --------------------------------------------------------
def model_average(first9: float, checkout: float) -> float:
    """Näherung: 461 Punkte mit First-9-Tempo, dann 1/Quote Darts aufs Doppel, rund ein Dart zum Stellen."""
    darts = 461 / max(first9 / 3, 1) + 1 / max(checkout / 100, 0.02) + 0.9
    return 1503 / darts


def levers(first9: float, checkout: float, goal_avg: float) -> dict[str, float]:
    """Gewinn an Average, wenn nur das Scoring bzw. nur die Checkout-Quote auf das Niveau von `goal_avg` kommt."""
    b = benchmark(goal_avg)
    now = model_average(first9, checkout)
    return {"first9": model_average(max(first9, b["first9"]), checkout) - now,
            "checkout": model_average(first9, max(checkout, b["checkout"])) - now}


# --- Level ------------------------------------------------------------------------------
RANKS = ["Starter", "Bronze", "Silber", "Gold", "Platin", "Diamant", "Meister"]
# (ab Average, Name) – drei Punkte Abstand, damit das nächste Level immer in Reichweite ist
LEVELS: list[tuple[int, str]] = ([(0, "Anfang")]
                                 + [(26 + 9 * r + 3 * s, f"{rank} {'I' * (s + 1)}") for r, rank in enumerate(RANKS)
                                    for s in range(3)] + [(90, "Q-School-Niveau")])
# Ein einzelnes Leg schwankt um Ø 35 leicht zwischen 27 und 52. Damit Glückstage kein Level verschenken, zählt dein Stand
# über rund 20 Legs, und ein neues Level muss sich an drei Trainingstagen bestätigen.
FORM_DARTS = 800           # dein Stand = Average der letzten rund 800 Darts im 501
FORM_MIN = 120             # ab so vielen Darts (etwa 3 Legs) steht das Startlevel; bis 800 zählt die eigene Angabe mit
CONFIRM_DAYS = 3


def level_index(avg: float) -> int:
    return max(i for i, (limit, _) in enumerate(LEVELS) if avg + 1e-9 >= limit)


def stand_series(days: list[Day], start_avg: float) -> list[tuple[date, float]]:
    """Dein Stand nach jedem Tag mit 501-Legs. Was zu 800 Darts noch fehlt, füllt die eigene Angabe auf."""
    parts = [(d.day, *progress.METRICS["avg"].parts(d.data)) for d in days]
    parts = [p for p in parts if p[2]]
    out = []
    for i in range(len(parts)):
        s = w = 0.0
        for _, a, b in reversed(parts[:i + 1]):
            s, w = s + a, w + b
            if w >= FORM_DARTS:
                break
        if w >= FORM_MIN:
            fill = max(0.0, FORM_DARTS - w)
            out.append((parts[i][0], (s + fill * start_avg) / (w + fill)))
    return out


@dataclass
class Standing:
    now: float | None = None            # aktueller Stand (None = noch nicht gemessen)
    best: float | None = None           # höchster Stand bisher
    index: int | None = None            # erreichtes Level, geht nie verloren
    since: date | None = None           # seit wann
    measured: int = 0                   # bisher geworfene 501-Darts (für die Messung am Anfang)
    held: int = 0                       # so viele Trainingstage in Folge liegt dein Stand schon über dem nächsten Level
    reached: dict[int, date] = field(default_factory=dict)

    @property
    def name(self) -> str:
        return LEVELS[self.index][1] if self.index is not None else "Noch nicht gemessen"

    @property
    def next(self) -> tuple[int, str] | None:
        i = (self.index if self.index is not None else -1) + 1
        return LEVELS[i] if i < len(LEVELS) else None

    @property
    def missing(self) -> float:
        return max(0.0, self.next[0] - self.now) if self.next and self.now is not None else 0.0

    @property
    def fraction(self) -> float:
        """Weg vom erreichten zum nächsten Level, 0 … 1."""
        if self.now is None or self.index is None:
            return 0.0
        if not self.next:
            return 1.0
        lo = max(LEVELS[self.index][0], self.next[0] - 9)
        return min(1.0, max(0.0, (self.now - lo) / (self.next[0] - lo)))

    @property
    def goal_text(self) -> str:
        """Was fehlt bis zum nächsten Level, in einem Satz."""
        if self.now is None:
            return "Spiel ein paar Legs 501, dann steht dein Startlevel fest."
        if not self.next:
            return "Höchstes Level erreicht!"
        limit, name = self.next
        if self.held:
            left = CONFIRM_DAYS - self.held
            return (f"Du liegst über der Marke für {name} (Ø {limit})! Halte das noch "
                    + ("einen Trainingstag." if left == 1 else f"{left} Trainingstage."))
        return f"Noch {max(0.1, self.missing):.1f} Punkte bis {name} (Ø {limit}).".replace(".", ",", 1)


def standing(days: list[Day], start_avg: float = 35.0) -> Standing:
    series = stand_series(days, start_avg)
    st = Standing(measured=int(sum(progress.METRICS["avg"].parts(d.data)[1] for d in days)))
    for n, (day, v) in enumerate(series):
        st.now, st.best = v, v if st.best is None else max(st.best, v)
        sure = v if st.index is None else min(x for _, x in series[max(0, n - CONFIRM_DAYS + 1):n + 1])
        i = level_index(sure)
        if st.index is None or (i > st.index and n >= CONFIRM_DAYS - 1):
            st.index, st.since = i, day
            st.reached[i] = day
    if st.next and series:
        for _, v in reversed(series):
            if v < st.next[0] or st.held == CONFIRM_DAYS - 1:
                break
            st.held += 1
    return st


# --- Sterne: den eigenen Durchschnitt schlagen --------------------------------------------------
LAST = 10                  # verglichen wird mit den letzten 10 Ergebnissen


def _results(data: dict) -> dict[str, list[float]]:
    """Ergebnisse eines Tages je Disziplin: 'x01' -> [Average], 'ladder' -> [..], 'sector:T20' -> [Quote je Session]."""
    out: dict[str, list[float]] = {}
    avg = progress.METRICS["avg"].value(data)
    if avg is not None:
        out["x01"] = [avg]
    for key, scores in data.get("drills", {}).items():
        out[key] = list(scores)
    for target, runs in data.get("sector_runs", {}).items():
        rates = [h / n for h, n in runs if n >= 30]
        if rates:
            out[f"sector:{target}"] = rates
    return out


def lower_is_better(key: str) -> bool:
    return key in DRILLS and not DRILLS[key].higher_is_better


def discipline_name(key: str) -> str:
    if key == "x01":
        return "X01-Average"
    return targets.label(key[7:]) if key.startswith("sector:") else DRILLS[key].name


@dataclass
class Star:
    key: str
    value: float
    before: float | None              # geschlagener Durchschnitt (None = Premiere)


def stars(days: list[Day]) -> dict[date, list[Star]]:
    """Pro Tag und Disziplin ein Stern, wenn das beste Ergebnis den Schnitt der letzten 10 davor schlägt."""
    past: dict[str, list[float]] = {}
    out: dict[date, list[Star]] = {}
    for d in days:
        for key, vals in _results(d.data).items():
            low, old = lower_is_better(key), past.get(key, [])
            best = min(vals) if low else max(vals)
            mean = sum(old) / len(old) if old else None
            if mean is None or (best < mean - 1e-9 if low else best > mean + 1e-9):
                out.setdefault(d.day, []).append(Star(key, best, mean))
            past[key] = (old + vals)[-LAST:]
    return out


@dataclass
class Challenge:
    """Was es heute in einer Disziplin zu schlagen gibt."""
    mean: float | None                # Schnitt der letzten 10 Ergebnisse vor heute
    record: float | None
    today: float | None               # bestes Ergebnis heute
    won: bool


def challenge(key: str, days: list[Day], today: date) -> Challenge:
    before = [v for d in days if d.day < today for v in _results(d.data).get(key, [])]
    now = [v for d in days if d.day == today for v in _results(d.data).get(key, [])]
    low = lower_is_better(key)
    pick = min if low else max
    mean = sum(before[-LAST:]) / len(before[-LAST:]) if before else None
    best = pick(now) if now else None
    won = best is not None and (mean is None or (best < mean - 1e-9 if low else best > mean + 1e-9))
    return Challenge(mean, pick(before) if before else None, best, won)


# --- Abzeichen ------------------------------------------------------------------------------
ONE = {"Sterne": "Stern", "Tage": "Tag", "Wochen": "Woche", "Legs": "Leg", "Siege": "Sieg", "Pokale": "Pokal", "Darts": "Dart"}


@dataclass(frozen=True)
class Badge:
    key: str
    icon: str
    name: str
    unit: str
    tiers: tuple[int, ...]
    info: str
    lower: bool = False               # kleiner ist besser (bestes Leg, Around the Clock)

    def fmt(self, v: float) -> str:
        if self.unit == "Ø":
            return f"Ø {v:.0f}"
        unit = ONE.get(self.unit, self.unit) if round(v) == 1 else self.unit
        return f"{v:,.0f}".replace(",", ".") + (f" {unit}" if unit else "")


BADGES = (
    Badge("stars", "⭐", "Sternesammler", "Sterne", (1, 5, 10, 25, 50, 100, 200, 350, 500),
          "Einen Stern gibt es, wenn du deinen eigenen Schnitt der letzten 10 Ergebnisse schlägst"),
    Badge("darts", "🎯", "Dauerwerfer", "Darts", (100, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000),
          "Alle geworfenen Darts"),
    Badge("days", "📅", "Dranbleiber", "Tage", (1, 3, 7, 14, 30, 50, 100, 150, 200),
          f"Trainingstage mit mindestens {progress.TRAINED_MIN} Darts"),
    Badge("weeks", "🗓️", "Wochenheld", "Wochen", (1, 2, 4, 8, 12, 26, 40, 52), "Wochen, in denen du dein Wochenziel "
          "erreicht hast"),
    Badge("legs", "🏁", "Ausmacher", "Legs", (1, 5, 10, 25, 50, 100, 250, 500, 1000), "Selbst gecheckte Legs im X01"),
    Badge("leg", "⚡", "Schnellstes Leg", "Darts", (60, 50, 45, 40, 36, 33, 30, 27, 24, 21, 18, 15),
          "Wenigste Darts für ein Leg 501", True),
    Badge("finish", "💥", "Höchstes Finish", "", (10, 20, 32, 40, 50, 60, 80, 100, 121, 140, 170),
          "Dein höchstes Checkout im X01"),
    Badge("tons", "💯", "Hunderter", "Mal", (1, 5, 10, 25, 50, 100, 250, 500, 1000), "Aufnahmen mit 100 oder mehr Punkten "
          "im X01"),
    Badge("ton40", "🔥", "140 und mehr", "Mal", (1, 3, 10, 25, 50, 100, 250), "Aufnahmen mit 140 oder mehr Punkten im X01"),
    Badge("max180", "👑", "180", "Mal", (1, 3, 10, 25, 50, 100), "Maximum im X01"),
    Badge("wins", "⚔️", "Siege", "Siege", (1, 3, 5, 10, 25, 50, 100, 200), "Gewonnene Matches gegen Bots (ab Best of 3)"),
    Badge("bot", "🤖", "Stärkster Gegner", "Ø", (20, 25, 30, 33, 36, 39, 42, 45, 50, 55, 60, 65, 70, 80, 90),
          "Stärkster Bot, den du in einem Match ab Best of 3 geschlagen hast"),
    Badge("ladder", "🪜", "Finish-Leiter", "", (12, 20, 32, 42, 52, 62, 72, 82, 92, 102, 112, 122),
          "Höchstes Finish auf der Finish-Leiter"),
    Badge("atc", "🕐", "Around the Clock", "Darts", (80, 65, 55, 48, 42, 38, 34, 30, 27, 24, 21),
          "Wenigste Darts von der 1 bis zum Bull", True),
    Badge("jdc", "🥋", "JDC Challenge", "Punkte", (150, 300, 450, 600, 700, 850, 1000, 1250, 1500), "Bestes Ergebnis; ab "
          "150 Punkten wechselt bis 850 jeweils die Stufe"),
    Badge("cups", "🏆", "Turniersiege", "Pokale", (1, 2, 3, 5, 10, 25), "Gewonnene Turniere"),
)


@dataclass
class BadgeState:
    badge: Badge
    value: float | None
    dates: list[date]                  # wann welche Stufe erreicht wurde

    @property
    def tier(self) -> int:
        return len(self.dates)

    @property
    def next(self) -> int | None:
        return self.badge.tiers[self.tier] if self.tier < len(self.badge.tiers) else None

    @property
    def fraction(self) -> float:
        if self.next is None:
            return 1.0
        if not self.value:
            return 0.0
        return min(1.0, self.next / self.value if self.badge.lower else self.value / self.next)

    @property
    def missing_text(self) -> str:
        b = self.badge
        if self.next is None:
            return "Höchste Stufe erreicht"
        if not self.value:
            return f"Erste Stufe: {b.fmt(self.next)}"
        if b.lower or b.key in ("finish", "bot", "ladder", "jdc"):
            return f"Nächste Stufe: {self.next if b.unit != 'Ø' else b.fmt(self.next)}"
        return f"Noch {self.next - self.value:,.0f} bis {self.next:,.0f}".replace(",", ".")


def badges(days: list[Day], per_week: int, cups: list[date] | None = None) -> list[BadgeState]:
    val: dict[str, float] = {}
    states = {b.key: BadgeState(b, None, []) for b in BADGES}
    star_days, weeks, cups = stars(days), {}, sorted(cups or [])

    def add(key: str, n: float) -> None:
        val[key] = val.get(key, 0) + n

    def best(key: str, v: float | None) -> None:
        if v:
            low = states[key].badge.lower
            val[key] = v if key not in val else min(val[key], v) if low else max(val[key], v)

    def award(day: date) -> None:
        for key, v in val.items():
            st = states[key]
            st.value = v
            while st.next is not None and v and (v <= st.next if st.badge.lower else v >= st.next):
                st.dates.append(day)

    for d in days:
        x, xa = d.data.get("x01", {}), d.data.get("x01_all", {})
        add("darts", d.darts)
        add("stars", len(star_days.get(d.day, [])))
        if d.trained:
            add("days", 1)
            wk = progress.week_start(d.day)
            weeks[wk] = weeks.get(wk, 0) + 1
            if weeks[wk] == per_week:
                add("weeks", 1)
        add("legs", xa.get("legs", 0))
        add("tons", xa.get("tons", 0) + xa.get("ton40", 0) + xa.get("max180", 0))
        add("ton40", xa.get("ton40", 0) + xa.get("max180", 0))
        add("max180", xa.get("max180", 0))
        best("leg", x.get("best_leg"))
        best("finish", xa.get("highest_finish"))
        for m in d.data.get("matches", []):
            if m["won"] and m["legs"][0] >= 2:
                add("wins", 1)
                best("bot", m.get("bot"))
        for key in ("ladder", "atc", "jdc"):
            scores = d.data.get("drills", {}).get(key, [])
            if scores:
                best(key, min(scores) if states[key].badge.lower else max(scores))
        n = sum(1 for c in cups if c <= d.day)
        if n:
            val["cups"] = n
        award(d.day)
    return list(states.values())


def nearest_badge(states: list[BadgeState]) -> BadgeState | None:
    """Das Abzeichen, dem am wenigsten fehlt."""
    open_ = [s for s in states if s.next is not None and s.value]
    return max(open_, key=lambda s: s.fraction, default=None)


# --- Was ist neu? ---------------------------------------------------------------------------
@dataclass
class News:
    icon: str
    title: str
    text: str = ""
    big: bool = False


@dataclass
class Snapshot:
    standing: Standing
    badges: list[BadgeState]
    stars: dict[date, list[Star]]
    bests: dict[str, str]

    @property
    def star_count(self) -> int:
        return sum(len(s) for s in self.stars.values())


def snapshot(days: list[Day], per_week: int, cups: list[date] | None = None, start_avg: float = 35.0) -> Snapshot:
    return Snapshot(standing(days, start_avg), badges(days, per_week, cups), stars(days),
                    {b.name: b.value for b in progress.personal_bests(days)})


def fmt_result(key: str, v: float) -> str:
    if key == "x01":
        return f"Ø {v:.1f}".replace(".", ",")
    if key.startswith("sector:"):
        return f"{v:.0%}".replace("%", " %")
    return f"{v:.0f}"


def news(old: Snapshot, new: Snapshot, today: date) -> list[News]:
    """Was seit `old` dazugekommen ist – das Wichtigste zuerst."""
    out: list[News] = []
    a, b = old.standing, new.standing
    if b.index is not None and a.index is None:
        out.append(News("🏅", f"Dein Startlevel: {b.name}", b.goal_text, True))
    elif b.index is not None and b.index > a.index:
        out.append(News("🏅", f"Neues Level: {b.name}!", f"Dein Stand: Ø {b.now:.1f}. ".replace(".", ",", 1) + b.goal_text, True))
    for s0, s1 in zip(old.badges, new.badges):
        if s1.tier > s0.tier:
            b_ = s1.badge
            out.append(News(b_.icon, f"Abzeichen: {b_.name}", f"Stufe {s1.tier}: {b_.fmt(b_.tiers[s1.tier - 1])}"))
    for name, value in new.bests.items():
        before = old.bests.get(name, "–")
        if value != before and before != "–" and not name.startswith("Meiste"):
            out.append(News("📈", f"Neuer Rekord: {name}", f"{value} (bisher {before})"))
    had = {s.key for s in old.stars.get(today, [])}
    for s in new.stars.get(today, []):
        if s.key not in had:
            text = ("Erstes Ergebnis: " + fmt_result(s.key, s.value) if s.before is None else
                    f"{fmt_result(s.key, s.value)} – dein Schnitt war {fmt_result(s.key, s.before)}")
            out.append(News("⭐", f"Stern: {discipline_name(s.key)}", text))
    return out
