"""Zentrale Auto-Kalibrierung: ein Klick kalibriert alle 3 Kameras gleichzeitig."""
from __future__ import annotations

import logging
from concurrent.futures import Future, ThreadPoolExecutor

import numpy as np
from PySide6.QtCore import Signal
from PySide6.QtWidgets import (QComboBox, QGridLayout, QHBoxLayout, QLabel, QPushButton, QVBoxLayout,
                               QWidget)

from ..core import board
from ..vision import autocalib
from ..vision import calibration as calib
from .board_widget import BoardWidget
from .video_view import VideoView

log = logging.getLogger(__name__)

FRAMES_TO_AVERAGE = 6  # Mittelung mehrerer Bilder gegen Rauschen


class AutoCalibrationPage(QWidget):
    fineTuneRequested = Signal(int)

    def __init__(self, cameras) -> None:
        super().__init__()
        self.cameras = cameras
        n = cameras.SLOTS
        self.views: list[VideoView] = []
        self.mounts: list[QComboBox] = []
        self.status: list[QLabel] = []
        self._last_ids = [-1] * n
        self._collect: list[list[np.ndarray] | None] = [None] * n
        self._futures: list[Future | None] = [None] * n
        self._sizes: list[tuple[int, int]] = [(0, 0)] * n
        self._pool = ThreadPoolExecutor(max_workers=n, thread_name_prefix="autocalib")

        self.run_btn = QPushButton("Alle 3 Kameras automatisch kalibrieren")
        self.run_btn.setObjectName("primary")
        self.run_btn.setMinimumHeight(44)
        self.run_btn.clicked.connect(self.start)
        intro = QLabel(
            "Das Board selbst ist das Kalibrierobjekt: Das Programm findet in jedem Kamerabild die roten und "
            "grünen Ringe und legt das Board-Modell exakt darüber. Vorher: Board leer räumen (keine Darts), "
            "Licht einschalten. Wichtig ist nur die richtige <b>Montageposition</b> jeder Kamera – sie legt "
            "fest, wo die 20 ist.")
        intro.setWordWrap(True)
        intro.setObjectName("info")

        self.overview = BoardWidget()
        self.overview.setFixedSize(230, 230)

        head = QHBoxLayout()
        left = QVBoxLayout()
        left.addWidget(intro)
        left.addWidget(self.run_btn)
        self.summary = QLabel()
        self.summary.setWordWrap(True)
        left.addWidget(self.summary)
        left.addStretch(1)
        head.addLayout(left, 1)
        head.addWidget(self.overview)

        grid = QGridLayout()
        grid.setSpacing(10)
        positions = board.mount_positions()
        for slot in range(n):
            col = QVBoxLayout()
            title = QLabel(f"<b>Kamera {slot + 1}</b>")
            view = VideoView()
            view.setMinimumHeight(220)
            mount = QComboBox()
            for angle, label in positions:
                mount.addItem(label, angle)
            mount.currentIndexChanged.connect(lambda _i, s=slot: self._mount_changed(s))
            status = QLabel()
            status.setWordWrap(True)
            status.setMinimumHeight(48)
            rot_l = QPushButton("⟲ 36°")
            rot_r = QPushButton("⟳ 36°")
            rot_l.setToolTip("Falls die Zahlen im Overlay nicht passen: Board um 2 Segmente drehen")
            rot_r.setToolTip(rot_l.toolTip())
            rot_l.clicked.connect(lambda _=False, s=slot: self._rotate(s, 36.0))
            rot_r.clicked.connect(lambda _=False, s=slot: self._rotate(s, -36.0))
            fine = QPushButton("Feinjustieren …")
            fine.clicked.connect(lambda _=False, s=slot: self.fineTuneRequested.emit(s))
            mount_row = QHBoxLayout()
            mount_row.addWidget(QLabel("Montageposition:"))
            mount_row.addWidget(mount, 1)
            btn_row = QHBoxLayout()
            btn_row.addWidget(rot_l)
            btn_row.addWidget(rot_r)
            btn_row.addWidget(fine, 1)
            col.addWidget(title)
            col.addWidget(view, 1)
            col.addLayout(mount_row)
            col.addWidget(status)
            col.addLayout(btn_row)
            grid.addLayout(col, 0, slot)
            self.views.append(view)
            self.mounts.append(mount)
            self.status.append(status)

        root = QVBoxLayout(self)
        root.addLayout(head)
        root.addLayout(grid, 1)
        self.load()

    # --- Konfiguration -----------------------------------------------------
    def load(self) -> None:
        for slot, cfg in enumerate(self.cameras.configs):
            combo = self.mounts[slot]
            combo.blockSignals(True)
            idx = min(range(combo.count()),
                      key=lambda i: autocalib.angle_diff(combo.itemData(i), cfg.mount_angle))
            combo.setCurrentIndex(idx)
            combo.blockSignals(False)
            self._show_saved_status(slot)
        self._update_overview()

    def _update_overview(self) -> None:
        self.overview.cameras = [(cfg.mount_angle, str(cfg.slot + 1), False) for cfg in self.cameras.configs]
        self.overview.update()

    def _mount_changed(self, slot: int) -> None:
        self.cameras.configs[slot].mount_angle = float(self.mounts[slot].currentData())
        self.cameras.save()
        self._update_overview()

    def _show_saved_status(self, slot: int) -> None:
        cfg = self.cameras.configs[slot]
        if not cfg.assigned:
            self.status[slot].setText("Keine Kamera zugewiesen (→ Einstellungen).")
        elif cfg.calib().complete:
            self.status[slot].setText("Kalibriert. Prüfen: Liegt das gelbe Raster auf den Drähten und "
                                      "stehen die gelben Zahlen im richtigen Segment?")
        else:
            self.status[slot].setText("Noch nicht kalibriert.")

    # --- Ablauf -------------------------------------------------------------
    def start(self) -> None:
        started = 0
        for slot, cfg in enumerate(self.cameras.configs):
            stream = self.cameras.streams[slot]
            if not cfg.assigned or stream is None or stream.latest()[0] is None:
                continue
            self._collect[slot] = []
            self.status[slot].setText("Nehme Bilder auf …")
            started += 1
        if not started:
            self.summary.setText("<span style='color:#ff6e6e'>Keine Kamera liefert ein Bild. "
                                 "Bitte zuerst unter „Einstellungen“ die Kameras zuweisen.</span>")
            return
        self.run_btn.setEnabled(False)
        self.summary.setText("Kalibrierung läuft …")

    def _finish(self, slot: int, result: autocalib.AutoResult, size: tuple[int, int]) -> None:
        cfg = self.cameras.configs[slot]
        if result.ok:
            cfg.calibration = calib.Calibration(result.image_points(), size).to_dict()
            self.cameras.save()
            detected = board.mount_label(result.camera_angle) if result.camera_angle is not None else "?"
            self.status[slot].setText(f"<span style='color:#69f0ae'>✔ {result.message}</span><br>"
                                      f"<span style='color:#9aa'>Erkannte Kamerarichtung: {detected}</span>")
        else:
            keep = " Bisherige Kalibrierung bleibt erhalten." if cfg.calib().complete else ""
            self.status[slot].setText(f"<span style='color:#ff6e6e'>✘ {result.message}</span>{keep}")
        log.info("Auto-Kalibrierung Kamera %s: ok=%s score=%.3f richtung=%s | %s", slot + 1, result.ok,
                 result.score, result.camera_angle, result.message)

    def _rotate(self, slot: int, degrees: float) -> None:
        cfg = self.cameras.configs[slot]
        stream = self.cameras.streams[slot]
        cal = cfg.calib()
        if not cal.complete:
            return
        w, h = stream.actual_size if stream and stream.actual_size[0] else cal.image_size
        new = calib.rotated(cal, w, h, degrees)
        if new is not None:
            cfg.calibration = new.to_dict()
            self.cameras.save()
            self._last_ids[slot] = -1
            self.status[slot].setText("Gedreht und gespeichert. Stehen die Zahlen jetzt richtig?")

    def tick(self) -> None:
        busy = False
        for slot, view in enumerate(self.views):
            cfg = self.cameras.configs[slot]
            stream = self.cameras.streams[slot]
            if stream is None:
                if self._last_ids[slot] != -2:
                    view.set_frame(None)
                    self._last_ids[slot] = -2
                continue
            frame, fid = stream.latest()
            if frame is not None and fid != self._last_ids[slot]:
                self._last_ids[slot] = fid
                w, h = stream.actual_size
                hom = cfg.calib().homography(w, h)
                view.overlay = calib.overlay_lines(hom) if hom is not None else []
                view.numbers = calib.number_positions(hom) if hom is not None else []
                view.set_frame(frame)
                frames = self._collect[slot]
                if frames is not None:
                    frames.append(frame.astype(np.float32))
                    if len(frames) >= FRAMES_TO_AVERAGE:
                        avg = (sum(frames) / len(frames)).astype(np.uint8)
                        self._collect[slot] = None
                        self.status[slot].setText("Suche Board …")
                        self._futures[slot] = self._pool.submit(autocalib.auto_calibrate, avg, cfg.mount_angle)
                        self._sizes[slot] = (avg.shape[1], avg.shape[0])
            if self._collect[slot] is not None:
                busy = True
            fut = self._futures[slot]
            if fut is not None:
                if fut.done():
                    self._futures[slot] = None
                    try:
                        self._finish(slot, fut.result(), self._sizes[slot])
                    except Exception as exc:  # darf die Oberfläche nie abstürzen lassen
                        log.exception("Auto-Kalibrierung Kamera %s", slot + 1)
                        self.status[slot].setText(f"<span style='color:#ff6e6e'>✘ Fehler: {exc}</span>")
                    self._last_ids[slot] = -1
                else:
                    busy = True
        if not busy and not self.run_btn.isEnabled():
            self.run_btn.setEnabled(True)
            ok = sum(1 for c in self.cameras.configs if c.assigned and c.calib().complete)
            total = sum(1 for c in self.cameras.configs if c.assigned)
            self.summary.setText(f"Fertig: {ok} von {total} Kameras kalibriert und gespeichert. "
                                 "Zum Testen: „Live-Kameras“ → ins Bild klicken.")

    def activate(self) -> None:
        self._last_ids = [-1] * self.cameras.SLOTS
        self.load()
