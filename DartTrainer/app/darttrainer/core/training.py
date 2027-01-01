"""Täglicher Trainingsplan auf deinem Niveau und K.-o.-Turniere gegen Bots.

Es gibt keine Termine und keinen Druck von außen: Der Plan richtet sich nach deinem aktuellen Average, den schwächsten
Doppeln und der Zeit, die du hast. Jeder Block bekommt einen Wert zum Schlagen – deinen eigenen Schnitt.
"""
from __future__ import annotations

import json
import math
import random
from dataclasses import asdict, dataclass, field
from datetime import date

from . import levels, progress, targets
from .progress import Day

CONFIG_VERSION = 2


# --- Einstellungen ------------------------------------------------------------------
@dataclass
class Config:
    start_avg: float = 35.0        # eigene Angabe, gilt nur, bis genug 501-Darts gemessen sind
    days_per_week: int = 4
    minutes: int = 45
    version: int = CONFIG_VERSION


def load_config(db, today: date) -> Config:
    raw = db.get("qschool") or {}
    cfg = Config(**{k: v for k, v in raw.items() if k in Config.__dataclass_fields__})
    if raw.get("version") != CONFIG_VERSION:
        # Version 1.0.0 gab 5 Tage zu 90 Minuten vor; selbst gewählte Werte bleiben
        if raw.get("days_per_week") == 5 and raw.get("minutes") == 90:
            cfg.days_per_week, cfg.minutes = Config.days_per_week, Config.minutes
        cfg.version = CONFIG_VERSION
        db.execute("DELETE FROM plans WHERE day>=?", (today.isoformat(),))
        save_config(db, cfg)
    return cfg


def save_config(db, cfg: Config) -> None:
    db.set("qschool", asdict(cfg))


# --- Tagesplan ----------------------------------------------------------------------------
DARTS_PER_MIN = 6.5
IMPORTANT_DOUBLES = ["D16", "D20", "D8", "D10", "D18", "D12", "D4", "D6", "D14", "D2"]


def leg_minutes(avg: float) -> float:
    """Dauer eines Legs gegen den Bot: eigene Darts plus kurze Bot-Aufnahmen."""
    return 1503 / max(avg, 15) / DARTS_PER_MIN * 1.17


@dataclass
class Block:
    kind: str                  # "sector" | "drill" | "x01" | "cup"
    title: str
    why: str
    goal: int                  # Darts, Spiele, Legs bzw. Matches
    minutes: int
    target: str = ""           # Ziel (sector) bzw. Schlüssel des Trainingsspiels (drill)
    bot: int = 0
    legs_to_win: int = 2

    def done(self, d: dict) -> int:
        if self.kind == "sector":
            return d.get("sector", {}).get(self.target, 0)
        if self.kind == "drill":
            return len(d.get("drills", {}).get(self.target, []))
        if self.kind == "cup":
            return d.get("qs_matches", 0)
        return d.get("legs_played", 0)

    @property
    def unit(self) -> str:
        return {"sector": "Darts", "drill": "Spiele" if self.goal > 1 else "Spiel",
                "x01": "Legs" if self.goal > 1 else "Leg", "cup": "Matches" if self.goal > 1 else "Match"}[self.kind]

    @property
    def discipline(self) -> str:
        """Schlüssel für Sterne und Vergleichswerte."""
        return {"sector": f"sector:{self.target}", "drill": self.target}.get(self.kind, "x01")


def beat_text(block: Block, c: levels.Challenge) -> str:
    """„Zu schlagen“-Zeile eines Blocks."""
    key, low = block.discipline, levels.lower_is_better(block.discipline)
    if c.won:
        was = "" if c.mean is None else f" – dein Schnitt war {levels.fmt_result(key, c.mean)}"
        return f"⭐ {levels.fmt_result(key, c.today)}{was}"
    if c.mean is None:
        return "☆ Premiere: Das erste Ergebnis bringt einen Stern"
    if key == "x01":
        goal = f"mehr als {levels.fmt_result(key, c.mean)}"
    elif key.startswith("sector:"):
        goal = f"{min(block.goal, math.floor(c.mean * block.goal + 1e-6) + 1)} Treffer mit {block.goal} Darts"
    elif low:
        goal = f"höchstens {math.ceil(c.mean - 1e-6) - 1} Darts"
    else:
        goal = f"mindestens {math.floor(c.mean + 1e-6) + 1}" + (" Punkte" if key != "ladder" else "")
    rec = f" · Rekord {levels.fmt_result(key, c.record)}" if c.record is not None else ""
    now = f" · heute {levels.fmt_result(key, c.today)}" if c.today is not None else ""
    return f"☆ Zu schlagen: {goal}{rec}{now}"


def live_text(block: Block, c: levels.Challenge) -> str:
    """Dasselbe während des Werfens: auch nach geholtem Stern bleibt ein Ziel, der Rekord."""
    if not c.won:
        return beat_text(block, c)
    key = block.discipline
    better = min if levels.lower_is_better(key) else max
    record = c.today if c.record is None else better(c.record, c.today)
    return f"⭐ Stern für heute hast du schon · Rekord {levels.fmt_result(key, record)}"


