"""Lokaler Trainings-Coach: wertet die gespeicherten Darts aus und formuliert Tipps.

Alle Aussagen beruhen auf den exakten Board-Koordinaten (mm). Eine Tendenz wird nur gemeldet,
wenn sie statistisch gesichert ist (mittlere Abweichung > 2,5 Standardfehler) und groß genug ist,
um im Spiel etwas auszumachen. Richtungen sind so angegeben, wie du aufs Board schaust.
"""
from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field

import numpy as np

from ..core import board, targets
from ..core.progress import hit_by_code

MIN_DARTS = 15          # ab so vielen Darts auf ein Ziel gibt es Tendenz-Tipps
OUTLIER_MM = 90.0       # Ausreißer (Abpraller, falsches Ziel) für Tendenzen ignorieren


@dataclass
class Tip:
    title: str
    text: str
    kind: str = "hinweis"   # "stark" | "hinweis" | "übung"
    priority: int = 50      # kleiner = wichtiger


@dataclass
class TargetStats:
    target: str
    n: int
    hits: int
    sector_hits: int
    mean_dx: float = 0.0     # + = rechts
    mean_dy: float = 0.0     # + = hoch
    sd_x: float = 0.0
    sd_y: float = 0.0
    spread: float = 0.0      # mittlerer Abstand vom eigenen Trefferbild-Mittelpunkt (mm)
    cov: list[list[float]] = field(default_factory=lambda: [[0, 0], [0, 0]])
    by_dart: dict[int, float] = field(default_factory=dict)        # Streuung je Dart 1/2/3
    var_by_dart: dict[int, tuple[float, int]] = field(default_factory=dict)
    hit_by_dart: dict[int, float] = field(default_factory=dict)
    first_third: float = 0.0
    last_third: float = 0.0
    fatigue: bool = False
    outside_board: int = 0   # bei Doppeln: Darts außerhalb des Boards
    session_rates: list[float] = field(default_factory=list)
    trend: tuple[float, float, float] | None = None      # Quote früher, Quote zuletzt, z-Wert
    neighbours: dict[str, int] = field(default_factory=dict)

    @property
    def rate(self) -> float:
        return self.hits / self.n if self.n else 0.0

    @property
    def sector_rate(self) -> float:
        return self.sector_hits / self.n if self.n else 0.0


@dataclass
class Report:
    n_total: int
    stats: list[TargetStats]
    tips: list[Tip]
    points: list[tuple[float, float]]


# --- Grobe Einordnung der Trefferquote pro Dart (Trainingswerte, Orientierung) ---------------------
LEVELS = {
    "T": [(0.08, "Einsteiger"), (0.15, "Hobby"), (0.25, "Liga-Niveau"), (0.35, "stark"), (1.01, "Profi-Bereich")],
    "D": [(0.10, "Einsteiger"), (0.20, "Hobby"), (0.30, "Liga-Niveau"), (0.40, "stark"), (1.01, "Profi-Bereich")],
    "BULL": [(0.15, "Einsteiger"), (0.30, "Hobby"), (0.45, "Liga-Niveau"), (0.60, "stark"),
             (1.01, "Profi-Bereich")],
}


def level(target: str, rate: float) -> str | None:
    ring, _ = targets.parse(target)
    for limit, name in LEVELS.get(ring, []):
        if rate < limit:
            return name
    return None


def shown_level(name: str | None) -> str | None:
    """Einordnung nur zeigen, wenn sie ein Ansporn ist."""
    return name if name in ("Liga-Niveau", "stark", "Profi-Bereich") else None


def _var2d(pts: np.ndarray) -> float:
    """Streuungs-Varianz in 2D (mittleres Abstandsquadrat zum Mittelpunkt, erwartungstreu)."""
    if len(pts) < 2:
        return 0.0
    return float(np.sum((pts - pts.mean(axis=0)) ** 2) / (len(pts) - 1))


