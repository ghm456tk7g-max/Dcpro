"""Dart-Erkennung pro Kamera: Bewegung, Differenzbild zur Referenz, Dart-Form und Spitze.

Ablauf pro Kamera:
- Jedes Bild wird mit dem vorherigen verglichen -> Bewegung ja/nein (Wurf, Hand, Nachschwingen).
- Ist das Bild wieder ruhig, wird es mit dem Referenzbild (Board vor dem Wurf) verglichen.
- Die neue Veränderung wird als Dart vermessen: Hauptachse (PCA), beide Enden, Breite an den Enden.
  Die Spitze ist das schmale Ende (Flight = breit). Beide Enden werden weitergegeben, die
  3-Kamera-Fusion entscheidet endgültig (nur die Spitze liegt auf der Board-Ebene).
- Nach jedem Wurf wird das Referenzbild aktualisiert (dynamische Referenz gegen Lichtänderungen).
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import cv2
import numpy as np

from ..core import board

MOTION_SCALE = 0.25          # Bewegungsprüfung auf verkleinertem Bild (schnell)


@dataclass
class Observation:
    """Ergebnis einer Kamera für einen neuen Dart."""
    tip_px: tuple[float, float]       # wahrscheinliche Spitze (Bildpixel)
    tail_px: tuple[float, float]      # anderes Ende
    tip_conf: float                   # 0.5 = unklar welches Ende, 1 = sicher
    area: float                       # Fläche der Veränderung (px)
    elongation: float                 # Länge/Breite
    line_pt: tuple[float, float] = (0.0, 0.0)     # Dart-Achse im Bild (Punkt + Richtung)
    line_dir: tuple[float, float] = (1.0, 0.0)


@dataclass
class ChangeResult:
    kind: str                          # "none" | "dart" | "large"
    changed_area: float = 0.0
    obs: Observation | None = None
    mask: np.ndarray | None = None


def preprocess(frame: np.ndarray) -> np.ndarray:
    """Graustufen + leichte Glättung; CLAHE gleicht lokale Lichtunterschiede (Lichtring, Schatten) aus."""
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY) if frame.ndim == 3 else frame
    gray = cv2.GaussianBlur(gray, (5, 5), 0)
    return gray


class BoardGeometry:
    """Abgeleitete Größen aus der Kalibrierung einer Kamera."""

    def __init__(self, h_img_to_mm: np.ndarray, size: tuple[int, int]) -> None:
        self.h = h_img_to_mm
        self.h_inv = np.linalg.inv(h_img_to_mm)
        self.size = size
        w, hgt = size
        ang = np.linspace(0, 2 * np.pi, 90, endpoint=False)
        ring = np.stack([1.0 * np.cos(ang), 1.0 * np.sin(ang)], axis=1)
        roi_ring = cv2.perspectiveTransform((ring * (board.R_BOARD + 15)).reshape(-1, 1, 2), self.h_inv)
        self.roi = np.zeros((hgt, w), np.uint8)
        cv2.fillPoly(self.roi, [np.round(roi_ring).astype(np.int32)], 255)
        # Darts ragen vom Board weg -> nach "außen" im Bild großzügig erweitern
        grow = max(15, int(0.25 * math.sqrt(cv2.countNonZero(self.roi))))
        self.roi_wide = cv2.dilate(self.roi, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (grow, grow)))
        self.roi_small = cv2.resize(self.roi_wide, None, fx=MOTION_SCALE, fy=MOTION_SCALE,
                                    interpolation=cv2.INTER_NEAREST)
        self.board_area_px = float(cv2.countNonZero(self.roi))
        self.px_per_mm = math.sqrt(self.board_area_px / (math.pi * (board.R_BOARD + 15) ** 2))

    def to_mm(self, pt) -> tuple[float, float]:
        p = cv2.perspectiveTransform(np.array([[pt]], np.float64), self.h)[0, 0]
        return float(p[0]), float(p[1])

    def scale_at(self, x_mm: float, y_mm: float) -> float:
        """Lokaler Maßstab (px pro mm) an einer Board-Stelle - für die Gewichtung der Kameras."""
        pts = np.array([[[x_mm, y_mm], [x_mm + 5, y_mm], [x_mm, y_mm + 5]]], np.float64)
        p = cv2.perspectiveTransform(pts, self.h_inv)[0]
        a, b = p[1] - p[0], p[2] - p[0]
        return math.sqrt(abs(a[0] * b[1] - a[1] * b[0])) / 5.0


def motion_amount(prev_small: np.ndarray, cur_small: np.ndarray, roi_small: np.ndarray) -> float:
    """Anteil bewegter Pixel im Board-Bereich (0..1)."""
    diff = cv2.absdiff(prev_small, cur_small)
    moving = (diff > 18) & (roi_small > 0)
    return float(np.count_nonzero(moving)) / max(1, int(np.count_nonzero(roi_small)))


def smooth_color(frame: np.ndarray) -> np.ndarray:
    return cv2.GaussianBlur(frame, (5, 5), 0)


def change_mask(ref: np.ndarray, cur: np.ndarray, geo: BoardGeometry):
    """Veränderung gegenüber der Referenz (Farbbilder, geglättet).

    Gibt (Maske, Differenzbild, Rauschniveau) zurück. Schatten werden entfernt: Ein Schatten macht
    das Board nur dunkler, die Farbe (Verhältnis der Kanäle) bleibt gleich."""
    sel = geo.roi_wide > 0
    ref_f = ref.astype(np.float32)
    cur_f = cur.astype(np.float32)
    r_med = float(np.median(ref_f[sel])) or 1.0
    gain = float(np.median(cur_f[sel])) / r_med
    ref_f *= gain
    diff = np.abs(cur_f - ref_f).max(axis=2)
    diff[~sel] = 0
    noise = float(np.median(diff[sel])) + 1.0
    thr = max(20.0, 5.0 * noise)
    mask = diff > thr
    # Schatten: gleichmäßig dunkler, gleiche Farbe
    ref_sum = ref_f.sum(axis=2) + 1.0
    cur_sum = cur_f.sum(axis=2) + 1.0
    ratio = cur_sum / ref_sum
    chroma = np.abs(cur_f / cur_sum[..., None] - ref_f / ref_sum[..., None]).sum(axis=2)
    shadow = (ratio > 0.25) & (ratio < 0.93) & (chroma < 0.06)
    mask = (mask & ~shadow).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    k = max(3, int(round(geo.px_per_mm * 2.5))) | 1
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    diff[shadow] = 0
    return mask, diff, noise


def _end_width(proj_u: np.ndarray, proj_v: np.ndarray, at_start: bool, length: float) -> float:
    """Breite des Blobs im Endbereich (15 % der Länge) senkrecht zur Achse."""
    span = 0.15 * length
    sel = proj_u <= proj_u.min() + span if at_start else proj_u >= proj_u.max() - span
    if sel.sum() < 3:
        return 0.0
    v = proj_v[sel]
    return float(np.percentile(v, 95) - np.percentile(v, 5))


def _centerline(pts: np.ndarray, axis: np.ndarray, normal: np.ndarray, mean: np.ndarray):
    """Mittellinie des Darts: Mitte jeder Querscheibe, schmale Abschnitte (Barrel, Schaft) zählen mehr."""
    u = (pts - mean) @ axis
    v = (pts - mean) @ normal
    lo, hi = u.min(), u.max()
    n_bins = max(8, int((hi - lo) / 3))
    edges = np.linspace(lo, hi, n_bins + 1)
    idx = np.clip(np.digitize(u, edges) - 1, 0, n_bins - 1)
    cu, cv_, w = [], [], []
    for b in range(n_bins):
        sel = idx == b
        if sel.sum() < 2:
            continue
        vb = v[sel]
        width = np.percentile(vb, 90) - np.percentile(vb, 10) + 1.0
        cu.append(u[sel].mean())
        cv_.append(np.median(vb))
        w.append(1.0 / width ** 2)
    if len(cu) < 3:
        return mean, axis
    cu, cv_, w = np.array(cu), np.array(cv_), np.array(w)
    sw = w.sum()
    mu, mv = (w * cu).sum() / sw, (w * cv_).sum() / sw
    a = (w * (cu - mu) * (cv_ - mv)).sum() / max((w * (cu - mu) ** 2).sum(), 1e-9)
    point = mean + axis * mu + normal * mv
    direction = axis + normal * a
    return point, direction / np.linalg.norm(direction)


def _extend_tip(tip: np.ndarray, direction: np.ndarray, diff: np.ndarray, thr: float, ppmm: float) -> np.ndarray:
    """Die dünne Stahlspitze hebt sich kaum ab: entlang der Achse mit niedriger Schwelle weitersuchen."""
    h, w = diff.shape
    half = max(1, int(round(ppmm * 1.2)))
    normal = np.array([-direction[1], direction[0]])
    last = tip.copy()
    gap = 0
    for step in range(1, int(40 * ppmm)):
        p = tip + direction * step
        hit = False
        for o in range(-half, half + 1):
            q = p + normal * o
            x, y = int(round(q[0])), int(round(q[1]))
            if 0 <= x < w and 0 <= y < h and diff[y, x] > thr:
                hit = True
                break
        if hit:
            last = p
            gap = 0
        else:
            gap += 1
            if gap > max(2, int(ppmm * 1.5)):
                break
    return last


def analyse_change(mask: np.ndarray, geo: BoardGeometry, diff: np.ndarray | None = None,
                   noise: float = 1.0) -> ChangeResult:
    changed = float(cv2.countNonZero(mask))
    ppmm = geo.px_per_mm
    # Ein Dart (sichtbar ~60-150 mm lang, 2-30 mm breit) bedeckt grob 300-2500 mm² Bildfläche
    min_area = 120 * ppmm * ppmm
    large_area = 9000 * ppmm * ppmm
    if changed < min_area:
        return ChangeResult("none", changed, mask=mask)
    if changed > large_area:
        return ChangeResult("large", changed, mask=mask)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    if n < 2:
        return ChangeResult("none", changed, mask=mask)
    # Saat = längstes Teilstück (meist Barrel/Schaft - der Flight ist zwar groß, aber kompakt)
    comps = {}
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < 0.02 * min_area:
            continue
        cy, cx = np.nonzero(labels == i)
        p = np.stack([cx, cy], axis=1).astype(np.float64)
        if len(p) < 5:
            continue
        m_ = p.mean(axis=0)
        _, vv = np.linalg.eigh(np.cov((p - m_).T))
        ax_ = vv[:, 1]
        u_ = (p - m_) @ ax_
        comps[i] = (p, m_, ax_, float(u_.max() - u_.min()))
    if not comps:
        return ChangeResult("none", changed, mask=mask)
    main = max(comps, key=lambda i: comps[i][3] + 0.02 * len(comps[i][0]))
    pts, mean, axis, _ = comps[main]
    # Teile desselben Darts (Flight, Spitze - durch Board-Farben getrennt) entlang der Achse dazunehmen
    for i, (other, om, _, _) in comps.items():
        if i == main:
            continue
        rel = om - mean
        perp = abs(rel[0] * axis[1] - rel[1] * axis[0])
        if perp < 10 * ppmm + 0.08 * abs(rel @ axis) and abs(rel @ axis) < 150 * ppmm:
            pts = np.vstack([pts, other])
    mean = pts.mean(axis=0)
    _, vecs = np.linalg.eigh(np.cov((pts - mean).T))
    axis, normal = vecs[:, 1], vecs[:, 0]
    u = (pts - mean) @ axis
    v = (pts - mean) @ normal
    length = float(u.max() - u.min())
    width = float(np.percentile(v, 95) - np.percentile(v, 5)) or 1.0
    elong = length / width
    if length < 25 * ppmm or elong < 2.0:
        # kompakte Veränderung: kein Dart-Profil (Lichtreflex, Abpraller-Spur, Hand ...)
        return ChangeResult("none" if length < 25 * ppmm else "large", changed, mask=mask)
    w_start = _end_width(u, v, True, length)
    w_end = _end_width(u, v, False, length)

    def end_point(at_start: bool) -> np.ndarray:
        k = max(3, int(0.01 * len(u)))
        idx = np.argsort(u)[:k] if at_start else np.argsort(u)[-k:]
        return pts[idx].mean(axis=0)

    p_start, p_end = end_point(True), end_point(False)
    if w_start <= w_end:
        tip, tail, w_tip, w_tail = p_start, p_end, w_start, w_end
    else:
        tip, tail, w_tip, w_tail = p_end, p_start, w_end, w_start
    conf = 0.5 + 0.5 * min(1.0, max(0.0, (w_tail - w_tip) / max(w_tail, 1e-6)))
    # Achse präzise über die Mittellinie, Endpunkte auf die Achse legen
    line_pt, line_dir = _centerline(pts, axis, normal, mean)

    def proj(q: np.ndarray) -> np.ndarray:
        return line_pt + line_dir * ((q - line_pt) @ line_dir)

    tip_a, tail_a = proj(tip), proj(tail)
    if diff is not None:
        out_dir = (tip_a - tail_a) / max(np.linalg.norm(tip_a - tail_a), 1e-6)
        low = max(8.0, 2.5 * noise)
        tip_a = _extend_tip(tip_a, out_dir, diff, low, ppmm)
        tail_a = _extend_tip(tail_a, -out_dir, diff, low, ppmm)
    obs = Observation((float(tip_a[0]), float(tip_a[1])), (float(tail_a[0]), float(tail_a[1])), conf,
                      changed, elong, (float(line_pt[0]), float(line_pt[1])),
                      (float(line_dir[0]), float(line_dir[1])))
    return ChangeResult("dart", changed, obs, mask)


class CameraWatcher:
    """Zustand einer Kamera: Referenzbild, Bewegung, letztes ruhiges Bild."""

    def __init__(self, slot: int) -> None:
        self.slot = slot
        self.geo: BoardGeometry | None = None
        self.geo_key = None
        self.ref: np.ndarray | None = None          # Board-Zustand vor dem nächsten Dart
        self.empty_ref: np.ndarray | None = None    # leeres Board (nach dem Ziehen)
        self.prev_small: np.ndarray | None = None
        self.current: np.ndarray | None = None
        self.last_motion_t = -1e9
        self.motion = 0.0
        self.frames = 0
        self.fresh = 0               # ruhige Bilder seit der letzten Bewegung
        self.last_frame_t = -1e9

    def set_geometry(self, h_img_to_mm: np.ndarray, size: tuple[int, int], key) -> None:
        if key != self.geo_key:
            self.geo = BoardGeometry(h_img_to_mm, size)
            self.geo_key = key
            self.ref = self.empty_ref = None
            self.prev_small = None

    def update(self, frame: np.ndarray, now: float) -> None:
        gray = preprocess(frame)
        small = cv2.resize(gray, None, fx=MOTION_SCALE, fy=MOTION_SCALE, interpolation=cv2.INTER_AREA)
        if self.prev_small is not None and self.geo is not None and small.shape == self.prev_small.shape:
            self.motion = motion_amount(self.prev_small, small, self.geo.roi_small)
            if self.motion > 0.0015:
                self.last_motion_t = now
                self.fresh = 0
            else:
                self.fresh += 1
        self.prev_small = small
        self.last_frame_t = now
        self.current = smooth_color(frame)
        self.frames += 1
        if self.ref is None and self.frames > 3:
            self.ref = self.current.copy()
            if self.empty_ref is None:
                self.empty_ref = self.current.copy()

    def stable_for(self, now: float) -> float:
        return now - self.last_motion_t

    def settled(self, now: float, settle: float) -> bool:
        """Ruhig - und zwar mit frischen Bildern (ein hängender Stream zählt nicht als ruhig)."""
        return self.stable_for(now) >= settle and self.fresh >= 2

    def compare(self, reference: np.ndarray | None) -> ChangeResult:
        if reference is None or self.current is None or self.geo is None:
            return ChangeResult("none")
        mask, diff, noise = change_mask(reference, self.current, self.geo)
        return analyse_change(mask, self.geo, diff, noise)

    def accept_current(self, empty: bool = False) -> None:
        if self.current is not None:
            self.ref = self.current.copy()
            if empty:
                self.empty_ref = self.current.copy()