@dataclass
class Plan:
    day: str
    title: str
    intro: str
    blocks: list[Block] = field(default_factory=list)
    rest: bool = False                 # Wochenziel erreicht: alles ist Bonus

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
    name = f"das {targets.label(target)}" if target.isdigit() else targets.label(target)
    return Block("sector", f"{darts} Darts auf {name}", why, darts, round(darts / DARTS_PER_MIN), target)


def _drill(key: str, why: str, avg: float) -> Block:
    name = {"bobs27": "Bob's 27", "catch40": "Catch 40", "jdc": "JDC Challenge", "atc": "Around the Clock",
            "ladder": "Finish-Leiter"}[key]
    darts = {"bobs27": 50, "catch40": 200, "jdc": 57, "atc": levels.benchmark(avg)["atc"], "ladder": 47}[key]
    return Block("drill", name, why, 1, max(3, round(darts / DARTS_PER_MIN)), key)


def _x01(legs: int, bot: int, legs_to_win: int, avg: float, why: str) -> Block:
    return Block("x01", f"X01: {legs} {'Legs' if legs > 1 else 'Leg'} gegen Bot Ø {bot}",
                 f"{why} 501 Double Out, Best of {2 * legs_to_win - 1}.", legs, round(legs * leg_minutes(avg)), bot=bot,
                 legs_to_win=legs_to_win)


def next_rival(days: list[Day], avg: float) -> int:
    """Der nächste Bot auf deiner Liste: etwas stärker als der stärkste besiegte, aber nie weit über deinem Stand."""
    beaten = [m["bot"] for d in days for m in d.data.get("matches", []) if m["won"] and m["legs"][0] >= 2 and m.get("bot")]
    return bot_level(min(max(beaten, default=avg - 3) + 2, avg + 4))


def bot_level(avg: float) -> int:
    return int(min(100, max(18, round(avg))))


def make_plan(cfg: Config, days: list[Day], today: date) -> Plan:
    iso = today.isoformat()
    before = [d for d in days if d.day < today]
    st = levels.standing(before, cfg.start_avg)
    avg = st.now if st.now is not None else cfg.start_avg
    warm = _drill("atc", "Zum Einwerfen: jede Zahl einmal, dann Bull.", avg)
    ladder = _drill("ladder", "Finishes, die sich deinem Können anpassen.", avg)
    done_week = progress.trained_days_in_week(before, today)
    if done_week >= cfg.days_per_week:
        return Plan(iso, "Bonustag", f"Wochenziel geschafft: {done_week} Trainingstage! Heute ist alles freiwillig. Pause "
                    "ist auch Training – oder du holst dir noch einen Stern.", [warm, ladder], rest=True)

    minutes, weak = cfg.minutes, weak_doubles(before, today)
    bot, rival = bot_level(avg - 1), next_rival(before, avg)
    d1 = _sector(weak[0], 33, "Zurzeit dein schwächstes wichtiges Doppel.")
    d2 = _sector(weak[1], 33, "Zweitschwächstes wichtiges Doppel.")
    jdc = _drill("jdc", "Test für alles: immer gleich, deshalb gut vergleichbar.", avg)
    t20 = _sector("T20", 66 if avg < 60 else 99, "Gruppieren: erst der Rhythmus, dann das Triple.")

    if st.now is None:
        legs = max(3, round((minutes - warm.minutes) / leg_minutes(avg)))
        missing = math.ceil(max(0, levels.FORM_MIN - st.measured) / (1503 / max(avg, 15)))
        return Plan(iso, "Dein Startlevel", f"Spiel ganz normal. Nach ungefähr {max(1, missing)} Legs steht fest, auf welchem "
                    "Level du startest. Ab dann geht es nur noch darum, dich selbst zu schlagen.",
                    [warm, _x01(legs, bot, 2, avg, "Gegner auf deinem Niveau.")])

    # Ablauf über die Trainingstage (nicht Wochentage): so kommt jedes Thema gleich oft dran
    if avg < 45:
        f20 = _sector("20", 66, "Das große Feld zuerst: Wer oft die 20 trifft, hebt den Average am schnellsten.")
        f19 = _sector("19", 33, "Die 19 als Ausweichfeld, wenn die 20 zugestellt ist.")
        cycle = [("Scoring", [warm, f20], bot), ("Doppel", [warm, d1, ladder], bot), ("Kräftemessen", [warm], rival),
                 ("Test", [jdc], bot), ("Scoring", [warm, f20, f19], bot), ("Turnier", [warm], 0)]
    elif avg < 62:
        bob = _drill("bobs27", "Doppel unter Druck – ein Fehler kostet Punkte.", avg)
        cycle = [("Scoring", [warm, t20], bot), ("Finishing", [warm, ladder, d1], bot), ("Kräftemessen", [warm], rival),
                 ("Doppel", [warm, bob if avg >= 52 else d1, d2], bot), ("Test", [jdc], bot), ("Turnier", [warm], 0)]
    else:
        t19 = _sector("T19", 66, "Zweites Standbein, wenn die T20 zugestellt ist.")
        bob = _drill("bobs27", "Doppel unter Druck – ein Fehler kostet Punkte.", avg)
        c40 = _drill("catch40", "40 Finishes von 61 bis 100, die entscheiden Legs.", avg)
        cycle = [("Scoring", [warm, t20], bot), ("Finishing", [warm, c40 if minutes >= 75 else ladder], bot),
                 ("Kräftemessen", [warm], rival), ("Doppel", [warm, bob, d1], bot), ("Scoring", [t20, t19], bot),
                 ("Test", [jdc, bob], bot), ("Turnier", [warm], 0)]
    trained = sum(1 for d in before if d.trained)
    title, blocks, opp = cycle[trained % len(cycle)]
    # Zeitbudget: mindestens ein Drittel der Zeit wird gespielt
    chosen, used = [], 0.0
    for b in blocks:
        if used + b.minutes <= minutes * 0.67 or not chosen:
            chosen.append(b)
            used += b.minutes
    if title == "Turnier":
        chosen.append(Block("cup", "Turnier auf deinem Niveau", "Viertelfinale, Halbfinale, Finale, Best of 3 – auf der Seite "
                            "„Level & Erfolge“. Ein Sieg bringt einen Pokal.", 1, round(minutes - used)))
    else:
        ltw = 2 if avg < 50 or minutes < 60 else 3
        why = ("Der nächste Gegner auf deiner Liste." if title == "Kräftemessen" else "Gegner auf deinem Niveau.")
        legs = max(2, min(40, round((minutes - used) / leg_minutes(avg))))
        chosen.append(_x01(legs, opp, ltw, avg, why))
    intro = {"Scoring": "Heute geht es um Punkte: viele Darts ins gleiche Feld.",
             "Doppel": "Heute geht es ums Ausmachen: Doppel und kleine Finishes.",
             "Finishing": "Heute geht es ums Ausmachen: Finishes unter Druck.",
             "Kräftemessen": f"Heute wartet der Bot mit Ø {rival}. Schlag ihn, dann kommt der nächste.",
             "Test": "Heute wird gemessen – und verglichen mit deinem letzten Mal.",
             "Turnier": "Turniertag: drei Siege bis zum Pokal."}[title]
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


