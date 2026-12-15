"""Live-Ansicht aller 3 Kameras inkl. Kalibrier-Overlay, automatischer Dart-Erkennung und Klick-Test.

Erkennung: Status oben (Bereit – werfen / Darts ziehen), erkannte Darts auf dem Board und als
Markierung in jedem Kamerabild. „Board leer“ setzt die Erkennung zurück, falls sie hängen bleibt.

Klick-Test: Klick in ein Kamerabild -> Punkt wird über die Kalibrierung aufs Board
umgerechnet, das Segment angezeigt und der Punkt in die anderen Kameras zurückprojiziert.
Liegen die Markierungen in allen 3 Bildern an derselben Stelle, passt die Kalibrierung.
"""
from __future__ import annotations

from PySide6.QtWidgets import (QCheckBox, QGridLayout, QHBoxLayout, QLabel, QPushButton, QVBoxLayout,
                               QWidget)

from ..core import board, targets
from ..vision import calibration as calib
from ..vision import engine as eng
from ..vision import synthetic
from ..vision.camera import SYNTHETIC_BASE
from .board_widget import BoardWidget
from .video_view import VideoView


class LivePage(QWidget):
    def __init__(self, cameras, engine=None) -> None:
        super().__init__()
        self.cameras = cameras
        self.engine = engine
        self.detected: list[tuple[float, float]] = []      # Darts der aktuellen Aufnahme
        self.demo = synthetic.DemoThrower()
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
        self.status = QLabel()
        self.status.setObjectName("bigResult")
        self.status.setWordWrap(True)
        side.addWidget(self.status)
        btns = QHBoxLayout()
        self.reset_btn = QPushButton("Board leer / Weiter")
        self.reset_btn.setToolTip("Erkennung zurücksetzen: Board ist leer, aktuelle Bilder als Referenz")
        self.reset_btn.clicked.connect(self._reset_board)
        self.demo_btn = QPushButton("Demo-Wurf")
        self.demo_btn.setToolTip("Nur Testbild-Kameras: wirft einen virtuellen Dart auf T20 bzw. zieht die Darts")
        self.demo_btn.clicked.connect(self.demo_throw)
        btns.addWidget(self.reset_btn)
        btns.addWidget(self.demo_btn)
        side.addLayout(btns)
        self.board = BoardWidget()
        self.board.setMinimumSize(260, 260)
        self.board.clicked.connect(self._on_board_click)
        self.result = QLabel("Klick ins Kamerabild oder aufs Board, um die Kalibrierung zu testen.")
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

    # --- Erkennung -------------------------------------------------------------
    def on_event(self, e) -> None:
        if e.kind == "dart":
            self.detected.append((e.dart.x, e.dart.y))
        elif e.kind == "takeout_done":
            self.detected = []
        self._update_status()
        self._refresh_markers()

    def _synthetic_only(self) -> bool:
        used = [c for c in self.cameras.configs if c.assigned]
        return bool(used) and all(c.device_index >= SYNTHETIC_BASE for c in used)

    def demo_throw(self) -> None:
        if not self._synthetic_only():
            return
        if self.engine is not None and self.engine.state == eng.TAKEOUT:
            self.demo.takeout()
        else:
            self.demo.throw(*targets.aim_point("T20"))

    def _reset_board(self) -> None:
        if self.engine is not None:
            self.engine.reset_board()

    def _update_status(self) -> None:
        if self.engine is None:
            self.status.setText("Erkennung nicht aktiv")
            return
        state = self.engine.state
        colors = {eng.READY: "#2ecc71", eng.MOTION: "#f1c40f", eng.TAKEOUT: "#e67e22", eng.WAITING: "#8a949e"}
        text = eng.STATE_TEXT.get(state, state)
        if state == eng.WAITING:
            text += " – bitte zuerst kalibrieren"
        chips = []
        for i in range(eng.DARTS_PER_VISIT):
            if i < len(self.detected):
                hit = board.score_point(*self.detected[i])
                chips.append(f"<b>{hit.code}</b>")
            else:
                chips.append("<span style='color:#5c636b'>–</span>")
        total = sum(board.score_point(x, y).score for x, y in self.detected)
        self.status.setText(f"<span style='font-size:20px; color:{colors.get(state, '#e6e6e6')}'>"
                            f"<b>{text}</b></span><br><span style='font-size:18px'>"
                            + " &nbsp;│&nbsp; ".join(chips) + f" &nbsp; = {total}</span>")

    def _refresh_markers(self) -> None:
        self.board.hits = list(self.detected) + ([self._test_point] if self._test_point else [])
        self.board.labels = [str(i + 1) for i in range(len(self.detected))]
        self.board.update()
        for slot, view in enumerate(self.views):
            view.markers = self._markers_for(slot)
            view.update()

    # Wird vom Hauptfenster per Timer aufgerufen
    def tick(self) -> None:
        self.demo_btn.setVisible(self._synthetic_only())
        if self.engine is not None and self.engine.state == eng.TAKEOUT:
            self.demo_btn.setText("Demo: Darts ziehen")
        else:
            self.demo_btn.setText("Demo-Wurf")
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
        pts = list(self.detected) + ([self._test_point] if self._test_point else [])
        if hom is None or not pts:
            return []
        img = calib.board_to_image(hom, pts)
        return [(float(x), float(y), board.score_point(*p).code) for (x, y), p in zip(img, pts)]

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
        self._refresh_markers()

    def _clear(self) -> None:
        self._test_point = None
        self._refresh_markers()
        self.result.setText("Klick ins Kamerabild oder aufs Board, um die Kalibrierung zu testen.")

    def activate(self) -> None:
        self._last_ids = [-1] * self.cameras.SLOTS
        self._update_status()
