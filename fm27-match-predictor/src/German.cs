using System;
using System.Collections.Generic;

namespace MatchPredictor
{
    /// <summary>Deutsche Wörter für häufige englische Namen aus dem Spiel. Eigene Übersetzung. Unbekanntes bleibt, wie es ist.</summary>
    internal static class German
    {
        private static readonly Dictionary<string, string> Words = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["Very Defensive"] = "Sehr defensiv", ["Defensive"] = "Defensiv", ["Cautious"] = "Vorsichtig", ["Balanced"] = "Ausgewogen", ["Positive"] = "Positiv", ["Attacking"] = "Offensiv", ["Very Attacking"] = "Sehr offensiv",
            ["Shorter Passing"] = "Kürzere Pässe", ["Much Shorter Passing"] = "Viel kürzere Pässe", ["More Direct Passing"] = "Direktere Pässe", ["Much More Direct Passing"] = "Viel direktere Pässe",
            ["Play Out Of Defence"] = "Hinten herausspielen", ["Work Ball Into Box"] = "Ball in den Strafraum spielen", ["Shoot On Sight"] = "Aus jeder Lage schießen", ["Counter"] = "Kontern", ["Counter-Press"] = "Gegenpressing", ["Counter Press"] = "Gegenpressing", ["Regroup"] = "Zurückziehen", ["Hold Shape"] = "Ordnung halten",
            ["More Pressing"] = "Mehr Pressing", ["Much More Pressing"] = "Viel mehr Pressing", ["Less Pressing"] = "Weniger Pressing", ["Higher Defensive Line"] = "Höhere Abwehrlinie", ["Lower Defensive Line"] = "Tiefere Abwehrlinie", ["High Press"] = "Hohes Pressing", ["Mid Block"] = "Mittelfeldblock", ["Low Block"] = "Tiefer Block",
            ["Higher Tempo"] = "Höheres Tempo", ["Lower Tempo"] = "Niedrigeres Tempo", ["Wider"] = "Breiter", ["Narrower"] = "Enger", ["Time Wasting"] = "Zeitspiel", ["Offside Trap"] = "Abseitsfalle",
            ["Get Further Forward"] = "Weiter aufrücken", ["Hold Position"] = "Position halten", ["Stay Back"] = "Hinten bleiben", ["Close Down More"] = "Mehr pressen", ["Close Down Less"] = "Weniger pressen", ["Cross More Often"] = "Öfter flanken", ["Cross Less Often"] = "Seltener flanken",
            ["Dribble More"] = "Mehr dribbeln", ["Dribble Less"] = "Weniger dribbeln", ["Shoot More Often"] = "Öfter schießen", ["Shoot Less Often"] = "Seltener schießen", ["Take More Risks"] = "Mehr riskieren", ["Take Fewer Risks"] = "Weniger riskieren", ["Pass It Shorter"] = "Kürzer passen", ["Pass It Longer"] = "Länger passen",
            ["Mark Tighter"] = "Enger decken", ["Tackle Harder"] = "Härter einsteigen", ["Ease Off Tackles"] = "Zurückhaltend einsteigen", ["Roam From Position"] = "Frei bewegen", ["Stay Wider"] = "Breiter stehen", ["Sit Narrower"] = "Enger stehen", ["Move Into Channels"] = "In die Schnittstellen laufen",
            ["Encourage"] = "Aufmuntern", ["Demand More"] = "Mehr fordern", ["Focus"] = "Konzentrieren", ["Fire Up"] = "Heiß machen", ["Praise"] = "Loben", ["Berate"] = "Zusammenstauchen", ["Show Passion"] = "Leidenschaft zeigen"
        };
        public static string Of(string s) => Words.TryGetValue(s, out var d) ? d : s;
    }
}
