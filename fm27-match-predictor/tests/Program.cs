using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using BepInEx.Configuration;
using FM.Match;
using HarmonyLib;

namespace MatchPredictor.Tests
{
    internal static class Program
    {
        private static int ok, bad; private static float now = 100;
        private static void Check(bool c, string what) { if (c) ok++; else { bad++; Console.WriteLine("FEHLER: " + what); } }
        private static readonly List<string> warnings = new List<string>();

        private static int Main(string[] args)
        {
            Log.Warn = warnings.Add;
            var folder = Path.Combine(Path.GetTempPath(), "mp-interop-" + Environment.ProcessId); Directory.CreateDirectory(folder);
            File.Copy(typeof(MatchEngine).Assembly.Location, Path.Combine(folder, "Test.Spiel.dll"), true); File.WriteAllText(Path.Combine(folder, "Kaputt.dll"), "keine DLL");
            File.Copy(typeof(MatchEngine).Assembly.Location, Path.Combine(folder, "UnityEngine.Fake.dll"), true);
            try { Names(folder); Hooks(folder); Read(folder); Changes(); Fit(); Forecast(); Texts(); Steering(); Demo(args.Length > 0 ? args[0] : null); }
            finally { Directory.Delete(folder, true); }
            Console.WriteLine(ok + " Prüfungen ok, " + bad + " Fehler"); return bad == 0 ? 0 : 1;
        }

        // ---------------------------------------------------------------- Namen und Hooks

        private static void Names(string folder)
        {
            var t = new TypeFinder(folder);
            Check(t.Find("MatchEngine")?.FullName == "FM.Match.MatchEngine", "kurzer Name"); Check(t.Find("FM.Match.MatchEngine") == typeof(MatchEngine), "voller Name liefert dieselbe geladene Klasse");
            Check(t.Find("FM.Match.MatchEngine+Inner") != null && t.Find("FM.Match.MatchEngine/Inner") != null && t.Find("Inner") != null, "innere Klasse"); Check(t.Find("GibtEsNicht") == null, "unbekannte Klasse");
            Check(t.Files == 1, "nur die DLL des Spiels gelesen: " + t.Files); Check(warnings.Any(w => w.StartsWith("Kaputt.dll")), "kaputte DLL gemeldet, nicht abgestürzt");
            Check(new TypeFinder(Path.Combine(folder, "fehlt")).Find("X") == null, "Ordner fehlt");
            Check(new MethodName("a", "Inner::Run(2)", t).Resolve()?.GetParameters().Length == 2 && new MethodName("a", "Inner::Run()", t).Resolve()?.GetParameters().Length == 0, "Methode nach Zahl der Parameter");
            Check(new MethodName("a", "MatchEngine.Update", t) is var m1 && m1.Resolve() == null && m1.Problem.Contains("Schreibweise"), "falsche Schreibweise erklärt"); Check(new MethodName("a", "MatchEngine::Nix", t) is var m2 && m2.Resolve() == null && m2.Problem.Contains("Nix"), "fehlende Methode erklärt");
            var list = Path.Combine(folder, "liste.txt"); var n = t.WriteList(list); var text = File.ReadAllText(list);
            Check(n >= 8 && text.Contains("FM.Match.TacticsManager") && text.Contains("CurrentMinute : Single") && text.Contains("UseShout(Int32 team, ShoutType type) : Void") && text.Contains("Players : SpielListe<MatchPlayer>") && text.Contains("None, Formation_4_4_2"), "Klassenliste: " + n); Check(text.IndexOf("SPIEL UND TAKTIK") < text.IndexOf("FM.Match.MatchEngine") && text.Split("] FM.Match.MatchPlayer").Length == 2, "jede Klasse nur einmal, Wichtiges zuerst");
        }

        private static ConfigFile file; private static PredictorSettings settings; private static GameNames names; private static MatchMonitor monitor;

        private static void Hooks(string folder)
        {
            var types = new TypeFinder(folder); RealType.Types = types; var nc = new ConfigFile(); var off = new Harmony("aus"); names = new GameNames(nc, types); MatchHooks.Apply(off, names); Check(!names.Connected && !off.GetPatchedMethods().Any() && names.Tick.Resolve() == null && names.Tick.Problem.Contains("Verbinden"), "ab Werk hängt sich nichts ein"); nc.Text["Verbinden"] = "true"; nc.Text["Abpfiff"] = "MatchEngine::GibtEsNicht";
            names = new GameNames(nc, types); var h = new Harmony("test"); MatchHooks.Apply(h, names);
            Check(h.GetPatchedMethods().Count() == 5, "fünf von sechs Hooks trotz eines falschen Namens: " + h.GetPatchedMethods().Count()); h.UnpatchSelf();
            nc.Text.Remove("Abpfiff"); names = new GameNames(nc, types); MatchHooks.Apply(h, names); Check(h.GetPatchedMethods().Count() == 6, "alle Hooks");
            file = new ConfigFile(); settings = new PredictorSettings(file); Check(!settings.ScoreForecast.Value, "Prognose ist ab Werk aus"); Check(settings.ToggleKey.Value == HotKey.F8 && (int)HotKey.F8 == 0x77, "Taste F8");
            var e = new MatchEngine(); e.Update(); Check(ReferenceEquals(MatchEvents.Engine, e) && e.Calls == 1, "Takt liefert das Objekt, Methode läuft normal weiter"); Check(!MatchEvents.Started, "noch kein Anpfiff");
            e.OnKickOff(); Check(MatchEvents.Started, "Anpfiff"); e.OnFullTime(); Check(MatchEvents.Finished && MatchEvents.Engine == null, "Abpfiff lässt das Objekt los"); e.Update(); Check(MatchEvents.Engine == null, "nach dem Abpfiff bleibt es zu");
            var e2 = new MatchEngine(); e2.Update(); Check(ReferenceEquals(MatchEvents.Engine, e2) && !MatchEvents.Finished, "neues Spiel erkannt"); while (MatchEvents.TryTake(out _)) { }
            new TacticsManager().UseShout(1, ShoutType.DemandMore); Check(MatchEvents.TryTake(out var s) && s.kind == GameEventKind.Shout && s.text == "Demand More", "Zuruf mit Namen: " + s.text);
            for (var i = 0; i < 500; i++) new TacticsManager().UseShout(1, ShoutType.Berate); var c = 0; while (MatchEvents.TryTake(out _)) c++; Check(c == 64, "Briefkasten läuft nicht über");
        }

