"""Synthetisches Dartboard-Kamerabild (Testbild / Selbsttest / Demo ohne Kameras)."""
from __future__ import annotations

import math
import time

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


# Drei Kameras wie bei einem typischen Kamera-Ring: 120 Grad versetzt (bei 12|5, bei 6, bei 7|19),
# etwas vor dem Board und schräg auf die Mitte gerichtet, jeweils leicht verdreht montiert.
MOUNT_ANGLES = [117.0, 0.0, 243.0]
_CAMS = [  # (Winkel am Board, Abstand von der Mitte, Abstand vor dem Board, Verdrehung)
    (117.0, 330.0, 260.0, 4.0),
    (0.0, 320.0, 250.0, -6.0),
    (243.0, 335.0, 265.0, 9.0),
]


def camera_pose(view: int, width: int = 1280, height: int = 720):
    """Lochkamera: K (3x3), R (3x3), t (3) für Weltpunkte in Board-mm (z = vom Board weg)."""
    angle, radius, dist, roll = _CAMS[view % len(_CAMS)]
    a = math.radians(angle)
    cam = np.array([radius * math.cos(a), radius * math.sin(a), dist])
    z = -cam / np.linalg.norm(cam)                       # Blickrichtung: Board-Mitte
    up = np.array([0.0, 0.0, 1.0])                       # "oben" im Bild = vom Board weg
    y = -(up - up.dot(z) * z)
    y /= np.linalg.norm(y)
    x = np.cross(y, z)
    r = math.radians(roll)
    x, y = math.cos(r) * x + math.sin(r) * y, -math.sin(r) * x + math.cos(r) * y
    rot = np.stack([x, y, z])
    t = -rot @ cam
    f = 0.62 * width
    k = np.array([[f, 0, width / 2], [0, f, height / 2], [0, 0, 1]])
    return k, rot, t


def camera_homography(view: int, width: int = 1280, height: int = 720) -> np.ndarray:
    """Wahre Abbildung Board-mm -> Kamerapixel (Board-Ebene z=0)."""
    k, rot, t = camera_pose(view, width, height)
    h = k @ np.column_stack([rot[:, 0], rot[:, 1], t])
    return h / h[2, 2]


# --- Simulierte Darts (für Tests und den Demo-Modus ohne Kameras) -----------------------------
class SimDart:
    def __init__(self, x: float, y: float, direction=None, color=(200, 60, 30), flying: bool = False):
        self.x, self.y = x, y
        d = np.array(direction if direction is not None else (0.0, 0.12, 1.0), float)
        self.dir = d / np.linalg.norm(d)
        self.color = color
        self.flying = flying       # noch in der Luft (Bewegungsunschärfe, weit vor dem Board)

    def points(self, s: np.ndarray) -> np.ndarray:
        base = np.array([self.x, self.y, 0.0])
        if self.flying:
            base = base + self.dir * 380.0
        return base[None, :] + s[:, None] * self.dir[None, :]


class SimBoard:
    """Gemeinsamer Zustand aller Testbild-Kameras: steckende Darts und ggf. eine Hand."""

    def __init__(self) -> None:
        import threading
        self.lock = threading.Lock()
        self.darts: list[SimDart] = []
        self.hand: tuple[float, float, float] | None = None   # Position (mm) der Hand vor dem Board
        self.wobble = 0.0                                      # Nachschwingen des letzten Darts

    def snapshot(self):
        with self.lock:
            return list(self.darts), self.hand, self.wobble


SIM = SimBoard()


class DemoThrower:
    """Wirft im Testbild-Modus Darts (für Vorführung und Selbsttest der automatischen Erkennung)."""

    def __init__(self, sim: SimBoard | None = None, seed: int | None = None) -> None:
        self.sim = sim or SIM
        self.rng = np.random.default_rng(seed)
        self.busy = False

    def _run(self, steps) -> None:
        import threading

        def worker():
            try:
                for fn, delay in steps:
                    fn()
                    time.sleep(delay)
            finally:
                self.busy = False
        self.busy = True
        threading.Thread(target=worker, daemon=True).start()

    def throw(self, x: float, y: float, spread: float = 12.0) -> None:
        if self.busy:
            return
        x, y = x + self.rng.normal(0, spread), y + self.rng.normal(0, spread)
        direction = (self.rng.normal(0, 0.12), self.rng.normal(0.12, 0.1), 1.0)
        color = tuple(int(c) for c in self.rng.integers(30, 230, 3))
        dart = SimDart(x, y, direction, color, flying=True)

        def appear():
            with self.sim.lock:
                self.sim.darts.append(dart)

        def land():
            with self.sim.lock:
                dart.flying = False
                self.sim.wobble = 0.08

        def calm():
            with self.sim.lock:
                self.sim.wobble = 0.0
        self._run([(appear, 0.12), (land, 0.25), (calm, 0.0)])

    def takeout(self) -> None:
        if self.busy:
            return

        def hand(pos):
            def f():
                with self.sim.lock:
                    self.sim.hand = pos
            return f

        def clear():
            with self.sim.lock:
                self.sim.darts = []
        self._run([(hand((0.0, 150.0, 90.0)), 0.3), (hand((0.0, 100.0, 90.0)), 0.3), (clear, 0.3),
                   (hand(None), 0.0)])
LIGHT = np.array([0.25, 0.55, 1.0]) / np.linalg.norm([0.25, 0.55, 1.0])

