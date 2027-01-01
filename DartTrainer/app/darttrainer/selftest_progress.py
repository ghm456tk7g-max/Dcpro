"""Selbsttest, Teil 2: Spielregeln im Detail, Tageswerte, Trainingsplan, Turnier-Simulation und Sicherung."""
from __future__ import annotations

import os
import random
from datetime import date, timedelta

TODAY = date(2027, 6, 18)          # ein Freitag, fest, damit der Test an jedem Tag gleich läuft


def rules(check) -> None:
    from .core import drills, x01

    check("X01 Rest 50 mit 3 Darts über S10 D20", x01.checkout(50) == ["S10", "D20"] and x01.checkout(50, 1) == ["DB"],
          str(x01.checkout(50)))
    for rest in range(2, 171):
        for left in (1, 2, 3):
            way = x01.checkout(rest, left)
            if way and (len(way) > left or sum(x01.code_value(c)[0] for c in way) != rest or not x01.is_double(way[-1])):
                check("X01 Checkout-Tabelle", False, f"{rest} mit {left} Darts: {way}")
    check("X01 Checkout-Tabelle", all((x01.checkout(r) is None) == (r in (159, 162, 163, 165, 166, 168, 169))
                                      for r in range(2, 171)), "alle Finishes 2–170 gehen auf")

    # Rückgängig über Aufnahme-, Leg- und Spielende; gespeicherte Darts ergeben dieselbe Statistik wie live
    g = x01.X01Game(x01.X01Settings(501, legs_to_win=3), [x01.Player("Du", x01.Bot(70, 1)), x01.Player("B", x01.Bot(70, 2))])
    while not g.over:
        g.bot_visit()
        g.commit()
    winner, legs = g.winner, [p.legs for p in g.players]
    again = g.undo_visit(winner)
    check("X01 Rückgängig nach Spielende", not g.over and g.current.player == winner and bool(again.darts)
          and g.players[winner].legs == legs[winner] - 1)
    redo = []
    while g.current.darts:                       # Darts einzeln zurücknehmen und genauso wieder werfen
        redo.insert(0, g.undo_dart())
    for d in redo:
        g.add_dart(d)
    g.commit()
    check("X01 Ergebnis nach Korrektur", g.over and [p.legs for p in g.players] == legs, str(legs))
    rows, count = [], {}
    for v in g.history:
        if v.player == 0:
            count[v.leg] = count.get(v.leg, 0) + 1
            rows += [(v.leg, count[v.leg], d.code, d.target) for d in v.darts]
    live, stored = g.stats(0), x01.compute_stats(x01.rebuild_visits(rows, g.s), g.s)
    check("X01 Statistik aus gespeicherten Darts", live == stored, f"Ø {stored.average:.1f}, Legs {stored.legs}")

    def perfect(key: str) -> drills.Drill:
        d = drills.DRILLS[key]()
        while not (s := d.state()).over:
            d.close_visit() if s.visit_closed else d.add(s.target)
        return d
    for key, best in (("jdc", 3380), ("bobs27", 1437), ("atc", 21)):
        got = perfect(key).state().score
        check(f"{drills.DRILLS[key].name} Bestwert", got == best, str(got))
    c40 = perfect("catch40").state()
    check("Catch 40 Bestwert", 117 <= c40.score <= 120, f"{c40.score} – {c40.info}")