# --- Turniere ------------------------------------------------------------------------------
@dataclass
class Stage:
    key: str
    name: str
    legs_to_win: int
    rounds: list[str]
    averages: list[float]         # mittlere Gegnerstärke je Runde (Annahme, siehe README)
    success: str
    relative: bool = False        # averages gelten relativ zum eigenen Stand


STAGES = {
    "level": Stage("level", "Turnier auf deinem Niveau", 2, ["Viertelfinale", "Halbfinale", "Finale"], [-6, -3, 0],
                   "Turnier gewonnen!", relative=True),
    "first": Stage("first", "Q School, First Stage", 5, ["1. Runde", "2. Runde", "3. Runde", "4. Runde", "5. Runde"],
                   [73, 76, 79, 82, 84], "Letzte 16 – du stehst in der Final Stage!"),
    "final": Stage("final", "Q School, Final Stage", 6, ["Letzte 128", "Letzte 64", "Letzte 32", "Achtelfinale",
                                                         "Viertelfinale", "Halbfinale"],
                   [81, 84, 86, 88, 90, 91], "Im Finale des Tages – das ist die Tour Card!"),
}


@dataclass
class Tournament:
    stage: str
    opponents: list[float]
    results: list[dict] = field(default_factory=list)     # {"won", "legs": [du, Gegner], "average", "opp_average"}
    id: int | None = None
    started_at: str = ""
    ended_at: str | None = None

    @classmethod
    def new(cls, stage: str, avg: float = 35.0, rng: random.Random | None = None) -> "Tournament":
        rng = rng or random.Random()
        # Tagesform und Auslosung: jeder Gegner streut um die typische Stärke seiner Runde
        s = STAGES[stage]
        base, sd, low = (avg, 1.5, 17.0) if s.relative else (0.0, 4.5, 60.0)
        return cls(stage, [round(min(104.0, max(low, rng.gauss(base + a, sd))), 1) for a in s.averages])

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
    for tid, started, ended, data in db.rows("SELECT id, started_at, ended_at, data FROM tournaments ORDER BY id DESC"):
        raw = json.loads(data)
        out.append(Tournament(raw["stage"], raw["opponents"], raw["results"], tid, started, ended))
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


def cups(db) -> list[date]:
    """Tage, an denen ein Turnier gewonnen wurde."""
    return [date.fromisoformat((t.ended_at or t.started_at)[:10]) for t in tournaments(db) if t.passed]
