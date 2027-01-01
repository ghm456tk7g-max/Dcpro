"""Künstliche Trainingstage für den Selbsttest – nie in der echten Datenbank verwenden."""
from __future__ import annotations

import json
import random
from datetime import date, datetime, timedelta

from .core import board, drills, x01


def fill(db, today: date, n_days: int, avg_from: float = 58, avg_to: float = 71, seed: int = 3) -> None:
    """n_days Tage mit gleichmäßig steigender Form; rund jeder dritte Tag bleibt frei, heute nur Einwerfen.

    Unter Ø 45 wie ein Einsteiger-Plan (20er-Feld, Finish-Leiter, Best of 3), sonst wie ein Plan für Fortgeschrittene.
    """
    beginner = avg_to < 45
    rng, con = random.Random(seed), db.conn

    def store(mode: str, options: dict, t: datetime, darts: list, result: dict) -> datetime:
        stamp = t.isoformat(" ", "seconds")
        sid = con.execute("INSERT INTO sessions(mode, options, started_at, ended_at) VALUES(?,?,?,?)",
                          (mode, json.dumps({**options, "result": result}), stamp, stamp)).lastrowid
        for leg, visit, no, code, x, y, target in darts:
            t += timedelta(seconds=7 if no > 1 else 18)
            con.execute("INSERT INTO throws(session_id, leg, visit, dart_no, x_mm, y_mm, segment, score, target, thrown_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?)", (sid, leg, visit, no, x, y, code, x01.code_value(code)[0], target,
                                                        t.isoformat(" ", "seconds")))
        return t + timedelta(minutes=3)

    for back in range(n_days, -1, -1):
        day = today - timedelta(days=back)
        if back and rng.random() < 0.3:
            continue
        avg = avg_from + (avg_to - avg_from) * (1 - back / max(1, n_days)) + rng.gauss(0, 3)
        bot = x01.Bot(avg, rng.randrange(1 << 30))
        t = datetime(day.year, day.month, day.day, 17, rng.randrange(50))

        def sector(target: str, n: int, t: datetime) -> datetime:
            darts = []
            for k in range(n):
                _, x, y = bot.throw(target)
                x, y = x - 3, y - 2                          # leichter Zug nach links unten für den Coach
                darts.append((1, k // 3 + 1, k % 3 + 1, board.score_point(x, y).code, x, y, target))
            return store("sector", {"target": target, "darts": n}, t, darts, {"target": target})

        def drill(key: str, t: datetime) -> datetime:
            g, darts = drills.DRILLS[key](), []
            while not (s := g.state()).over:
                if s.visit_closed:
                    g.close_visit()
                    continue
                code, x, y = bot.throw(s.target)
                visit = len(g.visits)
                g.add(code)
                darts.append((1, visit, len(g.current), code, x, y, s.target))
            return store(key, {"variant": g.variant}, t, darts, g.result())

        def match(t: datetime) -> datetime:
            to_win, level = (2, avg + rng.choice((-6, -3, 1))) if beginner else (5, avg + 3)
            g = x01.X01Game(x01.X01Settings(501, legs_to_win=to_win),
                            [x01.Player("Du", bot), x01.Player("Bot", x01.Bot(level, rng.randrange(1 << 30)))])
            while not g.over:
                g.bot_visit()
                g.commit()
            darts, count = [], {}
            for v in g.history:
                if v.player == 0:
                    count[v.leg] = count.get(v.leg, 0) + 1
                    darts += [(v.leg, count[v.leg], k + 1, d.code, d.x, d.y, d.target) for k, d in enumerate(v.darts)]
            return store("x01", {"start": 501, "out": "double", "double_in": False, "legs": to_win,
                                 "bot": round(level)}, t,
                         darts, {"won": g.winner == 0, "legs": [g.players[0].legs, g.players[1].legs]})

        t = drill("atc", t)
        if not back:
            break
        kind = rng.randrange(4)
        if beginner:
            t = (sector("20", 66, t) if kind == 0 else sector(rng.choice(["D16", "D20", "D8"]), 33, drill("ladder", t))
                 if kind == 1 else drill("jdc", t) if kind == 2 else drill("ladder", t))
            match(match(t))
            continue
        if kind == 0:
            t = sector("T20", 99, t)
        elif kind == 1:
            t = sector(rng.choice(["D16", "D20", "D8"]), 33, drill("bobs27", t))
        elif kind == 2:
            t = drill("catch40", t)
        else:
            t = drill("bobs27", drill("jdc", t))
        match(t)
    con.commit()