        // ---------------------------------------------------------------- Lesen aus dem Spiel

        private static MatchEngine NewGame()
        {
            var g = new MatchEngine { CurrentMinute = 30 }; g.AwayTeam.IsUserControlled = false; g.HomeTeam.IsUserControlled = true; string[] pos = { "GK", "DR", "DC", "DC", "DL", "DM", "MC", "MC", "AMR", "ST", "AML" };
            foreach (var t in new[] { g.HomeTeam, g.AwayTeam })
            {
                t.Name = t == g.HomeTeam ? "Heimelf" : "Gastelf"; t.Tactics.Formation = Formation.Formation_4_4_2; t.Tactics.Mentality = Mentality.Balanced; t.Stats.ExpectedGoals = 0.5; t.Stats.Shots = 5; t.Stats.PassesAttempted = 200; t.Stats.PassesCompleted = 160; t.Stats.LongPasses = t == g.HomeTeam ? 14 : 50; t.Stats.FinalThirdEntries = 15; t.Stats.Possession = t == g.HomeTeam ? 0.55f : 0.45f;
                for (var i = 0; i < 18; i++) { var p = new MatchPlayer { Name = (t == g.HomeTeam ? "H" : "G") + (i + 1), ShirtNumber = (byte)(i + 1), Position = i < 11 ? pos[i] : "SUB", IsOnPitch = i < 11 }; p.Stats.MinutesPlayed = i < 11 ? 30 : 0; p.Stats.PassesAttempted = 20; p.Stats.PassesCompleted = 16; p.Stats.LongPasses = 2; p.Stats.Pressures = 6; p.Stats.AveragePositionX = 40; t.Players.Add(p); }
            }
            return g;
        }

        private static void Rounds(int n, MatchEngine g) { for (var i = 0; i < n; i++) { now += 20; for (var k = 0; k < 5; k++) { g?.Update(); monitor.Step(); now += 0.016f; } } }

