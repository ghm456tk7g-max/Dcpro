using System;
using System.Collections.Generic;
using System.Linq;

namespace MatchPredictor
{
    internal sealed class FitResult { public PlayerSnapshot Player; public float? Score; public string Why = ""; public int Measured, Total; }

    /// <summary>
    /// Wie gut setzt ein Spieler um, was er tun soll? Jede Anweisung, die sich messen lässt, bekommt 0 bis 100 Punkte.
    /// Beispiel: „Kürzere Pässe“ wird am Anteil langer Pässe gemessen. Die eigenen Anweisungen des Spielers zählen doppelt, die der Mannschaft einfach.
    /// Die Richtwerte (0 Punkte … 100 Punkte) sind Annahmen dieses Plugins, keine Werte aus FM27. Du kannst sie unten ändern.
    /// </summary>
    internal static class TacticFit
    {
        public const float MinMinutes = 15;

        private enum Topic { None, PassShort, PassLong, PressMore, PressLess, CrossMore, CrossLess, DribbleMore, DribbleLess, ShootMore, ShootLess, Forward, Hold, RiskMore, RiskLess, PlayOut }

        public static List<FitResult> Rate(TeamSnapshot t) => t.Players.Where(p => p.OnPitch).Select(p => Rate(p, t)).ToList();

        public static FitResult Rate(PlayerSnapshot p, TeamSnapshot t)
        {
            var r = new FitResult { Player = p };
            if (p.Instructions == null && t.Instructions == null) { r.Why = "Anweisungen nicht lesbar"; return r; }
            if (!(p[PlayerStat.Minutes] is float min)) { r.Why = "Spielminuten nicht lesbar"; return r; }
            if (min < MinMinutes) { r.Why = "erst ab " + (int)MinMinutes + " Minuten auf dem Platz"; return r; }

            /* Eigene Anweisung schlägt die der Mannschaft zum selben Thema */
            var jobs = new Dictionary<int, (Topic topic, int weight)>();
            foreach (var i in p.Instructions ?? Array.Empty<string>()) { r.Total++; var k = TopicOf(i); if (k != Topic.None) jobs[Group(k)] = (k, 2); }
            if (!IsKeeper(p)) foreach (var i in t.Instructions ?? Array.Empty<string>()) { var k = TopicOf(i); if (k == Topic.None || !ForTeam(k, p)) continue; r.Total++; if (!jobs.ContainsKey(Group(k))) jobs[Group(k)] = (k, 1); }

            float sum = 0, weights = 0; var why = new List<string>();
            foreach (var (topic, weight) in jobs.Values) if (Measure(topic, p) is (float score, string text)) { sum += weight * score; weights += weight; why.Add(text); r.Measured++; }
            if (weights == 0) { r.Why = jobs.Count > 0 ? "Zahlen dazu nicht lesbar" : "keine messbare Anweisung"; return r; }
            r.Score = sum / weights; r.Why = string.Join(" · ", why.Select(w => w.Replace(' ', '\u00A0')));   // feste Leerzeichen: Umbruch nur zwischen den Werten
            return r;
        }

        /*                                                                         0 Punkte  100 Punkte */
        private static (float, string)? Measure(Topic t, PlayerSnapshot p) => t switch
        {
            Topic.PassShort   => Share(p, PlayerStat.LongPasses, PlayerStat.PassesTried, 0.25f, 0.05f, "lange Pässe"),
            Topic.PassLong    => Share(p, PlayerStat.LongPasses, PlayerStat.PassesTried, 0.05f, 0.22f, "lange Pässe"),
            Topic.PlayOut     => Share(p, PlayerStat.LongPasses, PlayerStat.PassesTried, 0.35f, 0.08f, "lange Pässe"),
            Topic.RiskLess    => Share(p, PlayerStat.PassesDone, PlayerStat.PassesTried, 0.70f, 0.92f, "Passquote"),
            Topic.RiskMore    => Per90(p, PlayerStat.ProgressivePasses, 2, 8, "Pässe nach vorn"),
            Topic.PressMore   => Per90(p, PlayerStat.Pressures, 8, 24, "Pressing"),
            Topic.PressLess   => Per90(p, PlayerStat.Pressures, 24, 8, "Pressing"),
            Topic.CrossMore   => Per90(p, PlayerStat.Crosses, 1, 6, "Flanken"),
            Topic.CrossLess   => Per90(p, PlayerStat.Crosses, 4, 0, "Flanken"),
            Topic.DribbleMore => Per90(p, PlayerStat.Dribbles, 0.5f, 4, "Dribblings"),
            Topic.DribbleLess => Per90(p, PlayerStat.Dribbles, 3, 0, "Dribblings"),
            Topic.ShootMore   => Per90(p, PlayerStat.Shots, 0.5f, 4, "Schüsse"),
            Topic.ShootLess   => Per90(p, PlayerStat.Shots, 3, 0.5f, "Schüsse"),
            Topic.Forward     => Line(p) is float l && p[PlayerStat.AverageX] is float x ? (Points(x - l, -5, 10), "steht " + Meters(x - l)) : ((float, string)?)null,
            Topic.Hold        => Line(p) is float l && p[PlayerStat.AverageX] is float x ? (Points(Math.Abs(x - l), 15, 3), "steht " + Meters(x - l)) : ((float, string)?)null,
            _ => null
        };

