"""Dartboard-Geometrie (WDF/PDC-Standardmaße) und Segment-Zuordnung.

Koordinatensystem "Board": Ursprung = Bullseye-Mitte, Einheit Millimeter,
x nach rechts, y nach OBEN (mathematisch), 20 liegt oben.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

# Segmentreihenfolge im Uhrzeigersinn, beginnend oben
SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]

# Radien in mm (Draht-Mitte, Standard-Board)
R_BULLSEYE = 6.35      # Inner Bull (50)
R_BULL = 15.9          # Outer Bull (25)
R_TRIPLE_IN = 99.0
R_TRIPLE_OUT = 107.0
R_DOUBLE_IN = 162.0
R_DOUBLE_OUT = 170.0
R_BOARD = 225.0        # Rand der Boardfläche (Zahlenring)

RING_RADII = [R_BULLSEYE, R_BULL, R_TRIPLE_IN, R_TRIPLE_OUT, R_DOUBLE_IN, R_DOUBLE_OUT]


def sector_angle_deg(number: int) -> float:
    """Mittelwinkel (mathematisch, Grad) eines Zahlensegments."""
    return 90.0 - 18.0 * SECTORS.index(number)


def polar_mm(angle_deg: float, radius: float) -> tuple[float, float]:
    a = math.radians(angle_deg)
    return radius * math.cos(a), radius * math.sin(a)


# Die 4 Kalibrierpunkte: Außenkante Doppelring auf den Drähten zwischen
#   20|1 (oben), 6|10 (rechts), 3|19 (unten), 11|14 (links)
CALIBRATION_POINTS = [
    ("20 | 1", polar_mm(81.0, R_DOUBLE_OUT)),
    ("6 | 10", polar_mm(-9.0, R_DOUBLE_OUT)),
    ("3 | 19", polar_mm(-99.0, R_DOUBLE_OUT)),
    ("11 | 14", polar_mm(171.0, R_DOUBLE_OUT)),
]


def mount_positions() -> list[tuple[float, str]]:
    """Mögliche Kamerapositionen rund ums Board in 9°-Schritten: (Winkel, Bezeichnung)."""
    out = []
    for i, number in enumerate(SECTORS):
        a = sector_angle_deg(number) % 360.0
        out.append((a, f"bei {number}"))
        nxt = SECTORS[(i + 1) % len(SECTORS)]
        out.append(((a - 9.0) % 360.0, f"zwischen {number} und {nxt}"))
    return out


def mount_label(angle: float) -> str:
    return min(mount_positions(), key=lambda p: abs((p[0] - angle + 180) % 360 - 180))[1]


# Standard: Kamera-Ring mit 3 Kameras im 120°-Abstand (zwischen 12|5, bei 6, zwischen 19|7)
DEFAULT_MOUNTS = [117.0, 0.0, 243.0]


@dataclass(frozen=True)
class Hit:
    ring: str          # "MISS", "S", "D", "T", "BULL", "BULLSEYE"
    number: int        # 1..20, 25 (Bull) oder 0 (Miss)
    multiplier: int    # 0..3

    @property
    def score(self) -> int:
        return self.number * self.multiplier

    @property
    def label(self) -> str:
        if self.ring == "MISS":
            return "Miss"
        if self.ring == "BULLSEYE":
            return "Bullseye (50)"
        if self.ring == "BULL":
            return "Bull (25)"
        return f"{self.ring}{self.number}"

    @property
    def code(self) -> str:
        """Kurzcode für die Datenbank: S20, D16, T19, SB, DB, M."""
        return {"MISS": "M", "BULL": "SB", "BULLSEYE": "DB"}.get(self.ring, f"{self.ring}{self.number}")


def score_point(x_mm: float, y_mm: float) -> Hit:
    r = math.hypot(x_mm, y_mm)
    if r <= R_BULLSEYE:
        return Hit("BULLSEYE", 25, 2)
    if r <= R_BULL:
        return Hit("BULL", 25, 1)
    if r > R_DOUBLE_OUT:
        return Hit("MISS", 0, 0)
    angle = math.degrees(math.atan2(y_mm, x_mm))
    idx = int(((90.0 - angle + 9.0) % 360.0) // 18.0)
    number = SECTORS[idx]
    if R_TRIPLE_IN <= r <= R_TRIPLE_OUT:
        return Hit("T", number, 3)
    if R_DOUBLE_IN <= r <= R_DOUBLE_OUT:
        return Hit("D", number, 2)
    return Hit("S", number, 1)