        private static void Read(string folder)
        {
            var g = NewGame(); monitor = new MatchMonitor(settings, new GameSource(names, settings), () => now); g.Update(); g.OnKickOff(); Rounds(1, g); var s = monitor.Current; var tm = new TacticsManager();
            Check(monitor.Active && s != null && s.Started && s.Minute == 30, "Spiel gelesen"); if (s == null) return;
            Check(s.MyTeamIsHome && s.Mine.Name == "Heimelf" && s.Opponent.Name == "Gastelf", "Mannschaften"); Check(s.Opponent.Formation == "4-4-2" && s.Opponent.Mentality == "Balanced", "Formation aus Enum: " + s.Opponent.Formation);
            Check(s.Opponent.Instructions.Length == 0, "keine Anweisungen: " + string.Join("|", s.Opponent.Instructions)); Check(s.Mine.Players.Count == 18 && s.Mine.Players.Count(p => p.OnPitch) == 11 && s.Mine.Players[8].Number == 9, "Spieler und Bank");
            Check(s.Mine[TeamStat.Xg] == 0.5f && s.Mine.Players[3][PlayerStat.Pressures] == 6, "Zahlen aus Feldern"); Check(names.Paths.Where(p => p.Works == false).Select(p => p.Key).OrderBy(x => x).SequenceEqual(new[] { "4 Spieler / Rolle" }), "nur die Rolle fehlt: " + string.Join(",", names.Paths.Where(p => p.Works == false).Select(p => p.Key)));
            Check(monitor.Forecast.Result == null && monitor.Forecast.Steps.Count == 0, "Prognose aus: nichts gerechnet");

            /* Gegner stellt um */
            tm.ApplyTactics(g.AwayTeam, new Tactics { Formation = Formation.Formation_3_4_3, Mentality = Mentality.Attacking, TeamInstructions = new TeamInstructions { Passing = PassingStyle.MoreDirectPassing, CounterPress = true } });
            Rounds(1, g); Check(monitor.Changes.Count == 0, "erste Messung zählt noch nicht"); Rounds(1, g);
            var c = monitor.Changes.Select(x => x.Text).ToList(); Check(c.Contains("Formation: 4-4-2 → 3-4-3") && c.Contains("Mentalität: Ausgewogen → Offensiv") && c.Contains("+ Gegenpressing") && c.Contains("+ Passing: More Direct Passing"), "Änderungen des Gegners: " + string.Join(" / ", c)); Check(monitor.News.Count == 4 && monitor.Changes.All(x => !x.Mine), "Hinweis nur zum Gegner"); monitor.News.Clear();
            g.AwayTeam.Players[9].PlayerInstructions.Add(PlayerInstruction.ShootMoreOften); Rounds(2, g); Check(monitor.Changes[0].Text == "G10: + Öfter schießen", "Anweisung an einzelnen Spieler: " + monitor.Changes[0].Text);
            tm.MakeSubstitution(g.AwayTeam, g.AwayTeam.Players[9], g.AwayTeam.Players[12]); Rounds(2, g); Check(monitor.Changes[0].Text == "Wechsel: G13 für G10", "Wechsel des Gegners: " + monitor.Changes[0].Text);
            /* Lesefehler ist keine Änderung */
            var n = monitor.Changes.Count; var keep = g.AwayTeam.Tactics; g.AwayTeam.Tactics = null; Rounds(3, g); Check(monitor.Changes.Count == n && monitor.Current.Opponent.Formation == "" && monitor.Current.Opponent.Instructions == null, "Taktik kurz weg: keine falsche Meldung"); g.AwayTeam.Tactics = keep; Rounds(3, g); Check(monitor.Changes.Count == n, "Taktik wieder da: keine falsche Meldung");

            /* Prognose einschalten, dann eigene Eingriffe */
            settings.ScoreForecast.Value = true; monitor.SettingsChanged(); Rounds(1, g); var r = monitor.Forecast.Result; Check(r != null && Math.Abs(r.Win + r.Draw + r.Loss - 1) < 1e-4, "Prognose läuft nach dem Einschalten"); Check(monitor.Forecast.Steps.Count == 0, "noch kein Eingriff");
            tm.ApplyTactics(g.HomeTeam, new Tactics { Formation = Formation.Formation_4_2_3_1, Mentality = Mentality.VeryAttacking }); Rounds(3, g); var st = monitor.Forecast.Steps; Check(st.Count == 1 && st[0].Reason.Contains("4-2-3-1") && st[0].Reason.Contains("Sehr offensiv"), "Taktik rechnet neu: " + string.Join(" # ", st.Select(x => x.Reason)));
            tm.MakeSubstitution(g.HomeTeam, g.HomeTeam.Players[10], g.HomeTeam.Players[11]); Rounds(3, g); Check(st.Count == 2 && st[0].Reason == "Wechsel: H12 für H11", "Auswechslung rechnet neu: " + st[0].Reason);
            tm.UseShout(0, ShoutType.Encourage); var before = monitor.Forecast.Result; Rounds(1, g); Check(st.Count == 3 && st[0].Reason == "Zuruf: Aufmuntern" && !ReferenceEquals(before, monitor.Forecast.Result), "Zuruf rechnet neu: " + st[0].Reason); Check(Math.Abs(st[0].Before - st[0].After) < 1e-4, "Zuruf erfindet keine Wirkung");
            tm.ApplyTactics(g.HomeTeam, g.HomeTeam.Tactics); Rounds(5, g); Check(st.Count == 4 && st[0].Reason == "Taktik geändert", "Hook ohne sichtbaren Unterschied: " + st[0].Reason); Rounds(5, g); Check(st.Count == 4, "und nur einmal");
            /* Tor */
            before = monitor.Forecast.Result; g.HomeTeam.Stats.Goals = 1; Rounds(1, g); Check(monitor.Forecast.Result.Win > before.Win + 0.1f, "Tor hebt die Siegchance"); before = monitor.Forecast.Result; Rounds(1, g); Check(ReferenceEquals(before, monitor.Forecast.Result), "ohne Anlass wird nicht neu gerechnet");
            settings.ScoreForecast.Value = false; monitor.SettingsChanged(); Rounds(2, g); Check(monitor.Forecast.Result == null && monitor.Forecast.Steps.Count == 0, "Ausschalten leert die Prognose");

            /* Auswärts */
            settings.MyTeam.Value = MyTeamChoice.Auswaerts; var g2 = NewGame(); g2.Update(); Rounds(2, g2); Check(monitor.Current.Mine.Name == "Gastelf" && monitor.Current.Home.Name == "Heimelf" && monitor.Changes.Count == 0, "neues Spiel, ich bin auswärts, Liste leer"); settings.MyTeam.Value = MyTeamChoice.Automatisch;
            g2.HomeTeam.IsUserControlled = false; Rounds(1, g2); Check(!monitor.Current.MyTeamIsHome, "Auswärts von selbst erkannt");

            /* Tempo */
            for (var i = 0; i < 200; i++) Rounds(1, g2); var w = Stopwatch.StartNew(); double max = 0; var alloc = GC.GetAllocatedBytesForCurrentThread();
            for (var i = 0; i < 300; i++) { now += 20; for (var k = 0; k < 4; k++) { var a = w.Elapsed.TotalMilliseconds; monitor.Step(); max = Math.Max(max, w.Elapsed.TotalMilliseconds - a); now += 0.016f; } }
            Console.WriteLine($"Messung: {w.Elapsed.TotalMilliseconds / 300:0.000} ms im Schnitt, langsamstes Bild {max:0.00} ms, {(GC.GetAllocatedBytesForCurrentThread() - alloc) / 300 / 1024} KB je Messung"); Check(w.Elapsed.TotalMilliseconds / 300 < 3, "Messung schnell genug");
            var idle = GC.GetAllocatedBytesForCurrentThread(); w.Restart(); monitor.Step(); for (var i = 0; i < 100000; i++) monitor.Step(); Console.WriteLine($"Leerlauf: {w.Elapsed.TotalMilliseconds / 100000 * 1000:0.000} µs je Bild"); Check(GC.GetAllocatedBytesForCurrentThread() - idle < 200000, "Leerlauf ohne Müll");

            /* kaputte Eigenschaft */
            var p = new MemberPath("Test", "Broken|CurrentMinute"); warnings.Clear(); for (var i = 0; i < 50; i++) p.Get(g); Check(warnings.Count == 1 && p.Get(g) == null, "kaputter Wert: eine Meldung, dann Ruhe"); Check(new MemberPath("Test", "Nix|HomeTeam.Nix|currentminute").Number(g) == 30, "Ausweichnamen, Groß und Klein egal");
            g2.OnFullTime(); Rounds(1, g2); Check(!monitor.Active && monitor.Current == null, "Abpfiff schließt"); Rounds(2, null); Check(!monitor.Active, "bleibt zu");
        }

