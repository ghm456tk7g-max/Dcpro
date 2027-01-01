"""Selbsttest, Teil 2: Spielregeln im Detail, Tageswerte, Level, Abzeichen, Trainingsplan, Turniere und Sicherung."""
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


def _x01_day(avg: float, legs: int = 3) -> dict:
    """Ein Tag mit so vielen 501-Legs auf diesem Average."""
    darts = round(1503 / avg)
    return {"darts": darts * legs, "x01": {"darts": darts * legs, "points": 501 * legs, "legs": legs}}


def _levels(check, tmp: str) -> None:
    """Level, Sterne und Abzeichen mit durchgerechneten Beispielen und an einem Spieler um Ø 35."""
    from .core import levels, progress
    from .core.database import Database
    from .sample_data import fill

    names = [n for _, n in levels.LEVELS]
    check("Level-Grenzen", names[levels.level_index(35)] == "Bronze I" and names[levels.level_index(34.99)] == "Starter III"
          and names[levels.level_index(12)] == "Anfang" and levels.level_index(99) == len(names) - 1)
    day = lambda i: TODAY + timedelta(days=i)                                        # noqa: E731
    run = [progress.Day(day(i), _x01_day(a, n)) for i, (a, n) in
           enumerate([(35.8, 1), (35.8, 3), (39, 24), (39, 24), (39, 24), (30, 30)])]
    first, start, two, top, last = (levels.standing(run[:n], 35) for n in (1, 2, 4, 5, 6))
    check("Startlevel erst nach genug Darts", first.now is None and first.name == "Noch nicht gemessen"
          and start.name == "Bronze I" and 35 <= start.now < 36, f"{start.name}, Ø {start.now:.2f}")
    check("Neues Level muss bestätigt werden", two.name == "Bronze I" and two.held == 2
          and two.goal_text == "Du liegst über der Marke für Bronze II (Ø 38)! Halte das noch einen Trainingstag."
          and top.name == "Bronze II", two.goal_text)
    check("Level bleibt nach schwachen Tagen", last.name == "Bronze II" and last.now < 35 and last.since == day(4)
          and last.goal_text == f"Noch {41 - last.now:.1f} Punkte bis Bronze III (Ø 41).".replace(".", ",", 1), last.goal_text)

    d = [progress.Day(day(0), {"darts": 90, "drills": {"atc": [50], "ladder": [32]}}),
         progress.Day(day(1), {"darts": 90, "drills": {"atc": [52], "ladder": [42, 27]}, "sector_runs": {"20": [[20, 33]]}}),
         progress.Day(day(2), {"darts": 90, "drills": {"atc": [45]}, "sector_runs": {"20": [[20, 33], [3, 9]]}})]
    got = {k.toordinal() - TODAY.toordinal(): sorted(s.key for s in v) for k, v in levels.stars(d).items()}
    check("Sterne für geschlagene eigene Werte", got == {0: ["atc", "ladder"], 1: ["ladder", "sector:20"], 2: ["atc"]}, str(got))
    c = levels.challenge("atc", d, day(2))
    check("Vergleich mit dem eigenen Schnitt", c.won and (c.mean, c.record, c.today) == (51, 50, 45))

    b = {s.badge.key: s for s in levels.badges(d, 3, [day(1)])}
    check("Abzeichen", b["stars"].value == 5 and b["stars"].tier == 2 and b["stars"].dates == [day(0), day(2)]
          and b["days"].tier == 2 and b["weeks"].tier == 1 and b["cups"].tier == 1 and b["atc"].tier == 4
          and b["atc"].missing_text == "Nächste Stufe: 42" and b["darts"].missing_text == "Noch 230 bis 500",
          f"{b['stars'].missing_text}, {b['darts'].missing_text}")
    snap = [levels.snapshot(d[:n], 3) for n in (0, 1, 2, 3)]
    news = levels.news(snap[1], snap[2], day(1))
    check("Neue Erfolge werden gemeldet", sum(n.title.startswith("Stern") for n in news) == 2
          and any("Rekord: Finish-Leiter" in n.title for n in news) and not levels.news(snap[2], snap[2], day(1)),
          ", ".join(n.title for n in news))
    up = levels.news(levels.snapshot(run[:4], 3), levels.snapshot(run[:5], 3), day(4))
    check("Levelaufstieg steht ganz oben", up[0].big and up[0].title == "Neues Level: Bronze II!", up[0].text)

    db = Database(os.path.join(tmp, "anfang.db"))
    fill(db, TODAY, 60, 31, 39, seed=5)
    progress.refresh(db)
    days = progress.load(db)
    db.close()
    s = levels.snapshot(days, 4)
    check("Spieler mit Ø 31 → 39", 33 < s.standing.now < 44 and len(s.standing.reached) >= 2,
          f"{s.standing.name}, Ø {s.standing.now:.1f}, {len(s.standing.reached)} Level, {s.star_count} Sterne, "
          f"{sum(x.tier for x in s.badges)} Abzeichen-Stufen")
    for key in ("n20", "ladder", "atc"):
        typical, form = levels.benchmark(s.standing.now)[key], progress.form(days, progress.METRICS[key], TODAY)
        check(f"Richtwert {key} passt zum Spieler", form is not None and 0.6 * typical < form < 1.6 * typical,
              f"{form:.0f}, typisch {typical:.0f}")


