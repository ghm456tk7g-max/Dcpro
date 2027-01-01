"""Einstellungen: Zuordnung der 3 Kameras (z. B. Laptop-Webcam ausschließen), Auflösung, FPS, MJPG."""
from __future__ import annotations

from PySide6.QtCore import QUrl, Signal
from PySide6.QtGui import QDesktopServices
from PySide6.QtWidgets import (QCheckBox, QComboBox, QFileDialog, QFormLayout, QGroupBox, QHBoxLayout, QLabel,
                               QMessageBox, QPushButton, QSpinBox, QVBoxLayout, QWidget)

from ..core import backup
from ..core.paths import db_path, user_dir
from ..vision.camera import RESOLUTIONS, SYNTHETIC_BASE
from ..vision.devices import list_cameras
from .video_view import VideoView

TEST_IMAGES = [(SYNTHETIC_BASE + i, f"Testbild {chr(65 + i)} (ohne Kamera)") for i in range(3)]


class SettingsPage(QWidget):
    restore = Signal(str)            # Sicherung einspielen (Pfad); das Hauptfenster beendet danach das Programm

    def __init__(self, cameras) -> None:
        super().__init__()
        self.cameras = cameras
        self.devices = []
        self.combos: list[QComboBox] = []
        self.res: list[QComboBox] = []
        self.fps: list[QSpinBox] = []
        self.mjpg: list[QCheckBox] = []
        self.previews: list[VideoView] = []
        self._last_ids = [-1] * cameras.SLOTS

        top = QHBoxLayout()
        scan = QPushButton("Kameras neu suchen")
        scan.clicked.connect(self.scan)
        self.found = QLabel()
        top.addWidget(scan)
        top.addWidget(self.found, 1)

        slots = QHBoxLayout()
        for s in range(cameras.SLOTS):
            box = QGroupBox(f"Kamera {s + 1}")
            form = QFormLayout()
            combo = QComboBox()
            combo.setMinimumWidth(220)
            res = QComboBox()
            for w, h in RESOLUTIONS:
                res.addItem(f"{w} x {h}", (w, h))
            fps = QSpinBox()
            fps.setRange(5, 60)
            mjpg = QCheckBox("MJPG-Kompression (empfohlen bei 3 Kameras)")
            apply = QPushButton("Übernehmen")
            apply.clicked.connect(lambda _=False, slot=s: self.apply(slot))
            preview = VideoView()
            preview.setMinimumHeight(170)
            form.addRow("Gerät:", combo)
            form.addRow("Auflösung:", res)
            form.addRow("FPS:", fps)
            form.addRow(mjpg)
            form.addRow(apply)
            v = QVBoxLayout()
            v.addLayout(form)
            v.addWidget(preview, 1)
            box.setLayout(v)
            slots.addWidget(box)
            self.combos.append(combo)
            self.res.append(res)
            self.fps.append(fps)
            self.mjpg.append(mjpg)
            self.previews.append(preview)

        self.msg = QLabel()
        self.msg.setWordWrap(True)
        hint = QLabel(
            "Hinweis: Ist zusätzlich eine Laptop-Webcam angeschlossen, wähle hier einfach die 3 Board-Kameras aus. "
            "Die Zuordnung wird über den Gerätenamen gemerkt, auch wenn Windows die Reihenfolge ändert. "
            "Bei Ruckeln oder schwarzen Bildern: MJPG aktivieren, Auflösung senken oder Kameras auf "
            "verschiedene USB-Controller verteilen.<br>"
            f"Datenbank: <code>{db_path()}</code>")
        hint.setWordWrap(True)
        hint.setObjectName("hint")

        data = QGroupBox("Trainingsdaten")
        dl = QHBoxLayout(data)
        info = QLabel(f"Tägliche Sicherung und Fortschritts-Tabelle: {user_dir()}")
        info.setWordWrap(True)
        info.setObjectName("hint")
        open_btn = QPushButton("Ordner öffnen")
        open_btn.clicked.connect(lambda: QDesktopServices.openUrl(QUrl.fromLocalFile(user_dir())))
        restore_btn = QPushButton("Sicherung einspielen …")
        restore_btn.clicked.connect(self._choose_backup)
        dl.addWidget(info, 1)
        dl.addWidget(open_btn)
        dl.addWidget(restore_btn)

        root = QVBoxLayout(self)
        root.addLayout(top)
        root.addLayout(slots, 1)
        root.addWidget(self.msg)
        root.addWidget(data)
        root.addWidget(hint)
        self.load_from_config()

    def _choose_backup(self) -> None:
        path, _ = QFileDialog.getOpenFileName(self, "Sicherung oder Datenbank wählen", backup.backup_dir(),
                                              "DartTrainer-Datenbank (*.db)")
        if not path:
            return
        info = backup.inspect(path)
        if info is None:
            QMessageBox.warning(self, "DartTrainer", "Diese Datei ist keine lesbare DartTrainer-Datenbank.")
            return
        box = QMessageBox(QMessageBox.Icon.Question, "DartTrainer",
                          f"Diesen Stand einspielen?\n\n{info.text}\n{path}\n\nDer jetzige Stand wird vorher als eigene "
                          "Datei aufgehoben. Danach beendet sich das Programm, bitte einmal neu starten.")
        yes = box.addButton("Einspielen", QMessageBox.ButtonRole.AcceptRole)
        box.addButton("Abbrechen", QMessageBox.ButtonRole.RejectRole)
        box.exec()
        if box.clickedButton() is yes:
            self.restore.emit(path)

    def scan(self) -> None:
        self.set_devices(list_cameras())

    def set_devices(self, devices) -> None:
        self.devices = list(devices)
        self.found.setText(f"{len(self.devices)} Kamera(s) gefunden: " +
                           ", ".join(str(d) for d in self.devices) if self.devices
                           else "Keine Kamera gefunden – Testbilder sind trotzdem verfügbar.")
        self.load_from_config()

    def load_from_config(self) -> None:
        for s, cfg in enumerate(self.cameras.configs):
            combo = self.combos[s]
            combo.blockSignals(True)
            combo.clear()
            combo.addItem("— keine —", (-1, ""))
            for d in self.devices:
                combo.addItem(str(d), (d.index, d.name))
            for idx, label in TEST_IMAGES:
                combo.addItem(label, (idx, label))
            sel = 0
            for i in range(combo.count()):
                idx, name = combo.itemData(i)
                if idx == cfg.device_index:
                    sel = i
                    break
            if sel == 0 and cfg.assigned:  # gespeichertes Gerät gerade nicht angeschlossen
                combo.addItem(f"[{cfg.device_index}] {cfg.device_name} (nicht gefunden)",
                              (cfg.device_index, cfg.device_name))
                sel = combo.count() - 1
            combo.setCurrentIndex(sel)
            combo.blockSignals(False)
            ri = self.res[s].findData((cfg.width, cfg.height))
            if ri < 0:
                self.res[s].addItem(f"{cfg.width} x {cfg.height}", (cfg.width, cfg.height))
                ri = self.res[s].count() - 1
            self.res[s].setCurrentIndex(ri)
            self.fps[s].setValue(cfg.fps)
            self.mjpg[s].setChecked(cfg.mjpg)

    def apply(self, slot: int) -> None:
        cfg = self.cameras.configs[slot]
        idx, name = self.combos[slot].currentData()
        w, h = self.res[slot].currentData()
        others = [c.device_index for c in self.cameras.configs if c.slot != slot and c.assigned]
        if idx >= 0 and idx in others:
            self.msg.setText("<span style='color:#ff6e6e'>Dieses Gerät ist bereits einer anderen Kamera "
                             "zugewiesen.</span>")
            return
        notes = []
        if idx != cfg.device_index and cfg.calib().complete:
            cfg.calibration = {}
            notes.append("Gerät geändert – Kalibrierung zurückgesetzt, bitte neu kalibrieren.")
        elif (w, h) != (cfg.width, cfg.height) and cfg.calib().complete:
            old = cfg.width / cfg.height
            if abs(old - w / h) > 0.01:
                notes.append("Seitenverhältnis geändert – bitte neu kalibrieren.")
            else:
                notes.append("Auflösung geändert – Kalibrierung wird automatisch umgerechnet.")
        cfg.device_index, cfg.device_name = idx, name if idx >= 0 else ""
        cfg.width, cfg.height = w, h
        cfg.fps = self.fps[slot].value()
        cfg.mjpg = self.mjpg[slot].isChecked()
        self.cameras.save()
        self.cameras.restart(slot)
        self._last_ids[slot] = -1
        self.previews[slot].set_frame(None)
        self.msg.setText(f"<span style='color:#69f0ae'>Kamera {slot + 1} übernommen.</span> " + " ".join(notes))

    def tick(self) -> None:
        for s, view in enumerate(self.previews):
            stream = self.cameras.streams[s]
            if stream is None:
                continue
            frame, fid = stream.latest()
            if frame is not None and fid != self._last_ids[s]:
                self._last_ids[s] = fid
                view.set_frame(frame)

    def activate(self) -> None:
        self._last_ids = [-1] * self.cameras.SLOTS