        /// <summary>Übliche Höhe der Position auf dem Platz, 0 = eigenes Tor, 100 = Tor des Gegners (Annahme)</summary>
        private static float? Line(PlayerSnapshot p) => Zone(p) switch { 'D' => 33, 'W' => 40, 'M' => 50, 'A' => 60, 'S' => 67, _ => (float?)null };

        private static (float, string)? Share(PlayerSnapshot p, PlayerStat part, PlayerStat whole, float zero, float full, string name)
            => p[part] is float a && p[whole] is float b && b >= 8 ? (Points(a / b, zero, full), name + " " + Math.Round(100 * a / b) + " %") : ((float, string)?)null;
        private static (float, string)? Per90(PlayerSnapshot p, PlayerStat s, float zero, float full, string name)
            => p.Per90(s) is float v ? (Points(v, zero, full), name + " " + v.ToString("0.0").Replace('.', ',') + " je 90 min") : ((float, string)?)null;
        private static float Points(float v, float zero, float full) => Math.Max(0, Math.Min(100, 100 * (v - zero) / (full - zero)));
        private static string Meters(float d) => Math.Abs(d) < 1.5f ? "wie für die Position üblich" : (d > 0 ? "höher" : "tiefer") + " als üblich (" + (d > 0 ? "+" : "–") + Math.Round(Math.Abs(d)) + ")";

        private static bool IsKeeper(PlayerSnapshot p) => Zone(p) == 'K';

        /// <summary>K = Tor, D = Abwehr, W = Flügelverteidiger und Sechser, M = Mittelfeld, A = offensives Mittelfeld, S = Sturm</summary>
        public static char Zone(PlayerSnapshot p)
        {
            var s = p.Position.ToUpperInvariant().Replace("(", " ").Replace(")", " ").Replace("/", " ").Trim(); var w = s.Split(' ')[0];
            if (w == "") return '?';
            if (w == "GK" || w == "TW" || w.StartsWith("GOAL") || w.StartsWith("TOR")) return 'K';
            if (w == "ST" || w == "STC" || w == "MS" || w == "CF" || w.StartsWith("STRIKER") || w.StartsWith("STÜRM")) return 'S';
            if (w.StartsWith("AM") || w == "OM" || w == "RA" || w == "LA" || w == "RW" || w == "LW" || w == "RF" || w == "LF") return 'A';
            if (w == "DM" || w == "DMC" || w.StartsWith("WB") || w == "FV" || w.StartsWith("DEFENSIVEMID")) return 'W';
            if (w == "ZM" || w == "CM" || w == "MC" || w == "RM" || w == "LM" || w == "MR" || w == "ML" || w.StartsWith("MID") || w == "M") return 'M';
            if (w[0] == 'D' || w == "IV" || w == "CB" || w == "RV" || w == "LV" || w == "RB" || w == "LB" || w == "CD" || w == "V") return 'D';
            return '?';
        }

        /* Mannschafts-Anweisungen gelten nicht für alle: Hinten herausspielen betrifft die Abwehr */
        private static bool ForTeam(Topic t, PlayerSnapshot p) => t != Topic.PlayOut || Zone(p) == 'D' || Zone(p) == 'W';
        private static int Group(Topic t) => t switch { Topic.PassShort or Topic.PassLong or Topic.PlayOut => 1, Topic.PressMore or Topic.PressLess => 2, Topic.CrossMore or Topic.CrossLess => 3, Topic.DribbleMore or Topic.DribbleLess => 4, Topic.ShootMore or Topic.ShootLess => 5, Topic.Forward or Topic.Hold => 6, _ => 7 };

        private static readonly Dictionary<string, Topic> Known = new Dictionary<string, Topic>();
        private static Topic TopicOf(string s) => Known.TryGetValue(s, out var t) ? t : Known[s] = Guess(s.ToLowerInvariant());