def data(check, tmp: str) -> None:
    from .core import backup, paths, progress, qschool
    from .core.database import Database
    from .core.progress import METRICS
    from .core.throws import ThrowStore
    from .sample_data import fill

    os.environ["DARTTRAINER_DOCS"] = os.path.join(tmp, "Dokumente")
    check("Selbsttest schreibt nur in den temporären Ordner",
          all(p.startswith(tmp) for p in (paths.user_dir(), paths.state_dir(), backup.backup_dir())))
    for name in ("alt", "leer"):
        os.makedirs(os.path.join(tmp, name))
    db = Database(os.path.join(tmp, "alt", "DartTrainer.db"))
    fill(db, TODAY, 45)

    # --- Tageswerte
    progress.refresh(db)
    days = progress.load(db)
    n = db.rows("SELECT COUNT(*) FROM throws")[0][0]
    check("Tageswerte vollständig", sum(d.darts for d in days) == n and days[-1].day == TODAY, f"{len(days)} Tage, {n} Darts")
    check("Tageswerte nur bei Änderung neu", progress.refresh(db) == 0)
    d = days[-2]
    points = [(progress.stats_of(d.data["x01"]), d)]
    raw = db.rows("SELECT t.session_id, t.leg, t.visit, t.segment, t.target FROM throws t JOIN sessions s ON s.id=t.session_id "
                  "WHERE s.mode='x01' AND date(t.thrown_at)=? ORDER BY t.id", (d.day.isoformat(),))
    from .core import x01
    total = x01.X01Stats()
    for sid in sorted({r[0] for r in raw}):
        s = x01.X01Settings(501, legs_to_win=5)
        total.add(x01.compute_stats(x01.rebuild_visits([r[1:] for r in raw if r[0] == sid], s), s))
    check("Tages-Average stimmt", abs(points[0][0].average - total.average) < 1e-9, f"{total.average:.2f}")
    db.execute("DELETE FROM throws WHERE id=(SELECT MAX(id) FROM throws)")
    check("Korrektur ändert nur den Tag", progress.refresh(db) == 1)
    days = progress.load(db)

    week = [progress.Day(TODAY - timedelta(days=i), {"darts": 100}) for i in range(4, -1, -1)]
    check("Serie in Tagen und Wochen", progress.streaks(week, TODAY, 5) == (5, 1)
          and progress.streaks(week[:-1], TODAY, 5)[0] == 4 and progress.streaks(week[:-2], TODAY, 5)[0] == 0)
    trend = progress.trend_per_week(days, METRICS["avg"], TODAY)
    check("Trend erkannt", trend is not None and trend > 0, f"{trend:+.2f} pro Woche")
    bests = {b.name: b for b in progress.personal_bests(days)}
    check("Bestleistungen", all(b.day for b in bests.values()), bests["Bester Match-Average"].value)

    # --- Plan
    check("Termin Q School", qschool.default_target(date(2027, 1, 1)) == date(2028, 1, 3)
          and qschool.default_target(date(2026, 6, 1)) == date(2027, 1, 4))
    cfg = qschool.load_config(db, TODAY - timedelta(days=45))
    cfg.target_date = "2028-01-03"
    qschool.update_baseline(db, cfg, days)
    ps = qschool.phases(cfg)
    check("Phasen lückenlos", ps[0].start == cfg.start and ps[-1].end == cfg.target - timedelta(days=1)
          and all(a.end + timedelta(days=1) == b.start for a, b in zip(ps, ps[1:])))
    soll = [qschool.expected(cfg, "avg", cfg.start + timedelta(days=i)) for i in range(0, (cfg.target - cfg.start).days, 7)]
    check("Soll-Kurve steigt bis zum Ziel", soll == sorted(soll) and abs(soll[-1] - 90) < 0.1,
          f"{soll[0]:.1f} → {soll[-1]:.1f}")
    sizes: dict[str, list[int]] = {}
    for i in range((cfg.target - TODAY).days + 2):
        day = TODAY + timedelta(days=i)
        # dieselben Trainingstage mitwandern lassen, damit immer eine aktuelle Form vorliegt
        plan = qschool.make_plan(cfg, [progress.Day(x.day + timedelta(days=i), x.data) for x in days], day)
        if plan.blocks:
            sizes.setdefault(qschool.phase_at(cfg, day).key, []).append(sum(b.minutes for b in plan.blocks))
        if not (plan.rest or (plan.blocks and all(b.goal > 0 and b.minutes > 0 for b in plan.blocks))):
            check("Tagespläne", False, str(plan))
        if qschool.Plan.from_json(plan.to_json()) != plan:
            check("Tagesplan speichern", False)
    text = ", ".join(f"{k} {min(v)}–{max(v)} min" for k, v in sizes.items())
    check("Tagespläne bis zum Turnier", set(sizes) == {"base", "build", "match", "taper"} and max(sizes["taper"]) <= 60
          and all(75 <= m <= 105 for k in ("base", "build", "match") for m in sizes[k]), text)
    first = qschool.make_plan(cfg, [], TODAY)
    check("Erster Tag: Standortbestimmung", first.title == "Standortbestimmung")
    full = [progress.Day(TODAY - timedelta(days=i), {"darts": 200}) for i in range(4, 0, -1)]
    cfg4 = qschool.Config(cfg.target_date, cfg.start_date, days_per_week=4)
    check("Erholungstag nach Wochenziel", qschool.make_plan(cfg4, full, TODAY).rest)
    plan = qschool.plan_for(db, cfg, days, TODAY)
    warm = plan.blocks[0]
    check("Plan hakt Erledigtes ab", warm.target == "atc" and warm.done(days[-1].data) == 1 and warm.done({}) == 0)

    # --- Turnier
    t = qschool.Tournament.new("first", random.Random(1))
    t.save(db)
    win = {"won": True, "legs": [5, 2], "average": 80.0, "opp_average": 75.0}
    for _ in range(4):
        t.results.append(win)
    t.save(db)
    back = qschool.active_tournament(db)
    check("Turnier geht nach Neustart weiter", back is not None and back.round == 4 and back.opponents == t.opponents)
    back.results.append(win)
    back.save(db)
    check("First Stage bestanden", back.passed and qschool.active_tournament(db) is None)
    t2 = qschool.Tournament.new("final", random.Random(2))
    t2.results.append({**win, "won": False, "legs": [3, 6]})
    check("Niederlage beendet das Turnier", t2.over and t2.lost and not t2.passed)

    # --- Sicherung
    path = backup.backup_today(db.path, TODAY)
    progress.export_csv(days, os.path.join(paths.user_dir(), "Fortschritt.csv"), {TODAY.isoformat(): "Lief; gut"})
    check("Tägliche Sicherung", backup.inspect(path).throws == n - 1 and backup.is_healthy(path), paths.user_dir())
    empty = Database(os.path.join(tmp, "leer", "DartTrainer.db"))
    backup.backup_today(empty.path, TODAY)
    check("Leere Datenbank überschreibt keine Sicherung",
          max(backup.inspect(p).throws for _, p in backup.list_backups()) == n - 1)
    for i in range(1, 200, 3):
        backup.copy_database(empty.path, os.path.join(backup.backup_dir(), f"DartTrainer_{TODAY - timedelta(days=i)}.db"))
    backup.prune(TODAY)
    kept = [d for d, _ in backup.list_backups()]
    check("Alte Sicherungen ausgedünnt", sum(d < TODAY - timedelta(days=60) for d in kept) == 4          # je Monat eine: Dez–März
          and sum(d >= TODAY - timedelta(days=60) for d in kept) == 22, f"{len(kept)} Dateien")

    # --- neuer Ordner, beschädigte Datei
    from .core.startup import prepare_database
    store = ThrowStore(db)
    sid = store.start_session("sector", {"target": "T20"})
    store.add(sid, 1, 1, 0.0, 103.0, "T20")
    db.close_open_sessions()
    newest = db.rows("SELECT MAX(thrown_at) FROM throws")[0][0]
    db.close()
    new_dir = os.path.join(tmp, "Dokumente", "Neue Version")
    os.makedirs(new_dir)
    os.environ["DARTTRAINER_DB"] = os.path.join(new_dir, "DartTrainer.db")
    backup.remember_location(os.path.join(tmp, "alt", "DartTrainer.db"))
    try:
        asked: list[str] = []
        prepare_database(lambda text: asked.append(text) or True, asked.append)
        info = backup.inspect(paths.db_path())
        check("Trainingsstand in neuem Ordner gefunden", len(asked) == 1 and info.throws == n and info.last == newest,
              info.text)
        backup.backup_today(paths.db_path(), TODAY)
        with open(paths.db_path(), "r+b") as f:
            f.write(b"kaputt" * 200)
        told: list[str] = []
        prepare_database(lambda text: False, told.append)
        info = backup.inspect(paths.db_path())
        check("Beschädigte Datenbank ersetzt", len(told) == 1 and info is not None and info.throws == n
              and any("_defekt_" in f for f in os.listdir(new_dir)), info.text if info else "")
    finally:
        del os.environ["DARTTRAINER_DB"]
    empty.close()


