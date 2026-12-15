"""Synthetisches Dartboard-Kamerabild (Testbild / Selbsttest / Demo ohne Kameras)."""
from __future__ import annotations

import math

import cv2
import numpy as np

from ..core import board

PX_PER_MM = 2.0
TOP_HALF = 235  # mm, halbe Kantenlänge der Draufsicht


def _top_px(x_mm: float, y_mm: float) -> tuple[float, float]:
    return (TOP_HALF + x_mm) * PX_PER_MM, (TOP_HALF - y_mm) * PX_PER_MM


def render_top_view() -> np.ndarray:
    size = int(2 * TOP_HALF * PX_PER_MM)
    img = np.full((size, size, 3), (40, 40, 40), np.uint8)
    cv2.circle(img, tuple(int(v) for v in _top_px(0, 0)), int(board.R_BOARD * PX_PER_MM), (25, 25, 25), -1)

    def band(a0: float, a1: float, r0: float, r1: float, color) -> None:
        steps = 8
        outer = [_top_px(*board.polar_mm(a0 + (a1 - a0) * k / steps, r1)) for k in range(steps + 1)]
        inner = [_top_px(*board.polar_mm(a1 - (a1 - a0) * k / steps, r0)) for k in range(steps + 1)]
        cv2.fillPoly(img, [np.array(outer + inner, np.int32)], color, cv2.LINE_AA)

    black, cream, red, green = (30, 30, 30), (190, 225, 235), (45, 45, 200), (60, 140, 40)
    for i, number in enumerate(board.SECTORS):
        a = board.sector_angle_deg(number)
        a0, a1 = a - 9.0, a + 9.0
        single = black if i % 2 == 0 else cream
        ring = red if i % 2 == 0 else green
        band(a0, a1, board.R_BULL, board.R_TRIPLE_IN, single)
        band(a0, a1, board.R_TRIPLE_IN, board.R_TRIPLE_OUT, ring)
        band(a0, a1, board.R_TRIPLE_OUT, board.R_DOUBLE_IN, single)
        band(a0, a1, board.R_DOUBLE_IN, board.R_DOUBLE_OUT, ring)
        tx, ty = _top_px(*board.polar_mm(a, 196))
        text = str(number)
        (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 1.1, 2)
        cv2.putText(img, text, (int(tx - tw / 2), int(ty + th / 2)), cv2.FONT_HERSHEY_SIMPLEX, 1.1,
                    (235, 235, 235), 2, cv2.LINE_AA)
    c = tuple(int(v) for v in _top_px(0, 0))
    cv2.circle(img, c, int(board.R_BULL * PX_PER_MM), green, -1, cv2.LINE_AA)
    cv2.circle(img, c, int(board.R_BULLSEYE * PX_PER_MM), red, -1, cv2.LINE_AA)
    wire = (160, 160, 160)
    for r in board.RING_RADII:
        cv2.circle(img, c, int(round(r * PX_PER_MM)), wire, 1, cv2.LINE_AA)
    for number in board.SECTORS:
        a = board.sector_angle_deg(number) + 9.0
        p0 = tuple(int(v) for v in _top_px(*board.polar_mm(a, board.R_BULL)))
        p1 = tuple(int(v) for v in _top_px(*board.polar_mm(a, board.R_DOUBLE_OUT)))
        cv2.line(img, p0, p1, wire, 1, cv2.LINE_AA)
    return img


# Drei typische Kamerapositionen (wo landen die 4 Kalibrierpunkte im Bild, 1280x720)
VIEWS = [
    [(560, 95), (1010, 350), (690, 650), (300, 330)],
    [(700, 110), (1000, 390), (560, 640), (280, 300)],
    [(600, 80), (980, 300), (720, 670), (260, 380)],
]


def camera_homography(view: int) -> np.ndarray:
    """Wahre Abbildung Board-mm -> Kamerapixel für ein synthetisches Kamerabild."""
    src = np.array([p for _, p in board.CALIBRATION_POINTS], np.float32)
    dst = np.array(VIEWS[view % len(VIEWS)], np.float32)
    return cv2.getPerspectiveTransform(src, dst)


_TOP_CACHE: np.ndarray | None = None


def render_camera(view: int, width: int = 1280, height: int = 720, t: float = 0.0) -> np.ndarray:
    global _TOP_CACHE
    if _TOP_CACHE is None:
        _TOP_CACHE = render_top_view()
    # Draufsicht-Pixel -> mm
    top_to_mm = np.array([[1 / PX_PER_MM, 0, -TOP_HALF], [0, -1 / PX_PER_MM, TOP_HALF], [0, 0, 1]], np.float64)
    h = camera_homography(view) @ top_to_mm
    frame = cv2.warpPerspective(_TOP_CACHE, h, (width, height), borderValue=(70, 80, 90))
    # leichtes Rauschen + Helligkeitsschwankung wie bei einer echten Webcam
    gain = 1.0 + 0.04 * math.sin(t * 0.7 + view)
    noise = np.random.default_rng().integers(0, 6, frame.shape, dtype=np.uint8)
    return cv2.convertScaleAbs(frame, alpha=gain) + noise
