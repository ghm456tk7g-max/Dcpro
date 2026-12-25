using System;
using System.Collections.Generic;
using System.Linq;

namespace MatchPredictor
{
    internal sealed class ForecastResult
    {
        public float Win, Draw, Loss, ExpectedMine, ExpectedOpponent;
        /// <summary>Die drei wahrscheinlichsten Endstände (meine Tore, Tore des Gegners, Wahrscheinlichkeit)</summary>
        public List<(int mine, int opponent, float p)> Top = new List<(int, int, float)>();
        public List<string> Basis = new List<string>();
    }

    internal sealed class ForecastStep { public int Minute; public string Reason = ""; public float Before, After; public (int mine, int opponent) TopBefore, TopAfter; }

    /// <summary>
    /// Ergebnisprognose. Läuft nur, wenn sie eingeschaltet ist.
    ///
    /// So rechnet sie: Aus Vorannahme und bisherigen Chancen entsteht für jede Mannschaft eine Torrate je 90 Minuten.
    /// Mentalität und Rote Karten verändern die Rate. Für die restliche Zeit folgt daraus nach Poisson die Wahrscheinlichkeit jedes Endstands.
    ///
    /// Das ist eine Schätzung und kein Blick in die Zukunft: Der Endstand liegt nicht fertig im Speicher des Spiels.
    /// </summary>
    internal sealed class ScoreForecast
    {
        // ---- Annahmen. Alle hier an einer Stelle, damit du sie prüfen und ändern kannst ----
        private const float StartHome = 1.50f, StartAway = 1.20f;  // Tore je 90 Minuten, bevor etwas passiert ist
        private const float StartCountsAs = 60f;                   // Die Vorannahme zählt so viel wie 60 gespielte Minuten
        private const float XgPerShot = 0.10f;                     // Ersatz, wenn das Spiel kein xG liefert
        private const float KeepAfterTactics = 0.5f;               // Nach einer neuen Taktik zählt das Alte nur noch halb
        private const float KeepAfterSub = 0.8f;
        private const float RedOwnAttack = 0.70f, RedOtherAttack = 1.25f; // je Rote Karte
        private const float LastMinute = 94f, LastMinuteExtra = 122f;
        private const int MaxGoals = 10;

        /* Mentalität: (eigene Tore, Gegentore) im Verhältnis zu „Ausgewogen“ */
        private static readonly (string[] words, float own, float against)[] Mentalities =
        {
            (new[] { "very defensive", "sehr defensiv", "contain" }, 0.75f, 0.82f), (new[] { "very attacking", "sehr offensiv", "overload" }, 1.25f, 1.25f),
            (new[] { "cautious", "counter", "vorsichtig" }, 0.93f, 0.95f), (new[] { "defensive", "defensiv" }, 0.85f, 0.90f),
            (new[] { "positive", "control", "positiv" }, 1.07f, 1.05f), (new[] { "attacking", "offensiv" }, 1.15f, 1.12f)
        };

        private float effMinutes, effMine, effOpp, lastMinute, lastXgMine, lastXgOpp, factorMine = 1, factorOpp = 1;
        private bool hasStart, observed; private int lastKey = int.MinValue;

        public ForecastResult Result { get; private set; }
        public readonly List<ForecastStep> Steps = new List<ForecastStep>();
        /// <summary>Warum gerade keine Prognose da ist</summary>
        public string Missing { get; private set; } = "";

        public void Reset() { effMinutes = effMine = effOpp = lastMinute = lastXgMine = lastXgOpp = 0; factorMine = factorOpp = 1; hasStart = observed = false; lastKey = int.MinValue; Result = null; Steps.Clear(); Missing = ""; }

        /// <summary>
        /// triggers: was seit dem letzten Mal passiert ist (Taktik, Wechsel, Zuruf). Neu gerechnet wird dann sofort, sonst bei Tor, Roter Karte und jeder neuen Minute.
        /// </summary>
        public bool Update(MatchSnapshot s, IReadOnlyList<(GameEventKind kind, string text)> triggers)
        {
            if (!s.Started) { Missing = "Wartet auf den Anpfiff."; Result = null; return false; }
            if (!(s.Mine[TeamStat.Goals] is float gm) || !(s.Opponent[TeamStat.Goals] is float go)) { Missing = "Der Spielstand ist nicht lesbar. Ohne ihn gibt es keine Prognose."; Result = null; return false; }
            Missing = "";
            var key = HashCode.Combine((int)s.Minute, (int)gm, (int)go, s.Mine[TeamStat.RedCards] ?? 0, s.Opponent[TeamStat.RedCards] ?? 0);
            if (key == lastKey && triggers.Count == 0 && Result != null) return false;
            lastKey = key;

            /* 1. Was seit der letzten Rechnung passiert ist, wird noch der alten Taktik zugeordnet */
            var (nowMine, nowOpp) = Factors(s);
            if (!hasStart) { factorMine = nowMine; factorOpp = nowOpp; hasStart = true; }
            float? xm = Chances(s.Mine), xo = Chances(s.Opponent);
            if (xm is float cm && xo is float co)
            {
                effMinutes += Math.Max(0, s.Minute - lastMinute); effMine += Math.Max(0, cm - lastXgMine) / factorMine; effOpp += Math.Max(0, co - lastXgOpp) / factorOpp;
                lastXgMine = cm; lastXgOpp = co; observed = true;
            }
            lastMinute = s.Minute; factorMine = nowMine; factorOpp = nowOpp;

            /* 2. Danach zählt die Vergangenheit weniger. Ein Zuruf ändert nichts an den Zahlen: Seine Wirkung kennt niemand, sie zeigt sich erst in den nächsten Chancen. */
            foreach (var t in triggers) { var keep = t.kind == GameEventKind.Tactics ? KeepAfterTactics : t.kind == GameEventKind.Substitution ? KeepAfterSub : 1f; effMinutes *= keep; effMine *= keep; effOpp *= keep; }

            var before = Result; Result = Calculate(s, (int)gm, (int)go);
            if (before != null && before.Top.Count > 0 && triggers.Count > 0)
            {
                Steps.Insert(0, new ForecastStep { Minute = (int)s.Minute, Reason = string.Join(", ", triggers.Select(t => t.text).Where(t => t != "").Distinct().Take(3)), Before = before.Win, After = Result.Win, TopBefore = (before.Top[0].mine, before.Top[0].opponent), TopAfter = (Result.Top[0].mine, Result.Top[0].opponent) });
                if (Steps.Count > 12) Steps.RemoveAt(12);
            }
            return true;
        }