def fused(x: float, y: float):
    """Erkannter Dart an dieser Stelle, ohne Kameras."""
    from .vision.fusion import FusedDart

    return FusedDart(x, y, used=[0, 1, 2], spread=0.5)


def ui(check, win, db, pump) -> None:
    """Oberfläche: neue Seiten, Plan starten, keine doppelte Zählung, Q-School-Match mit Korrektur."""
    from .core import targets
    from .core.qschool import Block
    from .vision.engine import Event

    for page in (win.today, win.qschool, win.progress):
        win.show_page(page)
        pump(0.05)
        check(f"Seite {type(page).__name__}", not win.grab().isNull())
    for key in win.progress.tiles:
        win.progress.select(key)
        pump(0.01)
    for i in range(win.progress.range.count()):
        win.progress.range.setCurrentIndex(i)
        pump(0.01)

    # Plan-Knopf startet Training; danach startet ein X01-Spiel -> Training ist beendet, jeder Dart zählt genau einmal
    for p in (win.training, win.x01, win.drills):
        p.auto_cb.setChecked(True)
    count = lambda: db.rows("SELECT COUNT(*) FROM throws")[0][0]                     # noqa: E731
    aim = lambda target: Event("dart", dart=fused(*targets.aim_point(target)))       # noqa: E731
    win.start_block(Block("sector", "", "", 33, 5, "D16"))
    check("Plan startet Training", win.training.is_running() and win.training.target == "D16")
    before = count()
    win.engine.events.put(aim("D16"))
    pump(0.1)
    win.x01.start_match(40, 1, bot_first=False)
    check("Nur ein Spiel gleichzeitig", win.x01.is_running() and not win.training.is_running())
    for _ in range(3):
        win.engine.events.put(aim("T20"))
    win.engine.events.put(Event("takeout_started"))
    win.engine.events.put(Event("takeout_done"))
    pump(0.3)
    check("Kein Dart doppelt gezählt", count() - before == 4, f"{count() - before} Darts gespeichert")
    win.x01.stop_session()

    # Q-School-Match gegen den Bot durchspielen, letzte Aufnahme zurücknehmen und neu werfen
    for p in (win.training, win.x01, win.drills):
        p.auto_cb.setChecked(False)
    win.x01._bot_ms = lambda ms: 1
    win.qschool.start("first")
    win.qschool.play()
    t = win.qschool.tournament

    def play_on() -> None:
        for _ in range(2000):
            if win.x01.game.over:
                return
            if win.x01._human_turn() and not win.x01._visit_complete():
                win.x01._on_board(*targets.aim_point(win.x01.game.next_target()))
            pump(0.005)
    play_on()
    check("Q-School-Match eingetragen", win.x01.game.over and t.round == 1 and t.results[0]["won"],
          f"{t.results[0]['legs']}, Ø {t.results[0]['average']:.1f}" if t.results else "")
    darts = count()
    win.x01.undo()
    check("Q-School-Match wieder offen", t.round == 0 and win.x01.is_running() and count() < darts)
    win.x01.next_pressed()                         # Darts waren richtig: einfach weiter
    play_on()
    check("Q-School-Match nach Korrektur", t.round == 1 and count() == darts and not win.x01.is_running())
    win.show_page(win.qschool)
    win.qschool.drop()
    del win.x01._bot_ms

    # Notiz und Sicherung
    win.show_page(win.today)
    win.today.note.setPlainText("Selbsttest")
    win.show_page(win.progress)
    win.hub.save_now()
    from .core import backup, paths
    saved = backup.list_backups()
    check("Sicherung aus der Oberfläche", bool(saved) and backup.inspect(saved[0][1]).throws == count()
          and os.path.exists(os.path.join(paths.user_dir(), "Fortschritt.csv")), win.hub.backup_error)
    with open(win.hub.csv_path, encoding="utf-8-sig") as f:
        check("Notiz in der Tabelle", "Selbsttest" in f.read())
