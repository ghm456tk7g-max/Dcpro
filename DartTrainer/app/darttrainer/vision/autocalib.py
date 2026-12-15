"""Automatische Kalibrierung: findet das Dartboard selbst im Kamerabild.

Das Board ist das Kalibrierobjekt. Vorgehen pro Kamera:
1. Farbmerkmal: rote Felder -> +1, grüne Felder -> -1 (Doppel-/Triple-Ring, Bull).
2. Ellipse um den äußeren Doppelring -> grobe Lage und Größe des Boards.
3. Drehung: die Rot/Grün-Abfolge des Doppelrings legt den Winkel bis auf 36°-Schritte fest.
4. Feinanpassung des kompletten Board-Modells (volle Perspektive) per ECC-Bildregistrierung.
5. Die verbleibende 36°-Mehrdeutigkeit (Rot/Grün wiederholt sich alle 2 Segmente) wird über die
   Montageposition der Kamera aufgelöst: Die Boardseite, die der Kamera am nächsten ist, wird im
   Bild am größten abgebildet. Das ist unabhängig davon, wie die Kamera verdreht montiert ist.
"""
from __future__ import annotations

import logging
import math
from dataclasses import dataclass

import cv2
import numpy as np

from ..core import board
from .calibration import BOARD_POINTS

log = logging.getLogger(__name__)

PERIOD = 36.0          # Farbmuster wiederholt sich alle 2 Segmente
TEMPLATE_RADIUS = 185  # mm, Ausschnitt des Board-Modells für die Feinanpassung


@dataclass
class AutoResult:
    ok: bool
    message: str
    homography: np.ndarray | None = None   # Board-mm -> Bildpixel
    score: float = 0.0                     # Übereinstimmung 0..1 (ECC-Korrelation)
    camera_angle: float | None = None      # erkannte Richtung zur Kamera (Grad, Board-Koordinaten)
    perspective: float = 0.0               # Stärke der Perspektive (für die Richtungserkennung)

    def image_points(self) -> list[tuple[float, float]]:
        pts = cv2.perspectiveTransform(BOARD_POINTS.reshape(-1, 1, 2), self.homography).reshape(-1, 2)
        return [(float(x), float(y)) for x, y in pts]


# --- Merkmale ---------------------------------------------------------------
def feature_map(frame: np.ndarray) -> np.ndarray:
    """Rot -> +1, Grün -> -1, alles andere (Schwarz, Weiß, Hintergrund) -> ~0.
    Zu dunkle Bilder werden vorher global aufgehellt."""
    smooth = cv2.GaussianBlur(frame, (3, 3), 0)
    bright = float(np.percentile(smooth.max(axis=2), 98))
    if bright < 200:
        smooth = cv2.convertScaleAbs(smooth, alpha=min(4.0, 220.0 / max(bright, 1.0)))
    hsv = cv2.cvtColor(smooth, cv2.COLOR_BGR2HSV).astype(np.float32)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    red = np.clip(1.0 - np.minimum(h, 180.0 - h) / 14.0, 0, 1)
    green = np.clip(1.0 - np.abs(h - 62.0) / 30.0, 0, 1)
    weight = np.clip((s - 50.0) / 90.0, 0, 1) * np.clip((v - 30.0) / 70.0, 0, 1)
    return ((red - green) * weight).astype(np.float32)


def _band_poly(a0, a1, r0, r1, to_px, steps=8):
    outer = [to_px(*board.polar_mm(a0 + (a1 - a0) * k / steps, r1)) for k in range(steps + 1)]
    inner = [to_px(*board.polar_mm(a1 - (a1 - a0) * k / steps, r0)) for k in range(steps + 1)]
    return np.array(outer + inner, np.float32)


