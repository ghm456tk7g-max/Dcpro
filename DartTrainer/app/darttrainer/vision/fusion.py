"""3-Kamera-Fusion: aus den Beobachtungen aller Kameras die exakte Board-Position der Spitze.

Kernidee: Die Spitze steckt im Board, liegt also auf der Board-Ebene. Alle Kameras rechnen sie
deshalb auf denselben Punkt um. Das hintere Ende (Flight) steht vom Board ab - über die Board-
Kalibrierung umgerechnet landet es bei jeder Kamera woanders. So lässt sich für jede Kamera
sicher entscheiden, welches Ende die Spitze ist, und Ausreißer (verdeckte Darts) fallen auf.
"""
from __future__ import annotations

import itertools
import math
from dataclasses import dataclass, field

import numpy as np

AGREE_MM = 9.0         # Kameras gelten als einig, wenn ihre Punkte so nah beieinander liegen


@dataclass
class CamCandidate:
    slot: int
    tip_mm: tuple[float, float]
    tail_mm: tuple[float, float]
    tip_conf: float
    scale: float               # px pro mm an dieser Stelle (Auflösung der Kamera dort)
    line_a: tuple[float, float] | None = None   # Dart-Achse auf der Board-Ebene (zwei Punkte, mm)
    line_b: tuple[float, float] | None = None


@dataclass
class FusedDart:
    x: float
    y: float
    used: list[int] = field(default_factory=list)            # Kameras, die zum Ergebnis beitragen
    per_cam: dict[int, tuple[float, float]] = field(default_factory=dict)
    spread: float = 0.0                                       # Uneinigkeit der Kameras (mm)
    confident: bool = True


def _dist(a, b) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _unit_normal(c: CamCandidate):
    if c.line_a is None or c.line_b is None:
        return None
    d = np.array(c.line_b, float) - np.array(c.line_a, float)
    n = np.linalg.norm(d)
    if n < 1e-6:
        return None
    d /= n
    return np.array([-d[1], d[0]])


def _line_dist(c: CamCandidate, p) -> float:
    nrm = _unit_normal(c)
    if nrm is None:
        return _dist(p, c.tip_mm)
    return abs(float((np.array(p) - np.array(c.line_a)) @ nrm))


def _solve(cands: list[CamCandidate], ends: list[tuple[float, float]]) -> tuple[float, float]:
    """Schnittpunkt der Dart-Achsen (gewichtete kleinste Quadrate) + schwacher Zug zu den Endpunkten.

    Jede Kamera kennt die Richtung des Darts sehr genau, wo genau die Spitze endet aber nur
    ungefähr (dünne Stahlspitze). Der Schnittpunkt der Achsen mehrerer Kameras ist die Spitze."""
    a = np.zeros((2, 2))
    b = np.zeros(2)
    for c, e in zip(cands, ends):
        w = c.scale ** 2 * (0.5 + c.tip_conf)
        nrm = _unit_normal(c)
        if nrm is not None and len(cands) >= 2:
            m = np.outer(nrm, nrm)
            a += w * m
            b += w * m @ np.array(c.line_a, float)
        lam = 0.01 if len(cands) >= 2 else 1.0
        a += w * lam * np.eye(2)
        b += w * lam * np.array(e, float)
    if abs(np.linalg.det(a)) < 1e-9:
        e = np.mean(np.array(ends), axis=0)
        return float(e[0]), float(e[1])
    p = np.linalg.solve(a, b)
    return float(p[0]), float(p[1])


def _along(c: CamCandidate, p) -> float:
    """Lage von p auf der Achse: 0 = erkannte Spitze, positiv = Richtung Dart-Ende (mm)."""
    d = np.array(c.line_b, float) - np.array(c.line_a, float)
    d /= max(np.linalg.norm(d), 1e-9)
    return float((np.array(p, float) - np.array(c.tip_mm, float)) @ d)


def fuse(cands: list[CamCandidate]) -> FusedDart | None:
    """Spitze = Schnittpunkt der Dart-Achsen aller Kameras (robust gegen ungenaue Spitzen-Enden).

    Probiert erst alle Kameras gemeinsam, dann Paare; eine Kamera, deren Achse nicht zu den
    anderen passt (verdeckt, Nachbardart mit erfasst), fällt so heraus."""
    if not cands:
        return None
    per_cam = {c.slot: c.tip_mm for c in cands}
    usable = [i for i, c in enumerate(cands) if _unit_normal(c) is not None]
    best = None
    for k in range(len(usable), 1, -1):
        for sub in itertools.combinations(usable, k):
            group = [cands[i] for i in sub]
            # Achsen müssen sich deutlich schneiden (nicht fast parallel)
            angles = [abs(float(_unit_normal(a) @ _unit_normal(b))) for a, b in itertools.combinations(group, 2)]
            parallel = max(angles) > math.cos(math.radians(12)) and min(angles) > math.cos(math.radians(12))
            p = _solve(group, [c.tip_mm for c in group])
            res = max(_line_dist(c, p) for c in group)
            # Der Schnittpunkt muss in der Nähe des gesehenen Darts liegen (nicht weit davor/dahinter)
            along = [_along(c, p) for c in group]
            lengths = [_dist(c.tip_mm, c.tail_mm) for c in group]
            if res > AGREE_MM * 0.7 or min(along) < -130 or any(a > l + 60 for a, l in zip(along, lengths)):
                continue
            cost = res + 0.01 * sum(min(abs(a), abs(a - l)) for a, l in zip(along, lengths)) + 5.0 * parallel
            if best is None or cost < best[0]:
                best = (cost, sub, p, res, parallel)
        if best is not None:
            break
    if best is not None:
        _, sub, (x, y), res, parallel = best
        # fast parallele Achsen: Lage entlang der Achse nur gemittelt -> als unsicher markieren
        return FusedDart(x, y, [cands[i].slot for i in sub], per_cam, res, not parallel)
    # nur eine brauchbare Kamera (oder keine Einigkeit): beste Einzelbeobachtung
    c = max(cands, key=lambda c: c.scale * c.tip_conf)
    x, y = c.tip_mm
    spread = 0.0
    if len(cands) >= 2:
        spread = max(_dist(c.tip_mm, o.tip_mm) for o in cands if o is not c)
    return FusedDart(x, y, [c.slot], per_cam, spread, len(cands) == 1 and c.tip_conf > 0.75)