        // ---------------------------------------------------------------- Einzelteile

        private static TeamSnapshot Team(string f, params string[] ti) { var t = new TeamSnapshot { Formation = f, Mentality = "Balanced", Instructions = ti }; for (var i = 0; i < 11; i++) t.Players.Add(new PlayerSnapshot { Name = "P" + i, Number = i, Position = i == 0 ? "GK" : "MC", Instructions = new string[0] }); return t; }

        private static void Changes()
        {
            var c = new ChangeTracker(false); Check(c.Update(Team("4-4-2", "A"), 1, 1).Count == 0, "Anfang"); c.Update(Team("4-4-2", "A"), 1, 1);
            c.Update(Team("3-5-2", "A"), 2, 2); Check(c.Update(Team("4-4-2", "A"), 2, 3).Count == 0 && c.Update(Team("4-4-2", "A"), 2, 3).Count == 0, "Flackern wird nicht gemeldet");
            var t = Team("3-5-2", "B"); foreach (var p in t.Players) p.Position = "DC"; c.Update(t, 3, 4); var l = c.Update(t, 3, 5); Check(l.Count == 3 && l[0].Text == "Formation: 4-4-2 → 3-5-2" && l.Any(x => x.Text == "– A") && l.Any(x => x.Text == "+ B"), "Formation ohne elf Positionsmeldungen: " + string.Join("/", l.Select(x => x.Text)));
            t = Team("3-5-2", "B"); foreach (var p in t.Players) p.Position = "DC"; t.Players[4].Position = "DM"; c.Update(t, 4, 6); l = c.Update(t, 4, 7); Check(l.Count == 1 && l[0].Text == "P4: DC → DM" && !l[0].Major, "eine Position");
            t.Players.RemoveAt(10); c.Update(t, 5, 8); l = c.Update(t, 5, 9); Check(l.Count == 1 && l[0].Text == "Nicht mehr auf dem Platz: P10", "Platzverweis");
        }

