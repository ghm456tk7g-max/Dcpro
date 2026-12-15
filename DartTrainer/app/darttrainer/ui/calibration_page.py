"""Kalibrierung pro Kamera: 4 Punkte anklicken, per Ziehen/Pfeiltasten feinjustieren, speichern."""
from __future__ import annotations

from PySide6.QtWidgets import (QButtonGroup, QCheckBox, QHBoxLayout, QLabel, QPushButton, QVBoxLayout,
                               QWidget)

from ..core import board
from ..vision import calibration as calib
from .board_widget import BoardWidget
from .video_view import VideoView


class CalibrationPage(QWidget):
    def __init__(self, cameras) -> None:
        super().__init__()
        self.cameras = cameras
        self.slot = 0
        self.points: list[tuple[float, float]] = []
        self.dirty = False
        self._frame = None
        self._last_id = -1

        self.view = VideoView(magnifier=True)
        self.view.editable = True
        self.view.clicked.connect(self._on_click)
        self.view.pointMoved.connect(self._on_move)
        self.view.pointSelected.connect(lambda _i: self._refresh())

        cam_row = QHBoxLayout()
        self.cam_group = QButtonGroup(self)
        for s in range(cameras.SLOTS):
            b = QPushButton(f"Kamera {s + 1}")
            b.setCheckable(True)
            b.setChecked(s == 0)
            self.cam_group.addButton(b, s)
            cam_row.addWidget(b)
        self.cam_group.idClicked.connect(self.select_slot)

        self.board = BoardWidget()
        self.board.show_calibration_points = True
        self.board.setFixedSize(250, 250)

        self.info = QLabel()
        self.info.setWordWrap(True)
        self.info.setObjectName("info")
        self.freeze = QCheckBox("Standbild (Bild einfrieren)")
        self.freeze.toggled.connect(lambda on: None if on else self._unfreeze())
        self.reset_btn = QPushButton("Punkte zurücksetzen")
        self.reset_btn.clicked.connect(self._reset)
        self.save_btn = QPushButton("Kalibrierung speichern")
        self.save_btn.setObjectName("primary")
        self.save_btn.clicked.connect(self._save)
        self.status = QLabel()
        self.status.setWordWrap(True)

        side = QVBoxLayout()
        side.addLayout(cam_row)
        side.addWidget(self.board)
        side.addWidget(self.info)
        side.addWidget(self.freeze)
        side.addStretch(1)
        side.addWidget(self.status)
        side.addWidget(self.reset_btn)
        side.addWidget(self.save_btn)
        side_w = QWidget()
        side_w.setLayout(side)
        side_w.setFixedWidth(290)

        root = QHBoxLayout(self)
        root.addWidget(self.view, 1)
        root.addWidget(side_w)
        self.select_slot(0)

    # --- Kamera wählen ----------------------------------------------------
    def select_slot(self, slot: int) -> None:
        self.slot = slot
        self.cam_group.button(slot).setChecked(True)
        self.freeze.setChecked(False)
        self._frame = None
        self._last_id = -1
        self._load_points()
        self.view.set_frame(None)
        self.view.placeholder = ("Kamera nicht zugewiesen – bitte unter „Einstellungen“ auswählen"
                                 if not self.cameras.configs[slot].assigned else "Warte auf Kamerabild ...")
        self._refresh()

    def _load_points(self) -> None:
        cfg = self.cameras.configs[self.slot]
        cal = cfg.calib()
        stream = self.cameras.streams[self.slot]
        self.points = []
        if cal.complete:
            w, h = stream.actual_size if stream and stream.actual_size[0] else cal.image_size
            self.points = [tuple(map(float, p)) for p in cal.scaled_points(w, h)]
        self.dirty = False
        self.view.selected = -1

    # --- Interaktion -------------------------------------------------------
    def _on_click(self, x: float, y: float) -> None:
        if self._frame is None:
            return
        if len(self.points) < 4:
            self.points.append((x, y))
            self.view.selected = len(self.points) - 1
            self.dirty = True
            self._refresh()

    def _on_move(self, idx: int, x: float, y: float) -> None:
        w, h = self.view.image_size()
        self.points[idx] = (min(max(x, 0.0), w - 1.0), min(max(y, 0.0), h - 1.0))
        self.view.selected = idx
        self.dirty = True
        self._refresh()

    def _reset(self) -> None:
        self.points = []
        self.view.selected = -1
        self.dirty = True
        self._refresh()

    def _unfreeze(self) -> None:
        self._last_id = -1

    def _save(self) -> None:
        w, h = self.view.image_size()
        cal = calib.Calibration(list(self.points), (w, h))
        if cal.homography(w, h) is None:
            self.status.setText("<span style='color:#ff6e6e'>Speichern nicht möglich: Es müssen 4 gültige "
                                "Punkte gesetzt sein.</span>")
            return
        self.cameras.configs[self.slot].calibration = cal.to_dict()
        self.cameras.save()
        self.dirty = False
        self._refresh()
        self.status.setText(f"<span style='color:#69f0ae'>Kamera {self.slot + 1} gespeichert.</span>")

    # --- Anzeige -----------------------------------------------------------
    def _refresh(self) -> None:
        n = len(self.points)
        self.board.highlight_calibration = n if n < 4 else self.view.selected
        self.board.update()
        if n < 4:
            name, _ = board.CALIBRATION_POINTS[n]
            self.info.setText(
                f"<b>Punkt {n + 1} von 4:</b> Klicke im Kamerabild auf die <b>Außenkante des Doppelrings</b> "
                f"genau auf dem Draht zwischen <b>{name}</b> (siehe Markierung im Board).<br><br>"
                "Tipp: Die Lupe oben im Bild hilft beim exakten Treffen. Ein Standbild verhindert Wackeln.")
        else:
            self.info.setText(
                "<b>Alle 4 Punkte gesetzt.</b> Das gelbe Raster muss jetzt genau auf den Drähten des Boards "
                "liegen.<br><br>Feinjustieren: Punkt mit der Maus ziehen, oder anklicken und mit den "
                "<b>Pfeiltasten</b> verschieben (0,5 px, mit Shift 5 px).")
        self.view.points = list(self.points)
        w, h = self.view.image_size()
        hom = calib.Calibration(list(self.points), (w, h)).homography(w, h) if n == 4 and w else None
        self.view.overlay = calib.overlay_lines(hom) if hom is not None else []
        self.view.numbers = calib.number_positions(hom) if hom is not None else []
        if n == 4 and hom is None and w:
            self.status.setText("<span style='color:#ff6e6e'>Die Punkte ergeben kein gültiges Viereck – "
                                "Reihenfolge prüfen (1 oben, 2 rechts, 3 unten, 4 links).</span>")
        elif self.dirty:
            self.status.setText("<span style='color:#ffd740'>Ungespeicherte Änderungen.</span>")
        elif self.cameras.configs[self.slot].calib().complete:
            self.status.setText("Gespeicherte Kalibrierung geladen.")
        else:
            self.status.setText("Diese Kamera ist noch nicht kalibriert.")
        self.save_btn.setEnabled(n == 4 and hom is not None)
        self.view.update()

    def tick(self) -> None:
        stream = self.cameras.streams[self.slot]
        if stream is None or self.freeze.isChecked():
            return
        frame, fid = stream.latest()
        if frame is None or fid == self._last_id:
            return
        first = self._frame is None
        old_size = self.view.image_size()
        self._last_id = fid
        self._frame = frame
        self.view.set_frame(frame)
        if (first or old_size != self.view.image_size()) and not self.dirty:
            self._load_points()
            self._refresh()

    def activate(self) -> None:
        self.select_slot(self.slot)
