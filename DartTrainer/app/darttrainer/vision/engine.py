"""Erkennungs-Engine: verbindet die 3 Kameras zu einem Board-Zustand (wie bei Autodarts):

    BEREIT (werfen) -> Bewegung -> Dart erkannt -> ... -> 3 Darts -> DARTS ZIEHEN -> Board leer -> BEREIT

Die Kernlogik (`step`) ist zeitgesteuert und ohne Threads testbar; `start()` lässt sie im
Hintergrund auf den Live-Kamerabildern laufen. Ereignisse werden in eine Warteschlange gelegt.
"""
from __future__ import annotations

import logging
import queue
import threading
import time
from dataclasses import dataclass, field

from ..core import board
from .detector import CameraWatcher
from .fusion import CamCandidate, FusedDart, fuse

log = logging.getLogger(__name__)

SETTLE_S = 0.35          # so lange muss das Bild nach einer Bewegung ruhig sein
DARTS_PER_VISIT = 3

READY, MOTION, TAKEOUT, WAITING = "bereit", "bewegung", "ziehen", "warte"
STATE_TEXT = {
    READY: "Bereit – werfen",
    MOTION: "Bewegung …",
    TAKEOUT: "Darts ziehen",
    WAITING: "Keine kalibrierte Kamera",
}


@dataclass
class Event:
    kind: str                          # "dart" | "takeout_started" | "takeout_done" | "state" | "uncertain"
    dart: FusedDart | None = None
    state: str = ""
    info: dict = field(default_factory=dict)

    @property
    def hit(self):
        return board.score_point(self.dart.x, self.dart.y) if self.dart else None