def board_template(px_per_mm: float) -> tuple[np.ndarray, np.ndarray]:
    """Board-Modell als Merkmalsbild (wie feature_map) + Abbildung Template-Pixel -> mm."""
    half = TEMPLATE_RADIUS
    size = int(round(2 * half * px_per_mm))
    shift = 4  # Subpixel-Genauigkeit beim Zeichnen
    k = 1 << shift

    def to_px(x, y):
        return ((half + x) * px_per_mm * k, (half - y) * px_per_mm * k)

    img = np.zeros((size, size), np.float32)
    for i, number in enumerate(board.SECTORS):
        a = board.sector_angle_deg(number)
        val = 1.0 if i % 2 == 0 else -1.0
        for r0, r1 in ((board.R_TRIPLE_IN, board.R_TRIPLE_OUT), (board.R_DOUBLE_IN, board.R_DOUBLE_OUT)):
            poly = _band_poly(a - 9, a + 9, r0, r1, to_px).astype(np.int32)
            cv2.fillPoly(img, [poly], val, cv2.LINE_AA, shift)
    c = tuple(int(round(v)) for v in to_px(0, 0))
    cv2.circle(img, c, int(round(board.R_BULL * px_per_mm * k)), -1.0, -1, cv2.LINE_AA, shift)
    cv2.circle(img, c, int(round(board.R_BULLSEYE * px_per_mm * k)), 1.0, -1, cv2.LINE_AA, shift)
    tpl_to_mm = np.array([[1 / px_per_mm, 0, -half], [0, -1 / px_per_mm, half], [0, 0, 1]], np.float64)
    return img, tpl_to_mm


# --- Schritt 2: Ellipse -------------------------------------------------------
def find_board_ellipse(feat: np.ndarray):
    """Ellipse des äußeren Doppelrings: konvexe Hülle aller roten/grünen Board-Pixel.
    Dünne, unterbrochene Ringteile (weit entfernte Boardseite) stören so nicht."""
    mask = (np.abs(feat) > 0.25).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    # Alles, was zum Board gehört, zu einem Block verschmelzen; Fremdobjekte bleiben getrennt
    k = max(5, int(min(feat.shape) * 0.05)) | 1
    blob = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(blob, 8)
    if n < 2:
        return None
    # Board = Block mit viel Rot UND viel Grün (rote/grüne Fremdobjekte sind meist einfarbig)
    red, green = feat > 0.25, feat < -0.25
    best, best_px, best_score = 0, 0, 0
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < 50:
            continue
        comp = labels == i
        r_px, g_px = int(np.count_nonzero(red & comp)), int(np.count_nonzero(green & comp))
        if min(r_px, g_px) > best_score:
            best, best_px, best_score = i, r_px + g_px, min(r_px, g_px)
    pts = cv2.findNonZero(((labels == best) & (mask > 0)).astype(np.uint8))
    if pts is None or best_px < 0.004 * feat.shape[0] * feat.shape[1]:
        return None
    hull = cv2.convexHull(pts)
    canvas = np.zeros(mask.shape, np.uint8)
    cv2.fillConvexPoly(canvas, hull, 255)
    contour, _ = cv2.findContours(canvas, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    outline = contour[0]
    if len(outline) < 5:
        return None
    return cv2.fitEllipse(outline), outline.reshape(-1, 2).astype(np.float64)


def find_bull(feat: np.ndarray, ellipse) -> tuple[float, float] | None:
    """Bull-Mitte: kleine, kompakte Scheibe (grüner Ring + roter Kern) innerhalb des Boards."""
    (cx, cy), (w, h), _ = ellipse
    board_area = math.pi * w * h / 4
    expect = board_area * (board.R_BULL / board.R_DOUBLE_OUT) ** 2
    mask = (np.abs(feat) > 0.25).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, labels, stats, cents = cv2.connectedComponentsWithStats(mask, 8)
    best, best_score = None, 0.0
    for i in range(1, n):
        area = stats[i, cv2.CC_STAT_AREA]
        if not (expect * 0.15 < area < expect * 5):
            continue
        x, y, bw, bh = stats[i, :4]
        comp = labels[y:y + bh, x:x + bw] == i
        f = feat[y:y + bh, x:x + bw]
        red, green = (f > 0.25) & comp, (f < -0.25) & comp
        if red.sum() < 3 or green.sum() < 0.3 * area:
            continue
        contour, _ = cv2.findContours(comp.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        hull_area = cv2.contourArea(cv2.convexHull(contour[0]))
        solidity = area / max(hull_area, 1)
        if solidity < 0.8:
            continue
        ys, xs = np.nonzero(red)
        rx, ry = x + xs.mean(), y + ys.mean()
        # Rot muss in der Mitte des grünen Rings liegen
        gys, gxs = np.nonzero(green)
        off = math.hypot(rx - (x + gxs.mean()), ry - (y + gys.mean())) / math.sqrt(area)
        inside = ((rx - cx) ** 2 + (ry - cy) ** 2) < (max(w, h) / 2) ** 2
        score = solidity * (1 - min(off, 1)) * inside / (1 + abs(math.log(area / expect)))
        if score > best_score:
            best, best_score = (float(rx), float(ry)), score
    return best


def _conic(ellipse) -> np.ndarray:
    (cx, cy), (w, h), ang = ellipse
    a = math.radians(ang)
    rt = np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]])  # R^T
    d = np.diag([2 / w, 2 / h]) @ rt
    m = np.eye(3)
    m[:2, :2] = d
    m[:2, 2] = -d @ np.array([cx, cy])
    return m.T @ np.diag([1.0, 1.0, -1.0]) @ m


