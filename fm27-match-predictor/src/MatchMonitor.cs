using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;

namespace MatchPredictor
{
    /// <summary>
    /// Der Takt des Plugins. Step() läuft in jedem Bild, tut aber meist nichts. Ist eine Messung fällig, verteilt sie sich auf vier Bilder:
    /// Spielstand, meine Mannschaft, Gegner, Auswertung. Dauert das Lesen lange, wird der Abstand größer: höchstens ein Hundertstel der Zeit.
    /// </summary>
    internal sealed class MatchMonitor
    {
        private readonly PredictorSettings settings;
        private readonly Func<float> clock;
        private readonly ChangeTracker mine = new ChangeTracker(true), opponent = new ChangeTracker(false);
        private readonly List<(GameEventKind kind, string text)> events = new List<(GameEventKind, string)>();
        private readonly Stopwatch watch = new Stopwatch();
        private MatchSnapshot next; private int phase; private float due, spent; private long matchId; private int hurry, unnamed;

        public IMatchSource Source { get; private set; }
        public bool Active { get; private set; }
        public MatchSnapshot Current { get; private set; }
        public readonly List<TacticChange> Changes = new List<TacticChange>();
        public List<FitResult> MyFit = new List<FitResult>(), OpponentFit = new List<FitResult>();
        public readonly ScoreForecast Forecast = new ScoreForecast();
        /// <summary>Steigt mit jeder neuen Messung. Das Overlay baut sein Bild nur dann neu.</summary>
        public int Version { get; private set; }
        /// <summary>Dauer der letzten Messung in Millisekunden, über alle Bilder zusammen</summary>
        public float Cost { get; private set; }
        /// <summary>Neue Änderungen des Gegners, die noch keinen Hinweis hatten</summary>
        public readonly List<TacticChange> News = new List<TacticChange>();

        public MatchMonitor(PredictorSettings settings, IMatchSource source, Func<float> clock) { this.settings = settings; this.clock = clock; Source = source; }

        public void Use(IMatchSource source) { Source = source; NewMatch(); Active = false; Current = null; phase = 0; due = 0; Version++; }
        public void SettingsChanged() { if (!settings.ScoreForecast.Value) Forecast.Reset(); due = 0; Version++; }

        private void NewMatch() { mine.Reset(); opponent.Reset(); Changes.Clear(); News.Clear(); Forecast.Reset(); events.Clear(); MyFit.Clear(); OpponentFit.Clear(); hurry = unnamed = 0; }

        public void Step()
        {
            while (MatchEvents.TryTake(out var e)) { if (!(Source is GameSource)) continue; events.Add(e); hurry = 3; if (phase == 0) due = 0; }
            var now = clock(); if (phase == 0 && now < due) return;
            watch.Restart();
            switch (phase)
            {
                case 0:
                    next = new MatchSnapshot(); spent = 0;
                    if (!Source.TryReadHeader(next)) { if (Active) { Active = false; Current = null; NewMatch(); Version++; } due = now + 1f; return; }
                    if (Source.MatchId != matchId || Current == null || next.Minute < Current.Minute - 30) { matchId = Source.MatchId; if (Active || Current != null) NewMatch(); }
                    phase = 1; break;
                case 1: Source.ReadTeam(next, true); phase = 2; break;
                case 2: Source.ReadTeam(next, false); phase = 3; break;
                case 3:
                    Analyse(now); phase = 0; Active = true; Version++;
                    Cost = spent + (float)watch.Elapsed.TotalMilliseconds;
                    due = now + (hurry > 0 ? 0.15f : Math.Max(settings.Interval.Value, Cost * 0.1f)); if (hurry > 0) hurry--;
                    return;
            }
            spent += (float)watch.Elapsed.TotalMilliseconds;
        }

        private void Analyse(float now)
        {
            Current = next; var minute = (int)next.Minute;
            var a = mine.Update(next.Mine, minute, now); var b = opponent.Update(next.Opponent, minute, now);
            Changes.InsertRange(0, b.Concat(a)); if (Changes.Count > 80) Changes.RemoveRange(80, Changes.Count - 80);
            News.AddRange(b);
            MyFit = TacticFit.Rate(next.Mine); OpponentFit = TacticFit.Rate(next.Opponent);

            if (!settings.ScoreForecast.Value) { events.Clear(); return; }
            Forecast.Update(next, Triggers(a.Concat(b).ToList()));
        }

        /* Hooks sagen nur, dass etwas war. Was genau, zeigt der Vergleich zwei Messungen später. Zeigt er nichts, zählt der Hook allein. */
        private List<(GameEventKind, string)> Triggers(List<TacticChange> found)
        {
            var l = new List<(GameEventKind, string)>();
            foreach (var g in found.Where(c => c.Kind == ChangeKind.Substitution)) l.Add((GameEventKind.Substitution, (g.Mine ? "" : "Gegner: ") + g.Text));
            foreach (var side in new[] { true, false }) { var t = found.Where(c => c.Kind == ChangeKind.Tactics && c.Mine == side).ToList(); if (t.Count > 0) l.Add((GameEventKind.Tactics, (side ? "" : "Gegner: ") + string.Join(", ", t.Take(2).Select(c => c.Text)) + (t.Count > 2 ? " und " + (t.Count - 2) + " mehr" : ""))); }
            foreach (var e in events.Where(e => e.kind == GameEventKind.KickOff || e.kind == GameEventKind.Shout)) l.Add((e.kind, e.kind == GameEventKind.KickOff ? "Anpfiff" : e.text == "" ? "Zuruf" : "Zuruf: " + German.Of(e.text)));
            events.RemoveAll(e => e.kind == GameEventKind.KickOff || e.kind == GameEventKind.Shout);
            if (events.Count > 0)
            {
                if (events.Any(e => l.Any(x => x.Item1 == e.kind))) { events.Clear(); unnamed = 0; }
                else if (++unnamed >= 3) { foreach (var k in events.Select(e => e.kind).Distinct()) l.Add((k, k == GameEventKind.Tactics ? "Taktik geändert" : "Auswechslung")); events.Clear(); unnamed = 0; }
            }
            return l;
        }
    }
}
