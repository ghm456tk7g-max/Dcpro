"""Zielfelder für Trainings (z. B. T20, D16, S19, 20, BULL) und Trefferprüfung."""
from __future__ import annotations

import math

from . import board

R_TRIPLE_MID = (board.R_TRIPLE_IN + board.R_TRIPLE_OUT) / 2
R_DOUBLE_MID = (board.R_DOUBLE_IN + board.R_DOUBLE_OUT) / 2
R_SINGLE_OUTER_MID = (board.R_TRIPLE_OUT + board.R_DOUBLE_IN) / 2


def parse(code: str) -> tuple[str, int]:
    """'T20' -> ('T', 20), 'D16' -> ('D', 16), 'S5' -> ('S', 5), '20' -> ('', 20), 'BULL' -> ('BULL', 25)."""
    code = code.strip().upper()
    if code in ("BULL", "SB", "DB", "B", "25", "50"):
        return "BULL", 25
    if code[0] in "SDT" and code[1:].isdigit():
        return code[0], int(code[1:])
    if code.isdigit():
        return "", int(code)
    raise ValueError(f"Unbekanntes Ziel: {code}")


def label(code: str) -> str:
    ring, number = parse(code)
    return {"BULL": "Bull", "": f"{number}er-Feld", "S": f"Single {number}", "D": f"Doppel {number}",
            "T": f"Triple {number}"}[ring] if ring != "BULL" else "Bull"


def aim_point(code: str) -> tuple[float, float]:
    """Zielpunkt in Board-mm (Mitte des Feldes)."""
    ring, number = parse(code)
    if ring == "BULL":
        return 0.0, 0.0
    r = {"T": R_TRIPLE_MID, "D": R_DOUBLE_MID, "S": R_SINGLE_OUTER_MID, "": R_TRIPLE_MID}[ring]
    return board.polar_mm(board.sector_angle_deg(number), r)


def is_hit(code: str, x: float, y: float) -> bool:
    ring, number = parse(code)
    hit = board.score_point(x, y)
    if ring == "BULL":
        return hit.number == 25
    if hit.number != number:
        return False
    return ring == "" or hit.ring == ring


def is_sector_hit(code: str, x: float, y: float) -> bool:
    """Richtige Zahl getroffen (egal welcher Ring) – bzw. beim Bull: innerhalb 25 mm."""
    ring, number = parse(code)
    if ring == "BULL":
        return math.hypot(x, y) <= 25.0
    return board.score_point(x, y).number == number


TRAINING_TARGETS = (["20", "19", "18", "T20", "T19", "T18", "T17", "T16", "T15", "BULL"]
                    + [f"D{n}" for n in (20, 16, 8, 18, 12, 10, 4, 1, 6, 3, 2, 5, 7, 9, 11, 13, 14, 15, 17, 19)])
