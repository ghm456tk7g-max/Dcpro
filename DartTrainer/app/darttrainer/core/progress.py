"""Tageswerte: jeder Trainingstag wird aus den gespeicherten Darts berechnet und in der Tabelle `daily` abgelegt.

Grundlage sind immer die einzelnen Darts, nicht die Spielergebnisse – auch abgebrochene Spiele zählen also mit.
Ein Tag wird neu berechnet, sobald sich an seinen Darts etwas geändert hat (Signatur). Eine Session zählt zu dem
Tag, an dem sie begonnen hat.
"""
from __future__ import annotations

import csv
import json
import os
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from . import x01
from .drills import DRILLS

VERSION = 2                  # erhöhen, wenn sich die Berechnung ändert -> alle Tage werden neu berechnet
GAP_MAX_S = 120              # längere Pausen zählen nicht als Trainingszeit
TRAINED_MIN = 30             # ab so vielen Darts gilt ein Tag als Trainingstag


def hit_by_code(target: str, segment: str) -> bool:
    """Ziel getroffen? Nach Feld-Codes (auch für Darts ohne Position, z. B. „Miss“)."""
    if target in ("BULL", "SB"):
        return segment in ("SB", "DB")
    if target.isdigit():
        return segment[1:] == target and segment[0] in "SDT"
    return segment == target


