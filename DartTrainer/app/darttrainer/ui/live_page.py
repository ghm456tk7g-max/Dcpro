"""Live-Ansicht aller 3 Kameras inkl. Kalibrier-Overlay und Klick-Test.

Klick-Test: Klick in ein Kamerabild -> Punkt wird über die Kalibrierung aufs Board
umgerechnet, das Segment angezeigt und der Punkt in die anderen Kameras zurückprojiziert.
Liegen die Markierungen in allen 3 Bildern an derselben Stelle, passt die Kalibrierung.
"""
from __future__ import annotations

from PySide6.QtWidgets import (QCheckBox, QGridLayout, QHBoxLayout, QLabel, QPushButton, QVBoxLayout,
                               QWidget)

from ..core import board
from ..vision import calibration as calib
from .board_widget import BoardWidget
from .video_view import VideoView


class LivePage(QWidget):
    def __init__(self, cameras) -> None:
        super().__init__()
        self.cameras = cameras
        self.views: list[VideoView] = []
        self.titles: list[QLabel] = []
        self._last_ids = [-1] * cameras.SLOTS
        self._homs = [None] * cameras.SLOTS
        self._test_point: tuple[float, float] | None = None

        grid = QGridLayout()
        grid.setSpacing(8)
        for slot in range(cameras.SLOTS):
            box = QVBoxLayout()
            title = QLabel()
            title.setObjectName("camTitle")
            view = VideoView()
            view.clicked.connect(lambda x, y, s=slot: self._on_click(s, x, y))
            box.addWidget(title)
            box.addWidget(view, 1)
            w = QWidget()
            w.setLayout(box)
            grid.addWidget(w, slot // 2, slot % 2)
            self.views.append(view)
            self.titles.append(title)

        side = QVBoxLayout()
        self.board = BoardWidget()
        self.board.setMinimumSize(260, 260)
        self.board.clicked.connect(self._on_board_click)
        self.result = QLabel("Klick ins Kamerabild oder aufs Board,\num die Kalibrierung zu testen.")
        self.result.setObjectName("bigResult")
        self.result.setWordWrap(True)
        self.overlay_cb = QCheckBox("Board-Raster einblenden")
        self.overlay_cb.setChecked(True)
        clear = QPushButton("Testpunkte löschen")
        clear.clicked.connect(self._clear)
        side.addWidget(self.board, 1)
        side.addWidget(self.result)
        side.addWidget(self.overlay_cb)
        side.addWidget(clear)
        side_w = QWidget()
        side_w.setLayout(side)
        grid.addWidget(side_w, 1, 1)
        grid.setColumnStretch(0, 1)
        grid.setColumnStretch(1, 1)

        root = QHBoxLayout(self)
        root.addLayout(grid)

    # Wird vom Hauptfenster per Timer aufgerufen
    def tick(self) -> None:
        for slot, view in enumerate(self.views):
            cfg = self.cameras.configs[slot]
            stream = self.cameras.streams[slot]
            name = cfg.device_name or "nicht zugewiesen"
            if stream is None:
                self.titles[slot].setText(f"Kamera {slot + 1} – {name}")
                if self._last_ids[slot] != -2:
                    view.set_frame(None)
                    self._last_ids[slot] = -2
                continue
            frame, fid = stream.latest()
            w, h = stream.actual_size
            cal = "kalibriert" if cfg.calib().complete else "NICHT kalibriert"
            self.titles[slot].setText(f"Kamera {slot + 1} – {name}  |  {stream.status}  |  "
                                      f"{w}x{h} @ {stream.fps:.0f} fps  |  {cal}")
            if frame is None or fid == self._last_ids[slot]:
                continue
            self._last_ids[slot] = fid
            hom = cfg.calib().homography(w, h)
            self._homs[slot] = hom
            view.overlay = calib.overlay_lines(hom) if (hom is not None and self.overlay_cb.isChecked()) else []
            view.markers = self._markers_for(slot)
            view.set_frame(frame)

    def _markers_for(self, slot: int):
        hom = self._homs[slot]
        if hom is None or self._test_point is None:
            return []
        x, y = calib.board_to_image(hom, [self._test_point])[0]
        return [(float(x), float(y), board.score_point(*self._test_point).code)]

    def _on_click(self, slot: int, x: float, y: float) -> None:
        hom = self._homs[slot]
        if hom is None:
            self.result.setText(f"Kamera {slot + 1} ist noch nicht kalibriert.")
            return
        bx, by = calib.image_to_board(hom, [(x, y)])[0]
        self._set_test_point(float(bx), float(by), f"Kamera {slot + 1}")

    def _on_board_click(self, x: float, y: float) -> None:
        self._set_test_point(x, y, "Board")

    def _set_test_point(self, x: float, y: float, source: str) -> None:
        self._test_point = (x, y)
        hit = board.score_point(x, y)
        self.result.setText(f"<b style='font-size:22px'>{hit.label}</b> = {hit.score} Punkte<br>"
                            f"x = {x:+.1f} mm, y = {y:+.1f} mm  (aus {source})<br>"
                            "<span style='color:#9aa'>Die türkise Markierung sollte in allen Kameras "
                            "an derselben Board-Stelle liegen.</span>")
        self.board.hits = [(x, y)]
        self.board.update()
        for slot, view in enumerate(self.views):
            view.markers = self._markers_for(slot)
            view.update()

    def _clear(self) -> None:
        self._test_point = None
        self.board.hits = []
        self.board.update()
        for v in self.views:
            v.markers = []
            v.update()
        self.result.setText("Klick ins Kamerabild oder aufs Board,\num die Kalibrierung zu testen.")

    def activate(self) -> None:
        self._last_ids = [-1] * self.cameras.SLOTS