def perspective_rectifier(ellipse, bull) -> np.ndarray:
    """Projektive Entzerrung: Die Polare der Bull-Mitte bzgl. der Doppelring-Ellipse ist die
    Fluchtgerade der Board-Ebene. Sie wird ins Unendliche geschoben -> nur noch affine Verzerrung."""
    c = np.array([bull[0], bull[1], 1.0])
    line = _conic(ellipse) @ c
    line = line / (line @ c)
    hp = np.eye(3)
    hp[2] = line
    return hp


def _affine_from_ellipse(ellipse, theta_deg: float) -> np.ndarray:
    """Grobe Abbildung Board-mm -> Bild (ohne Perspektive) mit Board-Drehung theta."""
    (cx, cy), (w, h), ang = ellipse
    ra, rt = math.radians(ang), math.radians(theta_deg)
    rot_a = np.array([[math.cos(ra), -math.sin(ra)], [math.sin(ra), math.cos(ra)]])
    rot_t = np.array([[math.cos(rt), -math.sin(rt)], [math.sin(rt), math.cos(rt)]])
    m = rot_a @ np.diag([w / 2, h / 2]) @ rot_t @ np.diag([1.0, -1.0]) / board.R_DOUBLE_OUT
    return np.array([[m[0, 0], m[0, 1], cx], [m[1, 0], m[1, 1], cy], [0, 0, 1]], np.float64)


# --- Schritt 3: Drehung grob -----------------------------------------------------
def _ring_samples() -> tuple[np.ndarray, np.ndarray]:
    pts, signs = [], []
    for i, number in enumerate(board.SECTORS):
        a = board.sector_angle_deg(number)
        for da in np.linspace(-6, 6, 5):
            for r in (164.5, 167.5):
                pts.append(board.polar_mm(a + da, r))
                signs.append(1.0 if i % 2 == 0 else -1.0)
    return np.array(pts, np.float64), np.array(signs, np.float32)


_SAMPLES = _ring_samples()


def _sample(feat: np.ndarray, h: np.ndarray, pts_mm: np.ndarray) -> np.ndarray:
    p = cv2.perspectiveTransform(pts_mm.reshape(-1, 1, 2), h).reshape(-1, 2)
    xs = np.clip(np.round(p[:, 0]).astype(int), 0, feat.shape[1] - 1)
    ys = np.clip(np.round(p[:, 1]).astype(int), 0, feat.shape[0] - 1)
    return feat[ys, xs]


