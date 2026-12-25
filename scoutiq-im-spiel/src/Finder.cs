using System;
using System.Collections.Generic;

namespace ScoutIQ.ImSpiel
{
    /// <summary>Ein Element der Oberfläche des Spiels. Dahinter steht im Spiel ein VisualElement, in den Tests ein Nachbau.</summary>
    internal interface INode { long Id { get; } string Text { get; } INode Parent { get; } int Count { get; } INode Child(int i); }

    /// <summary>Wen zeigt die Maus? rows[0] ist der wahrscheinlichste, die übrigen heißen genauso.</summary>
    internal sealed class Hit { public string Name; public List<int> Rows = new List<int>(); }

    /// <summary>
    /// Sucht vom Element unter der Maus nach außen, bis genau ein bekannter Name dasteht: erst die Zelle, dann die Zeile, dann der Kasten.
    /// Stehen irgendwo mehrere Namen, ist nicht klar, wer gemeint ist. Dann gibt es lieber keinen Treffer als einen falschen.
    /// </summary>
    internal sealed class Finder
    {
        private const int Levels = 8, Budget = 500;
        private readonly Stand stand; private readonly List<string> parts = new List<string>(), texts = new List<string>(); private readonly List<(string key, bool strong)> keys = new List<(string, bool)>(); private readonly List<int> rows = new List<int>(); private int left;
        private readonly List<(string name, Hit hit)> strong = new List<(string, Hit)>(), weak = new List<(string, Hit)>();
        public Finder(Stand s) { stand = s; }

        public Hit Find(INode start)
        {
            texts.Clear(); strong.Clear(); weak.Clear(); left = Budget; long done = 0; Hit single = null; var at = start;
            for (var level = 0; level < Levels && at != null && left > 0; level++)
            {
                Collect(at, done, 0); if (left <= 0 && level > 0) break;   // zu groß: Das ist schon die ganze Seite, nicht mehr die Zeile
                if (strong.Count > 1) break;
                if (strong.Count == 1 && (strong[0].hit.Rows.Count == 1 || level >= 4)) return Best(strong[0].hit);
                if (strong.Count == 1) single = strong[0].hit; else if (single == null && weak.Count == 1) single = weak[0].hit;
                done = at.Id; at = at.Parent;
            }
            return single == null ? null : Best(single);
        }

        private void Collect(INode n, long skip, int depth)
        {
            if (--left <= 0 || depth > 40) return; Read(n.Text);
            for (int i = 0, c = n.Count; i < c && left > 0; i++) { var k = n.Child(i); if (k != null && k.Id != skip) Collect(k, skip, depth + 1); }
        }

        private void Read(string raw)
        {
            Names.Parts(raw, parts);
            foreach (var t in parts)
            {
                if (texts.Count < 200) texts.Add(t); Names.KeysFor(t, keys); var place = false;
                foreach (var (key, sure) in keys)
                {
                    rows.Clear(); stand.Find(key, rows); if (rows.Count == 0) continue; if (!sure && key[0] != '~' && stand.IsPlace(key)) { place = true; continue; } if (place) continue;
                    var l = sure ? strong : weak; var known = false; foreach (var h in l) if (h.hit.Rows.Contains(rows[0])) known = true;
                    if (!known) { var h = new Hit { Name = t }; h.Rows.AddRange(rows); l.Add((key, h)); } break;
                }
            }
        }

        /* Mehrere Spieler mit demselben Namen: Verein, Land, Position und Alter aus derselben Zeile entscheiden */
        private Hit Best(Hit h)
        {
            if (h.Rows.Count < 2) return h; var here = new HashSet<string>(); foreach (var t in texts) here.Add(Names.Normal(t)); var l = new List<(double points, int row)>();
            foreach (var r in h.Rows)
            {
                var p = stand.Get(r); bool Has(string t) => t != "" && here.Contains(Names.Normal(t));
                l.Add(((Has(p.Club) ? 4 : 0) + (Has(p.LoanFrom) ? 3 : 0) + (Has(p.Nation) ? 2 : 0) + (Has(p.Position) ? 2 : 0) + (p.Age is double a && here.Contains(((int)a).ToString()) ? 2 : 0) + (p.Mine ? 1.5 : 0) + Math.Min(1, (p.Value ?? 0) / 1e9), r));
            }
            l.Sort((a, b) => b.points.CompareTo(a.points)); h.Rows.Clear(); foreach (var x in l) h.Rows.Add(x.row); return h;
        }
    }
}
