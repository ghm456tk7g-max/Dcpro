using System;
using System.Collections.Generic;
using System.Linq;

namespace MatchPredictor
{
    internal enum ChangeKind { Tactics, Substitution }

    internal sealed class TacticChange
    {
        public int Minute; public bool Mine; public ChangeKind Kind; public string Key = "", Text = ""; public float SeenAt;
        /// <summary>Wichtig genug für einen Hinweis: Formation, Mentalität, Team-Anweisungen, Wechsel</summary>
        public bool Major;
    }

    /// <summary>
    /// Vergleicht eine Mannschaft mit dem letzten Stand. Eine Änderung zählt erst, wenn zwei Messungen hintereinander dasselbe sagen.
    /// So meldet das Plugin nichts, während das Spiel gerade umbaut.
    /// </summary>
    internal sealed class ChangeTracker
    {
        private readonly bool mine;
        private Dictionary<string, string> accepted, previous;
        public ChangeTracker(bool mine) { this.mine = mine; }
        public void Reset() { accepted = previous = null; }

        public List<TacticChange> Update(TeamSnapshot t, int minute, float now)
        {
            var found = new List<TacticChange>(); var facts = Facts(t);
            if (accepted == null) { if (facts.Count > 0) { accepted = facts; previous = new Dictionary<string, string>(facts); } return found; }
            void Add(string key, string text, bool major, ChangeKind kind = ChangeKind.Tactics) => found.Add(new TacticChange { Minute = minute, Mine = mine, Key = key, Text = text, Major = major, Kind = kind, SeenAt = now });

            var formation = false;
            foreach (var f in facts)
            {
                if (!previous.TryGetValue(f.Key, out var p) || p != f.Value) continue;
                if (!accepted.TryGetValue(f.Key, out var old)) { accepted[f.Key] = f.Value; continue; }
                if (old == f.Value) continue;
                accepted[f.Key] = f.Value;
                var part = f.Key.Split('\t');
                switch (part[0])
                {
                    case "Formation": formation = true; Add(f.Key, "Formation: " + old + " → " + f.Value, true); break;
                    case "Mentalität": Add(f.Key, "Mentalität: " + German.Of(old) + " → " + German.Of(f.Value), true); break;
                    case "Team": Lists(old, f.Value, "", f.Key, true); break;
                    case "Spieler": Lists(old, f.Value, part[2] + ": ", f.Key, false); break;
                    case "Rolle": Add(f.Key, part[2] + ": " + German.Of(old) + " → " + German.Of(f.Value), false); break;
                    case "Elf":
                        var before = old.Split('\n'); var after = f.Value.Split('\n'); var o = before.Except(after).ToList(); var i = after.Except(before).ToList();
                        for (var k = 0; k < Math.Max(o.Count, i.Count); k++) Add(f.Key, k < o.Count && k < i.Count ? "Wechsel: " + NameOf(i[k]) + " für " + NameOf(o[k]) : k < i.Count ? "Neu auf dem Platz: " + NameOf(i[k]) : "Nicht mehr auf dem Platz: " + NameOf(o[k]), true, ChangeKind.Substitution);
                        break;
                }
            }
            /* Bei neuer Formation ändern sich viele Positionen auf einmal. Die Formation sagt schon alles. */
            if (formation) found.RemoveAll(c => c.Key.StartsWith("Rolle\t", StringComparison.Ordinal));
            previous = facts;
            return found.OrderByDescending(c => c.Major).ToList();

            void Lists(string a, string b, string who, string key, bool major)
            {
                string[] x = Split(a), y = Split(b);
                foreach (var n in y.Except(x)) Add(key, who + "+ " + German.Of(n), major);
                foreach (var n in x.Except(y)) Add(key, who + "– " + German.Of(n), major);
            }
        }

        private static string[] Split(string s) => s.Split(new[] { '\n' }, StringSplitOptions.RemoveEmptyEntries);
        private static string NameOf(string key) => key.Substring(key.IndexOf('|') + 1);

        /* Was nicht lesbar ist, fehlt hier. Dadurch wird aus einem Lesefehler nie eine „Änderung“. */
        private static Dictionary<string, string> Facts(TeamSnapshot t)
        {
            var d = new Dictionary<string, string>();
            if (t.Formation != "") d["Formation"] = t.Formation;
            if (t.Mentality != "") d["Mentalität"] = t.Mentality;
            if (t.Instructions != null) d["Team"] = string.Join("\n", t.Instructions.OrderBy(x => x, StringComparer.Ordinal));
            var on = t.Players.Where(p => p.OnPitch).ToList();
            if (on.Count >= 7 && on.Count <= 11) d["Elf"] = string.Join("\n", on.Select(p => p.Key).OrderBy(x => x, StringComparer.Ordinal));
            foreach (var p in on)
            {
                if (p.Instructions != null) d["Spieler\t" + p.Key + "\t" + p.Name] = string.Join("\n", p.Instructions.OrderBy(x => x, StringComparer.Ordinal));
                var role = (p.Position + " " + p.Role).Trim(); if (role != "") d["Rolle\t" + p.Key + "\t" + p.Name] = role;
            }
            return d;
        }
    }
}
