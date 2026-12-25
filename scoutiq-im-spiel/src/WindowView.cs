using System;
using System.Collections.Generic;
using System.Linq;
using MatchPredictor;

namespace ScoutIQ.ImSpiel
{
    internal enum Tab { Player, Squad, Buy, Talents, Marked, More }

    /// <summary>Baut den Inhalt des Fensters als Liste von Rechtecken und Texten. Kennt Unity nicht und läuft nur, wenn sich etwas geändert hat.</summary>
    internal sealed class WindowView : Board
    {
        public const float Width = 420, Bar = 44; private const float Pad = 14, Inner = Width - 2 * Pad, MaxBody = 610;
        /* Grautöne passend zum dunklen Skin. Knöpfe und Reiter bekommen die Vereinsfarbe aus ScoutIQ. */
        public const uint Back = 0x15161BF7, Head = 0x0E0F13FF, Card = 0x20222AFF, Line = 0x30333EFF, Ink = 0xF0F1F5FF, Soft = 0xA6A9B6FF, Good = 0x45CB85FF, Warn = 0xF5C044FF, Bad = 0xFF6F6FFF, Dark = 0x101116FF;

        private readonly Bridge bridge; private readonly Settings settings; private readonly List<(float height, Action<float> draw)> blocks = new List<(float, Action<float>)>();
        private int sheet, sheets, group, squad, head; private bool bargains; private Tab from = Tab.Player; private List<int> rows = new List<int>(); private int pick; private string shownDate = "";

        public Tab Tab { get; private set; } = Tab.Player;
        /// <summary>Der gezeigte Spieler. null, solange noch keiner gewählt ist.</summary>
        public Player Current { get; private set; }
        /// <summary>true: Die Maus im Spiel wechselt den Spieler nicht mehr</summary>
        public bool Pinned { get; private set; }
        public string Message = ""; public bool ClicksBlocked;
        public Action Close = () => { }, Launch = () => { }; public Action<string> Wish = _ => { }, Copy = _ => { };

        public WindowView(Bridge bridge, Settings settings, Func<string, int, bool, float> measure) : base(measure) { this.bridge = bridge; this.settings = settings; }

        // ------------------------------------------------------------------ Steuerung

        public void Go(Tab t) { Tab = t; sheet = 0; Message = ""; bridge.Quiet(); if (t != Tab.Player) from = t; else { from = Tab.Player; Pinned = false; } }

        /// <summary>Zeigt den Spieler unter der Maus. true, wenn sich etwas ändert.</summary>
        public bool Point(Hit h)
        {
            if (h == null || Tab != Tab.Player || Pinned || Current != null && h.Rows.Contains(Current.Row)) return false; rows = h.Rows; pick = 0; Pick(); return true;
        }
        private void Pick() { var s = bridge.Stand; Current = s == null || rows.Count == 0 ? null : s.Get(rows[pick]); shownDate = s?.Date; sheet = 0; Message = ""; }
        private void Open(int uid) { var p = bridge.Stand?.ByUid(uid); if (p == null) return; var back = Tab; Tab = Tab.Player; from = back; rows = new List<int> { p.Row }; pick = 0; Pick(); Pinned = true; }

        private Stand last;
        /* Ein neuer Auszug: denselben Spieler darin wiederfinden */
        private void Follow() { var s = bridge.Stand; if (s == last) return; last = s; if (Current == null || s == null) return; var p = s.ByUid(Current.Uid); if (p == null) { Current = null; rows = new List<int>(); Pinned = false; } else { Current = p; rows = new List<int> { p.Row }; pick = 0; shownDate = s.Date; } }

        // ------------------------------------------------------------------ Aufbau

