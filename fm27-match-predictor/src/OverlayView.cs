using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace MatchPredictor
{
    internal struct DrawItem { public float X, Y, W, H, Radius; public uint Color; public string Text; public int Size; public bool Bold; public int Align; /* 0 links, 1 mitte, 2 rechts */ }
    internal struct HitArea { public float X, Y, W, H; public Action Click; }

    internal enum Page { Opponent, BuildUp, Players, Forecast, Options, Links }

    /// <summary>
    /// Baut das Bild des Overlays als Liste von Rechtecken und Texten. Kennt Unity nicht und läuft nur, wenn es neue Daten gibt.
    /// Gezeichnet wird die fertige Liste in MatchOverlayUI.cs.
    /// </summary>
    internal sealed class OverlayView
    {
        public const float Width = 440;
        private const float Pad = 14, MaxBody = 620, Inner = Width - 2 * Pad;
        public const uint Back = 0x10151CF4, Card = 0x1B232EFF, Line = 0x2C3746FF, Ink = 0xEDF2F7FF, Soft = 0xA3B3C4FF, Mine = 0x4DA3FFFF, Other = 0xFF9F5AFF, Fresh = 0xFFD24AFF, Dark = 0x10151CFF, Neutral = 0x7C8A9AFF;
        private const float FreshSeconds = 45;

        public readonly List<DrawItem> Items = new List<DrawItem>();
        public readonly List<HitArea> Hits = new List<HitArea>();
        public float Height { get; private set; }
        public Page Page = Page.Opponent;

        private readonly MatchMonitor monitor; private readonly PredictorSettings settings; private readonly GameNames names;
        private readonly Func<string, int, bool, float> measure; private readonly Func<float> clock;
        private int sub, sheet, sheets; private bool myPlayers = true;
        private readonly List<(float height, Action<float> draw)> blocks = new List<(float, Action<float>)>();

        /// <summary>Verbindungen zum Rest des Plugins, damit die Knöpfe etwas tun</summary>
        public Action ToggleDemo = () => { }, WriteClasses = () => { };
        public bool DemoRunning; public string Note = "";

        public OverlayView(MatchMonitor monitor, PredictorSettings settings, GameNames names, Func<string, int, bool, float> measure, Func<float> clock) { this.monitor = monitor; this.settings = settings; this.names = names; this.measure = measure; this.clock = clock; }

        public void NextPage() { Go(Page == Page.Links ? Page.Opponent : (Page)(((int)Page + 1) % 5)); }
        public void Go(Page p) { Page = p; sheet = 0; sub = 0; }

        // ------------------------------------------------------------------ Aufbau

        public void Build()
        {
            Items.Clear(); Hits.Clear(); blocks.Clear(); var s = monitor.Current; float y = 10;

            /* Kopf: Spielstand */
            if (s != null)
            {
                Text(Pad, y, 150, 22, s.Home.Name == "" ? "Heim" : s.Home.Name, 14, Ink, true, 2, true); Text(Width - Pad - 150, y, 150, 22, s.Away.Name == "" ? "Auswärts" : s.Away.Name, 14, Ink, true, 0, true);
                Text(Pad + 150, y, Inner - 300, 22, N(s.Home[TeamStat.Goals]) + " : " + N(s.Away[TeamStat.Goals]), 18, Ink, true, 1);
                Text(Pad, y + 21, Inner, 16, (s.Started ? (int)s.Minute + ". Minute" : "Vor dem Anpfiff") + (s.IsDemo ? "  ·  BEISPIEL, erfundene Zahlen" : ""), 12, s.IsDemo ? Fresh : Soft, false, 1);
            }
            else { Text(Pad, y, Inner, 22, "Match Predictor", 16, Ink, true, 1); Text(Pad, y + 21, Inner, 16, "Gerade läuft kein Spiel", 12, Soft, false, 1); }
            y += 46;

            var tabs = new[] { "Gegner", "Aufbau", "Spieler", "Prognose", "Optionen" }; var w = (Inner + 4) / tabs.Length; var active = Page == Page.Links ? 4 : (int)Page;
            for (var i = 0; i < tabs.Length; i++) { var n = i; Button(Pad + i * w, y, w - 4, 26, tabs[i], i == active, () => Go((Page)n)); }
            y += 36;

            switch (Page) { case Page.Opponent: Opponent(s); break; case Page.BuildUp: Build(s); break; case Page.Players: Players(s); break; case Page.Forecast: Forecast(s); break; case Page.Options: Options(); break; default: Links(); break; }

            /* Blöcke auf Seiten verteilen */
            var pages = new List<List<(float height, Action<float> draw)>> { new List<(float, Action<float>)>() }; float used = 0;
            foreach (var b in blocks) { if (used + b.height > MaxBody && used > 0) { pages.Add(new List<(float, Action<float>)>()); used = 0; } pages[pages.Count - 1].Add(b); used += b.height; }
            sheets = pages.Count; sheet = Math.Min(sheet, sheets - 1);
            foreach (var b in pages[sheet]) { b.draw(y); y += b.height; }
            if (sheets > 1) { if (sheet > 0) Button(Pad, y + 4, 90, 24, "Zurück", false, () => sheet--); Text(Pad, y + 4, Inner, 24, "Seite " + (sheet + 1) + " von " + sheets, 12, Soft, false, 1); if (sheet < sheets - 1) Button(Width - Pad - 90, y + 4, 90, 24, "Weiter", false, () => sheet++); y += 32; }
            Text(Pad, y + 4, Inner, 16, settings.ToggleKey.Value + " aus und ein  ·  Umschalt+" + settings.ToggleKey.Value + " nächste Seite", 11, Soft, false, 1);
            Height = y + 28;
            Items.Insert(0, new DrawItem { X = 0, Y = 0, W = Width, H = Height, Color = Back, Radius = 10 });
        }

        // ------------------------------------------------------------------ Seiten

        private void Opponent(MatchSnapshot s)
        {
            if (s == null) { NoMatch(); return; }
            var t = s.Opponent; var now = clock(); bool New(string key) => monitor.Changes.Any(c => !c.Mine && c.Key == key && now - c.SeenAt < FreshSeconds);
            Segments(new[] { "Mannschaft", "Einzelne Spieler", "Änderungen (" + monitor.Changes.Count(c => !c.Mine) + ")" });
            if (sub == 0)
            {
                Block(44, y => { Box(Pad, y, Inner / 2 - 4, 38, "Formation", Or(t.Formation), New("Formation")); Box(Pad + Inner / 2 + 4, y, Inner / 2 - 4, 38, "Mentalität", Or(German.Of(t.Mentality)), New("Mentalität")); });
                var rows = Rows(t.Formation); if (rows != null) Block(156, y => Pitch(y, rows));
                Head("Anweisungen an die Mannschaft", New("Team"));
                Chips(t.Instructions, monitor.Changes.Where(c => !c.Mine && c.Key == "Team" && now - c.SeenAt < FreshSeconds).Select(c => c.Text).ToList());
                var last = monitor.Changes.FirstOrDefault(c => !c.Mine);
                Head("Letzte Änderung", false); if (last == null) Para("Bisher keine.", Soft); else Para(last.Minute + ". Minute  " + last.Text, now - last.SeenAt < FreshSeconds ? Fresh : Ink);
            }
            else if (sub == 1)
            {
                var on = t.Players.Where(p => p.OnPitch).ToList(); if (on.Count == 0) { Para("Die Spieler des Gegners sind nicht lesbar.", Soft); return; }
                foreach (var p in on)
                {
                    var fresh = monitor.Changes.Any(c => !c.Mine && now - c.SeenAt < FreshSeconds && c.Key.Contains("\t" + p.Key + "\t"));
                    Player(p, p.Instructions == null ? "nicht lesbar" : p.Instructions.Length == 0 ? "keine eigenen Anweisungen" : string.Join(", ", p.Instructions.Select(German.Of)), fresh, null);
                }
            }
            else
            {
                var l = monitor.Changes.Where(c => !c.Mine).ToList(); if (l.Count == 0) Para("Der Gegner hat seit dem Öffnen des Spiels nichts geändert.", Soft);
                foreach (var c in l) Entry(c.Minute + "'", c.Text, now - c.SeenAt < FreshSeconds ? Fresh : Ink);
            }
        }

        private void Build(MatchSnapshot s)
        {
            if (s == null) { NoMatch(); return; }
            Block(24, y => { Dot(Pad, y + 5, Mine); Text(Pad + 16, y, 180, 20, s.Mine.Name == "" ? "Du" : s.Mine.Name, 13, Ink, true, 0, true); Dot(Width - Pad - 10, y + 5, Other); Text(Width - Pad - 196, y, 180, 20, s.Opponent.Name == "" ? "Gegner" : s.Opponent.Name, 13, Ink, true, 2, true); });
            foreach (var r in BuildUp.Compare(s.Mine, s.Opponent))
                Block(42, y =>
                {
                    Text(Pad, y, Inner, 18, r.Name, 12, Soft, false, 1); Text(Pad, y, 90, 18, F(r.Mine, r.Format, r.Unit), 14, Ink, true, 0); Text(Width - Pad - 90, y, 90, 18, F(r.Opponent, r.Format, r.Unit), 14, Ink, true, 2);
                    float a = r.Mine ?? 0, b = r.Opponent ?? 0, half = Inner / 2 - 1, max = Math.Max(a, b);
                    Fill(Pad, y + 22, half, 8, Line, 3); Fill(Pad + half + 2, y + 22, half, 8, Line, 3);
                    if (max > 0) { var wa = half * a / max; var wb = half * b / max; if (wa >= 1) Fill(Pad + half - wa, y + 22, wa, 8, Mine, 3); if (wb >= 1) Fill(Pad + half + 2, y + 22, wb, 8, Other, 3); }
                });
            var say = BuildUp.Sentences(s.Mine, s.Opponent); Head("In Worten", false);
            if (say.Count == 0) Para("Dafür fehlen noch Zahlen.", Soft); else Para(string.Join(" ", say), Ink);
        }

        private void Players(MatchSnapshot s)
        {
            if (s == null) { NoMatch(); return; }
            sub = myPlayers ? 0 : 1; Segments(new[] { "Mein Team", "Gegner" }, i => myPlayers = i == 0);
            Para("Wie gut setzt jeder seine Anweisungen um? 0 bis 100, gemessen an seinen Zahlen im Spiel.", Soft);
            var l = (myPlayers ? monitor.MyFit : monitor.OpponentFit).OrderByDescending(f => f.Score ?? -1).ToList(); if (l.Count == 0) { Para("Die Spieler sind nicht lesbar.", Soft); return; }
            foreach (var f in l) Player(f.Player, f.Why, false, f, myPlayers ? Mine : Other);
            var known = l.Where(f => f.Score != null).ToList(); if (known.Count > 0) Para("Mannschaft im Schnitt: " + Math.Round(known.Average(f => f.Score.Value)) + " (" + known.Count + " von " + l.Count + " Spielern messbar)", Ink);
        }

        private void Forecast(MatchSnapshot s)
        {
            if (!settings.ScoreForecast.Value)
            {
                Para("Die Ergebnisprognose ist aus.", Ink, true); Para("Eingeschaltet schätzt sie laufend das Endergebnis aus Spielstand, Restzeit, Chancen, Mentalität und Karten. Nach jeder Taktikänderung, Auswechslung und jedem Zuruf rechnet sie neu.", Soft);
                Block(36, y => Button(Pad, y + 2, 150, 28, "Einschalten", true, () => settings.ScoreForecast.Value = true)); return;
            }
            if (s == null) { NoMatch(); return; }
            var r = monitor.Forecast.Result; if (r == null) { Para(monitor.Forecast.Missing == "" ? "Wird berechnet." : monitor.Forecast.Missing, Soft); return; }
            string Score(int mine, int other) => s.MyTeamIsHome ? mine + " : " + other : other + " : " + mine;
            Block(74, y => { Fill(Pad, y, Inner, 68, Card, 8); Text(Pad, y + 7, Inner, 16, "Wahrscheinlichster Endstand", 12, Soft, false, 1); Text(Pad, y + 22, Inner, 38, Score(r.Top[0].mine, r.Top[0].opponent), 28, Ink, true, 1); Text(Width - Pad - 90, y + 30, 80, 20, P(r.Top[0].p), 13, Soft, false, 2); });
            Block(56, y =>
            {
                var parts = new[] { ("Sieg", r.Win, Mine), ("Remis", r.Draw, Neutral), ("Niederlage", r.Loss, Other) }; float x = Pad, full = Inner - 4;
                foreach (var (_, p, c) in parts) { var pw = full * p; if (pw >= 1) Fill(x, y, pw, 14, c, 3); x += pw + 2; }
                for (var i = 0; i < 3; i++) { var bx = Pad + i * Inner / 3; Dot(bx, y + 24, parts[i].Item3); Text(bx + 15, y + 19, Inner / 3 - 15, 20, parts[i].Item1 + " " + P(parts[i].Item2), 13, Ink, true, 0); }
            });
            Para("Danach: " + string.Join(", ", r.Top.Skip(1).Select(t => Score(t.mine, t.opponent) + " (" + P(t.p) + ")")), Ink);
            Head("Was deine Eingriffe geändert haben", false);
            if (monitor.Forecast.Steps.Count == 0) Para("Noch nichts. Hier steht nach jeder Taktikänderung, Auswechslung und jedem Zuruf die neue Rechnung.", Soft);
            foreach (var st in monitor.Forecast.Steps.Take(5)) Entry(st.Minute + "'", (st.Reason == "" ? "Änderung" : st.Reason) + ". Sieg " + P(st.Before) + " → " + P(st.After) + (st.TopBefore == st.TopAfter ? "" : ", Endstand " + Score(st.TopBefore.mine, st.TopBefore.opponent) + " → " + Score(st.TopAfter.mine, st.TopAfter.opponent)), Ink);
            Head("Worauf das beruht", false); foreach (var b in r.Basis) Para(b, Soft);
            Para("Eine Schätzung. Das fertige Ergebnis steht nicht im Speicher des Spiels.", Soft);
        }

        private void Options()
        {
            Switch("Ergebnisprognose", settings.ScoreForecast.Value, () => settings.ScoreForecast.Value = !settings.ScoreForecast.Value);
            Switch("Hinweis bei Änderungen des Gegners", settings.NotifyChanges.Value, () => settings.NotifyChanges.Value = !settings.NotifyChanges.Value);
            Switch("Nur während eines Spiels öffnen", settings.OnlyDuringMatch.Value, () => settings.OnlyDuringMatch.Value = !settings.OnlyDuringMatch.Value);
            Choice("Meine Mannschaft", settings.MyTeam.Value switch { MyTeamChoice.Heim => "Heim", MyTeamChoice.Auswaerts => "Auswärts", _ => "Automatisch" }, () => settings.MyTeam.Value = (MyTeamChoice)(((int)settings.MyTeam.Value + 1) % 3));
            Block(34, y => { Text(Pad, y, 250, 26, "Größe", 13, Ink, false, 0); Button(Width - Pad - 130, y, 36, 26, "–", false, () => settings.Scale.Value = Step(settings.Scale.Value, -0.1f, 0.7f, 1.8f)); Text(Width - Pad - 92, y, 54, 26, Math.Round(settings.Scale.Value * 100) + " %", 13, Ink, true, 1); Button(Width - Pad - 36, y, 36, 26, "+", false, () => settings.Scale.Value = Step(settings.Scale.Value, 0.1f, 0.7f, 1.8f)); });
            Choice("Neue Zahlen alle", settings.Interval.Value.ToString("0.#").Replace('.', ',') + " s", () => settings.Interval.Value = settings.Interval.Value >= 5 ? 0.5f : settings.Interval.Value >= 2 ? 5 : settings.Interval.Value >= 1 ? 2 : 1);
            Choice("Beispielspiel", DemoRunning ? "Beenden" : "Starten", () => ToggleDemo());
            Choice("Verbindung zum Spiel", !names.Connected ? "Noch aus" : names.Methods.Count(m => m.Resolve() != null) + " von " + names.Methods.Count(m => m.Text != "") + " Hooks", () => Go(Page.Links));
            Para("Verschieben: oben am Spielstand ziehen. Klicks auf das Overlay kommen auch im Spiel darunter an.", Soft);
            if (monitor.Active) Para("Letzte Messung: " + monitor.Cost.ToString("0.0").Replace('.', ',') + " ms, verteilt auf vier Bilder.", Soft);
        }

        private void Links()
        {
            Para("Verbindung zum Spiel", Ink, true); Para("Die Klassen deines Spiels stehen in BepInEx\\config\\MatchPredictor.Klassen.txt. Die passenden Namen kommen in MatchPredictor.Namen.cfg, dazu Verbinden = true. Danach das Spiel neu starten.", Soft);
            Block(34, y => { Button(Pad, y, 190, 26, "Klassenliste neu schreiben", false, () => WriteClasses()); Button(Width - Pad - 100, y, 100, 26, "Zurück", false, () => Go(Page.Options)); });
            if (Note != "") Para(Note, Ink);
            Head("Hooks", false); foreach (var m in names.Methods) Entry(m.Resolve() != null ? "ja" : "nein", m.Key + ": " + (m.Resolve() != null ? m.Text : m.Problem), m.Resolve() != null ? Ink : Soft, 40);
            var no = names.Paths.Where(p => p.Works == false).ToList(); var yes = names.Paths.Count(p => p.Works == true);
            Head("Werte: " + yes + " von " + names.Paths.Count + " lesbar", false);
            if (yes + no.Count == 0) Para("Wird geprüft, sobald ein Spiel läuft.", Soft); else if (no.Count > 0) Para("Nicht lesbar: " + string.Join(", ", no.Select(p => p.Key)), Soft);
        }

        private void NoMatch()
        {
            Para("Gerade läuft kein Spiel.", Ink, true);
            if (!names.Connected) Para("Das Plugin ist noch nicht mit dem Spiel verbunden. Es braucht dafür die richtigen Namen, siehe Verbindung.", Fresh);
            else if (names.Tick.Resolve() == null && names.Instance.Resolve() == null) Para("Das Plugin ist noch nicht mit dem Spiel verbunden: " + names.Tick.Problem + ". Trage die Namen in MatchPredictor.Namen.cfg ein.", Fresh);
            Block(36, y => { Button(Pad, y + 2, 180, 28, "Beispielspiel ansehen", true, () => ToggleDemo()); Button(Pad + 190, y + 2, 120, 28, "Verbindung", false, () => Go(Page.Links)); });
        }

        // ------------------------------------------------------------------ Bausteine

        private void Block(float h, Action<float> draw) => blocks.Add((h, draw));
        private void Head(string t, bool fresh) => Block(28, y => { Text(Pad, y + 6, Inner, 18, t, 12, Soft, true, 0); if (fresh) Tag(Pad + measure(t, 12, true) + 8, y + 7); });
        private void Tag(float x, float y) { Fill(x, y, 34, 16, Fresh, 4); Text(x, y, 34, 16, "NEU", 10, Dark, true, 1); }
        private void Para(string t, uint c, bool bold = false) { var l = Wrap(t, Inner, 13, bold); Block(l.Count * 18 + 6, y => { for (var i = 0; i < l.Count; i++) Text(Pad, y + i * 18, Inner, 18, l[i], 13, c, bold, 0); }); }
        private void Entry(string left, string t, uint c, float col = 34) { var l = Wrap(t, Inner - col, 13, false); Block(l.Count * 18 + 4, y => { Text(Pad, y, col, 18, left, 13, Soft, true, 0); for (var i = 0; i < l.Count; i++) Text(Pad + col, y + i * 18, Inner - col, 18, l[i], 13, c, false, 0); }); }
        private void Box(float x, float y, float w, float h, string name, string value, bool fresh) { Fill(x, y, w, h, Card, 6); if (fresh) { Fill(x, y, 4, h, Fresh, 2); Tag(x + w - 42, y + 11); } Text(x + 12, y + 4, w - 20, 14, name, 11, Soft, false, 0); Text(x + 12, y + 17, w - (fresh ? 60 : 20), 18, value, 14, Ink, true, 0, true); }
        private void Dot(float x, float y, uint c) => Fill(x, y, 10, 10, c, 5);

        private void Segments(string[] l, Action<int> click = null)
        {
            var w = Inner / l.Length;
            Block(34, y => { for (var i = 0; i < l.Length; i++) { var n = i; Text(Pad + i * w, y, w, 24, l[i], 13, i == sub ? Ink : Soft, i == sub, 1); Fill(Pad + i * w, y + 24, w, 2, i == sub ? Mine : Line, 0); Hits.Add(new HitArea { X = Pad + i * w, Y = y, W = w, H = 28, Click = () => { sub = n; sheet = 0; click?.Invoke(n); } }); } });
        }

        private void Chips(string[] l, List<string> fresh)
        {
            if (l == null) { Para("Nicht lesbar.", Soft); return; }
            if (l.Length == 0) { Para("Keine.", Soft); return; }
            var rows = new List<List<(string t, float w, bool n)>> { new List<(string, float, bool)>() }; float x = 0;
            foreach (var i in l) { var t = German.Of(i); var w = Math.Min(Inner, measure(t, 13, false) + 20); if (x + w > Inner && x > 0) { rows.Add(new List<(string, float, bool)>()); x = 0; } rows[rows.Count - 1].Add((t, w, fresh.Contains("+ " + t))); x += w + 6; }
            foreach (var r in rows) Block(30, y => { var cx = Pad; foreach (var (t, w, n) in r) { Fill(cx, y, w, 25, n ? Fresh : Card, 6); Text(cx + 2, y, w - 4, 25, t, 13, n ? Dark : Ink, false, 1, true); cx += w + 6; } });
        }

        private void Player(PlayerSnapshot p, string why, bool fresh, FitResult f, uint bar = Mine)
        {
            var l = Wrap(why, Inner - 40, 12, false); var h = 22 + l.Count * 16 + (f == null ? 6 : 12);
            Block(h, y =>
            {
                Text(Pad, y, 34, 20, p.Number?.ToString() ?? "", 13, Soft, true, 0); Text(Pad + 34, y, 230, 20, p.Name, 14, Ink, true, 0, true);
                Text(Pad + 266, y, 90, 20, (p.Position + " " + p.Role).Trim(), 12, Soft, false, 0, true); if (fresh) Tag(Width - Pad - 34, y + 2);
                if (f != null) Text(Width - Pad - 40, y, 40, 20, f.Score is float v ? Math.Round(v).ToString() : "–", 15, Ink, true, 2);
                for (var i = 0; i < l.Count; i++) Text(Pad + 34, y + 20 + i * 16, Inner - 40, 16, l[i], 12, Soft, false, 0);
                if (f != null) { var by = y + 22 + l.Count * 16; Fill(Pad + 34, by, Inner - 34, 5, Line, 2); if (f.Score is float v && v >= 1) Fill(Pad + 34, by, (Inner - 34) * v / 100, 5, bar, 2); }
            });
        }

        private void Switch(string t, bool on, Action click) => Block(34, y =>
        {
            Text(Pad, y, 300, 26, t, 13, Ink, false, 0); Text(Width - Pad - 90, y, 40, 26, on ? "an" : "aus", 13, on ? Ink : Soft, on, 2);
            Fill(Width - Pad - 42, y + 3, 42, 20, on ? Mine : Line, 10); Fill(on ? Width - Pad - 19 : Width - Pad - 39, y + 5, 16, 16, Ink, 8); Hits.Add(new HitArea { X = Pad, Y = y, W = Inner, H = 26, Click = click });
        });
        private void Choice(string t, string value, Action click) => Block(34, y => { Text(Pad, y, 250, 26, t, 13, Ink, false, 0); Button(Width - Pad - 130, y, 130, 26, value, false, click); });

        private void Button(float x, float y, float w, float h, string t, bool on, Action click) { Fill(x, y, w, h, on ? Mine : Card, 6); Text(x, y, w, h, t, 13, on ? Dark : Ink, on, 1, true); Hits.Add(new HitArea { X = x, Y = y, W = w, H = h, Click = click }); }

        /// <summary>„4-2-3-1“ → 4, 2, 3, 1. null, wenn es keine Zahlen sind, die zusammen 10 ergeben</summary>
        public static int[] Rows(string formation)
        {
            var d = formation.Split(' ', '(')[0].Where(char.IsDigit).Select(c => c - '0').ToArray(); return d.Length >= 3 && d.Length <= 5 && d.Sum() == 10 ? d : null;
        }

        /* Nur ein Bild der Formation, keine echten Laufwege. Der Gegner greift nach links an, wie auf der Taktiktafel gespiegelt. */
        private void Pitch(float y, int[] rows)
        {
            const float h = 146; Fill(Pad, y, Inner, h, 0x1E3A2CFF, 6); Fill(Pad + Inner / 2 - 0.5f, y + 6, 1, h - 12, 0x4C6B5AFF, 0); Fill(Pad + 6, y + h / 2 - 28, 1, 56, 0x4C6B5AFF, 0); Fill(Width - Pad - 7, y + h / 2 - 28, 1, 56, 0x4C6B5AFF, 0);
            var x0 = Width - Pad - 30; var step = (Inner - 80) / rows.Length; Dot(x0, y + h / 2 - 5, Ink);
            for (var r = 0; r < rows.Length; r++) for (var i = 0; i < rows[r]; i++) Fill(x0 - (r + 1) * step - 1, y + h * (i + 1) / (rows[r] + 1) - 6, 12, 12, Other, 6);
        }

        private void Fill(float x, float y, float w, float h, uint c, float radius) => Items.Add(new DrawItem { X = x, Y = y, W = w, H = h, Color = c, Radius = radius });
        private void Text(float x, float y, float w, float h, string t, int size, uint c, bool bold, int align, bool cut = false)
        {
            if (cut && measure(t, size, bold) > w) { while (t.Length > 1 && measure(t + "…", size, bold) > w) t = t.Substring(0, t.Length - 1); t = t.TrimEnd() + "…"; }
            if (t != "") Items.Add(new DrawItem { X = x, Y = y, W = w, H = h, Color = c, Text = t, Size = size, Bold = bold, Align = align });
        }

        public List<string> Wrap(string t, float w, int size, bool bold)
        {
            var l = new List<string>(); var line = "";
            foreach (var word in t.Split(' ')) { var n = line == "" ? word : line + " " + word; if (line != "" && measure(n, size, bold) > w) { l.Add(line); line = word; } else line = n; }
            l.Add(line); return l;
        }

        private static float Step(float v, float by, float min, float max) => (float)Math.Round(Math.Max(min, Math.Min(max, v + by)), 1);
        private static string Or(string s) => s == "" ? "–" : s;
        private static string N(float? v) => v is float f ? ((int)f).ToString() : "–";
        private static string F(float? v, string format, string unit) => v is float f ? f.ToString(format, CultureInfo.InvariantCulture).Replace('.', ',') + unit : "–";
        private static string P(float p) => p > 0 && p < 0.01f ? "unter 1 %" : p > 0.99f && p < 1 ? "über 99 %" : Math.Round(p * 100) + " %";
    }
}
