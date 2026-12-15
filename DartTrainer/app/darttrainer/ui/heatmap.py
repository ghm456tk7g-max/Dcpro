"""Heatmap der Dart-Positionen als halbtransparentes Bild für das virtuelle Board."""
from __future__ import annotations

import cv2
import numpy as np
from PySide6.QtGui import QImage

from ..core import board

CELL_MM = 1.5
HALF = board.R_BOARD


def heat_image(points, sigma_mm: float = 7.0) -> QImage | None:
    pts = [(x, y) for x, y in points if x is not None and abs(x) < HALF and abs(y) < HALF]
    if not pts:
        return None
    n = int(2 * HALF / CELL_MM)
    grid = np.zeros((n, n), np.float32)
    for x, y in pts:
        col = int((x + HALF) / CELL_MM)
        row = int((HALF - y) / CELL_MM)
        if 0 <= row < n and 0 <= col < n:
            grid[row, col] += 1.0
    grid = cv2.GaussianBlur(grid, (0, 0), sigma_mm / CELL_MM)
    if grid.max() <= 0:
        return None
    v = grid / grid.max()
    # Farbverlauf: transparent -> blau -> grün -> gelb -> rot
    stops = np.array([0.0, 0.15, 0.4, 0.7, 1.0])
    colors = np.array([[0, 0, 255, 0], [0, 120, 255, 120], [0, 230, 120, 170],
                       [255, 230, 0, 200], [255, 40, 0, 230]], np.float32)
    rgba = np.stack([np.interp(v, stops, colors[:, c]) for c in range(4)], axis=-1).astype(np.uint8)
    rgba = np.ascontiguousarray(rgba)
    return QImage(rgba.data, n, n, n * 4, QImage.Format.Format_RGBA8888).copy()