        public void Build()
        {
            Items.Clear(); Hits.Clear(); blocks.Clear(); head = 0; Follow(); var L = bridge.Lists; var S = bridge.Stand; float y = Bar + 8;
            Fill(0, 0, Width, Bar, Head, 10); Text(Pad, 0, 60, Bar, "Scout", 17, Ink, true, 0); Text(Pad + measure("Scout", 17, true), 0, 40, Bar, "IQ", 17, L.Link, true, 0);
            var (say, color) = Status(); var w = measure(say, 12, false); Text(Width - 48 - w, 0, w + 4, Bar, say, 12, Soft, false, 0); Fill(Width - 48 - w - 14, Bar / 2 - 4, 8, 8, color, 4);
            Text(Width - 38, 0, 28, Bar, "×", 20, Soft, false, 1); Hit(Width - 42, 4, 36, Bar - 8, () => Close());

            var tabs = new[] { ("Spieler", 62f), ("Kader", 54f), ("Kaufen", 60f), ("Talente", 62f), ("Merkliste", 72f), ("Mehr", 50f) }; var x = Pad; var gap = (Inner - tabs.Sum(t => t.Item2)) / (tabs.Length - 1);
            for (var i = 0; i < tabs.Length; i++) { var t = (Tab)i; var (name, tw) = tabs[i]; var on = t == Tab; Text(x, y, tw, 24, name, 13, on ? Ink : Soft, on, 1); Fill(x, y + 26, tw, 2, on ? L.Accent : Line, 1); Hit(x, y, tw, 30, () => Go(t)); x += tw + gap; }
            y += 38;

            if (ClicksBlocked) Para("Das Fenster kann in dieser Version keine Klicks abfangen, deshalb sind sie aus. Zeigen auf Spieler geht. In scoutiq.imspiel.cfg kannst du „KlicksImmer“ einschalten, dann landet ein Klick aber auch im Spiel darunter.", Warn);
            if (Message != "") Para(Message, Warn); else if (bridge.Note != "") Para(bridge.Note, Warn);
            if (S == null && Tab != Tab.More) NoData();
            else switch (Tab) { case Tab.Player: if (Current == null) Hint(); else PlayerPage(Current); break; case Tab.Squad: Squad(); break; case Tab.Buy: Buy(); break; case Tab.Talents: Talents(); break; case Tab.Marked: Marked(); break; default: More(); break; }

            var pages = new List<List<(float height, Action<float> draw)>> { new List<(float, Action<float>)>() }; float used = 0;
            for (var i = 0; i < head; i++) { blocks[i].draw(y); y += blocks[i].height; }   // Auswahl über einer Liste steht auf jeder Seite
            foreach (var b in blocks.Skip(head)) { if (used + b.height > MaxBody && used > 0) { pages.Add(new List<(float, Action<float>)>()); used = 0; } pages[pages.Count - 1].Add(b); used += b.height; }
            sheets = pages.Count; sheet = Math.Max(0, Math.Min(sheet, sheets - 1)); foreach (var b in pages[sheet]) { b.draw(y); y += b.height; }
            if (sheets > 1) { if (sheet > 0) Button(Pad, y + 4, 90, 26, "Zurück", false, () => sheet--); Text(Pad, y + 4, Inner, 26, "Seite " + (sheet + 1) + " von " + sheets, 12, Soft, false, 1); if (sheet < sheets - 1) Button(Width - Pad - 90, y + 4, 90, 26, "Weiter", false, () => sheet++); y += 36; }
            Text(Pad, y + 4, Inner, 16, (S == null ? "" : "Stand " + Format.Date(S.Date) + "  ·  ") + settings.Key.Value + " schließt", 11, Soft, false, 1);
            Height = y + 28; Items.Insert(0, new DrawItem { W = Width, H = Height, Color = Back, Radius = 10 });
        }

        private (string, uint) Status()
        {
            var s = bridge.State; if (!s.Running) return ("ScoutIQ ist aus", 0x6B6E7AFF); var p = s.Share > 0 ? " " + (int)(s.Share * 100) + " %" : "";
            switch (s.Mode) { case "laedt": return ("liest das Spiel" + p, Warn); case "rechnet": return ("rechnet" + p, Warn); case "frage": return ("ScoutIQ hat eine Frage", Warn); case "fehler": return ("ScoutIQ meldet etwas", Bad); case "zu": return ("Fenster von ScoutIQ ist zu", Warn); default: return ("ScoutIQ läuft", Good); }
        }

        // ------------------------------------------------------------------ Seite „Spieler“