        private static void Fit()
        {
            PlayerSnapshot P(string pos, float min, params string[] pi) { var p = new PlayerSnapshot { Name = "X", Position = pos, Instructions = pi }; p[PlayerStat.Minutes] = min; return p; }
            var t = new TeamSnapshot { Instructions = new[] { "Shorter Passing", "Much More Pressing" } };
            var a = P("MC", 45); a[PlayerStat.PassesTried] = 40; a[PlayerStat.LongPasses] = 2; a[PlayerStat.Pressures] = 12; var r = TacticFit.Rate(a, t); Check(r.Score > 99 && r.Measured == 2 && r.Why.Replace('\u00A0', ' ').Contains("lange Pässe 5 %") && r.Why.Replace('\u00A0', ' ').Contains("24,0 je 90"), "beides voll umgesetzt: " + r.Score + " " + r.Why);
            a[PlayerStat.LongPasses] = 10; a[PlayerStat.Pressures] = 4; r = TacticFit.Rate(a, t); Check(r.Score < 1, "beides nicht umgesetzt: " + r.Score); a[PlayerStat.Pressures] = null; a[PlayerStat.LongPasses] = null; r = TacticFit.Rate(a, t); Check(r.Score == null && r.Why == "Zahlen dazu nicht lesbar", "ohne Zahlen keine Note");
            Check(TacticFit.Rate(P("MC", 10, "Dribble More"), t).Score == null, "unter 15 Minuten keine Note"); Check(TacticFit.Rate(P("GK", 60), t).Score == null, "Torwart: Mannschafts-Anweisungen zählen nicht");
            var b = P("DR", 90, "Weiter aufrücken", "Öfter flanken"); b[PlayerStat.AverageX] = 43; b[PlayerStat.Crosses] = 1; r = TacticFit.Rate(b, new TeamSnapshot { Instructions = new string[0] }); Check(Math.Abs(r.Score.Value - 50) < 1 && r.Why.Replace('\u00A0', ' ').Contains("höher als üblich (+10)"), "deutsche Namen: " + r.Score + " " + r.Why);
            var d = P("MC", 90, "Pass It Longer"); d[PlayerStat.PassesTried] = 50; d[PlayerStat.LongPasses] = 12; Check(TacticFit.Rate(d, new TeamSnapshot { Instructions = new[] { "Shorter Passing" } }).Score > 99, "eigene Anweisung schlägt die der Mannschaft");
            Check("GK,TW".Split(',').All(x => TacticFit.Zone(new PlayerSnapshot { Position = x }) == 'K') && "D (C),DL,DR,IV,LV,RV,RB".Split(',').All(x => TacticFit.Zone(new PlayerSnapshot { Position = x }) == 'D') && "AM (L),AMC,RA,LW".Split(',').All(x => TacticFit.Zone(new PlayerSnapshot { Position = x }) == 'A') && "ST (C),STC,MS".Split(',').All(x => TacticFit.Zone(new PlayerSnapshot { Position = x }) == 'S') && "M (C),MC,ZM,LM,MR".Split(',').All(x => TacticFit.Zone(new PlayerSnapshot { Position = x }) == 'M') && "DM,WB (R),DMC".Split(',').All(x => TacticFit.Zone(new PlayerSnapshot { Position = x }) == 'W'), "Positionen");
            var m = new TeamSnapshot(); var o = new TeamSnapshot(); m[TeamStat.Possession] = 61; var rows = BuildUp.Compare(m, o); Check(rows[0].Opponent == 39 && rows[1].Mine == null, "Ballbesitz ergänzt, Rest bleibt leer"); Check(BuildUp.Sentences(m, o).Count == 0, "ohne Zahlen kein Satz");
        }

        private static MatchSnapshot Snap(float min, int a, int b, float? xa = null, float? xb = null, bool home = true) { var s = new MatchSnapshot { Minute = min, Started = true, MyTeamIsHome = home }; s.Mine[TeamStat.Goals] = a; s.Opponent[TeamStat.Goals] = b; s.Mine[TeamStat.Xg] = xa; s.Opponent[TeamStat.Xg] = xb; return s; }
        private static readonly (GameEventKind, string)[] None = new (GameEventKind, string)[0];
        private static ForecastResult Calc(params MatchSnapshot[] l) { var f = new ScoreForecast(); foreach (var s in l) f.Update(s, None); return f.Result; }

        private static void Forecast()
        {
            var f = new ScoreForecast(); var w = Snap(0, 0, 0); w.Started = false; f.Update(w, None); Check(f.Result == null && f.Missing.Contains("Anpfiff"), "vor dem Anpfiff nichts"); f.Update(new MatchSnapshot { Started = true }, None); Check(f.Result == null && f.Missing.Contains("Spielstand"), "ohne Spielstand nichts");
            /* Gegenprobe: Würfeln mit denselben Raten */
            var r = Calc(Snap(0, 0, 0)); var rnd = new Random(7); double lh = 1.5 * 94 / 90, la = 1.2 * 94 / 90; int win = 0, draw = 0; const int n = 300000; int Roll(double l) { double p = Math.Exp(-l), s = p, u = rnd.NextDouble(); var k = 0; while (u > s && k < 30) { k++; p *= l / k; s += p; } return k; }
            for (var i = 0; i < n; i++) { int a = Roll(lh), b = Roll(la); if (a > b) win++; else if (a == b) draw++; }
            Check(Math.Abs(r.Win - (double)win / n) < 0.004 && Math.Abs(r.Draw - (double)draw / n) < 0.004, $"Gegenprobe Würfeln: {r.Win:0.000} zu {(double)win / n:0.000}"); Check(Math.Abs(r.Win + r.Draw + r.Loss - 1) < 1e-4 && r.Top.Count == 3 && r.Top[0].p >= r.Top[1].p, "Summe 1, sortiert");
            var h = Calc(Snap(0, 0, 0, home: false)); Check(Math.Abs(h.Win - r.Loss) < 1e-4, "Heim und Auswärts gespiegelt"); Check(Calc(Snap(93, 1, 0)).Win > 0.95, "Führung in der 93."); Check(Calc(Snap(93, 1, 0)).Top[0] is (1, 0, _), "Endstand 1:0"); Check(Calc(Snap(60, 0, 3)).Loss > 0.9, "0:3 nach 60");
            Check(Calc(Snap(0, 0, 0, 0, 0), Snap(45, 0, 0, 2f, 0.2f)).Win > Calc(Snap(0, 0, 0, 0, 0), Snap(45, 0, 0, 0.2f, 2f)).Win + 0.15, "Chancen zählen"); var sh = Snap(45, 0, 0); sh.Mine[TeamStat.Shots] = 12; sh.Opponent[TeamStat.Shots] = 2; Check(Calc(sh).Win > Calc(Snap(45, 0, 0)).Win && Calc(sh).Basis.Any(b => b.Contains("geschätzt")), "Schüsse als Ersatz, gekennzeichnet");
            var red = Snap(30, 0, 0); red.Mine[TeamStat.RedCards] = 1; Check(Calc(red).Win < Calc(Snap(30, 0, 0)).Win - 0.1, "Rote Karte"); var att = Snap(30, 0, 0); att.Mine.Mentality = "Very Attacking"; Check(Calc(att).Draw < Calc(Snap(30, 0, 0)).Draw, "offensiv: weniger Remis"); var def = Snap(80, 1, 0); def.Mine.Mentality = "Very Defensive"; Check(Calc(def).Win > Calc(Snap(80, 1, 0)).Win, "Führung verteidigen");
            /* Nach neuer Taktik zählt das Alte weniger */
            f = new ScoreForecast(); f.Update(Snap(0, 0, 0, 0, 0), None); f.Update(Snap(45, 0, 0, 2.5f, 0f), None); var x = f.Result.Win; f.Update(Snap(45, 0, 0, 2.5f, 0f), new[] { (GameEventKind.Tactics, "Test") }); Check(f.Result.Win < x && f.Steps.Count == 1 && f.Steps[0].Before == x, "alte Chancen zählen nach neuer Taktik weniger");
            Check(Calc(Snap(115, 1, 1)).Draw > 0.5, "Verlängerung"); Check(!float.IsNaN(Calc(Snap(130, 0, 0)).Win), "sehr lange Nachspielzeit");
        }

