"""4-Punkt-Kalibrierung: Homographie Kamerabild (Pixel) <-> Board-Ebene (mm)."""
from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

from ..core import board

BOARD_POINTS = np.array([p for _, p in board.CALIBRATION_POINTS], np.float32)


@dataclass
class Calibration:
    image_points: list[tuple[float, float]] = field(default_factory=list)  # 4 Punkte in Pixeln
    image_size: tuple[int, int] = (0, 0)  # (Breite, Höhe) bei der Kalibrierung

    @property
    def complete(self) -> bool:
        return len(self.image_points) == 4

    def to_dict(self) -> dict:
        return {"image_points": [list(p) for p in self.image_points], "image_size": list(self.image_size)}

    @classmethod
    def from_dict(cls, data: dict | None) -> "Calibration":
        if not data:
            return cls()
        pts = [tuple(map(float, p)) for p in data.get("image_points", [])][:4]
        size = tuple(int(v) for v in data.get("image_size", (0, 0)))
        return cls(pts, size)  # type: ignore[arg-type]

    def scaled_points(self, width: int, height: int) -> np.ndarray:
        """Punkte auf die aktuelle Bildgröße umrechnen (falls Auflösung geändert wurde)."""
        pts = np.array(self.image_points, np.float32)
        if self.image_size[0] and self.image_size[1]:
            pts[:, 0] *= width / self.image_size[0]
            pts[:, 1] *= height / self.image_size[1]
        return pts

    def homography(self, width: int, height: int) -> np.ndarray | None:
        """3x3-Matrix Bildpixel -> Board-mm, oder None wenn ungültig."""
        if not self.complete:
            return None
        pts = self.scaled_points(width, height)
        if not is_valid_quad(pts):
            return None
        return cv2.getPerspectiveTransform(pts, BOARD_POINTS)


def is_valid_quad(pts: np.ndarray) -> bool:
    """Die 4 Punkte müssen ein konvexes, nicht entartetes Viereck bilden."""
    if len(pts) != 4:
        return False
    pts = np.asarray(pts, np.float32)
    if cv2.contourArea(pts) < 400:
        return False
    return bool(cv2.isContourConvex(pts.reshape(-1, 1, 2)))


def image_to_board(h: np.ndarray, pts) -> np.ndarray:
    arr = np.asarray(pts, np.float32).reshape(-1, 1, 2)
    return cv2.perspectiveTransform(arr, h).reshape(-1, 2)


def board_to_image(h: np.ndarray, pts) -> np.ndarray:
    arr = np.asarray(pts, np.float32).reshape(-1, 1, 2)
    return cv2.perspectiveTransform(arr, np.linalg.inv(h)).reshape(-1, 2)


def overlay_lines(h: np.ndarray) -> list[np.ndarray]:
    """Board-Raster (Ringe + Segmentdrähte) als Polylinien in Bildpixeln."""
    lines: list[np.ndarray] = []
    angles = np.linspace(0, 2 * np.pi, 145)
    for r in board.RING_RADII:
        circle = np.stack([r * np.cos(angles), r * np.sin(angles)], axis=1)
        lines.append(board_to_image(h, circle))
    for number in board.SECTORS:
        a = np.radians(board.sector_angle_deg(number) + 9.0)
        seg = [(board.R_BULL * np.cos(a), board.R_BULL * np.sin(a)),
               (board.R_DOUBLE_OUT * np.cos(a), board.R_DOUBLE_OUT * np.sin(a))]
        lines.append(board_to_image(h, seg))
    return lines


def number_positions(h: np.ndarray) -> list[tuple[int, tuple[float, float]]]:
    """Bildposition der Zahlen (zur Kontrolle der Ausrichtung im Overlay)."""
    out = []
    for number in board.SECTORS:
        p = board_to_image(h, [board.polar_mm(board.sector_angle_deg(number), 135.0)])[0]
        out.append((number, (float(p[0]), float(p[1]))))
    return out


def rotated(cal: Calibration, width: int, height: int, degrees: float) -> Calibration | None:
    """Dieselbe Kalibrierung, aber Board um 'degrees' gedreht (für 36°-Korrektur)."""
    h = cal.homography(width, height)
    if h is None:
        return None
    a = np.radians(degrees)
    rot = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    board_to_img = np.linalg.inv(h) @ rot
    pts = cv2.perspectiveTransform(BOARD_POINTS.reshape(-1, 1, 2).astype(np.float64), board_to_img).reshape(-1, 2)
    return Calibration([(float(x), float(y)) for x, y in pts], (width, height))