        private void NoData()
        {
            Para("Noch keine Daten.", Ink, true); if (bridge.Problem != "") Para(bridge.Problem, Bad);
            Para(bridge.State.Running ? "ScoutIQ läuft. Lade dort deinen Spielstand mit „Aus dem Spiel laden“. Danach erscheinen die Spieler hier von selbst." : "Starte ScoutIQ und lade dort einmal deinen Spielstand. Danach erscheinen die Spieler hier von selbst.", Soft);
            if (!bridge.State.Running && bridge.Program != "") Wide("ScoutIQ starten", true, Launch);
        }
        private void Hint()
        {
            Para("Zeig im Spiel auf einen Spielernamen.", Ink, true);
            Para(!settings.Point.Value ? "Das Erkennen unter der Maus ist gerade aus. Du kannst es unter „Mehr“ einschalten." : ReadProblem != "" ? "Das Erkennen klappt gerade nicht: " + ReadProblem + "." : "Bleib mit der Maus kurz darauf stehen, dann siehst du hier seine Bewertung. Das klappt überall, wo ein Name steht: in Listen, im Kader und in Nachrichten.", Soft);
        }
        public string ReadProblem = "";

        private void PlayerPage(Player p)
        {
            var L = bridge.Lists;
            if (from != Tab.Player) Block(32, y => Button(Pad, y, 150, 26, "Zurück zur Liste", false, () => { Tab = from; Pinned = false; sheet = 0; Message = ""; }));
            var sub = Join(p.Age is double a ? (int)a + " Jahre" : "", p.Position, p.Nation); var club = p.Club == "" ? "ohne Verein" : Join(p.Club, p.League); if (p.LoanFrom != "") club += "  ·  geliehen von " + p.LoanFrom;
            Block(66, y => { Text(Pad, y, Inner, 26, p.Name, 20, Ink, true, 0, true); Text(Pad, y + 26, Inner, 18, sub, 13, Soft, false, 0, true); Text(Pad, y + 43, Inner, 18, club, 13, Soft, false, 0, true); });
            if (rows.Count > 1) Block(32, y => { Text(Pad, y, Inner - 100, 26, "So heißen " + rows.Count + " Spieler. Das ist Nummer " + (pick + 1) + ".", 12, Warn, false, 0); Button(Width - Pad - 90, y, 90, 26, "Anderer", false, () => { pick = (pick + 1) % rows.Count; Pick(); }); });

            if (p.Rated) Block(46, y => { var c = Tone(p.Verdict); Fill(Pad, y, Inner, 38, c, 8); Text(Pad + 12, y, 200, 38, p.Verdict, 17, Dark, true, 0); if (p.Safety != "") Text(Pad, y, Inner - 12, 38, "Datensicherheit " + p.Safety, 12, Dark, false, 2); });
            else { Block(46, y => { Fill(Pad, y, Inner, 38, Card, 8); Text(Pad + 12, y, 240, 38, p.Mine ? "Kein Vorschlag" : "Nur Grunddaten", 15, Ink, true, 0); if (!p.Mine) Button(Width - Pad - 130, y + 5, 124, 28, "Jetzt bewerten", true, () => Wish("bewerte " + p.Uid)); }); if (!p.Mine) Para("ScoutIQ rechnet nur die interessantesten Spieler ganz durch. Diesen hier holst du mit einem Klick dazu.", Soft); }
            if (p.Advice != "") Para(p.Advice, Ink);

            var t = new List<(string, string, uint)> { ("Marktwert", Format.Money(p.Value), Ink) };
            if (p.Rated) t.Add(("Fairer Wert", Format.Money(p.Fair), Ink));
            if (p.Rated && p.Mine) { t.Add(("Mindestpreis", Format.Money(p.Price), Ink)); t.Add(("Wunschpreis", Format.Money(p.MaxBid), Ink)); }
            else if (p.Rated) { t.Add(("Preis etwa", p.Price == 0 ? "ablösefrei" : Format.Money(p.Price), Ink)); if (p.MaxBid != null) t.Add(("Höchstgebot", Format.Money(p.MaxBid), Ink)); t.Add(("Gewinn etwa", Format.Signed(p.Gain), p.Gain > 0 ? Good : p.Gain < 0 ? Bad : Ink)); }
            t.Add(("Gehalt", Format.Wage(p.Wage, L.Unit), Ink)); t.Add(("Vertrag bis", Format.Date(p.ContractEnd), Ink));
            Tiles(t);

            if (p.Strength != null) Meter("Leistung", p.Strength.Value, Format.Number(p.Strength), "gegen seine Position");
            if (p.Season != null) Meter("Saison", p.Season.Value, Format.Number(p.Season), Join(p.Minutes is double m ? Format.Number(m) + " Minuten" : "", p.Rating is double n ? "Note " + Format.Number(n, 2) : ""));
            if (p.Talent != null) Meter("Talent", p.Talent.Value, Format.Number(p.Talent), Join(p.Level, p.At24 is double d ? "mit 24 etwa " + Format.Number(d, 1) + " von 20" : ""));
            if (p.Season == null && p.Minutes > 0) Pair("Einsatz", Join(Format.Number(p.Minutes) + " Minuten", p.Rating is double r ? "Note " + Format.Number(r, 2) : ""));
            if (p.Role != "") Pair("Beste Rolle", p.Role + (p.Suits is double e ? "  ·  " + Format.Number(e, 1) + " von 20" : ""));

            if (p.Reasons.Count > 0) Block(6, _ => { });
            foreach (var (sign, text) in p.Reasons) { var l = Wrap(text, Inner - 20, 13, false); Block(l.Count * 17 + 5, y => { if (sign == '.') Fill(Pad + 3, y + 6, 5, 5, Soft, 2); else Text(Pad, y, 14, 17, sign == '+' ? "+" : "–", 15, sign == '+' ? Good : Bad, true, 0); for (var i = 0; i < l.Count; i++) Text(Pad + 20, y + i * 17, Inner - 20, 17, l[i], 13, Ink, false, 0); }); }

            var marked = L.Marked.Contains(p.Uid);
            Block(42, y =>
            {
                var bw = (Inner - 16) / 3; var bx = Pad;
                if (!p.Mine) { Button(bx, y + 10, bw, 28, marked ? "Gemerkt" : "Merken", marked, () => Wish((marked ? "entmerk " : "merk ") + p.Uid)); bx += bw + 8; }
                Button(bx, y + 10, bw, 28, "Name kopieren", false, () => { Copy(p.Name); Message = "Kopiert. Im Spiel in die Suche klicken und Strg+V drücken."; }); bx += bw + 8;
                Button(bx, y + 10, bw, 28, Pinned ? "Festgehalten" : "Festhalten", Pinned, () => Pinned = !Pinned);
            });
        }

