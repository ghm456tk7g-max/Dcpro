"""Selbsttest (DartTrainer.exe --selftest). Prüft Kernlogik und dass die Oberfläche startet.
Ergebnis steht in DartTrainer.log, Exit-Code 0 = alles in Ordnung."""
from __future__ import annotations

import logging
import os
import tempfile
import time

import numpy as np

log = logging.getLogger("selftest")


def _check(name: str, cond: bool, detail: str = "") -> None:
    if not cond:
        raise AssertionError(f"{name} fehlgeschlagen {detail}")
    log.info("OK  %s %s", name, detail)


def run() -> int:
    try:
        _run()
        log.info("SELFTEST OK")
        return 0
    except Exception:
        log.exception("SELFTEST FEHLGESCHLAGEN")
        return 1


def _restore_docs(value: str | None) -> None:
    """Der Selbsttest schreibt nie in den echten Dokumente-Ordner; danach gilt wieder der vorige Wert."""
    if value is None:
        os.environ.pop("DARTTRAINER_DOCS", None)
    else:
        os.environ["DARTTRAINER_DOCS"] = value


def _run() -> None:
    from .core import board
    from .core.database import Database

    # 1) Segmentzuordnung
    cases = {(0, 0): "DB", (0, 10): "SB", (0, 103): "T20", (0, 166): "D20", (0, 140): "S20",
             (103, 0): "T6", (0, -103): "T3", (-166, 0): "D11", (0, 180): "M"}
    for (x, y), code in cases.items():
        got = board.score_point(x, y).code
        _check(f"Segment ({x},{y})", got == code, f"-> {got}")
    for number in board.SECTORS:
        hit = board.score_point(*board.polar_mm(board.sector_angle_deg(number), 103))
        _check(f"Triple {number}", hit.code == f"T{number}")

    # 2) Kalibrierung: Rundreise mit synthetischen Kameras
    from .vision import calibration as calib
    from .vision import synthetic

    rng = np.random.default_rng(1)
    for view in range(3):
        true_h = synthetic.camera_homography(view)  # mm -> Pixel
        img_pts = calib.board_to_image(np.linalg.inv(true_h), [p for _, p in board.CALIBRATION_POINTS])
        cal = calib.Calibration([tuple(p) for p in img_pts], (1280, 720))
        h = cal.homography(1280, 720)
        _check(f"Homographie Kamera {view + 1}", h is not None)
        test = rng.uniform(-170, 170, (50, 2))
        back = calib.image_to_board(h, calib.board_to_image(np.linalg.inv(true_h), test))
        err = float(np.abs(back - test).max())
        _check(f"Rundreise Kamera {view + 1}", err < 0.05, f"max. Fehler {err:.4f} mm")
        frame = synthetic.render_camera(view)
        _check(f"Testbild {view + 1}", frame.shape == (720, 1280, 3))

    # 2b) Automatische Kalibrierung (zentral für alle 3 Kameras)
    from .vision import autocalib

    test = rng.uniform(-170, 170, (300, 2))
    test = test[np.hypot(test[:, 0], test[:, 1]) <= 170]
    for view in range(3):
        true_h = synthetic.camera_homography(view)
        res = autocalib.auto_calibrate(synthetic.render_camera(view), synthetic.MOUNT_ANGLES[view])
        _check(f"Auto-Kalibrierung Kamera {view + 1}", res.ok, res.message)
        back = calib.image_to_board(np.linalg.inv(res.homography),
                                    calib.board_to_image(np.linalg.inv(true_h), test))
        err = float(np.hypot(*(back - test).T).max())
        _check(f"Auto-Kalibrierung Genauigkeit Kamera {view + 1}", err < 1.5, f"max. Fehler {err:.2f} mm")
    rot = calib.rotated(calib.Calibration(res.image_points(), (1280, 720)), 1280, 720, 36.0)
    _check("Kalibrierung drehen", rot is not None and rot.complete)

    # 2b) Dart-Erkennung: Achsen-Schnitt aus 3 Testbild-Kameras
    from .vision import detector
    from .vision.fusion import CamCandidate, fuse

    geos = [detector.BoardGeometry(np.linalg.inv(synthetic.camera_homography(v)), (1280, 720)) for v in range(3)]
    errs = []
    for i, (dx, dy) in enumerate([(5, 100), (-40, 60), (90, -30), (0, 0), (-120, -80), (30, -160)]):
        sim = synthetic.SimBoard()
        before = [detector.smooth_color(synthetic.render_camera(v, sim=sim)) for v in range(3)]
        sim.darts = [synthetic.SimDart(dx, dy, (0.05 * (i % 3 - 1), 0.12, 1.0), (60, 60 + 30 * i, 200))]
        cands = []
        for v in range(3):
            cur = detector.smooth_color(synthetic.render_camera(v, sim=sim))
            m, diff, noise = detector.change_mask(before[v], cur, geos[v])
            r = detector.analyse_change(m, geos[v], diff, noise)
            if r.kind == "dart":
                tip, tail = geos[v].to_mm(r.obs.tip_px), geos[v].to_mm(r.obs.tail_px)
                d = np.subtract(r.obs.tail_px, r.obs.tip_px)
                second = np.add(r.obs.tip_px, d / max(np.linalg.norm(d), 1e-6) * min(40.0, np.linalg.norm(d)))
                cands.append(CamCandidate(v, tip, tail, r.obs.tip_conf, geos[v].scale_at(*tip), tip,
                                          geos[v].to_mm(second)))
        f = fuse(cands)
        errs.append(float(np.hypot(f.x - dx, f.y - dy)) if f else 999.0)
    _check("Dart-Erkennung (6 Testwürfe)", float(np.median(errs)) < 3.0 and max(errs) < 8.0,
           "Fehler mm: " + ", ".join(f"{e:.1f}" for e in errs))

    # 2c) Coach erkennt eine eingebaute Tendenz (10 mm links auf T20)
    from .analysis import coach
    from .core import targets
    from .core.throws import Throw

    ax, ay = targets.aim_point("T20")
    fake = [Throw(i, 1, i // 3 + 1, i % 3 + 1, ax - 10 + rng.normal(0, 7), ay + rng.normal(0, 7), "", 0, "T20", "")
            for i in range(99)]
    report = coach.analyze(fake)
    _check("Coach: Tendenz links erkannt", any("links" in t.title for t in report.tips),
           f"{[t.title for t in report.tips][:4]}")

    # 2d) X01-Regeln, Checkout-Wege, Bot
    from .core import x01

    _check("X01 Checkout 170", x01.checkout(170) == ["T20", "T20", "DB"], str(x01.checkout(170)))
    _check("X01 Checkout 100", x01.checkout(100) == ["T20", "D20"], str(x01.checkout(100)))
    _check("X01 Checkout 121", x01.checkout(121) == ["T20", "T11", "D14"], str(x01.checkout(121)))
    _check("X01 kein Finish 169", x01.checkout(169) is None)
    _check("X01 Bust bei Rest 1", x01.evaluate_visit(40, ["S20", "S19"]).bust)
    _check("X01 Double Out", x01.evaluate_visit(40, ["D20"]).finished and x01.evaluate_visit(40, ["S20", "S20"]).bust)
    _check("X01 Double In", x01.evaluate_visit(501, ["S20", "D10", "T20"], double_in=True, opened=False).remaining == 421)
    avgs = []
    for seed in range(40):
        g = x01.X01Game(x01.X01Settings(501), [x01.Player("Bot", x01.Bot(65, seed))])
        while not g.over:
            g.bot_visit()
            g.commit()
        avgs.append(g.stats(0).average)
    bot_avg = sum(avgs) / len(avgs)
    _check("X01 Bot-Stärke (Ziel 65)", 57 < bot_avg < 76, f"Ø {bot_avg:.1f}")

    # 2e) Trainingsspiele
    from .core import drills

    b = drills.Bobs27()
    for v in (["D1", "M", "D1"], ["M", "M", "M"]):
        for c in v:
            b.add(c)
        b.close_visit()
    _check("Bob's 27 Wertung", b.state().score == 27 + 4 - 4 and b.state().target == "D3", str(b.state().score))
    c40 = drills.Catch40()
    for v in (["T7", "D20"], ["T20", "M", "S2"], ["T20", "M", "D1"]):
        for c in v:
            c40.add(c)
        c40.close_visit()
    _check("Catch 40 Wertung", c40.state().score == 4 and "63" in c40.state().info, c40.state().info)
    j = drills.JDCChallenge()
    for c in ("S10", "D10", "T10"):
        j.add(c)
    _check("JDC Shanghai-Bonus", j.state().score == 160, str(j.state().score))
    for key, cls in drills.DRILLS.items():
        d, bot, n = cls(), x01.Bot(60, 3), 0
        while not d.state().over and n < 400:
            st = d.state()
            if st.visit_closed:
                d.close_visit()
            else:
                d.add(bot.throw(st.target)[0])
            n += 1
        _check(f"Trainingsspiel {cls.name} spielbar", d.state().over, f"{d.state().score} {d.state().score_label}")

    # 2f) Regeln im Detail, Tageswerte, Trainingsplan, Turnier, Sicherung
    from . import selftest_progress
    from .core import paths

    log.info("Dokumente-Ordner: %s, Datenbank im Normalbetrieb: %s", paths.documents_dir(), paths.data_location())
    selftest_progress.rules(_check)
    docs_before = os.environ.get("DARTTRAINER_DOCS")
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        try:
            selftest_progress.data(_check, tmp)
        finally:
            _restore_docs(docs_before)

    # 3) Datenbank
    with tempfile.TemporaryDirectory() as tmp:
        db = Database(os.path.join(tmp, "t.db"))
        db.set("x", {"a": [1, 2]})
        _check("Datenbank", db.get("x") == {"a": [1, 2]})
        db.close()

    # 4) Kameras auflisten (darf ohne Kameras nicht abstürzen)
    from .vision.devices import list_cameras

    devs = list_cameras()
    _check("Kamera-Auflistung", isinstance(devs, list), f"{len(devs)} Gerät(e): {[str(d) for d in devs]}")

    # 5) Oberfläche mit 3 Testbild-Kameras
    os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
    from PySide6.QtWidgets import QApplication

    from .core.throws import ThrowStore
    from .ui.main_window import MainWindow
    from .vision.camera import SYNTHETIC_BASE, CameraManager

    app = QApplication.instance() or QApplication([])
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        os.environ["DARTTRAINER_DOCS"] = os.path.join(tmp, "Dokumente")
        db = Database(os.path.join(tmp, "ui.db"))
        cams = CameraManager(db)
        for s, cfg in enumerate(cams.configs):
            cfg.device_index = SYNTHETIC_BASE + s
            cfg.device_name = f"Testbild {s}"
            cfg.calibration = {}
        cams.start_all()
        win = MainWindow(cams)
        win.show()
        for page in (win.calibration, win.settings, win.training, win.analysis, win.live):
            win.show_page(page)
            t_end = time.monotonic() + 0.8
            while time.monotonic() < t_end:
                app.processEvents()
                time.sleep(0.01)
        # zentraler Knopf: alle 3 Kameras automatisch kalibrieren
        win.show_page(win.calibration)
        win.calibration.setCurrentIndex(0)
        win.calibration.auto.start()
        t_end = time.monotonic() + 20
        while time.monotonic() < t_end and not win.calibration.auto.run_btn.isEnabled():
            app.processEvents()
            time.sleep(0.01)
        done = [c.calib().complete for c in cams.configs]
        _check("Auto-Kalibrierung über Oberfläche", all(done), f"{done}")
        # Training per Klick + Coach-Auswertung
        win.show_page(win.training)
        win.training.target_box.setCurrentIndex(win.training.target_box.findData("T20"))
        win.training.count_box.setCurrentIndex(0)  # 33 Darts
        win.training.start()
        ax, ay = targets.aim_point("T20")
        for i in range(33):
            win.training._on_board(ax - 10 + rng.normal(0, 6), ay + rng.normal(0, 6))
        app.processEvents()
        n = len(ThrowStore(db).query(target="T20"))
        _check("Training speichert Darts", n == 33, f"{n} Darts")
        win.open_analysis("T20")
        app.processEvents()
        _check("Analyse-Seite", win.analysis.table.rowCount() == 1)
        # X01 per Klick: 301 solo, immer genau auf das vorgeschlagene Feld
        from .ui import x01_page

        x01_page.COMMIT_DELAY_MS = 10
        win.show_page(win.x01)
        win.x01.auto_cb.setChecked(False)
        win.x01.start_box.setCurrentIndex(0)
        win.x01.opp_box.setCurrentIndex(0)
        win.x01.start()
        for _ in range(60):
            if win.x01.game.over:
                break
            if not win.x01._visit_complete():
                win.x01._on_board(*targets.aim_point(win.x01.game.next_target()))
            t_end = time.monotonic() + 0.05
            while time.monotonic() < t_end:
                app.processEvents()
        res = db.conn.execute("SELECT options FROM sessions WHERE mode='x01'").fetchone()
        _check("X01 Spiel per Klick", win.x01.game.over and res is not None and '"won": true' in res[0],
               f"{win.x01.game.stats(0).darts} Darts")
        win.x01.auto_cb.setChecked(True)
        # Trainingsspiel per Klick: Around the Clock komplett
        from .ui import drills_page

        drills_page.COMMIT_DELAY_MS = 10
        win.show_page(win.drills)
        win.drills.auto_cb.setChecked(False)
        win.drills.game_box.setCurrentIndex(list(drills.DRILLS).index("atc"))
        win.drills.start()
        for _ in range(80):
            st = win.drills.drill.state()
            if st.over:
                break
            if not st.visit_closed:
                win.drills._on_board(*targets.aim_point(st.target))
            t_end = time.monotonic() + 0.03
            while time.monotonic() < t_end:
                app.processEvents()
        st = win.drills.drill.state()
        _check("Around the Clock per Klick", st.over and st.score == 21 and "21 Darts" in win.drills.best.text(),
               win.drills.best.text())
        win.drills.auto_cb.setChecked(True)

        def pump(seconds: float) -> None:
            t_end = time.monotonic() + seconds
            while True:
                app.processEvents()
                if time.monotonic() >= t_end:
                    break
                time.sleep(0.002)
        selftest_progress.ui(_check, win, db, pump)

        # Automatische Erkennung live: 3 Demo-Würfe, dann Darts ziehen
        from .vision import engine as eng

        win.show_page(win.live)
        win.training.count_box.setCurrentIndex(0)
        win.training.auto_cb.setChecked(True)
        win.training.start()

        def wait(cond, seconds):
            t_end = time.monotonic() + seconds
            while time.monotonic() < t_end and not cond():
                app.processEvents()
                time.sleep(0.01)
            return cond()

        wait(lambda: win.engine.state == eng.READY, 10)
        win.live.demo.rng = np.random.default_rng(11)   # reproduzierbare Würfe
        truth = []
        for k in range(3):
            wait(lambda: win.engine.state == eng.READY and not win.live.demo.busy, 10)
            win.live.demo_throw()
            truth.append((synthetic.SIM.darts[-1].x, synthetic.SIM.darts[-1].y) if synthetic.SIM.darts else None)
            wait(lambda: len(win.training.darts) > k, 10)
        got = [(d[1], d[2]) for d in win.training.darts]
        errs = [float(np.hypot(g[0] - t[0], g[1] - t[1])) for g, t in zip(got, truth) if t]
        _check("Live-Erkennung im Training", len(got) == 3 and sorted(errs)[1] < 5 and max(errs) < 25,
               f"{len(got)} Darts, Fehler mm: {', '.join(f'{e:.1f}' for e in errs)}")
        wait(lambda: win.engine.state == eng.TAKEOUT, 5)
        win.live.demo_throw()  # zieht die Darts
        ok = wait(lambda: win.training.visit_no == 2 and win.engine.state == eng.READY, 15)
        _check("Darts ziehen erkannt", ok, f"Zustand {win.engine.state}, Aufnahme {win.training.visit_no}")
        win.training.finish()
        frames = [s.latest()[1] for s in cams.streams if s]
        _check("Kamerastreams", len(frames) == 3 and all(f > 0 for f in frames), f"Frames {frames}")
        win.close()
        cams.stop_all()
        db.close()
        _restore_docs(docs_before)