        /* Erkennt englische und deutsche Namen an Wortteilen */
        private static Topic Guess(string s)
        {
            bool Has(params string[] l) => l.Any(w => s.Contains(w));
            bool less = Has("less", "fewer", "never", "weniger", "selten", "nicht "), more = Has("more", "often", "much", "higher", "always", "mehr", "öfter", "oft ", "höher", "viel");
            if (Has("out of defence", "out of defense", "herausspiel")) return Topic.PlayOut;
            if (Has("trap", "falle")) return Topic.None;
            if (Has("press", "close down", "closing down")) return less ? Topic.PressLess : Topic.PressMore;
            if (Has("work ball into box")) return Topic.ShootLess;
            if (Has("shoot", "schieß", "schuss")) return less ? Topic.ShootLess : more || Has("sight") ? Topic.ShootMore : Topic.None;
            if (Has("cross", "flank")) return less ? Topic.CrossLess : more ? Topic.CrossMore : Topic.None;
            if (Has("dribbl", "run at defence", "run at defense")) return less ? Topic.DribbleLess : Topic.DribbleMore;
            if (Has("risk", "riskier")) return less ? Topic.RiskLess : Topic.RiskMore;
            if (Has("pass", "päss")) return Has("short", "kürzer", "kurz") ? Topic.PassShort : Has("direct", "long", "direkt", "läng", "lang") ? Topic.PassLong : Topic.None;
            if (Has("further forward", "get forward", "aufrücken", "bomb forward")) return Topic.Forward;
            if (Has("hold position", "stay back", "position halten", "hinten bleiben")) return Topic.Hold;
            return Topic.None;
        }
    }

    /// <summary>Vergleich des Aufbauspiels beider Mannschaften</summary>
    internal static class BuildUp
    {
        internal sealed class Row { public string Name = ""; public float? Mine, Opponent; public string Format = "0"; public string Unit = ""; }

        public static List<Row> Compare(TeamSnapshot a, TeamSnapshot b)
        {
            var (pa, pb) = Possession(a, b);
            return new List<Row>
            {
                new Row { Name = "Ballbesitz", Mine = pa, Opponent = pb, Unit = " %" },
                new Row { Name = "Passquote", Mine = 100 * a.Share(TeamStat.PassesDone, TeamStat.PassesTried), Opponent = 100 * b.Share(TeamStat.PassesDone, TeamStat.PassesTried), Unit = " %" },
                new Row { Name = "Lange Pässe", Mine = LongShare(a), Opponent = LongShare(b), Unit = " %" },
                new Row { Name = "Pässe nach vorn je 100", Mine = 100 * a.Share(TeamStat.ProgressivePasses, TeamStat.PassesTried), Opponent = 100 * b.Share(TeamStat.ProgressivePasses, TeamStat.PassesTried) },
                new Row { Name = "Ins letzte Drittel", Mine = a[TeamStat.FinalThirdEntries], Opponent = b[TeamStat.FinalThirdEntries] },
                new Row { Name = "Schüsse", Mine = a[TeamStat.Shots], Opponent = b[TeamStat.Shots] },
                new Row { Name = "Erwartete Tore (xG)", Mine = a[TeamStat.Xg], Opponent = b[TeamStat.Xg], Format = "0.00" }
            };
        }

        private static float? LongShare(TeamSnapshot t) => 100 * t.Share(TeamStat.LongPasses, TeamStat.PassesTried);

        /* Manche Spiele speichern 0,58, manche 58 */
        private static (float?, float?) Possession(TeamSnapshot a, TeamSnapshot b)
        {
            float? x = a[TeamStat.Possession], y = b[TeamStat.Possession];
            if ((x ?? 0) <= 1 && (y ?? 0) <= 1 && (x ?? 0) + (y ?? 0) > 0) { x *= 100; y *= 100; }
            return (x ?? 100 - y, y ?? 100 - x);
        }

        /// <summary>Ein bis drei einfache Sätze. Leer, wenn die Zahlen dafür fehlen.</summary>
        public static List<string> Sentences(TeamSnapshot a, TeamSnapshot b)
        {
            var l = new List<string>(); if ((a[TeamStat.PassesTried] ?? 0) < 40 || (b[TeamStat.PassesTried] ?? 0) < 40) return l;
            string Style(float s) => s < 11 ? "flach" : s > 20 ? "mit vielen langen Bällen" : "gemischt";
            if (LongShare(a) is float x && LongShare(b) is float y) l.Add("Du baust " + Style(x) + " auf, der Gegner " + Style(y) + ".");
            if (a.Share(TeamStat.FinalThirdEntries, TeamStat.PassesTried) is float ea && b.Share(TeamStat.FinalThirdEntries, TeamStat.PassesTried) is float eb && Math.Abs(ea - eb) > 0.02f) l.Add((ea > eb ? "Du kommst" : "Der Gegner kommt") + " mit weniger Pässen ins letzte Drittel.");
            if (a.Share(TeamStat.Xg, TeamStat.Shots) is float qa && b.Share(TeamStat.Xg, TeamStat.Shots) is float qb && a[TeamStat.Shots] >= 4 && b[TeamStat.Shots] >= 4 && Math.Abs(qa - qb) > 0.03f) l.Add((qa > qb ? "Deine Schüsse sind" : "Die Schüsse des Gegners sind") + " gefährlicher.");
            return l;
        }
    }
}