        // ------------------------------------------------------------------ Listen

        private void Squad()
        {
            var l = bridge.Lists.Of("kader"); var kinds = new[] { ("Alle", (string)null), ("Verkaufen", "VERKAUFEN"), ("Neu besetzen", "NEU BESETZEN"), ("Halten", "HALTEN") };
            Chips(kinds.Select(k => k.Item1 + " " + (k.Item2 == null ? l.Count : l.Count(e => e.Badge == k.Item2))).ToArray(), squad, i => squad = i);
            Rows(squad == 0 ? l : l.Where(e => e.Badge == kinds[squad].Item2).ToList(), "Hier ist gerade niemand.");
        }
        private void Buy()
        {
            Chips(new[] { "Beste Käufe", "Schnäppchen" }, bargains ? 1 : 0, i => bargains = i == 1);
            Rows(Filter(bridge.Lists.Of(bargains ? "schnaeppchen" : "kaufen")), bridge.Lists.All.Count == 0 ? "Die Listen kommen, sobald ScoutIQ gerechnet hat." : "Für dein Budget lohnt sich hier gerade niemand.");
        }
        private void Talents()
        {
            if (bridge.Lists.Expert) { Para("Im Experten-Modus zeigt ScoutIQ keine Werte, die aus Attributen kommen. Deshalb gibt es hier keine Talente.", Soft); return; }
            Rows(Filter(bridge.Lists.Of("talente")), "Gerade ist kein bezahlbares Talent dabei.");
        }
        private void Marked() => Rows(bridge.Lists.Of("merk"), "Deine Merkliste ist leer. Zeig auf einen Spieler und klick auf „Merken“.");

        private List<Entry> Filter(List<Entry> l)
        {
            var g = bridge.Lists.Groups; if (g.Length == 0) return l; Chips(new[] { "Alle" }.Concat(g).ToArray(), group, i => group = i); if (group == 0) return l;
            var bit = 1 << group - 1; var s = bridge.Stand; return l.Where(e => s.ByUid(e.Uid) is Player p && (p.Groups & bit) != 0).ToList();
        }