def scan_rotation(feat: np.ndarray, initial) -> tuple[float, float]:
    pts, signs = _SAMPLES
    blurred = cv2.GaussianBlur(feat, (0, 0), 1.5)
    best = (-1e9, 0.0)
    for theta in np.arange(0.0, PERIOD, 0.5):
        score = float(np.mean(signs * _sample(blurred, initial(theta), pts)))
        best = max(best, (score, float(theta)))
    return best[1], best[0]


# --- Schritt 4: Feinanpassung ----------------------------------------------------
def refine(feat: np.ndarray, h_init: np.ndarray) -> tuple[float, np.ndarray]:
    """ECC-Registrierung des Board-Modells, grob -> fein. Gibt (Korrelation, Homographie) zurück."""
    h = h_init.copy()
    cc = 0.0
    for px_per_mm, blur, iters in ((0.6, 9, 80), (1.2, 5, 80), (2.0, 3, 60)):
        tpl, tpl_to_mm = board_template(px_per_mm)
        tpl = cv2.GaussianBlur(tpl, (0, 0), 0.8)
        warp = (h @ tpl_to_mm).astype(np.float32)
        warp /= warp[2, 2]
        criteria = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, iters, 1e-6)
        try:
            cc, warp = cv2.findTransformECC(tpl, feat, warp, cv2.MOTION_HOMOGRAPHY, criteria, None, blur)
        except cv2.error as exc:
            log.info("ECC (%.1f px/mm) nicht konvergiert: %s", px_per_mm, exc)
            if px_per_mm == 0.6:
                raise
            break
        h = warp.astype(np.float64) @ np.linalg.inv(tpl_to_mm)
        h /= h[2, 2]
    return float(cc), h


# --- Schritt 5: Richtung zur Kamera ----------------------------------------------
def rotate_board(h: np.ndarray, degrees: float) -> np.ndarray:
    """Board-Koordinaten um 'degrees' drehen (z. B. 36° = ein Farbpaar weiter)."""
    r = math.radians(degrees)
    rot = np.array([[math.cos(r), -math.sin(r), 0], [math.sin(r), math.cos(r), 0], [0, 0, 1]])
    out = h @ rot
    return out / out[2, 2]


def camera_direction(h: np.ndarray) -> tuple[float, float]:
    """Richtung (Grad) der Boardseite, die der Kamera am nächsten ist, und Stärke der Perspektive.

    Für eine Homographie ist der Abbildungsmaßstab proportional zu 1/w³ (w = 3. Zeile * Punkt).
    w ist am kleinsten - also die Abbildung am größten - in Richtung -(h31, h32)."""
    hn = h / h[2, 2]
    gx, gy = hn[2, 0], hn[2, 1]
    strength = math.hypot(gx, gy) * board.R_DOUBLE_OUT
    return math.degrees(math.atan2(-gy, -gx)) % 360.0, strength


def correctly_oriented(h: np.ndarray) -> bool:
    """Blick von vorne aufs Board: Board-y zeigt nach oben, Bild-y nach unten -> Orientierung kehrt sich um."""
    p = cv2.perspectiveTransform(np.array([[[0.0, 0.0], [10.0, 0.0], [0.0, 10.0]]]), h)[0]
    a, b = p[1] - p[0], p[2] - p[0]
    return float(a[0] * b[1] - a[1] * b[0]) < 0


def angle_diff(a: float, b: float) -> float:
    return abs((a - b + 180.0) % 360.0 - 180.0)


def resolve_rotation(h: np.ndarray, mount_angle: float) -> tuple[np.ndarray, float, float]:
    """Wählt unter den 10 farbgleichen Drehungen die, die zur Montageposition passt."""
    best = None
    for k in range(int(360 / PERIOD)):
        cand = rotate_board(h, k * PERIOD)
        ang, strength = camera_direction(cand)
        d = angle_diff(ang, mount_angle)
        if best is None or d < best[0]:
            best = (d, cand, ang, strength)
    return best[1], best[2], best[3]


