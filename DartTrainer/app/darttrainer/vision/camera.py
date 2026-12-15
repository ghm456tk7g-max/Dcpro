"""Kamera-Erfassung: ein Hintergrund-Thread pro Kamera, immer das neueste Bild verfügbar."""
from __future__ import annotations

import logging
import sys
import threading
import time
from dataclasses import asdict, dataclass, field

import cv2
import numpy as np

from ..core import board
from . import synthetic
from .calibration import Calibration

log = logging.getLogger(__name__)

# Index für die eingebauten Testbilder (ohne echte Kamera)
SYNTHETIC_BASE = 1000

# DirectShow mag es nicht, wenn mehrere Kameras exakt gleichzeitig geöffnet werden
_OPEN_LOCK = threading.Lock()

RESOLUTIONS = [(640, 480), (800, 600), (1280, 720), (1280, 960), (1600, 1200), (1920, 1080)]


@dataclass
class CameraConfig:
    slot: int                      # 0..2  (Kamera 1..3 im Programm)
    device_index: int = -1         # -1 = nicht zugewiesen
    device_name: str = ""
    width: int = 1280
    height: int = 720
    fps: int = 30
    mjpg: bool = True              # MJPG spart USB-Bandbreite (wichtig bei 3 Kameras)
    calibration: dict = field(default_factory=dict)
    mount_angle: float = -1.0      # Position am Board in Grad (0 = bei 6, 90 = bei 20), -1 = Standard

    def __post_init__(self) -> None:
        if self.mount_angle < 0:
            self.mount_angle = board.DEFAULT_MOUNTS[self.slot % len(board.DEFAULT_MOUNTS)]

    @property
    def assigned(self) -> bool:
        return self.device_index >= 0

    def calib(self) -> Calibration:
        return Calibration.from_dict(self.calibration)

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "CameraConfig":
        known = {k: v for k, v in data.items() if k in cls.__dataclass_fields__}
        return cls(**known)


class CameraStream:
    def __init__(self, cfg: CameraConfig) -> None:
        self.cfg = cfg
        self._lock = threading.Lock()
        self._frame: np.ndarray | None = None
        self._frame_id = 0
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self.status = "gestoppt"
        self.fps = 0.0
        self.actual_size = (0, 0)

    # --- Steuerung --------------------------------------------------------
    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name=f"cam{self.cfg.slot}", daemon=True)
        self._thread.start()

    def stop(self, timeout: float = 3.0) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout)
        self._thread = None
        self.status = "gestoppt"

    def latest(self) -> tuple[np.ndarray | None, int]:
        with self._lock:
            return self._frame, self._frame_id

    # --- Thread -----------------------------------------------------------
    def _open(self) -> cv2.VideoCapture | None:
        cfg = self.cfg
        backend = cv2.CAP_DSHOW if sys.platform == "win32" else cv2.CAP_ANY
        with _OPEN_LOCK:
            cap = cv2.VideoCapture(cfg.device_index, backend)
            if not cap.isOpened():
                cap.release()
                return None
            if cfg.mjpg:
                cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*"MJPG"))
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, cfg.width)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, cfg.height)
            cap.set(cv2.CAP_PROP_FPS, cfg.fps)
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        return cap

    def _publish(self, frame: np.ndarray) -> None:
        with self._lock:
            self._frame = frame
            self._frame_id += 1
        self.actual_size = (frame.shape[1], frame.shape[0])

    def _run(self) -> None:
        if self.cfg.device_index >= SYNTHETIC_BASE:
            self._run_synthetic()
            return
        count, t0 = 0, time.monotonic()
        while not self._stop.is_set():
            self.status = "verbinde ..."
            cap = self._open()
            if cap is None:
                self.status = "nicht verfügbar"
                self._stop.wait(2.0)
                continue
            self.status = "läuft"
            failures = 0
            while not self._stop.is_set():
                ok, frame = cap.read()
                if not ok or frame is None:
                    failures += 1
                    if failures > 30:
                        self.status = "Verbindung verloren"
                        break
                    time.sleep(0.02)
                    continue
                failures = 0
                self._publish(frame)
                count += 1
                now = time.monotonic()
                if now - t0 >= 1.0:
                    self.fps = count / (now - t0)
                    count, t0 = 0, now
            cap.release()
        self.fps = 0.0

    def _run_synthetic(self) -> None:
        self.status = "läuft (Testbild)"
        view = self.cfg.device_index - SYNTHETIC_BASE
        t_start = time.monotonic()
        while not self._stop.is_set():
            t = time.monotonic() - t_start
            self._publish(synthetic.render_camera(view, self.cfg.width, self.cfg.height, t))
            self.fps = 15.0
            self._stop.wait(1 / 15)


class CameraManager:
    """Verwaltet die 3 Kamera-Slots und ihre Streams."""

    SLOTS = 3

    def __init__(self, db) -> None:
        self.db = db
        raw = db.get("cameras", []) or []
        by_slot = {d.get("slot"): d for d in raw if isinstance(d, dict)}
        self.configs = [CameraConfig.from_dict(by_slot[s]) if s in by_slot else CameraConfig(slot=s)
                        for s in range(self.SLOTS)]
        self.streams: list[CameraStream | None] = [None] * self.SLOTS

    def save(self) -> None:
        self.db.set("cameras", [c.to_dict() for c in self.configs])

    def reconcile_devices(self, devices) -> None:
        """Wenn Windows die Reihenfolge der Kameras ändert: per Gerätename wieder zuordnen."""
        names = [d.name for d in devices]
        taken: set[int] = set()
        for cfg in self.configs:
            if not cfg.assigned or cfg.device_index >= SYNTHETIC_BASE or not cfg.device_name:
                continue
            if cfg.device_index < len(names) and names[cfg.device_index] == cfg.device_name \
                    and cfg.device_index not in taken:
                taken.add(cfg.device_index)
                continue
            for i, n in enumerate(names):
                if n == cfg.device_name and i not in taken:
                    log.info("Kamera %s: Index %s -> %s (%s)", cfg.slot + 1, cfg.device_index, i, n)
                    cfg.device_index = i
                    taken.add(i)
                    break

    def start_all(self) -> None:
        for slot in range(self.SLOTS):
            self.restart(slot)

    def restart(self, slot: int) -> None:
        old = self.streams[slot]
        if old:
            old.stop()
        cfg = self.configs[slot]
        if cfg.assigned:
            stream = CameraStream(cfg)
            stream.start()
            self.streams[slot] = stream
        else:
            self.streams[slot] = None

    def stop_all(self) -> None:
        for s in self.streams:
            if s:
                s._stop.set()
        for s in self.streams:
            if s:
                s.stop()