        private void Rows(List<Entry> l, string empty)
        {
            var s = bridge.Stand; var n = 0; head = blocks.Count;
            foreach (var e in l)
            {
                var h = e.Note == "" ? 46f : 62f; n++; var entry = e;
                Block(h, y =>
                {
                    var p = s.ByUid(entry.Uid); Fill(Pad, y, Inner, h - 4, Card, 6); if (entry.Badge != "") Fill(Pad, y, 4, h - 4, Tone(entry.Badge), 2);
                    var mw = Math.Max(measure(entry.Main, 14, true), measure(entry.Sub, 11, false)) + 6; var lw = Inner - 24 - mw;
                    Text(Pad + 12, y + 3, lw, 20, p?.Name ?? "Nicht mehr dabei", 14, Ink, true, 0, true); Text(Pad, y + 3, Inner - 10, 20, entry.Main, 14, Ink, true, 2);
                    var bw = entry.Badge == "" ? 0 : measure(entry.Badge, 11, true) + 8; if (bw > 0) Text(Pad + 12, y + 22, bw, 16, entry.Badge, 11, Tone(entry.Badge), true, 0);
                    Text(Pad + 12 + bw, y + 22, lw - bw, 16, p == null ? "" : Join(p.Age is double a ? ((int)a).ToString() : "", p.Position, p.Club == "" ? "ohne Verein" : p.Club), 11, Soft, false, 0, true); Text(Pad, y + 22, Inner - 10, 16, entry.Sub, 11, Soft, false, 2);
                    if (entry.Note != "") Text(Pad + 12, y + 39, Inner - 24, 16, entry.Note, 11, Ink, false, 0, true);
                    if (p != null) Hit(Pad, y, Inner, h - 4, () => Open(entry.Uid));
                });
            }
            if (n == 0) Para(empty, Soft);
        }

        // ------------------------------------------------------------------ Seite „Mehr“

        private void More()
        {
            var s = bridge.State; var S = bridge.Stand;
            Para(s.Running ? s.Mode == "zu" ? "ScoutIQ läuft, aber sein Fenster ist zu. Öffne es, dann klappen Merken, Bewerten und Laden." : s.Text != "" ? s.Text + (s.Mode == "frage" ? " Antworte bitte im Fenster von ScoutIQ." : "") : "ScoutIQ läuft. Merken, Bewerten und Laden klappen von hier aus." : "ScoutIQ ist aus. Du siehst den letzten Stand. Zum Merken, Bewerten und Laden muss es laufen.", Ink);
            if (bridge.Problem != "") Para(bridge.Problem, Bad);
            if (s.Running && s.Mode != "zu") Wide("Spielstand neu laden", true, () => Wish("laden")); else if (bridge.Program != "") Wide(s.Running ? "Fenster von ScoutIQ öffnen" : "ScoutIQ starten", true, Launch);
            Pair("Stand", S == null ? "noch keiner" : Format.Date(S.Date) + "  ·  " + Format.Number(S.Count) + " Spieler"); if (bridge.Lists.Club != "") Pair("Verein", bridge.Lists.Club); Block(8, _ => { });
            Block(34, y => { Text(Pad, y, 250, 26, "Spieler unter der Maus erkennen", 13, Ink, false, 0); Button(Width - Pad - 64, y, 64, 26, settings.Point.Value ? "an" : "aus", settings.Point.Value, () => settings.Point.Value = !settings.Point.Value); });
            Block(34, y => { Text(Pad, y, 200, 26, "Größe des Fensters", 13, Ink, false, 0); Button(Width - Pad - 134, y, 32, 26, "–", false, () => Grow(-0.1f)); Text(Width - Pad - 100, y, 66, 26, Math.Round(settings.Scale.Value * 100) + " %", 13, Ink, false, 1); Button(Width - Pad - 32, y, 32, 26, "+", false, () => Grow(0.1f)); });
            Para("Am oberen Rand kannst du das Fenster mit der Maus verschieben.", Soft);
            Para("Ein Name wird nicht erkannt? Zeig darauf und drück Umschalt+" + settings.Key.Value + ". Das Plugin schreibt dann auf, was dort steht: BepInEx\\config\\ScoutIQ.Probe.txt", Soft);
            if (ReadProblem != "") Para("Erkennen: " + ReadProblem, Bad);
        }
        private void Grow(float by) => settings.Scale.Value = (float)Math.Round(Math.Max(0.7f, Math.Min(1.8f, settings.Scale.Value + by)), 1);