class DetectionEngine:
    def __init__(self, cameras) -> None:
        self.cameras = cameras
        self.watchers = [CameraWatcher(s) for s in range(cameras.SLOTS)]
        self.events: queue.Queue[Event] = queue.Queue()
        self.state = WAITING
        self.darts: list[FusedDart] = []
        self.last_obs: dict[int, object] = {}
        self._last_ids = [-1] * cameras.SLOTS
        self._motion_seen = False
        self._relearn_t: float | None = None
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self.enabled = True

    # --- Hilfen ---------------------------------------------------------------
    def _set_state(self, state: str) -> None:
        if state != self.state:
            self.state = state
            self.events.put(Event("state", state=state))

    def active_slots(self, now: float | None = None) -> list[int]:
        """Kalibrierte Kameras mit Referenzbild, die noch Bilder liefern (> 2 s Funkstille = ausgefallen)."""
        return [w.slot for w in self.watchers if w.geo is not None and w.ref is not None
                and (now is None or now - w.last_frame_t < 2.0)]

    def _sync_geometry(self, slot: int, frame) -> bool:
        cfg = self.cameras.configs[slot]
        h, w = frame.shape[:2]
        hom = cfg.calib().homography(w, h)
        if hom is None:
            self.watchers[slot].geo = None
            self.watchers[slot].geo_key = None
            return False
        key = (tuple(map(tuple, cfg.calibration.get("image_points", []))), w, h)
        self.watchers[slot].set_geometry(hom, (w, h), key)
        return True

    # --- Kernlogik --------------------------------------------------------------
    def feed(self, slot: int, frame, now: float) -> None:
        """Ein neues Kamerabild verarbeiten."""
        if not self._sync_geometry(slot, frame):
            return
        self.watchers[slot].update(frame, now)

    def step(self, now: float) -> None:
        """Board-Zustand auswerten (nach jedem Bild-Paket aufrufen)."""
        with self._lock:
            slots = self.active_slots(now)
            if not slots:
                self._set_state(WAITING)
                return
            if self.state == WAITING:
                self._set_state(READY)
            if not self.enabled:
                return
            moving = not all(self.watchers[s].settled(now, SETTLE_S) for s in slots)
            if moving:
                self._motion_seen = True
                if self.state == READY:
                    self._set_state(MOTION)
                return
            if not self._motion_seen:
                return
            self._motion_seen = False
            self._evaluate(slots, now)

    def _evaluate(self, slots: list[int], now: float = 0.0) -> None:
        if self.darts and self.state != TAKEOUT:
            # Darts gezogen, bevor die Aufnahme voll war (Bust, Checkout)? Ein gezogener Dart sähe sonst
            # im Differenzbild aus wie ein neuer.
            empty = [self.watchers[s].compare(self.watchers[s].empty_ref).kind == "none" for s in slots]
            if sum(empty) >= max(1, (len(slots) + 1) // 2):
                self._after_large_change(slots, now)
                return
        results = {s: self.watchers[s].compare(self.watchers[s].ref) for s in slots}
        kinds = [r.kind for r in results.values()]
        large = kinds.count("large")
        if large >= max(1, (len(slots) + 1) // 2) or (self.state == TAKEOUT and large):
            self._after_large_change(slots, now)
            return
        self._relearn_t = None
        darts = {s: r for s, r in results.items() if r.kind == "dart"}
        if self.state == TAKEOUT:
            # während des Ziehens: prüfen, ob das Board leer ist
            self._after_large_change(slots, now)
            return
        if not darts:
            # nur Wackeln / Abpraller: Referenz nachführen
            for s in slots:
                if results[s].kind == "none":
                    self.watchers[s].accept_current()
            self._set_state(READY)
            return
        cands = []
        self.last_obs = {}
        for s, r in darts.items():
            geo = self.watchers[s].geo
            tip_mm = geo.to_mm(r.obs.tip_px)
            tail_mm = geo.to_mm(r.obs.tail_px)
            # zweiter Punkt auf der Achse, ein Stück Richtung Dart-Ende (bleibt sicher vor der Fluchtlinie)
            d = (r.obs.tail_px[0] - r.obs.tip_px[0], r.obs.tail_px[1] - r.obs.tip_px[1])
            n = max((d[0] ** 2 + d[1] ** 2) ** 0.5, 1e-6)
            step = min(40.0, n)
            second = (r.obs.tip_px[0] + d[0] / n * step, r.obs.tip_px[1] + d[1] / n * step)
            cands.append(CamCandidate(s, tip_mm, tail_mm, r.obs.tip_conf, geo.scale_at(*tip_mm),
                                      tip_mm, geo.to_mm(second)))
            self.last_obs[s] = r.obs
        fused = fuse(cands)
        for s in slots:
            self.watchers[s].accept_current()
        if fused is None:
            self._set_state(READY)
            return
        self.darts.append(fused)
        self.events.put(Event("dart", dart=fused, info={"cams": sorted(darts)}))
        log.info("Dart %d: %s (x=%.1f, y=%.1f, Kameras %s, Streuung %.1f mm)", len(self.darts),
                 board.score_point(fused.x, fused.y).code, fused.x, fused.y, fused.used, fused.spread)
        if len(self.darts) >= DARTS_PER_VISIT:
            self._set_state(TAKEOUT)
            self.events.put(Event("takeout_started"))
        else:
            self._set_state(READY)

    def _after_large_change(self, slots: list[int], now: float = 0.0) -> None:
        res = [self.watchers[s].compare(self.watchers[s].empty_ref) for s in slots]
        empty = [r.kind == "none" for r in res]
        log.debug("Board leer? %s", [(r.kind, int(r.changed_area)) for r in res])
        if sum(empty) >= max(1, (len(slots) + 1) // 2):
            for s in slots:
                self.watchers[s].accept_current(empty=True)
            had = len(self.darts)
            self.darts = []
            self._relearn_t = None
            if had or self.state == TAKEOUT:
                self.events.put(Event("takeout_done"))
            self._set_state(READY)
            return
        # Board nicht leer (Hand noch im Bild oder Darts nur teilweise gezogen)
        if self.darts and self.state != TAKEOUT:
            self._set_state(TAKEOUT)
            self.events.put(Event("takeout_started"))
        elif not self.darts:
            # großflächige Änderung ohne Darts (z. B. Kamera verstellt, Licht an): erst nach 1 s
            # Bestätigung neu einlernen - ein einzelnes verspätetes Bild darf das nicht auslösen
            if self._relearn_t is None or now - self._relearn_t < 1.0:
                if self._relearn_t is None:
                    self._relearn_t = now
                self._motion_seen = True
                return
            self._relearn_t = None
            log.info("Großflächige Änderung ohne Darts - Referenz neu eingelernt")
            for s in slots:
                self.watchers[s].accept_current(empty=True)
            self._set_state(READY)

    # --- Bedienung ------------------------------------------------------------
    def reset_board(self) -> None:
        """Board ist leer (Knopf „Weiter“ / „Board leer“): aktuelle Bilder als Referenz übernehmen."""
        with self._lock:
            for w in self.watchers:
                w.accept_current(empty=True)
            self.darts = []
            self._motion_seen = False
            if self.state != WAITING:
                self._set_state(READY)
            self.events.put(Event("takeout_done", info={"manual": True}))

    def expect_takeout(self) -> None:
        """Aufnahme ist vorzeitig vorbei (Bust/Checkout): auf das Ziehen warten statt auf weitere Darts."""
        with self._lock:
            if self.darts and self.state != TAKEOUT:
                self._set_state(TAKEOUT)
                self.events.put(Event("takeout_started"))

    def remove_last(self) -> None:
        with self._lock:
            if self.darts:
                self.darts.pop()
                if self.state == TAKEOUT and len(self.darts) < DARTS_PER_VISIT:
                    self._set_state(READY)

    # --- Hintergrund-Thread ----------------------------------------------------
    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="detection", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(2.0)

    def _run(self) -> None:
        while not self._stop.is_set():
            got = False
            now = time.monotonic()
            for slot, stream in enumerate(self.cameras.streams):
                if stream is None:
                    continue
                frame, fid = stream.latest()
                if frame is None or fid == self._last_ids[slot]:
                    continue
                self._last_ids[slot] = fid
                got = True
                try:
                    self.feed(slot, frame, now)
                except Exception:
                    log.exception("Erkennung Kamera %s", slot + 1)
            try:
                self.step(now)
            except Exception:
                log.exception("Erkennung (Auswertung)")
            if not got:
                self._stop.wait(0.01)