def data(check, tmp: str) -> None:
    from .core import backup, levels, paths, progress, training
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
    check("Bestleistungen", all(b.day for b in bests.values() if b.name != "Finish-Leiter"), bests["Bester Match-Average"].value)

    _levels(check, tmp)

    # --- Plan
    db.set("qschool", {"target_date": "2028-01-03", "goal_avg": 90, "days_per_week": 5, "minutes": 90})      # aus 1.0.0
    db.execute("INSERT INTO plans(day, data) VALUES(?,?)", (TODAY.isoformat(), '{"alt": 1}'))
    cfg = training.load_config(db, TODAY)
    check("Einstellungen aus 1.0.0 übernommen", (cfg.days_per_week, cfg.minutes, cfg.start_avg) == (4, 45, 35.0)
          and not db.rows("SELECT * FROM plans") and training.load_config(db, TODAY) == cfg)
    sizes: dict[int, list[int]] = {}
    for avg in (22, 30, 35, 41, 50, 58, 70, 88):
        for minutes in (20, 45, 90, 180):
            c, seen = training.Config(avg, 4, minutes), set()
            for n_trained in range(14):                 # zwei Umläufe, drei Tage pro Woche
                hist = [progress.Day(TODAY - timedelta(days=3 * (i + 1)), _x01_day(avg)) for i in range(n_trained)][::-1]
                plan = training.make_plan(c, hist, TODAY)
                total = sum(b.minutes for b in plan.blocks)
                seen.add(plan.title)
                sizes.setdefault(minutes, []).append(total)
                if (plan.rest or not plan.blocks or any(b.goal < 1 or b.minutes < 1 for b in plan.blocks)
                        or training.Plan.from_json(plan.to_json()) != plan or plan.blocks[-1].kind not in ("x01", "cup")
                        or (avg < 45 and any(b.target in ("bobs27", "catch40") for b in plan.blocks))):
                    check("Tagespläne", False, f"Ø {avg}, {minutes} min, Tag {n_trained}: {plan}")
            if not {"Dein Startlevel", "Scoring", "Doppel", "Kräftemessen", "Test", "Turnier"} <= seen:
                check("Tagespläne wechseln ab", False, f"Ø {avg}, {minutes} min: {seen}")
    check("Tagespläne für jedes Niveau", all(0.6 * m <= x <= 1.5 * m for m, v in sizes.items() if m >= 45 for x in v),
          ", ".join(f"{m} min → {min(v)}–{max(v)}" for m, v in sizes.items()))
    full = [progress.Day(TODAY - timedelta(days=i), _x01_day(35)) for i in range(4, 0, -1)]
    check("Bonustag nach Wochenziel", training.make_plan(cfg, full, TODAY).rest)
    plan = training.plan_for(db, cfg, days, TODAY)
    warm = plan.blocks[0]
    check("Plan hakt Erledigtes ab", warm.target == "atc" and warm.done(days[-1].data) == 1 and warm.done({}) == 0)
    c = levels.Challenge(0.55, 0.7, None, False)
    block = training.Block("sector", "", "", 66, 10, "20")
    check("Wert zum Schlagen", "37 Treffer mit 66 Darts" in training.beat_text(block, c)
          and "höchstens 40" in training.beat_text(warm, levels.Challenge(40.3, 35, None, False))
          and "höchstens 39" in training.beat_text(warm, levels.Challenge(40.0, 35, None, False)),
          training.beat_text(block, c))

    # --- Turnier
    t = training.Tournament.new("level", 35, random.Random(1))
    check("Turnier auf eigenem Niveau", len(t.opponents) == 3 and all(22 <= o <= 41 for o in t.opponents), str(t.opponents))
    t.save(db)
    win = {"won": True, "legs": [2, 1], "average": 36.0, "opp_average": 33.0}
    t.results += [win, win]
    t.save(db)
    back = training.active_tournament(db)
    check("Turnier geht nach Neustart weiter", back is not None and back.round == 2 and back.opponents == t.opponents)
    back.results.append(win)
    back.save(db)
    check("Turniersieg gibt einen Pokal", back.passed and training.active_tournament(db) is None
          and len(training.cups(db)) == 1)
    t2 = training.Tournament.new("final", rng=random.Random(2))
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
    """Oberfläche: neue Seiten, Plan starten, keine doppelte Zählung, Turnier-Match mit Korrektur."""
    from .core import targets
    from .core.training import Block
    from .vision.engine import Event

    for page in (win.today, win.level, win.progress):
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
    cheers: list = []
    height = win.height()
    win.hub.celebrate.connect(cheers.extend)
    win.start_block(Block("sector", "", "", 33, 5, "D16"))
    check("Plan startet Training", win.training.is_running() and win.training.target == "D16"
          and "Premiere" in win.training.progress.text())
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

    # Turnier-Match gegen den Bot durchspielen, letzte Aufnahme zurücknehmen und neu werfen
    for p in (win.training, win.x01, win.drills):
        p.auto_cb.setChecked(False)
    win.x01._bot_ms = lambda ms: 1
    win.level.start("level")
    win.level.play()
    t = win.level.tournament

    def play_on() -> None:
        for _ in range(2000):
            if win.x01.game.over:
                return
            if win.x01._human_turn() and not win.x01._visit_complete():
                win.x01._on_board(*targets.aim_point(win.x01.game.next_target()))
            pump(0.005)
    play_on()
    check("Turnier-Match eingetragen", win.x01.game.over and t.round == 1 and t.results[0]["won"],
          f"{t.results[0]['legs']}, Ø {t.results[0]['average']:.1f}" if t.results else "")
    darts = count()
    win.x01.undo()
    check("Turnier-Match wieder offen", t.round == 0 and win.x01.is_running() and count() < darts)
    win.x01.next_pressed()                         # Darts waren richtig: einfach weiter
    play_on()
    check("Turnier-Match nach Korrektur", t.round == 1 and count() == darts and not win.x01.is_running())
    check("Erfolge werden eingeblendet", bool(cheers) and win.banner.isVisible() and bool(win.banner.text.text()),
          ", ".join(dict.fromkeys(n.title for n in cheers)))
    win.show_page(win.level)
    win.level.drop()
    win.start_block(Block("cup", "", "", 1, 10))
    check("Turnier aus dem Plan", win.level.tournament is not None and win.stack.currentWidget() is win.level)
    win.level.drop()
    del win.x01._bot_ms

    check("Fenster bleibt niedrig genug für 1366 × 768", win.minimumSizeHint().height() <= 768 and win.height() <= max(768, height),
          f"{win.height()} Pixel, mindestens {win.minimumSizeHint().height()}")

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