        // ------------------------------------------------------------------ Bausteine

        /* Dieselben Farben wie in ScoutIQ. Das Wort steht immer dabei, die Farbe allein entscheidet nie. */
        private static uint Tone(string verdict)
        {
            switch (verdict) { case "KAUFEN": case "HALTEN": return Good; case "BEOBACHTEN": case "NEU BESETZEN": return Warn; case "FINGER WEG": case "VERKAUFEN": return Bad; default: return Soft; }
        }
        private static string Join(params string[] l) => string.Join("  ·  ", l.Where(t => !string.IsNullOrEmpty(t)));
        private void Block(float h, Action<float> draw) => blocks.Add((h, draw));
        private void Hit(float x, float y, float w, float h, Action click) => Hits.Add(new HitArea { X = x, Y = y, W = w, H = h, Click = click });
        private void Para(string t, uint c, bool bold = false) { var l = Wrap(t, Inner, 13, bold); Block(l.Count * 18 + 6, y => { for (var i = 0; i < l.Count; i++) Text(Pad, y + i * 18, Inner, 18, l[i], 13, c, bold, 0); }); }
        private void Pair(string name, string value) { var l = Wrap(value, Inner - 96, 13, false); Block(l.Count * 18 + 3, y => { Text(Pad, y, 92, 18, name, 13, Soft, false, 0); for (var i = 0; i < l.Count; i++) Text(Pad + 96, y + i * 18, Inner - 96, 18, l[i], 13, Ink, false, 0); }); }
        private void Wide(string t, bool on, Action click) => Block(40, y => Button(Pad, y + 2, Inner, 30, t, on, click));
        private void Button(float x, float y, float w, float h, string t, bool on, Action click) { var L = bridge.Lists; Fill(x, y, w, h, on ? L.Accent : Card, 6); Text(x + 4, y, w - 8, h, t, 13, on ? L.OnAccent : Ink, on, 1, true); Hit(x, y, w, h, click); }

        private void Tiles(List<(string name, string value, uint color)> l)
        {
            var w = (Inner - 12) / 3;
            for (var i = 0; i < l.Count; i += 3) { var at = i; Block(49, y => { for (var j = at; j < Math.Min(at + 3, l.Count); j++) { var x = Pad + (j - at) * (w + 6); Fill(x, y, w, 43, Card, 6); Text(x + 9, y + 4, w - 12, 15, l[j].name, 11, Soft, false, 0, true); Text(x + 9, y + 19, w - 12, 20, l[j].value, 14, l[j].color, true, 0, true); } }); }
        }

        /* Balken von 0 bis 100 */
        private void Meter(string name, double v, string value, string note) => Block(32, y =>
        {
            Text(Pad, y, 80, 18, name, 13, Soft, false, 0); Text(Pad + 80, y, Inner - 120, 18, note, 12, Soft, false, 0, true); Text(Pad, y, Inner, 18, value, 14, Ink, true, 2);
            Fill(Pad, y + 20, Inner, 5, Line, 2); if (v >= 1) Fill(Pad, y + 20, (float)(Inner * Math.Min(100, v) / 100), 5, 0xBFC3D0FF, 2);
        });

        /* Auswahl in Kästchen, bricht um, wenn der Platz nicht reicht */
        private void Chips(string[] l, int active, Action<int> click)
        {
            var lines = new List<List<(int i, float w)>> { new List<(int, float)>() }; float x = 0; var tight = l.Length > 6;
            for (var i = 0; i < l.Length; i++) { var w = measure(l[i], 12, true) + (tight ? 18 : 20); if (x + w > Inner && x > 0) { lines.Add(new List<(int, float)>()); x = 0; } lines[lines.Count - 1].Add((i, w)); x += w + 5; }
            foreach (var line in lines) Block(32, y => { var cx = Pad; foreach (var (i, w) in line) { var n = i; var on = i == active; Fill(cx, y, w, 25, on ? bridge.Lists.Accent : Card, 6); Text(cx, y, w, 25, l[i], 12, on ? bridge.Lists.OnAccent : Ink, on, 1); Hit(cx, y, w, 25, () => { click(n); sheet = 0; }); cx += w + 5; } });
        }
    }
}