        private static void Texts()
        {
            Check(Members.Nice("PlayOutOfDefence") == "Play Out Of Defence" && Members.Nice("PLAY_OUT_OF_DEFENCE") == "Play Out Of Defence" && Members.Nice("Formation_4_4_2") == "4-4-2" && Members.Nice("F4231") == "4-2-3-1", "Namen: " + Members.Nice("PLAY_OUT_OF_DEFENCE")); Check(German.Of("PLAY OUT OF DEFENCE") == "Hinten herausspielen", "Übersetzung");
            Check(OverlayView.Rows("4-2-3-1").Length == 4 && OverlayView.Rows("4-4-2 (Raute)").Length == 3 && OverlayView.Rows("Unbekannt") == null, "Formation zerlegen"); Check(InstructionReader.Read(null, names.InstructionText) == null && InstructionReader.Read("a, b", names.InstructionText).Length == 2, "Anweisungen als Text");
        }

        // ---------------------------------------------------------------- Taste, Maus, Hinweise (mit Unity-Ersatz)

        private static void Steering()
        {
            settings = new PredictorSettings(new ConfigFile()); var ui = new MatchOverlayUI(IntPtr.Zero); var written = 0; Overlay.Start(settings, names, ui, () => written++); warnings.Clear(); MatchEvents.Forget(); while (MatchEvents.TryTake(out _)) { }
            var g = NewGame(); g.HomeTeam.IsUserControlled = true; bool match = false; float sec = 0;
            void Frame(int n = 1) { for (var i = 0; i < n; i++) { UnityEngine.Time.realtimeSinceStartup += 0.02f; sec += 0.02f; if (match) g.Update(); Overlay.Tick(); UnityEngine.GUI.Log.Clear(); if (ui.enabled) Overlay.Draw(); } }
            void Key(bool shift = false) { Input32.Keys.Add(0x77); if (shift) Input32.Keys.Add(0x10); Frame(3); Input32.Keys.Clear(); Frame(2); }
            bool Sees(string t) => UnityEngine.GUI.Log.Any(x => x.text != null && x.text.Contains(t)); void Press(float x, float y) { Input32.X = x; Input32.Y = y; Input32.Keys.Add(1); Frame(2); Input32.Keys.Clear(); Frame(2); }
            (float x, float y) Where(string t) { var r = UnityEngine.GUI.Log.First(x => x.text == t).rect; return (r.x + r.width / 2, r.y + r.height / 2); } void Hit(string t) { var (x, y) = Where(t); Press(x, y); }

            Frame(60); Check(!ui.enabled, "zu Beginn aus"); Key(); Check(ui.enabled && Sees("Gerade läuft kein Spiel") && !Sees("Gegner"), "F8 ohne Spiel: nur ein Hinweis"); Frame(300); Check(!ui.enabled, "Hinweis geht weg");
            Key(true); Check(Sees("Optionen") && Sees("Beispielspiel ansehen"), "Umschalt+F8 öffnet auch ohne Spiel"); Hit("Beispielspiel ansehen"); Frame(120); Check(Sees("BEISPIEL") && Sees("Muster SV"), "Beispiel startet per Klick"); Hit("Optionen"); Check(Sees("Beenden"), "Optionen"); Hit("Beenden"); Frame(60); Check(Sees("Gerade läuft kein Spiel"), "Beispiel beendet"); Key(); Check(!ui.enabled, "F8 schließt");
            match = true; Frame(100); Check(!ui.enabled, "Spiel beginnt: Overlay bleibt zu, bis du es öffnest"); Key(); Check(Sees("Heimelf") && Sees("30. Minute"), "F8 öffnet im Spiel"); Key(true); Check(Sees("Ballbesitz"), "Umschalt+F8: nächste Seite"); Key(); Check(!ui.enabled, "zu");
            new TacticsManager().ApplyTactics(g.AwayTeam, new Tactics { Formation = Formation.Formation_3_4_3, Mentality = Mentality.Attacking }); Frame(60); Check(ui.enabled && Sees("Gegner, 30. Minute:") && Sees("Formation: 4-4-2 → 3-4-3"), "Hinweis bei geschlossenem Overlay"); Check(UnityEngine.GUI.Log.Count < 8, "nur der Hinweis"); Frame(500); Check(!ui.enabled, "Hinweis endet nach sieben Sekunden");
            settings.NotifyChanges.Value = false; g.AwayTeam.Tactics.Mentality = Mentality.Defensive; Frame(200); Check(!ui.enabled, "Hinweise abgeschaltet");
            /* Fremdes Fenster vorne: Taste zählt nicht */
            Input32.Focus = false; Key(); Check(!ui.enabled, "anderes Fenster vorne: F8 tut nichts"); Input32.Focus = true; Key(); Check(ui.enabled, "wieder auf");
            /* Ziehen */
            var a = Where("Heimelf"); Input32.X = a.x; Input32.Y = a.y; Input32.Keys.Add(1); Frame(2); var saves = 0; settings.Changed += () => saves++; for (var i = 0; i < 20; i++) { Input32.X -= 20; Input32.Y += 5; Frame(); } var b = Where("Heimelf"); Check(Math.Abs(b.x - a.x + 400) < 2 && Math.Abs(b.y - a.y - 100) < 2, "Overlay folgt der Maus: " + (b.x - a.x) + "/" + (b.y - a.y)); Check(saves == 0, "beim Ziehen wird nicht gespeichert"); Input32.Keys.Clear(); Frame(2); Check(saves == 2 && Math.Abs(Where("Heimelf").x - b.x) < 2, "danach einmal je Wert: " + saves);
            Press(5, 1000); Check(ui.enabled, "Klick daneben tut nichts"); Input32.X = -5000; Input32.Keys.Add(1); Frame(3); Input32.Keys.Clear(); Frame();
            var made = UnityEngine.GUIStyle.Made; Frame(50); var alloc = GC.GetAllocatedBytesForCurrentThread(); UnityEngine.GUI.Record = false; for (var i = 0; i < 1000; i++) Overlay.Draw(); Check(GC.GetAllocatedBytesForCurrentThread() - alloc < 20000, "Zeichnen ohne Müll: " + (GC.GetAllocatedBytesForCurrentThread() - alloc)); UnityEngine.GUI.Record = true; Check(UnityEngine.GUIStyle.Made == made, "Stile werden wiederverwendet");
            UnityEngine.GUI.NoRound = true; Frame(3); Check(ui.enabled && Sees("Heimelf"), "ohne runde Ecken geht es auch");
            g.OnFullTime(); Frame(100); Check(!ui.enabled, "Abpfiff schließt das Overlay"); match = false; Frame(10); g = NewGame(); match = true; Frame(100); Key(); Check(Sees("Heimelf"), "nächstes Spiel");
            UnityEngine.GUI.Broken = true; Frame(5); Check(!ui.enabled && warnings.Count(w => w.Contains("IMGUI")) == 1, "IMGUI fehlt: eine Meldung, dann Ruhe"); Frame(100); Check(!ui.enabled, "bleibt aus");
        }