def _seconds(a: str, b: str) -> float:
    return (datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds()


def compute_day(rows) -> dict:
    """rows: (session_id, mode, options, leg, visit, segment, target, thrown_at, started_at) in Wurfreihenfolge."""
    sessions: dict[int, list] = {}
    for r in rows:
        sessions.setdefault(r[0], []).append(r)
    day: dict = {"darts": len(rows), "minutes": 0.0, "modes": {}, "targets": {}, "drills": {}, "sector": {},
                 "sector_runs": {}, "dbl": [0, 0], "t20": [0, 0], "trp": [0, 0], "n20": [0, 0], "legs_played": 0, "matches": [], "qs_matches": 0}
    official, every = x01.X01Stats(), x01.X01Stats()
    seconds = 0.0
    for lst in sessions.values():
        _, mode, options, *_ = lst[0]
        opts = json.loads(options or "{}")
        res = opts.get("result") or {}
        day["modes"][mode] = day["modes"].get(mode, 0) + len(lst)
        # Trainingszeit: Abstände zwischen den Darts, lange Pausen gekappt
        times = [lst[0][8]] + [r[7] for r in lst]
        seconds += sum(min(GAP_MAX_S, max(0.0, _seconds(a, b))) for a, b in zip(times, times[1:]))
        for r in lst:
            seg, tgt = r[5], r[6]
            if tgt in ("T20", "20"):                 # Scoring auf die 20: zählt die Zahl, egal welcher Ring
                day["n20"][0] += hit_by_code("20", seg)
                day["n20"][1] += 1
            if not tgt or tgt[0] not in "DTB" and tgt != "SB":
                continue
            hit = hit_by_code(tgt, seg)
            t = day["targets"].setdefault("BULL" if tgt == "SB" else tgt, [0, 0])
            t[0] += hit
            t[1] += 1
            for key, match in (("dbl", tgt[0] == "D"), ("trp", tgt[0] == "T"), ("t20", tgt == "T20")):
                if match:
                    day[key][0] += hit
                    day[key][1] += 1
        if mode == "sector":
            tgt = opts.get("target") or lst[0][6]
            if tgt:
                day["sector"][tgt] = day["sector"].get(tgt, 0) + len(lst)
                day["sector_runs"].setdefault(tgt, []).append([sum(hit_by_code(tgt, r[5]) for r in lst), len(lst)])
        elif mode == "x01":
            s = x01.X01Settings(int(opts.get("start", 501)), opts.get("out", "double"), bool(opts.get("double_in")))
            st = x01.compute_stats(x01.rebuild_visits([(r[3], r[4], r[5], r[6]) for r in lst], s), s)
            every.add(st)
            if s.start >= 501 and s.out == "double" and not s.double_in:
                official.add(st)
            legs = res.get("legs")
            last_leg = max(r[3] for r in lst)
            # ohne Endergebnis (abgebrochen): alle Legs vor dem letzten sind gespielt
            played = sum(legs) if legs else max(last_leg - 1, st.legs)
            day["legs_played"] += played
            if legs and opts.get("bot"):
                day["matches"].append({"won": bool(res.get("won")), "legs": legs, "avg": round(st.average, 1),
                                       "bot": opts.get("bot"), "event": opts.get("event")})
            if opts.get("event") == "qschool" and legs:
                day["qs_matches"] += 1
        elif mode in DRILLS and res.get("finished") and res.get("variant") in (None, next(iter(DRILLS[mode].variants))):
            day["drills"].setdefault(mode, []).append(res["score"])
    day["minutes"] = round(seconds / 60, 1)
    day["x01"] = _stats_dict(official)
    day["x01_all"] = _stats_dict(every)
    return day


_FIELDS = ("darts", "points", "first9_points", "first9_darts", "checkout_attempts", "checkouts", "highest_finish",
           "best_leg", "tons", "ton40", "max180", "legs")


def _stats_dict(st: x01.X01Stats) -> dict:
    return {f: getattr(st, f) for f in _FIELDS}


def stats_of(d: dict) -> x01.X01Stats:
    return x01.X01Stats(**{k: v for k, v in d.items() if k in _FIELDS})


@dataclass
class Day:
    day: date
    data: dict = field(default_factory=dict)

    @property
    def darts(self) -> int:
        return self.data.get("darts", 0)

    @property
    def trained(self) -> bool:
        return self.darts >= TRAINED_MIN


def refresh(db) -> int:
    """Tageswerte aktualisieren: nur Tage, deren Darts sich geändert haben. Gibt die Anzahl neuer Tage zurück."""
    current = {r[0]: f"{VERSION}|{r[1]}|{r[2]}|{r[3]}|{r[4]}|{r[5]}" for r in db.rows(
        "SELECT date(s.started_at), COUNT(*), MAX(t.id), SUM(t.score), SUM(t.corrected), "
        "(SELECT SUM(LENGTH(options)) FROM sessions x WHERE date(x.started_at)=date(s.started_at)) "
        "FROM throws t JOIN sessions s ON s.id=t.session_id GROUP BY date(s.started_at)")}
    stored = dict(db.rows("SELECT day, signature FROM daily"))
    for d in stored.keys() - current.keys():
        db.execute("DELETE FROM daily WHERE day=?", (d,))
    changed = [d for d, sig in current.items() if stored.get(d) != sig]
    for d in changed:
        nxt = (date.fromisoformat(d) + timedelta(days=1)).isoformat()
        rows = db.rows("SELECT t.session_id, s.mode, s.options, t.leg, t.visit, t.segment, t.target, t.thrown_at, "
                       "s.started_at FROM throws t JOIN sessions s ON s.id=t.session_id "
                       "WHERE s.started_at>=? AND s.started_at<? ORDER BY t.id", (d, nxt))
        db.execute("INSERT INTO daily(day, signature, data) VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET "
                   "signature=excluded.signature, data=excluded.data, updated_at=datetime('now','localtime')",
                   (d, current[d], json.dumps(compute_day(rows))))
    return len(changed)


def load(db) -> list[Day]:
    """Alle Trainingstage (aktualisiert), älteste zuerst."""
    refresh(db)
    return [Day(date.fromisoformat(d), json.loads(data)) for d, data in
            db.rows("SELECT day, data FROM daily ORDER BY day")]


# --- Kennzahlen --------------------------------------------------------------------
@dataclass(frozen=True)
class Metric:
    key: str
    name: str
    unit: str = ""                 # "" | "%" | "min"
    decimals: int = 1
    info: str = ""
    lower: bool = False            # kleiner ist besser
    min_weight: float = 1          # so viele Darts/Spiele braucht ein Tag, um als Punkt zu zählen

    def parts(self, d: dict) -> tuple[float, float]:
        """(Summe, Gewicht) eines Tages; Wert = Summe / Gewicht. So wird über Tage richtig gewichtet."""
        x = d.get("x01", {})
        if self.key == "avg":
            return 3 * x.get("points", 0), x.get("darts", 0)
        if self.key == "first9":
            return 3 * x.get("first9_points", 0), x.get("first9_darts", 0)
        if self.key == "checkout":
            return 100 * x.get("checkouts", 0), x.get("checkout_attempts", 0)
        if self.key in ("dbl", "t20", "n20"):
            return 100 * d.get(self.key, [0, 0])[0], d.get(self.key, [0, 0])[1]
        if self.key in DRILLS:
            lst = d.get("drills", {}).get(self.key, [])
            return sum(lst), len(lst)
        return (d.get(self.key, 0), 1) if d.get("darts") else (0, 0)

    def value(self, d: dict) -> float | None:
        s, w = self.parts(d)
        return s / w if w >= self.min_weight else None

    def fmt(self, v: float | None) -> str:
        if v is None:
            return "–"
        text = f"{v:,.{self.decimals}f}".replace(",", " ").replace(".", ",").replace(" ", ".")
        return text + {"%": " %", "min": " min"}.get(self.unit, "")

    def fmt_diff(self, v: float) -> str:
        """Unterschied: bei Quoten in Prozentpunkten."""
        return self.fmt(v).replace(" %", " %-Punkte")


METRICS: dict[str, Metric] = {m.key: m for m in (
    Metric("avg", "X01-Average", info="3-Dart-Average in 501/701 Double Out, alle Legs des Tages", min_weight=45),
    Metric("first9", "First 9", info="Average der ersten 9 Darts je Leg – dein Scoring", min_weight=18),
    Metric("n20", "20er-Feld", "%", 0, "So oft triffst du die 20, wenn du auf sie zielst (egal ob Single oder Triple)",
           min_weight=30),
    Metric("t20", "Triple 20", "%", 0, "Treffer pro Dart auf T20, Sektor-Training und X01", min_weight=30),
    Metric("dbl", "Doppelquote", "%", 0, "Treffer pro Dart auf Doppel, alle Spiele zusammen", min_weight=15),
    Metric("checkout", "Checkout-Quote", "%", 0, "Treffer pro Dart aufs Finish-Doppel im X01", min_weight=5),
    Metric("atc", "Around the Clock", "", 0, "Darts von der 1 bis zum Bull, Tagesschnitt – weniger ist besser", True),
    Metric("ladder", "Finish-Leiter", "", 0, "Höchstes Finish auf der Leiter, Tagesschnitt"),
    Metric("jdc", "JDC Challenge", "", 0, "Tagesschnitt aller vollständigen Spiele"),
    Metric("bobs27", "Bob's 27", "", 0, "Tagesschnitt aller Spiele"),
    Metric("catch40", "Catch 40", "", 0, "Tagesschnitt aller vollständigen Spiele"),
    Metric("darts", "Darts pro Trainingstag", "", 0, "Umfang"),
    Metric("minutes", "Trainingszeit", "min", 0, "Reine Wurfzeit ohne lange Pausen"),
)}


def aggregate(days: list[Day], metric: Metric, start: date, end: date) -> float | None:
    """Gewichteter Wert über einen Zeitraum (beide Grenzen einschließlich)."""
    s = w = 0.0
    for d in days:
        if start <= d.day <= end:
            a, b = metric.parts(d.data)
            s, w = s + a, w + b
    return s / w if w >= metric.min_weight else None


def rolling(days: list[Day], metric: Metric, window: int) -> list[tuple[date, float]]:
    """Gleitender Durchschnitt (gewichtet) an jedem Tag, der einen Wert hat."""
    out, parts = [], [(d.day, *metric.parts(d.data)) for d in days]
    lo, s, w = 0, 0.0, 0.0
    for day, a, b in parts:
        s, w = s + a, w + b
        while parts[lo][0] <= day - timedelta(days=window):
            s, w, lo = s - parts[lo][1], w - parts[lo][2], lo + 1
        if b >= metric.min_weight and w > 0:
            out.append((day, s / w))
    return out


def form(days: list[Day], metric: Metric, today: date) -> float | None:
    """Aktuelle Form: die letzten 14 Tage, sonst die letzten 42 Tage."""
    for span in (14, 42):
        v = aggregate(days, metric, today - timedelta(days=span - 1), today)
        if v is not None:
            return v
    return None


def trend_per_week(days: list[Day], metric: Metric, today: date, span: int = 56) -> float | None:
    """Steigung pro Woche (gewichtete Regressionsgerade); None, wenn die Daten dafür nicht reichen."""
    pts = [((d.day - today).days, *metric.parts(d.data)) for d in days if (today - d.day).days < span]
    pts = [(x, s / w, w) for x, s, w in pts if w >= metric.min_weight]
    if len(pts) < 8 or pts[-1][0] - pts[0][0] < 21:
        return None
    sw = sum(w for *_, w in pts)
    mx, my = sum(x * w for x, _, w in pts) / sw, sum(y * w for _, y, w in pts) / sw
    var = sum(w * (x - mx) ** 2 for x, _, w in pts)
    return 7 * sum(w * (x - mx) * (y - my) for x, y, w in pts) / var if var else None


# --- Serien und Bestleistungen --------------------------------------------------------
def week_start(d: date) -> date:
    return d - timedelta(days=d.weekday())


def trained_days_in_week(days: list[Day], d: date) -> int:
    ws = week_start(d)
    return sum(1 for x in days if x.trained and ws <= x.day < ws + timedelta(days=7))


def streaks(days: list[Day], today: date, per_week: int) -> tuple[int, int]:
    """(Tage in Folge, Wochen in Folge mit erreichtem Wochenziel). Heute/diese Woche darf noch offen sein."""
    trained = {d.day for d in days if d.trained}
    cur, n_days = today if today in trained else today - timedelta(days=1), 0
    while cur in trained:
        n_days, cur = n_days + 1, cur - timedelta(days=1)
    counts: dict[date, int] = {}
    for d in trained:
        counts[week_start(d)] = counts.get(week_start(d), 0) + 1
    wk, n_weeks = week_start(today), 0
    if counts.get(wk, 0) < per_week:
        wk -= timedelta(days=7)
    while counts.get(wk, 0) >= per_week:
        n_weeks, wk = n_weeks + 1, wk - timedelta(days=7)
    return n_days, n_weeks


@dataclass
class Best:
    name: str
    value: str
    day: date | None


def personal_bests(days: list[Day]) -> list[Best]:
    best: dict[str, tuple[float, date]] = {}

    def offer(key: str, value, day: date, lower: bool = False) -> None:
        if value and (key not in best or (value < best[key][0] if lower else value > best[key][0])):
            best[key] = (value, day)

    for d in days:
        x, xa = d.data.get("x01", {}), d.data.get("x01_all", {})
        for m in d.data.get("matches", []):
            if sum(m["legs"]) >= 3:
                offer("match", m["avg"], d.day)
        offer("avg", METRICS["avg"].value(d.data) if x.get("legs", 0) >= 3 else None, d.day)
        offer("leg", x.get("best_leg"), d.day, lower=True)
        offer("finish", xa.get("highest_finish"), d.day)
        offer("180", xa.get("max180"), d.day)
        offer("darts", d.darts, d.day)
        for key, scores in d.data.get("drills", {}).items():
            low = not DRILLS[key].higher_is_better
            offer(key, min(scores) if low else max(scores), d.day, lower=low)
    names = [("match", "Bester Match-Average", "{:.1f}"), ("avg", "Bester Tages-Average (ab 3 Legs)", "{:.1f}"),
             ("leg", "Bestes Leg (501)", "{:.0f} Darts"), ("finish", "Höchstes Finish", "{:.0f}"),
             ("180", "Meiste 180er an einem Tag", "{:.0f}"), ("bobs27", "Bob's 27", "{:.0f} Punkte"),
             ("ladder", "Finish-Leiter", "{:.0f}"), ("catch40", "Catch 40", "{:.0f} Punkte"), ("jdc", "JDC Challenge", "{:.0f} Punkte"),
             ("atc", "Around the Clock", "{:.0f} Darts"), ("darts", "Meiste Darts an einem Tag", "{:.0f}")]
    return [Best(n, fmt.format(best[k][0]).replace(".", ",") if k in best else "–", best[k][1] if k in best else None)
            for k, n, fmt in names]


# --- Export -----------------------------------------------------------------------------
def export_csv(days: list[Day], path: str, notes: dict[str, str] | None = None) -> None:
    """Tageswerte als CSV für (deutsches) Excel: Semikolon, Dezimalkomma."""
    notes = notes or {}
    known = {d.day.isoformat() for d in days}          # auch trainingsfreie Tage mit Notiz aufführen
    days = sorted(days + [Day(date.fromisoformat(k)) for k in notes if k not in known], key=lambda d: d.day)
    cols = list(METRICS.values())
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["Datum"] + [m.name + (f" ({m.unit})" if m.unit else "") for m in cols]
                   + ["Legs gewonnen", "180er", "140+", "100+", "Höchstes Finish", "Bestes Leg", "Notiz"])
        for d in days:
            xa = d.data.get("x01_all", {})
            vals = [m.value(d.data) for m in cols]
            w.writerow([d.day.strftime("%d.%m.%Y")]
                       + ["" if v is None else f"{v:.{max(m.decimals, 1)}f}".replace(".", ",")
                          for m, v in zip(cols, vals)]
                       + [xa.get("legs", 0), xa.get("max180", 0), xa.get("ton40", 0), xa.get("tons", 0),
                          xa.get("highest_finish") or "", d.data.get("x01", {}).get("best_leg") or "",
                          notes.get(d.day.isoformat(), "")])
    os.replace(tmp, path)


def notes(db) -> dict[str, str]:
    return dict(db.rows("SELECT day, text FROM notes"))


def set_note(db, day: date, text: str) -> None:
    if text.strip():
        db.execute("INSERT INTO notes(day, text) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET text=excluded.text",
                   (day.isoformat(), text.strip()))
    else:
        db.execute("DELETE FROM notes WHERE day=?", (day.isoformat(),))