# --- Gesamtablauf ------------------------------------------------------------
def auto_calibrate(frame: np.ndarray, mount_angle: float) -> AutoResult:
    feat = feature_map(frame)
    found = find_board_ellipse(feat)
    if found is None:
        return AutoResult(False, "Kein Board gefunden (rote/grüne Ringe nicht erkannt). "
                                 "Ist das Board gut beleuchtet und vollständig im Bild?")
    ellipse, hull = found
    hp = np.eye(3)
    bull = find_bull(feat, ellipse)
    if bull is not None:
        hp = perspective_rectifier(ellipse, bull)
        rect = cv2.perspectiveTransform(hull.reshape(-1, 1, 2), hp).reshape(-1, 2).astype(np.float32)
        ellipse = cv2.fitEllipse(rect)
    else:
        log.info("Bull nicht gefunden - Start ohne Perspektivkorrektur")
    hp_inv = np.linalg.inv(hp)

    def initial(theta: float) -> np.ndarray:
        h0 = hp_inv @ _affine_from_ellipse(ellipse, theta)
        if not correctly_oriented(h0):  # Entzerrung hat gespiegelt -> zurückspiegeln
            h0 = h0 @ np.diag([1.0, -1.0, 1.0])
        return h0

    theta, coarse = scan_rotation(feat, initial)
    if coarse < 0.05:
        return AutoResult(False, "Board-Ringe nur undeutlich erkannt – Beleuchtung prüfen.")
    try:
        cc, h = refine(feat, initial(theta))
    except cv2.error:
        return AutoResult(False, "Feinanpassung fehlgeschlagen – Board teilweise verdeckt oder unscharf?")
    if not correctly_oriented(h):
        return AutoResult(False, "Ergebnis unplausibel (gespiegelt) – bitte manuell kalibrieren.")
    h, ang, strength = resolve_rotation(h, mount_angle)
    # Plausibilität: Board muss sinnvoll im Bild liegen
    center = cv2.perspectiveTransform(np.array([[[0.0, 0.0]]]), h)[0, 0]
    if not (0 <= center[0] < frame.shape[1] and 0 <= center[1] < frame.shape[0]):
        return AutoResult(False, "Ergebnis unplausibel (Board-Mitte außerhalb des Bildes).", h, cc)
    ring = cv2.perspectiveTransform(
        np.array([[board.polar_mm(a, board.R_DOUBLE_OUT) for a in range(0, 360, 5)]], np.float64), h)[0]
    margin = 2
    if (ring[:, 0].min() < margin or ring[:, 1].min() < margin or ring[:, 0].max() > frame.shape[1] - margin
            or ring[:, 1].max() > frame.shape[0] - margin):
        return AutoResult(False, "Das Board ist nicht vollständig im Bild – Kamera so ausrichten, dass der "
                                 "komplette Doppelring sichtbar ist.", h, cc, ang, strength)
    if cc < 0.7:
        return AutoResult(False, f"Board nur schwach erkannt (Übereinstimmung {cc:.0%}). "
                                 "Beleuchtung prüfen oder manuell kalibrieren.", h, cc, ang, strength)
    msg = f"Board erkannt, Übereinstimmung {cc:.0%}."
    if angle_diff(ang, mount_angle) > 25:
        msg += (f" Achtung: erkannte Kamerarichtung {ang:.0f}° passt schlecht zur Montageposition "
                f"{mount_angle:.0f}° – Zahlen im Overlay prüfen und ggf. drehen.")
    elif strength < 0.04:
        msg += " Kamera schaut fast frontal aufs Board – Drehung bitte am Overlay prüfen."
    return AutoResult(True, msg, h, cc, ang, strength)