        // ---------------------------------------------------------------- Beispielspiel und Bildaufbau

        private static void Demo(string pictures)
        {
            now = 5000; settings = new PredictorSettings(new ConfigFile()); var m = new MatchMonitor(settings, new GameSource(names, settings), () => now); var v = new OverlayView(m, settings, names, Schrift.Breite, () => now); var out1 = new Dictionary<string, object>();
            void Look(string what, bool save = false)
            {
                v.Build(); Check(v.Height > 100 && v.Height <= 760, what + ": Höhe " + v.Height); foreach (var i in v.Items) { Check(i.X >= 0 && i.X + i.W <= OverlayView.Width + 0.5f && i.Y >= 0 && i.Y + i.H <= v.Height + 0.5f && i.W >= 0, what + ": ragt hinaus: " + (i.Text ?? "Fläche") + " " + i.X + "+" + i.W); if (i.Text != null) Check(Schrift.Breite(i.Text, i.Size, i.Bold) <= i.W + 1.5f, what + ": Text zu breit: " + i.Text + " " + Schrift.Breite(i.Text, i.Size, i.Bold) + " > " + i.W); }
                var t = v.Items.Where(i => i.Text != null).ToList(); for (var a = 0; a < t.Count; a++) for (var b = a + 1; b < t.Count; b++) { var (ax, aw) = Span(t[a]); var (bx, bw) = Span(t[b]); var ho = Math.Min(ax + aw, bx + bw) - Math.Max(ax, bx); var ve = Math.Min(t[a].Y + t[a].H, t[b].Y + t[b].H) - Math.Max(t[a].Y, t[b].Y); Check(ho < 1 || ve < 4, what + ": überlappen: " + t[a].Text + " / " + t[b].Text); }
                foreach (var h in v.Hits) Check(h.H >= 24 && h.W >= 30, what + ": Knopf zu klein");
                if (save) out1[what] = new { h = v.Height, i = v.Items.Select(i => new { x = i.X, y = i.Y, w = i.W, h = i.H, c = i.Color.ToString("X8"), t = i.Text, s = i.Size, b = i.Bold, a = i.Align, r = i.Radius }).ToList() };
            }
            (float, float) Span(DrawItem i) { var w = Schrift.Breite(i.Text, i.Size, i.Bold); return (i.Align == 0 ? i.X : i.Align == 1 ? i.X + (i.W - w) / 2 : i.X + i.W - w, w); }
            void Click(string text) { var i = v.Items.First(x => x.Text == text); var h = v.Hits.First(x => i.X + i.W / 2 >= x.X && i.X + i.W / 2 < x.X + x.W && i.Y + i.H / 2 >= x.Y && i.Y + i.H / 2 < x.Y + x.H); h.Click(); }
            foreach (Page p in Enum.GetValues(typeof(Page))) { v.Go(p); Look("ohne Spiel " + p, p == Page.Links); }
            m.Use(new DemoMatch(() => now)); void Until(float minute) { while (m.Current == null || m.Current.Minute < minute) { for (var k = 0; k < 4; k++) { m.Step(); now += 0.016f; } now += 1; if (m.Current?.Minute >= minute - 0.6f) now += 0.2f; } }
            v.Go(Page.Opponent); v.Build(); Until(1); Look("Beginn"); Until(21.5f); Look("Gegner", true); Check(m.Changes.Count >= 5 && m.News.Count >= 5, "Beispiel zeigt Umstellung: " + m.Changes.Count); Check(v.Items.Any(i => i.Text == "NEU"), "Hervorhebung"); Check(v.Items.Any(i => i.Text != null && i.Text.Contains("BEISPIEL")), "als Beispiel gekennzeichnet");
            Click("Einzelne Spieler"); Look("Gegner einzeln", true); Click("Änderungen (" + m.Changes.Count(c => !c.Mine) + ")"); Look("Änderungen", true);
            v.Go(Page.Forecast); Look("Prognose aus", true); Check(m.Forecast.Result == null, "Beispiel: Prognose aus"); settings.Changed += m.SettingsChanged; Click("Einschalten"); Check(settings.ScoreForecast.Value, "Knopf schaltet ein"); Until(63); Look("Prognose", true); Check(m.Forecast.Steps.Any(s => s.Reason == "Mentalität: Positiv → Offensiv"), "eigene Umstellung in der Prognose: " + string.Join("/", m.Forecast.Steps.Select(s => s.Reason)));
            v.Go(Page.Opponent); v.Build(); Until(66); Look("nach 45 s"); Check(!v.Items.Any(i => i.Text == "NEU"), "Hervorhebung endet"); v.Go(Page.BuildUp); Look("Aufbau", true); v.Go(Page.Players); Look("Spieler", true); var seen = v.Items.Count(i => i.Text != null); if (v.Items.Any(i => i.Text == "Weiter")) { Click("Weiter"); Look("Spieler Seite 2"); } Click("Gegner"); Look("Tab"); v.Go(Page.Players); v.Build();
            v.Go(Page.Options); Look("Optionen", true); Click("+"); Check(Math.Abs(settings.Scale.Value - 1.1f) < 0.001, "größer"); Click("Automatisch"); Check(settings.MyTeam.Value == MyTeamChoice.Heim, "Mannschaft umschalten"); Click("Ergebnisprognose"); Check(!settings.ScoreForecast.Value && m.Forecast.Result == null, "Schalter aus");
            Until(94); for (var i = 0; i < 6; i++) { v.NextPage(); Look("Ende " + v.Page); }
            /* Sehr lange Namen */
            m.Current.Mine.Name = "Sehr Langer Vereinsname von 1899 Musterstadt-Süd"; m.Current.Opponent.Name = "WWWWWWWWWWWWWWWWWWWWWWWW"; m.Current.Opponent.Mentality = "Eine außergewöhnlich lange Mentalität ohne Ende"; foreach (var p in m.Current.Opponent.Players) { p.Name = "Maximilian-Alexander von und zu Hohenmusterhausen"; p.Role = "Zurückgezogener Spielmacher"; p.Instructions = new[] { "Eins mit langem Text", "Zwei mit langem Text", "Drei mit langem Text", "Vier mit langem Text" }; } m.Current.Opponent.Instructions = Enumerable.Range(1, 18).Select(i => "Anweisung Nummer " + i + " mit Text").ToArray();
            foreach (Page p in Enum.GetValues(typeof(Page))) { v.Go(p); Look("lang " + p); } v.Go(Page.Opponent); v.Build(); Click("Einzelne Spieler"); Look("lang einzeln"); Check(v.Items.Any(i => i.Text == "Weiter"), "lange Liste hat Seiten"); Click("Weiter"); Look("lang einzeln 2"); Check(v.Items.Any(i => i.Text != null && i.Text.StartsWith("Seite 2 von")), "blättern");
            for (var i = 0; i < 50; i++) v.Build(); var w = Stopwatch.StartNew(); for (var i = 0; i < 200; i++) v.Build(); Console.WriteLine($"Bildaufbau: {w.Elapsed.TotalMilliseconds / 200:0.00} ms");
            if (pictures != null) File.WriteAllText(pictures, JsonSerializer.Serialize(out1));
        }
    }
}