        private ForecastResult Calculate(MatchSnapshot s, int gm, int go)
        {
            float startMine = s.MyTeamIsHome ? StartHome : StartAway, startOpp = s.MyTeamIsHome ? StartAway : StartHome;
            float baseMine = Rate(startMine, effMine), baseOpp = Rate(startOpp, effOpp);
            var rest = Math.Max(1f, (s.Minute > 105 ? LastMinuteExtra : LastMinute) - s.Minute);
            float lm = baseMine * factorMine * rest / 90f, lo = baseOpp * factorOpp * rest / 90f;

            var r = new ForecastResult { ExpectedMine = gm + lm, ExpectedOpponent = go + lo };
            float[] a = Poisson(lm), b = Poisson(lo); var all = new List<(int, int, float p)>();
            for (var i = 0; i <= MaxGoals; i++) for (var j = 0; j <= MaxGoals; j++)
                {
                    var p = a[i] * b[j]; int m = gm + i, o = go + j;
                    if (m > o) r.Win += p; else if (m == o) r.Draw += p; else r.Loss += p;
                    all.Add((m, o, p));
                }
            r.Top = all.OrderByDescending(x => x.p).Take(3).ToList();
            r.Basis.Add("Restzeit: etwa " + Math.Round(rest) + " Minuten");
            r.Basis.Add("Erwartete Tore bis zum Ende: " + N(lm) + " für dich, " + N(lo) + " für den Gegner");
            r.Basis.Add(!observed ? "Chancen nicht lesbar: Es zählt nur die Vorannahme" : (s.Mine[TeamStat.Xg] == null || s.Opponent[TeamStat.Xg] == null ? "Chancen aus Schüssen geschätzt (kein xG lesbar)" : "Chancen: xG " + N(s.Mine[TeamStat.Xg] ?? 0) + " zu " + N(s.Opponent[TeamStat.Xg] ?? 0)));
            if (Math.Abs(factorMine - 1) > 0.005f || Math.Abs(factorOpp - 1) > 0.005f) r.Basis.Add("Mentalität und Karten: deine Tore " + Percent(factorMine) + ", Gegentore " + Percent(factorOpp));
            return r;
        }

        private float Rate(float start, float seen) => (start * StartCountsAs / 90f + seen) / (StartCountsAs + effMinutes) * 90f;
        private static float? Chances(TeamSnapshot t) => t[TeamStat.Xg] ?? t[TeamStat.Shots] * XgPerShot;

        private static (float mine, float opp) Factors(MatchSnapshot s)
        {
            var (ao, aa) = MentalityOf(s.Mine.Mentality); var (bo, ba) = MentalityOf(s.Opponent.Mentality);
            double rm = Math.Min(4, s.Mine[TeamStat.RedCards] ?? 0), ro = Math.Min(4, s.Opponent[TeamStat.RedCards] ?? 0);
            return ((float)(ao * ba * Math.Pow(RedOwnAttack, rm) * Math.Pow(RedOtherAttack, ro)), (float)(bo * aa * Math.Pow(RedOwnAttack, ro) * Math.Pow(RedOtherAttack, rm)));
        }

        private static (float own, float against) MentalityOf(string m)
        {
            var s = m.ToLowerInvariant(); if (s == "") return (1, 1);
            foreach (var (words, own, against) in Mentalities) if (words.Any(w => s.Contains(w))) return (own, against);
            return (1, 1);
        }

        private static float[] Poisson(float l) { var p = new float[MaxGoals + 1]; p[0] = (float)Math.Exp(-l); for (var i = 1; i <= MaxGoals; i++) p[i] = p[i - 1] * l / i; var rest = 1 - p.Sum(); if (rest > 0) p[MaxGoals] += rest; return p; }
        private static string N(float v) => v.ToString("0.00").Replace('.', ',');
        private static string Percent(float f) => (f >= 1 ? "+" : "–") + Math.Round(Math.Abs(f - 1) * 100) + " %";
    }
}
