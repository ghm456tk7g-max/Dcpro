using System;

namespace MatchPredictor
{
    /// <summary>
    /// Erfundenes Beispielspiel. Damit siehst du das Overlay, bevor die Klassennamen eingetragen sind.
    /// Es ist überall als BEISPIEL gekennzeichnet und startet nur auf Knopfdruck. Eine Sekunde ist eine halbe Spielminute.
    /// </summary>
    internal sealed class DemoMatch : IMatchSource
    {
        private readonly Func<float> clock;
        private readonly float start;
        public DemoMatch(Func<float> clock) { this.clock = clock; start = clock(); }
        public long MatchId => -1 - (long)(start * 1000);

        private float Minute => Math.Min(94f, (clock() - start) * 0.5f);

        public bool TryReadHeader(MatchSnapshot s) { s.Minute = Minute; s.Started = true; s.MyTeamIsHome = true; s.IsDemo = true; return true; }

        public void ReadTeam(MatchSnapshot s, bool mine) { var m = s.Minute; if (mine) Fill(s.Mine, m, true); else Fill(s.Opponent, m, false); }

        private static readonly string[] MyNames = { "Beispiel Tormann", "Beispiel Rechts", "Beispiel Stopper", "Beispiel Libero", "Beispiel Links", "Beispiel Anker", "Beispiel Achter", "Beispiel Regie", "Beispiel Flügel", "Beispiel Neun", "Beispiel Außen" };
        private static readonly string[] OppNames = { "Muster Keeper", "Muster Verteidiger", "Muster Turm", "Muster Block", "Muster Schiene", "Muster Sechser", "Muster Motor", "Muster Kreativ", "Muster Sprinter", "Muster Knipser", "Muster Joker" };
        private static readonly string[] Pos = { "TW", "RV", "IV", "IV", "LV", "DM", "ZM", "ZM", "RA", "ST", "LA" };
        private static readonly float[] Line = { 9, 44, 30, 31, 45, 42, 53, 55, 66, 72, 65 };

        private static void Fill(TeamSnapshot t, float m, bool mine)
        {
            var late = !mine && m >= 20; var share = m / 90f;
            t.Name = mine ? "Beispiel FC" : "Muster SV";
            t.Formation = mine ? "4-3-3" : late ? "3-4-3" : "4-4-2";
            t.Mentality = mine ? (m >= 55 ? "Attacking" : "Positive") : late ? "Attacking" : "Balanced";
            t.Instructions = mine ? new[] { "Shorter Passing", "Much More Pressing", "Play Out Of Defence" } : late ? new[] { "More Direct Passing", "Higher Defensive Line", "Counter-Press" } : new[] { "More Direct Passing", "Counter" };
            t[TeamStat.Goals] = mine ? (m >= 28 ? 1 : 0) : (m >= 41 ? 1 : 0); t[TeamStat.RedCards] = 0;
            t[TeamStat.Xg] = (mine ? 1.7f : 1.1f) * share; t[TeamStat.Shots] = (float)Math.Floor((mine ? 14 : 10) * share); t[TeamStat.ShotsOnTarget] = (float)Math.Floor((mine ? 6 : 4) * share);
            t[TeamStat.Possession] = mine ? 58 : 42; t[TeamStat.PassesTried] = (float)Math.Floor((mine ? 560 : 380) * share); t[TeamStat.PassesDone] = (float)Math.Floor((mine ? 490 : 290) * share);
            t[TeamStat.LongPasses] = (float)Math.Floor((mine ? 48 : 96) * share); t[TeamStat.ProgressivePasses] = (float)Math.Floor((mine ? 62 : 41) * share); t[TeamStat.FinalThirdEntries] = (float)Math.Floor((mine ? 54 : 47) * share);
            for (var i = 0; i < 11; i++)
            {
                var p = new PlayerSnapshot { Name = (mine ? MyNames : OppNames)[i], Number = i + 1, Position = Pos[i] };
                p.Instructions = (mine, i) switch { (true, 1) => new[] { "Get Further Forward", "Cross More Often" }, (true, 5) => new[] { "Hold Position" }, (true, 8) => new[] { "Dribble More" }, (false, 6) => new[] { "Close Down More" }, (false, 9) => new[] { "Shoot More Often" }, (false, 4) => late ? new[] { "Get Further Forward", "Cross More Often" } : new[] { "Hold Position" }, _ => Array.Empty<string>() };
                var k = 0.7f + 0.06f * ((i * 7 + (mine ? 3 : 0)) % 11);
                p[PlayerStat.Minutes] = m; p[PlayerStat.Rating] = 6.2f + k; p[PlayerStat.PassesTried] = 50 * share * k; p[PlayerStat.PassesDone] = 50 * share * k * (0.72f + 0.02f * (i % 9));
                p[PlayerStat.LongPasses] = 50 * share * k * (mine ? 0.03f + 0.02f * (i % 6) : 0.12f + 0.03f * (i % 5)); p[PlayerStat.ProgressivePasses] = 6 * share * k; p[PlayerStat.Crosses] = Pos[i] is "RV" or "LV" or "RA" or "LA" ? 4 * share * k : 0;
                p[PlayerStat.Dribbles] = 2.4f * share * k; p[PlayerStat.Shots] = Line[i] > 60 ? 2.6f * share * k : 0.4f * share; p[PlayerStat.Pressures] = 17 * share * k; p[PlayerStat.Tackles] = 2.2f * share * k; p[PlayerStat.AverageX] = Line[i] + 9 * (k - 1);
                t.Players.Add(p);
            }
        }
    }
}