# Abschnitte eines Steeldarts entlang der Achse (mm): (von, bis, Durchmesser, Farbe BGR)
_DART_PARTS = [
    (0.0, 30.0, 2.2, (200, 200, 205)),     # Spitze (Stahl)
    (30.0, 75.0, 7.0, (70, 70, 78)),       # Barrel (Tungsten)
    (75.0, 108.0, 5.0, (25, 25, 25)),      # Schaft
]
_FLIGHT = (104.0, 146.0, 10.0, 31.0)        # Flight: von, bis, Breite vorne, Breite hinten


def _project(k, rot, t, pts: np.ndarray):
    cam = pts @ rot.T + t
    uv = cam @ k.T
    return uv[:, :2] / uv[:, 2:3], cam[:, 2]


def _draw_dart(img, k, rot, t, dart: SimDart, wobble: float, rng) -> None:
    d = dart
    if wobble:
        jitter = rng.normal(0, wobble, 3)
        jitter[2] = 0
        d = SimDart(dart.x, dart.y, dart.dir + jitter, dart.color, dart.flying)
    f = k[0, 0]
    for s0, s1, dia, color in _DART_PARTS:
        pts, depth = _project(k, rot, t, d.points(np.array([s0, s1])))
        width = max(1, int(round(dia * f / max(depth.mean(), 1.0))))
        p0, p1 = (tuple(int(round(v)) for v in pts[0]), tuple(int(round(v)) for v in pts[1]))
        cv2.line(img, p0, p1, color, width, cv2.LINE_AA)
    # Flight: zwei sich kreuzende Flächen
    u = np.cross(d.dir, [1.0, 0.0, 0.0])
    if np.linalg.norm(u) < 1e-3:
        u = np.cross(d.dir, [0.0, 1.0, 0.0])
    u /= np.linalg.norm(u)
    v = np.cross(d.dir, u)
    s0, s1, w0, w1 = _FLIGHT
    a, b = d.points(np.array([s0]))[0], d.points(np.array([s1]))[0]
    for axis, shade in ((u, 1.0), (v, 0.75)):
        quad = np.array([a - axis * w0 / 2, a + axis * w0 / 2, b + axis * w1 / 2, b - axis * w1 / 2])
        pts, _ = _project(k, rot, t, quad)
        col = tuple(int(c * shade) for c in d.color)
        cv2.fillConvexPoly(img, np.round(pts).astype(np.int32), col, cv2.LINE_AA)


def _draw_shadow(img, k, rot, t, dart: SimDart) -> None:
    if dart.flying:
        return
    s = np.linspace(0, 140, 8)
    pts3 = dart.points(s)
    shadow = pts3 - LIGHT[None, :] * (pts3[:, 2:3] / LIGHT[2])
    pts, _ = _project(k, rot, t, shadow)
    overlay = img.copy()
    cv2.polylines(overlay, [np.round(pts).astype(np.int32)], False, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.addWeighted(overlay, 0.35, img, 0.65, 0, img)


def _draw_hand(img, k, rot, t, hand) -> None:
    hx, hy, hz = hand
    ang = np.linspace(0, 2 * np.pi, 24)
    pts3 = np.stack([hx + 55 * np.cos(ang), hy + 80 * np.sin(ang), np.full_like(ang, hz)], axis=1)
    pts, depth = _project(k, rot, t, pts3)
    if (depth <= 1).any():
        return
    cv2.fillPoly(img, [np.round(pts).astype(np.int32)], (120, 150, 205), cv2.LINE_AA)
    arm = np.array([[hx, hy - 60, hz], [hx + 40, hy - 400, hz + 150]])
    p, _ = _project(k, rot, t, arm)
    cv2.line(img, tuple(np.round(p[0]).astype(int)), tuple(np.round(p[1]).astype(int)), (110, 140, 195), 60)


_TOP_CACHE: np.ndarray | None = None


def render_camera(view: int, width: int = 1280, height: int = 720, t: float = 0.0,
                  sim: SimBoard | None = None, noise: bool = True) -> np.ndarray:
    global _TOP_CACHE
    if _TOP_CACHE is None:
        _TOP_CACHE = render_top_view()
    # Draufsicht-Pixel -> mm
    top_to_mm = np.array([[1 / PX_PER_MM, 0, -TOP_HALF], [0, -1 / PX_PER_MM, TOP_HALF], [0, 0, 1]], np.float64)
    h = camera_homography(view, width, height) @ top_to_mm
    frame = cv2.warpPerspective(_TOP_CACHE, h, (width, height), borderValue=(70, 80, 90))
    darts, hand, wobble = (sim or SIM).snapshot()
    if darts or hand:
        k, rot, tr = camera_pose(view, width, height)
        rng = np.random.default_rng()
        for dart in darts:
            _draw_shadow(frame, k, rot, tr, dart)
        # weiter entfernte Darts zuerst zeichnen
        cam_pos = -rot.T @ tr
        for i, dart in sorted(enumerate(darts), key=lambda e: -np.linalg.norm(e[1].points(np.array([60.0]))[0]
                                                                                 - cam_pos)):
            _draw_dart(frame, k, rot, tr, dart, wobble if i == len(darts) - 1 else 0.0, rng)
        if hand is not None:
            _draw_hand(frame, k, rot, tr, hand)
    if not noise:
        return frame
    # leichtes Rauschen + Helligkeitsschwankung wie bei einer echten Webcam
    gain = 1.0 + 0.04 * math.sin(t * 0.7 + view)
    noise_img = np.random.default_rng().integers(0, 6, frame.shape, dtype=np.uint8)
    return cv2.convertScaleAbs(frame, alpha=gain) + noise_img