def clearly_larger(var_a: float, n_a: int, var_b: float, n_b: int) -> bool:
    """Ist Streuung a statistisch gesichert größer als b? (F-Test, log-Normal-Näherung, ~99 %)."""
    if n_a < 10 or n_b < 10 or var_b <= 0:
        return False
    df_a, df_b = 2 * (n_a - 1), 2 * (n_b - 1)
    if var_a <= 0 or var_b <= 0:          # lauter identische Punkte (z. B. per Klick eingetragen)
        return var_a > 0 and var_b <= 0 and var_a > 25
    return math.log(var_a / var_b) > 2.4 * math.sqrt(2 / df_a + 2 / df_b) and var_a > 1.2 * var_b


def _spread(pts: np.ndarray) -> float:
    if len(pts) < 2:
        return 0.0
    return float(np.mean(np.hypot(*(pts - pts.mean(axis=0)).T)))


def target_stats(target: str, throws) -> TargetStats:
    ax, ay = targets.aim_point(target)
    throws = list(throws)
    pts_all = np.array([(t.x, t.y) for t in throws if t.x is not None], np.float64).reshape(-1, 2)
    # Quoten zählen alle Darts – auch Fehlwürfe ohne Position (neben dem Board, per Taste eingegeben)
    hits = [targets.is_hit(target, t.x, t.y) if t.x is not None else hit_by_code(target, t.segment) for t in throws]
    number_ = targets.parse(target)[1]
    near = [targets.is_sector_hit(target, t.x, t.y) if t.x is not None
            else t.segment in ("SB", "DB") if number_ == 25 else t.segment[1:] == str(number_) for t in throws]
    st = TargetStats(target, len(throws), int(sum(hits)), sum(near))
    per_session: dict[int, list[bool]] = defaultdict(list)
    for t, h in zip(throws, hits):
        per_session[t.session_id].append(h)
    runs = [v for _, v in sorted(per_session.items()) if len(v) >= 10]
    st.session_rates = [float(np.mean(v)) for v in runs]
    if len(runs) >= 4:                     # frühere gegen neuere Sessions, nur wenn es kein Zufall ist (~95 %)
        a, b = sum(runs[:len(runs) // 2], []), sum(runs[len(runs) // 2:], [])
        mean = (sum(a) + sum(b)) / (len(a) + len(b))
        se = math.sqrt(mean * (1 - mean) * (1 / len(a) + 1 / len(b)))
        st.trend = (float(np.mean(a)), float(np.mean(b)), (float(np.mean(b)) - float(np.mean(a))) / se if se else 0.0)
    if not len(pts_all):
        return st
    rel = pts_all - (ax, ay)
    keep = np.hypot(*rel.T) <= OUTLIER_MM
    core = rel[keep] if keep.sum() >= 3 else rel
    st.mean_dx, st.mean_dy = (float(v) for v in core.mean(axis=0))
    st.sd_x, st.sd_y = (float(v) for v in core.std(axis=0, ddof=1)) if len(core) > 1 else (0.0, 0.0)
    st.spread = _spread(core)
    if len(core) > 2:
        st.cov = np.cov(core.T).tolist()

    valid = [t for t in throws if t.x is not None]
    for d in (1, 2, 3):
        sel = np.array([(t.x - ax, t.y - ay) for t in valid if t.dart_no == d]).reshape(-1, 2)
        sel = sel[np.hypot(*sel.T) <= OUTLIER_MM] if len(sel) else sel
        if len(sel) >= 20:
            st.by_dart[d] = _spread(sel)
            st.var_by_dart[d] = (_var2d(sel), len(sel))
            st.hit_by_dart[d] = float(np.mean([targets.is_hit(target, t.x, t.y)
                                               for t in valid if t.dart_no == d]))
    third = len(core) // 3
    if third >= 8:
        st.first_third, st.last_third = _spread(core[:third]), _spread(core[-third:])
        st.fatigue = clearly_larger(_var2d(core[-third:]), third, _var2d(core[:third]), third)

    ring, number = targets.parse(target)
    if ring == "D":
        st.outside_board = sum(1 for t in throws if (math.hypot(t.x, t.y) > board.R_DOUBLE_OUT if t.x is not None
                                                     else t.segment == "M"))
    if ring in ("T", "D", "S", ""):
        counts: dict[str, int] = defaultdict(int)
        for t in valid:
            hit = board.score_point(t.x, t.y)
            if hit.number not in (number, 0, 25):
                counts[str(hit.number)] += 1
        st.neighbours = dict(sorted(counts.items(), key=lambda kv: -kv[1])[:3])
    return st


# --- Tipps ---------------------------------------------------------------------------------------
def _direction(dx: float, dy: float) -> str:
    parts = []
    if abs(dx) >= 3:
        parts.append(f"{abs(dx):.0f} mm {'rechts' if dx > 0 else 'links'}")
    if abs(dy) >= 3:
        parts.append(f"{abs(dy):.0f} mm {'zu hoch' if dy > 0 else 'zu tief'}")
    return " und ".join(parts)


def tips_for(st: TargetStats) -> list[Tip]:
    tips: list[Tip] = []
    name = targets.label(st.target)
    ring, _ = targets.parse(st.target)
    if st.n < MIN_DARTS:
        return [Tip(f"{name}: noch zu wenig Daten",
                    f"Erst {st.n} Darts auf {name}. Ab {MIN_DARTS} Darts erkennt der Coach Tendenzen, "
                    "ab ca. 100 Darts sind sie richtig belastbar.", "hinweis", 90)]

    lvl = shown_level(level(st.target, st.rate))
    tips.append(Tip(f"{name}: {st.rate:.0%} Treffer pro Dart" + (f" ({lvl})" if lvl else ""),
                    f"{st.hits} von {st.n} Darts im Ziel, {st.sector_rate:.0%} zumindest in der richtigen Zahl. "
                    f"Deine Streuung: im Schnitt {st.spread:.0f} mm um den Mittelpunkt deines Trefferbilds.",
                    "stark" if lvl in ("stark", "Profi-Bereich") else "hinweis", 10))

    # 1) Systematische Verschiebung
    se_x = st.sd_x / math.sqrt(st.n) if st.n else 0
    se_y = st.sd_y / math.sqrt(st.n) if st.n else 0
    dx = st.mean_dx if abs(st.mean_dx) > max(3.0, 2.5 * se_x) else 0.0
    dy = st.mean_dy if abs(st.mean_dy) > max(3.0, 2.5 * se_y) else 0.0
    if dx or dy:
        causes = []
        if dx:
            causes.append("<b>seitlich:</b> Wurfarm, Auge und Ziel stehen nicht in einer Linie, der Ellbogen wandert "
                          "beim Wurf zur Seite oder das Handgelenk dreht beim Loslassen. Korrigiere lieber die "
                          "<b>Fußposition</b> an der Abwurflinie ein kleines Stück zur Gegenseite, als den Arm "
                          "bewusst zu verbiegen.")
        if dy > 0:
            causes.append("<b>zu hoch:</b> meist zu spätes Loslassen oder zu viel Kraft. Wirf etwas ruhiger und lass "
                          "den Dart einen Tick früher los.")
        if dy < 0:
            causes.append("<b>zu tief:</b> meist zu frühes Loslassen, zu wenig Tempo oder ein abgebrochener "
                          "Durchschwung. Arm nach dem Wurf ausgestreckt Richtung Ziel stehen lassen.")
        tips.append(Tip(f"{name}: Trefferbild sitzt {_direction(dx, dy)} daneben",
                        "Das ist eine <b>systematische</b> Abweichung – sie lässt sich leichter beheben als Streuung. "
                        + " ".join(causes), "hinweis", 20))
        if st.spread < 18 and math.hypot(dx, dy) > 0.5 * st.spread:
            tips.append(Tip(f"{name}: gute Gruppierung – nur der Mittelpunkt sitzt daneben",
                            f"Deine Darts liegen eng beieinander ({st.spread:.0f} mm), aber versetzt. Hier bringt "
                            "eine kleine Korrektur von Stand oder Zielpunkt sofort mehr Treffer.", "stark", 15))

    # 2) Form der Streuung
    if st.sd_x and st.sd_y:
        if st.sd_y > 1.4 * st.sd_x:
            tips.append(Tip(f"{name}: Streuung vor allem in der Höhe",
                            f"Senkrecht {st.sd_y:.0f} mm, waagrecht nur {st.sd_x:.0f} mm. Die Richtung stimmt – "
                            "schwankend sind <b>Loslass-Zeitpunkt und Tempo</b>. Übung: immer gleicher Rhythmus "
                            "(Zielen – Zurückziehen – Werfen ohne Pause), gleicher Griff, Durchschwung halten.",
                            "übung", 30))
        elif st.sd_x > 1.4 * st.sd_y:
            tips.append(Tip(f"{name}: Streuung vor allem seitlich",
                            f"Waagrecht {st.sd_x:.0f} mm, senkrecht nur {st.sd_y:.0f} mm. Das spricht für "
                            "<b>Richtungsfehler</b>: Ellbogen nicht stabil, Schulter oder Oberkörper bewegen sich "
                            "mit. Übung: Oberarm ruhig halten, nur der Unterarm schwingt – wie ein Scharnier.",
                            "übung", 30))

    # 3) Dart 1 / 2 / 3
    if 1 in st.by_dart and 3 in st.by_dart:
        d1, d3 = st.by_dart[1], st.by_dart[3]
        (v1, n1), (v3, n3) = st.var_by_dart[1], st.var_by_dart[3]
        if clearly_larger(v3, n3, v1, n1):
            tips.append(Tip(f"{name}: der 3. Dart streut deutlich mehr",
                            f"Dart 1: {d1:.0f} mm, Dart 3: {d3:.0f} mm. Typisch sind Ablenkung durch die schon "
                            "steckenden Darts oder ein hektischer werdender Rhythmus. Tipp: bei einem Blocker den "
                            "Zielpunkt bewusst leicht verlegen, zwischen den Darts gleich lange Pausen.", "hinweis", 35))
        elif clearly_larger(v1, n1, v3, n3):
            tips.append(Tip(f"{name}: der 1. Dart ist dein schwächster",
                            f"Dart 1: {d1:.0f} mm, Dart 3: {d3:.0f} mm. Du brauchst einen Dart zum „Einfinden“. "
                            "Tipp: feste Routine vor dem ersten Dart (Stand, Atmen, Ziel fixieren).", "hinweis", 35))

    # 4) Ermüdung / Konzentration
    if st.fatigue:
        tips.append(Tip(f"{name}: gegen Ende lässt die Präzision nach",
                        f"Erstes Drittel {st.first_third:.0f} mm Streuung, letztes Drittel {st.last_third:.0f} mm. "
                        "Kürzere Blöcke (z. B. 3 × 33 Darts) mit kurzer Pause trainieren meist besser.", "hinweis", 40))

    # 5) Doppel: außerhalb des Boards
    if ring == "D" and st.n:
        out = st.outside_board / st.n
        if out > 0.48:          # auch bei mittigem Zielen liegt etwa ein Drittel außerhalb
            tips.append(Tip(f"{name}: {out:.0%} landen außerhalb des Boards",
                            "Ein Dart außerhalb bringt 0 Punkte, ein Dart in der Single hält das Finish oft offen. "
                            "Ziele auf die <b>innere Hälfte</b> des Doppelfelds.", "übung", 25))

    # 6) Nachbarfelder
    if st.neighbours and ring in ("T", "S", "") and st.n >= MIN_DARTS:
        top, cnt = next(iter(st.neighbours.items()))
        if cnt >= 0.12 * st.n:
            tips.append(Tip(f"{name}: häufigstes Nachbarfeld ist die {top}",
                            f"{cnt} von {st.n} Darts in der {top}. " + (
                                "Das passt zur seitlichen Tendenz oben." if dx else
                                "Achte auf eine ruhige, gerade Wurflinie."), "hinweis", 45))

    # 7) Trend über Sessions
    if st.trend is not None:
        early, late, z = st.trend
        if z > 1.65:
            tips.append(Tip(f"{name}: du wirst besser!", f"{name}: von {early:.0%} auf {late:.0%} Treffer pro Dart "
                                                "(frühere vs. neuere Sessions).", "stark", 5))
        elif z < -2.0:
            tips.append(Tip(f"{name}: leichter Rückgang", f"{name}: von {early:.0%} auf {late:.0%} Treffer pro Dart. "
                                                 "Müdigkeit, neues Material oder geänderter Stand?", "hinweis", 25))
    return tips


def drill_suggestions(stats: list[TargetStats]) -> list[Tip]:
    out: list[Tip] = []
    by_ring: dict[str, list[TargetStats]] = defaultdict(list)
    for st in stats:
        by_ring[targets.parse(st.target)[0]].append(st)
    dbl = [s for s in by_ring.get("D", []) if s.n >= MIN_DARTS]
    if not by_ring.get("D"):
        out.append(Tip("Übung: Doppel trainieren",
                       "Bisher keine Doppel-Daten. Doppel entscheiden Legs – trainiere z. B. D16, D20, D8 "
                       "(je 33 Darts) oder spiel die Finish-Leiter.", "übung", 60))
    elif dbl and np.mean([s.rate for s in dbl]) < 0.15:
        out.append(Tip("Übung: Finish-Leiter und Doppel",
                       "Deine Doppelquote liegt unter 15 %. Kurz und täglich wirkt am besten: 33 Darts auf ein "
                       "Doppel und eine Finish-Leiter.", "übung", 55))
    tri = [s for s in by_ring.get("T", []) if s.n >= MIN_DARTS]
    if tri:
        worst = max(tri, key=lambda s: s.spread)
        out.append(Tip(f"Übung: 99 Darts auf {worst.target}",
                       f"Deine größte Streuung hast du auf {targets.label(worst.target)} ({worst.spread:.0f} mm). "
                       "3 Blöcke à 33 Darts, nach jedem Block kurz die Heatmap ansehen.", "übung", 65))
    return out


def analyze(throws, drills: bool = True) -> Report:
    by_target: dict[str, list] = defaultdict(list)
    for t in throws:
        if t.target and (t.target[0] in "TDB" or t.target.isdigit()):      # Stell-Darts auf große Singles sagen nichts über die Präzision
            by_target[t.target].append(t)
    stats = [target_stats(tg, lst) for tg, lst in sorted(by_target.items(), key=lambda kv: -len(kv[1]))]
    tips: list[Tip] = []
    for st in stats:
        tips.extend(tips_for(st))
    if drills:
        tips.extend(drill_suggestions(stats))
    tips.sort(key=lambda t: t.priority)
    points = [(t.x, t.y) for t in throws if t.x is not None]
    return Report(len(throws), stats, tips, points)


# --- Hebel: Was bringt am meisten? --------------------------------------------------------------------
def lever_tips(first9: float | None, checkout: float | None, goal_avg: float) -> list[Tip]:
    """Was bringt im X01 am meisten: Scoring oder Doppel? (Modellrechnung aus First 9 und Checkout-Quote)"""
    from ..core import levels

    if first9 is None or checkout is None:
        return []
    b = levels.benchmark(goal_avg)
    gain = levels.levers(first9, checkout, goal_avg)
    f9, co = f"{first9:.1f}".replace(".", ","), f"{checkout:.0f} %"
    low = goal_avg < 52
    score = ("Ziel aufs ganze 20er-Feld: Erst die Zahl sicher treffen, das Triple kommt dann von selbst." if low else
             "Mehr Darts auf T20 und T19.")
    finish = ("Am besten: jedes Training eine Finish-Leiter und 33 Darts auf ein Doppel." if low else
              "Täglich Bob's 27 oder die Finish-Leiter.")
    if max(gain.values()) < 1:
        return [Tip("Scoring und Doppel passen zusammen", f"First 9 bei {f9}, Checkout-Quote {co}. Jetzt bringt "
                    "Spielpraxis am meisten: viele Legs am Stück.", "stark", 1)]
    if gain["first9"] >= gain["checkout"]:
        return [Tip(f"Größter Hebel: Scoring (rund +{gain['first9']:.0f} Punkte Average)",
                    f"Deine First 9 liegen bei {f9}, für Ø {goal_avg:.0f} typisch sind {b['first9']:.0f}. Die Checkout-Quote "
                    f"({co}, typisch {b['checkout']:.0f} %) brächte rund +{gain['checkout']:.0f}. {score}",
                    "übung", 1)]
    return [Tip(f"Größter Hebel: Doppel (rund +{gain['checkout']:.0f} Punkte Average)",
                f"Deine Checkout-Quote liegt bei {co}, für Ø {goal_avg:.0f} typisch sind {b['checkout']:.0f} %. Das Scoring "
                f"(First 9 {f9}, typisch {b['first9']:.0f}) brächte rund +{gain['first9']:.0f}. {finish}",
                "übung", 1)]
