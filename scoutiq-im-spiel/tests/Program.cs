using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Threading;
using BepInEx.Configuration;
using MatchPredictor;
using UnityEngine;
using UnityEngine.UIElements;

namespace ScoutIQ.ImSpiel
{
    internal static class Plugin { public const string Version = "Test"; }

    internal static class Program
    {
        private static int ok, bad; private static readonly List<string> warnings = new List<string>();
        private static void Check(bool c, string what) { if (c) ok++; else { bad++; Console.WriteLine("FEHLER: " + what); } }

        private const string Columns = "uid\tname\talter\tpos\tverein\tliga\tnation\twert\tgehalt\tvertrag\tmin\tnote\tsaison\trolle\teignung\ttalent\tstufe\tplatz\tmit24\tgruppen\tart\tleihe\tleistung\tfair\tpreis\tmax\tgewinn\tsicher\turteil\ttun\tgruende";
        private static string Row(int uid, string name, int age, string pos, string club, string nation, int value, int groups, string kind = "", string rest = "") => string.Join("\t", uid, name, age, pos, club, "Testliga", nation, value, 52000, "20290630", 900, "6.95", 61, "Mittelstürmer", "12.5", age < 22 ? "74" : "", age < 22 ? "Großes Talent" : "", age < 22 ? "4/39" : "", age < 22 ? "14.5" : "", groups, kind, "") + rest;
        private const string Buy = "\t71\t2400000\t1500000\t1900000\t840000\thoch\tKAUFEN\t\t+Sein Preis liegt 38 % unter dem fairen Wert.\u001f+Er wird in seinem Alter noch besser.\u001f-Sein Vertrag läuft noch lange.";
        private static readonly string[] People =
        {
            Row(11, "Anton Lindqvist", 20, "ST", "FC Nordhafen", "Schweden", 1200000, 128, "", Buy), Row(12, "José Ibáñez", 24, "ZM", "CD Valmar", "Spanien", 3100000, 16), Row(13, "Jan Petersen", 23, "IV", "FC Nordhafen", "Dänemark", 800000, 2), Row(14, "Jan Petersen", 31, "TW", "Hafen SV", "Norwegen", 90000, 1),
            Row(15, "Marko Đurić", 27, "ST", "Mein Verein", "Serbien", 2500000, 128, "mein", "\t66\t2700000\t2300000\t3000000\t\tmittel\tVERKAUFEN\tVerkauf ihn im Sommer. Mindestpreis €2,3 Mio.\t-Sein Wert fällt.\u001f.Er ist Stammspieler."), Row(16, "Santos", 29, "OM", "Santos", "Brasilien", 5000000, 32), Row(17, "Oskar van der Berg", 22, "AV", "Mein Verein", "Niederlande", 700000, 4, "mein", "\t48\t650000\t600000\t900000\t\thoch\tHALTEN\tZurzeit ist nichts zu tun.\t+Er spielt oft."),
            Row(18, "Rodri", 28, "DM", "CD Valmar", "Spanien", 9000000, 8), Row(19, "Emil Reid", 17, "FL", "Mein Verein", "Schottland", 50000, 64, "jugend"),
        };
        private static byte[] Players(IEnumerable<string> rows, string date = "2027-07-01") => Encoding.UTF8.GetBytes("ScoutIQ-Spieler 1\t" + date + "\n" + Columns + "\n" + string.Join("\n", rows) + "\n");
        private static readonly string ListText = "ScoutIQ-Listen 1\t2027-07-01\nverein\tMein Verein\nfarbe\t#c8202f\nauf\t#ffffff\nlink\t#ff8d95\neinheit\twoche\nexperte\t0\ngruppen\tTW,IV,AV,DM,ZM,OM,FL,ST\ngemerkt\t12,18\nliste\tkader\tMein Kader\nz\t15\tVERKAUFEN\t€2,5 Mio.\tLeistung 66\t\nz\t17\tHALTEN\t€700 Tsd.\tLeistung 48\tVertrag verlängern\nliste\tkaufen\tKaufen\nz\t11\tKAUFEN\t€1,5 Mio.\tGewinn +€840 Tsd.\t\n" + string.Concat(Enumerable.Range(0, 30).Select(i => "z\t13\tBEOBACHTEN\t€" + (900 - i) + " Tsd.\tGewinn +€90 Tsd.\t\n")) + "liste\tschnaeppchen\tSchnäppchen\nliste\ttalente\tTalente\nz\t11\tGroßes Talent\t€1,2 Mio.\tmit 24: 14,5\t\nliste\tmerk\tMerkliste\nz\t12\tBEOBACHTEN\t€3,3 Mio.\t\tSein Vertrag läuft bald aus.\nz\t999\t\t\t\t\n";

        private static int Main(string[] args)
        {
            Log.Warn = warnings.Add;
            if (args.Length == 2 && args[0] == "echt") return Real(args[1]);
            if (args.Length == 3 && args[0] == "bilder") return Pictures(args[1], args[2]);
            Spelling(); Reading(); Finding(); Money(); var folder = Path.Combine(Path.GetTempPath(), "scoutiq-test-" + Environment.ProcessId); Directory.CreateDirectory(folder);
            try { Talking(folder); Window(folder, args.Length > 0 ? args[0] : null); } finally { Directory.Delete(folder, true); }
            Console.WriteLine(ok + " Prüfungen ok, " + bad + " Fehler"); return bad == 0 ? 0 : 1;
        }

        // ---------------------------------------------------------------- Namen

        private static void Spelling()
        {
            foreach (var (a, b) in new[] { ("José Ibáñez", "jose ibanez"), ("Marko Đurić", "marko duric"), ("O'Neil-Smith", "oneil smith"), ("  Łukasz   Żak ", "lukasz zak"), ("Groß", "gros"), ("Søren Ångström", "soren angstrom"), ("Иван Петров", "иван петров"), ("Jose\u0301", "jose"), ("…", "") }) Check(Names.Normal(a) == b, a + " → " + Names.Normal(a));
            Check(Names.Normal(new string(Enumerable.Range(0xC0, 0x190).Select(i => (char)i).ToArray())).All(c => c == ' ' || c >= 'a' && c <= 'z'), "Tabelle passt zu allen Zeichen"); Check(Names.Normal("Çağrı Şöyüncü") == "cagri soyuncu", "Türkisch: " + Names.Normal("Çağrı Şöyüncü"));
            var l = new List<string>(); Names.Parts("\u0001abc==\u0002Anton Lindqvist\u0001 wechselt zu \u0001xy\u0002" + "CD Valmar\u0001", l); Check(l.SequenceEqual(new[] { "Anton Lindqvist", "CD Valmar" }), "Verweise: " + string.Join("|", l));
            Names.Parts("<b>Anton</b> <color=#fff>Lindqvist</color>", l); Check(l.SequenceEqual(new[] { "Anton Lindqvist" }), "Auszeichnung: " + string.Join("|", l)); Names.Parts("5 < 6", l); Check(l.Single() == "5 < 6", "kleiner als"); Names.Parts(null, l); Check(l.Count == 0, "kein Text"); Names.Parts("\u0002", l); Check(l.Count == 0, "halber Verweis"); Names.Parts("\u0001", l); Check(l.Count == 0, "nur Zeichen");
            var k = new List<(string key, bool strong)>(); Names.KeysFor("Lindqvist, Anton", k); Check(k[0] == ("anton lindqvist", true), "mit Komma"); Names.KeysFor("A. Lindqvist", k); Check(k.Contains(("a. lindqvist", true)), "abgekürzt"); Names.KeysFor("Lindqvist, A.", k); Check(k.Contains(("a. lindqvist", true)), "abgekürzt mit Komma"); Names.KeysFor("12.345", k); Check(k.Count == 0, "Zahl"); Names.KeysFor("a, b, c", k); Check(k.All(x => x.key != "b a"), "Aufzählung");
        }

        // ---------------------------------------------------------------- Auszug

        private static void Reading()
        {
            var s = new Stand(Players(People)); Check(s.Count == 9 && s.Date == "2027-07-01", "Zeilen: " + s.Count); var p = s.ByUid(11);
            Check(p.Name == "Anton Lindqvist" && p.Age == 20 && p.Price == 1500000 && p.Verdict == "KAUFEN" && p.Rated && !p.Mine && p.Reasons.Count == 3 && p.Reasons[2] == ('-', "Sein Vertrag läuft noch lange.") && p.Rating == 6.95, "alle Werte");
            p = s.ByUid(12); Check(!p.Rated && p.Fair == null && p.Strength == null && p.Talent == null && p.Reasons.Count == 0, "Fehlendes bleibt leer"); Check(s.ByUid(5) == null, "unbekannt"); Check(s.ByUid(15).Mine && s.ByUid(19).Mine && !s.ByUid(19).Rated, "eigene");
            void Fails(string t, string part) { try { new Stand(Encoding.UTF8.GetBytes(t)); Check(false, "nahm an: " + t); } catch (InvalidDataException e) { Check(e.Message.Contains(part), e.Message); } }
            Fails("", "passt nicht"); Fails("ScoutIQ-Spieler 2\t2027-07-01\nuid\n", "passt nicht"); Fails("ScoutIQ-Spieler 1\t2027-07-01\nuid\tname\n", "verein"); Check(new Stand(Players(new[] { "kaputt", "1", People[0] })).ByUid(11) != null, "kaputte Zeilen stören nicht");
            Check(new Stand(Encoding.UTF8.GetBytes("ScoutIQ-Spieler 1\t2027-07-01\n" + Columns + "\tneu\n" + People[0] + "\n")).ByUid(11).Verdict == "KAUFEN", "neue Spalten stören nicht");
            var L = new Lists(ListText); Check(L.Accent == 0xC8202FFF && L.Marked.SetEquals(new[] { 12, 18 }) && L.Of("kaufen").Count == 31 && L.Of("kader")[1].Note == "Vertrag verlängern" && L.Of("gibtsnicht").Count == 0 && L.Groups.Length == 8, "Listen"); try { new Lists("x"); Check(false, "falsche Liste"); } catch (InvalidDataException) { ok++; }
            var gz = Pack(Players(People)); Check(Stand.Unpack(gz).AsSpan(0, 15).SequenceEqual(Encoding.UTF8.GetBytes("ScoutIQ-Spieler")), "ausgepackt");
        }
        private static byte[] Pack(byte[] b) { var o = new MemoryStream(); using (var z = new GZipStream(o, CompressionLevel.Fastest)) z.Write(b); return o.ToArray(); }

        private static void Money()
        {
            foreach (var (v, t) in new (double?, string)[] { (null, "–"), (0, "€0"), (9994, "€9.994"), (81000, "€81 Tsd."), (999499, "€999 Tsd."), (999500, "€1 Mio."), (6500000, "€6,5 Mio."), (1230000, "€1,23 Mio."), (12340000, "€12,3 Mio."), (123400000, "€123 Mio."), (-540000, "−€540 Tsd.") }) Check(Format.Money(v) == t, v + " → " + Format.Money(v));
            Check(Format.Signed(840000) == "+€840 Tsd." && Format.Signed(-5) == "−€5", "Vorzeichen"); Check(Format.Wage(52000, "woche") == "€1.000 p. W." && Format.Wage(120000, "monat") == "€10 Tsd. p. M." && Format.Wage(null, "jahr") == "–", "Gehalt"); Check(Format.Date("20290630") == "30.6.2029" && Format.Date("2027-07-01") == "1.7.2027" && Format.Date("") == "–", "Datum"); Check(Format.Number(6.945, 2) == "6,95" && Format.Number(12345) == "12.345", "Zahl");
        }

        // ---------------------------------------------------------------- Suche unter der Maus

        private sealed class Leaf : INode { private static long next; public long Id { get; } = ++next; public string Text { get; } public INode Parent { get; private set; } private readonly Leaf[] kids; public Leaf(string t, params Leaf[] k) { Text = t; kids = k; foreach (var x in k) x.Parent = this; } public int Count => kids.Length; public INode Child(int i) => kids[i]; }
        private static Leaf L(string t) => new Leaf(t); private static Leaf Box(params Leaf[] k) => new Leaf(null, k);

        private static void Finding()
        {
            var s = new Stand(Players(People)); var f = new Finder(s); string Who(INode n) { var h = f.Find(n); return h == null ? "–" : string.Join(",", h.Rows.Select(r => s.Get(r).Uid)); }
            Leaf a, b, c, d; Leaf Line(Leaf name, params string[] rest) => Box(new[] { Box(name) }.Concat(rest.Select(r => Box(L(r)))).ToArray());
            var table = Box(Line(a = L("Lindqvist, Anton"), "20", "FC Nordhafen", "€1,2 Mio."), Line(b = L("José Ibáñez"), "24", "CD Valmar"), Line(c = L("Rodri"), "28", "CD Valmar", "Spanien"), Line(d = L("J. Petersen"), "31", "Hafen SV", "Norwegen")); var page = Box(table, L("Fußnote"));
            Check(Who(a) == "11", "Name selbst: " + Who(a)); Check(Who(a.Parent.Parent.Child(2)) == "11", "Zelle daneben: " + Who(a.Parent.Parent.Child(2))); Check(Who(b.Parent.Parent) == "12", "ganze Zeile"); Check(Who(c) == "18", "ein Wort: " + Who(c)); Check(Who(d).StartsWith("14"), "gleicher Name, die Zeile entscheidet: " + Who(d)); Check(Who(d) == "14,13", "der andere steht dahinter: " + Who(d));
            Check(Who(table) == "–", "ganze Tabelle: keiner"); Check(Who(L("Einstellungen")) == "–", "Knopf"); Check(Who(L("Santos")) == "–", "Verein, nicht Spieler: " + Who(L("Santos"))); Leaf club; Line(L("Anton Lindqvist"), "20").ToString(); var row = Box(L("Anton Lindqvist"), club = L("Santos")); Check(Who(club) == "11", "Vereinsspalte führt zum Spieler der Zeile"); GC.KeepAlive(row); GC.KeepAlive(page);
            Check(Who(L("Đurić")) == "15" && Who(L("van der Berg")) == "17", "eigene Spieler auch nur mit Nachnamen: " + Who(L("Đurić")) + " " + Who(L("van der Berg"))); Check(Who(L("Lindqvist")) == "–", "fremde nicht"); Check(Who(L("M. Đurić")) == "15" && Who(L("O. Berg")) == "17", "abgekürzt");
            Check(Who(L("\u0001q\u0002Anton Lindqvist\u0001 trifft auf \u0001q\u0002José Ibáñez\u0001")) == "–", "Nachricht mit zwei Namen"); Check(Who(L("\u0001q\u0002Anton Lindqvist\u0001 will mehr Geld")) == "11", "Nachricht mit einem Namen"); Check(Who(Box(L("Anton Lindqvist"), L("A. Lindqvist"))) == "11", "zweimal derselbe");
            Leaf deep = L("nichts"); var x = deep; for (var i = 0; i < 12; i++) x = Box(x); var top = Box(x, L("Anton Lindqvist")); Check(Who(deep) == "–", "zu weit weg"); GC.KeepAlive(top); var big = Box(Enumerable.Range(0, 2000).Select(i => L("Zeile " + i)).ToArray()); Leaf small = L("x"); var huge = Box(small, big, L("Anton Lindqvist")); var t = Stopwatch.StartNew(); Check(Who(small) == "–", "riesige Seite"); Check(t.ElapsedMilliseconds < 50, "schnell"); GC.KeepAlive(huge);
        }

        // ---------------------------------------------------------------- Verbindung

        private static void Put(string folder, string name, byte[] b) { var f = Path.Combine(folder, name); File.WriteAllBytes(f + ".neu", b); File.Move(f + ".neu", f, true); }
        private static bool Until(Func<bool> done, int ms = 6000) { var t = Stopwatch.StartNew(); while (t.ElapsedMilliseconds < ms) { if (done()) return true; Thread.Sleep(20); } return done(); }

        private static void Talking(string folder)
        {
            folder = Path.Combine(folder, "a"); var b = new Bridge(folder) { Open = true }; b.Start(); Thread.Sleep(100); Check(b.Stand == null && !b.State.Running && b.Problem == "", "ohne Ordner: ruhig"); Directory.CreateDirectory(folder);
            var port = 20000 + Environment.ProcessId % 20000; var web = new HttpListener(); web.Prefixes.Add("http://127.0.0.1:" + port + "/"); web.Start(); var got = new List<string>(); var say = "ruhig\t0.000\t\t0";
            var th = new Thread(() => { try { while (true) { var c = web.GetContext(); var body = new StreamReader(c.Request.InputStream).ReadToEnd(); lock (got) got.Add(c.Request.HttpMethod + " " + c.Request.Url.AbsolutePath + " " + c.Request.Headers["X-ScoutIQ-Spiel"] + " " + body); var o = Encoding.UTF8.GetBytes(say); c.Response.OutputStream.Write(o); c.Response.Close(); } } catch (Exception) { } }) { IsBackground = true }; th.Start();
            Put(folder, "verbindung.txt", Encoding.UTF8.GetBytes("127.0.0.1:" + port + "\nabc\nC:\\ScoutIQ.exe\n")); Check(Until(() => b.State.Running && b.State.Mode == "ruhig"), "verbunden"); Check(b.Program == "C:\\ScoutIQ.exe", "Programm"); lock (got) Check(got.All(g => g.StartsWith("GET /api/spiel/stand abc")), "fragt mit Schlüssel: " + got[0]);
            say = "laedt\t0.420\tLiest die Spieler\t0"; Check(Until(() => b.State.Mode == "laedt" && Math.Abs(b.State.Share - .42) < .001 && b.State.Text == "Liest die Spieler"), "Fortschritt"); b.Wish("merk 11"); Check(Until(() => { lock (got) return got.Contains("POST /api/spiel/wunsch abc merk 11"); }), "Wunsch kommt an");
            Put(folder, "spieler.gz", Pack(Players(People))); Put(folder, "listen.gz", Pack(Encoding.UTF8.GetBytes(ListText))); Check(Until(() => b.Stand?.Count == 9 && b.Lists.Club == "Mein Verein"), "Daten da"); var v = b.Version; Thread.Sleep(1700); Check(b.Version == v, "ohne Neues bleibt es ruhig");
            File.WriteAllBytes(Path.Combine(folder, "spieler.gz"), new byte[] { 1, 2, 3 }); Check(Until(() => b.Problem != ""), "kaputte Datei gemeldet"); Check(b.Stand.Count == 9, "alter Stand bleibt"); Put(folder, "spieler.gz", Pack(Players(People.Take(3), "2027-08-01"))); Check(Until(() => b.Stand.Date == "2027-08-01" && b.Problem == ""), "neuer Stand");
            web.Stop(); Check(Until(() => !b.State.Running, 9000), "ScoutIQ beendet"); b.Wish("merk 12"); Check(Until(() => b.Note.Contains("läuft nicht")), "Wunsch ohne ScoutIQ: Hinweis"); b.Launch(); Check(b.Note.Contains("finde ScoutIQ nicht"), "Programm fehlt: " + b.Note);
            Put(folder, "verbindung.txt", Encoding.UTF8.GetBytes("example.com:80\nabc\nx\n")); Thread.Sleep(1000); b.Wish("laden"); Check(Until(() => b.Note.Contains("läuft nicht")), "fremde Adresse nie"); b.Dispose();
        }

        // ---------------------------------------------------------------- Fenster

        private static VisualElement El(float x, float y, float w, float h, string text = null, params VisualElement[] kids) { var e = text == null ? new VisualElement() : new Label { text = text, pickingMode = PickingMode.Ignore }; e.worldBound = new Rect(x, y, w, h); foreach (var k in kids) e.Add(k); return e; }

        private static void Window(string folder, string picture)
        {
            folder = Path.Combine(folder, "b"); Directory.CreateDirectory(folder); Put(folder, "verbindung.txt", Encoding.UTF8.GetBytes("127.0.0.1:1\nabc\n\n")); var b = new Bridge(folder); b.Start(); var file = new ConfigFile(); var s = new Settings(file); var ui = new ScoutWindow(IntPtr.Zero) { enabled = false }; var probe = Path.Combine(folder, "probe.txt"); ScoutOverlay.Start(s, b, ui, probe);
            /* Das Spiel: eine Tabelle mit zwei Zeilen, halb so groß wie der Bildschirm gerechnet (die Oberfläche hat eigene Einheiten) */
            var panel = new IPanel(); panel.visualTree.worldBound = new Rect(0, 0, 960, 540); var button = El(400, 60, 60, 20); button.name = "Weiter"; var root = El(0, 0, 960, 540, null, button, El(10, 100, 300, 20, null, El(10, 100, 100, 20, null, El(12, 102, 80, 16, "Lindqvist, Anton")), El(110, 100, 60, 20, null, El(112, 102, 40, 16, "€1,2 Mio."))), El(10, 120, 300, 20, null, El(10, 120, 100, 20, null, El(12, 122, 80, 16, "J. Petersen")), El(110, 120, 60, 20, null, El(112, 122, 40, 16, "31"))));
            root.pickingMode = PickingMode.Ignore; panel.visualTree.Add(root); UnityEngine.Object.All.Clear(); UnityEngine.Object.All.Add(new UIDocument { rootVisualElement = root, panelSettings = new PanelSettings { name = "Haupt", sortingOrder = 1 } });
            void Frame(int n = 1) { for (var i = 0; i < n; i++) { Time.realtimeSinceStartup += 0.02f; ScoutOverlay.Tick(); foreach (UIDocument d in UnityEngine.Object.All) d.rootVisualElement.panel.visualTree.Layout(); GUI.Log.Clear(); if (ui.enabled) ScoutOverlay.Draw(); } }
            void Key(bool shift = false) { Input32.Keys.Add(0x76); if (shift) Input32.Keys.Add(0x10); Frame(3); Input32.Keys.Clear(); Frame(2); } void Move(float x, float y, int frames = 40) { Input32.X = x; Input32.Y = y; Frame(frames); }
            bool Sees(string t) => GUI.Log.Any(x => x.text != null && x.text.Contains(t)); (float x, float y) Where(string t) { var q = GUI.Log.FirstOrDefault(x => x.text != null && x.text == t); return (q.rect.x + q.rect.width / 2, q.rect.y + q.rect.height / 2); }
            void Press(string t) { var (x, y) = Where(t); if (x == 0) { Check(false, "nicht da: " + t); return; } Input32.X = x; Input32.Y = y; Frame(2); Input32.Keys.Add(1); Frame(2); Input32.Keys.Clear(); Frame(3); } VisualElement Shield() { for (var i = 0; i < panel.visualTree.childCount; i++) if (panel.visualTree.ElementAt(i).name == "ScoutIQ") return panel.visualTree.ElementAt(i); return null; }

            Frame(20); Check(!ui.enabled && Shield() == null, "am Anfang zu"); Key(); Check(ui.enabled && Sees("Noch keine Daten."), "F7 öffnet, ohne Daten erklärt es sich"); Put(folder, "spieler.gz", Pack(Players(People))); Put(folder, "listen.gz", Pack(Encoding.UTF8.GetBytes(ListText))); Check(Until(() => b.Stand != null && b.Lists.Club != ""), "Daten"); Frame(2); Check(Sees("Zeig im Spiel auf einen Spielernamen."), "Hinweis"); Check(Sees("ScoutIQ ist aus"), "Zustand");
            var sh = Shield(); Check(sh != null && sh.style.position.value == Position.Absolute && panel.visualTree.ElementAt(panel.visualTree.childCount - 1) == sh, "Fläche liegt zuoberst"); var back = GUI.Log[0].rect; Check(Math.Abs(sh.worldBound.x * 2 - back.x) < 1 && Math.Abs(sh.worldBound.width * 2 - back.width) < 1 && Math.Abs(sh.worldBound.height * 2 - back.height) < 1, "genau unter dem Fenster");

            Move(100, 220, 5); Check(!Sees("Anton Lindqvist"), "erst stehen bleiben"); Frame(30); Check(Sees("Anton Lindqvist") && Sees("KAUFEN") && Sees("€1,5 Mio.") && Sees("+€840 Tsd.") && Sees("Merken"), "Spieler unter der Maus"); if (picture != null) Save("karte");
            Move(240, 260); Check(Sees("Jan Petersen") && Sees("Hafen SV") && Sees("So heißen 2 Spieler. Das ist Nummer 1."), "zweite Zeile, richtiger Petersen"); Press("Anderer"); Check(Sees("FC Nordhafen"), "der andere"); Move(700, 900, 80); Check(Sees("FC Nordhafen"), "auf leerer Fläche bleibt er stehen");
            Check(Sees("Nur Grunddaten") && Sees("Jetzt bewerten") && !Sees("Fairer Wert"), "ohne Bewertung keine erfundenen Werte"); Press("Festhalten"); Move(100, 220); Check(!Sees("Anton Lindqvist"), "festgehalten"); Press("Festgehalten"); Move(100, 220); Check(Sees("Anton Lindqvist"), "wieder frei"); Press("Name kopieren"); Check(GUIUtility.systemCopyBuffer == "Anton Lindqvist" && Sees("Kopiert."), "kopiert"); Press("Merken"); Check(Until(() => b.Note != ""), "Antwort"); Frame(3);

            foreach (var (tab, sees) in new[] { ("Kader", "Marko Đurić"), ("Kaufen", "Gewinn +€840 Tsd."), ("Talente", "mit 24: 14,5"), ("Merkliste", "Sein Vertrag läuft bald aus."), ("Mehr", "Größe des Fensters") }) { Press(tab); Check(Sees(sees), tab); if (picture != null) Save(tab.ToLowerInvariant()); }
            Press("+"); Check(Sees("110 %"), "größer: " + s.Scale.Value); Press("–"); Press("Merkliste"); Check(Sees("Nicht mehr dabei"), "gemerkter Spieler fehlt im Spiel"); Press("Kaufen"); Check(Sees("Seite 1 von 3"), "Seiten"); Press("Weiter"); Check(Sees("Seite 2 von 3"), "blättern"); Press("ST"); Check(Sees("Anton Lindqvist") && !Sees("Jan Petersen"), "Position gewählt"); Press("Anton Lindqvist"); Check(Sees("Zurück zur Liste") && Sees("Festgehalten"), "aus der Liste geöffnet"); Move(240, 260); Check(Sees("Anton Lindqvist"), "bleibt stehen"); Press("Zurück zur Liste"); Check(Sees("Schnäppchen"), "zurück"); Press("Schnäppchen"); Check(Sees("Für dein Budget lohnt sich hier gerade niemand."), "leere Liste erklärt"); Press("Kader"); Press("Halten 1"); Check(!Sees("Marko Đurić") && Sees("Oskar van der Berg"), "Kader gefiltert"); Press("Oskar van der Berg"); Check(Sees("HALTEN") && Sees("Mindestpreis") && !Sees("Merken"), "eigener Spieler"); if (picture != null) Save("eigener");
            Put(folder, "spieler.gz", Pack(Players(People.Select(x => x.Replace("HALTEN", "NEU BESETZEN")), "2027-08-01"))); Check(Until(() => b.Stand.Date == "2027-08-01"), "neuer Stand"); Frame(3); Check(Sees("NEU BESETZEN") && Sees("Oskar van der Berg") && Sees("Stand 1.8.2027"), "die offene Karte wechselt mit"); Put(folder, "spieler.gz", Pack(Players(People.Take(3), "2027-09-01"))); Until(() => b.Stand.Date == "2027-09-01"); Frame(3); Check(Sees("Zeig im Spiel"), "Spieler verschwunden");

            var old = Where("Scout"); Input32.X = old.x; Input32.Y = old.y; Frame(2); var saves = 0; s.Changed += () => saves++; Input32.Keys.Add(1); Frame(2); for (var i = 0; i < 20; i++) { Input32.X -= 20; Input32.Y += 5; Frame(); } var now = Where("Scout"); Check(Math.Abs(now.x - old.x + 400) < 3 && Math.Abs(now.y - old.y - 100) < 3 && saves == 0, "verschoben: " + (now.x - old.x) + "/" + (now.y - old.y)); Input32.Keys.Clear(); Frame(3); back = GUI.Log[0].rect; sh = Shield(); Check(saves == 2 && Math.Abs(sh.worldBound.x * 2 - back.x) < 1 && Math.Abs(sh.worldBound.y * 2 - back.y) < 1, "die Fläche wandert mit");
            var top = El(0, 0, 960, 540); panel.visualTree.Add(top); Frame(160); Check(panel.visualTree.ElementAt(panel.visualTree.childCount - 1) == Shield(), "das Spiel öffnet etwas darüber: Fläche wieder zuoberst"); top.RemoveFromHierarchy(); var second = new IPanel(); second.visualTree.worldBound = new Rect(0, 0, 1920, 1080); var sroot = El(0, 0, 1920, 1080); second.visualTree.Add(sroot); UnityEngine.Object.All.Add(new UIDocument { rootVisualElement = sroot, panelSettings = new PanelSettings { sortingOrder = 9 } }); Frame(200); Check(second.visualTree.childCount == 2, "neue Ebene bekommt auch eine Fläche"); UnityEngine.Object.All.RemoveAt(1); Frame(200); Check(second.visualTree.childCount == 1, "alte Ebene aufgeräumt");
            Input32.X = 100; Input32.Y = 220; Key(true); Check(Sees("Aufgeschrieben") && File.ReadAllText(probe).Contains("„Lindqvist, Anton“") && File.ReadAllText(probe).Contains("Ebene „Haupt“"), "Fehlersuche"); Key(); Check(!ui.enabled && Shield() == null, "F7 schließt und räumt auf"); Key(true); Check(ui.enabled && Sees("Aufgeschrieben"), "Fehlersuche bei geschlossenem Fenster"); Frame(400); Check(!ui.enabled, "Hinweis endet"); Input32.Focus = false; Key(); Check(!ui.enabled, "anderes Fenster vorne"); Input32.Focus = true;

            /* Versionen, in denen etwas fehlt */
            IStyle.NoPosition = true; Key(); Frame(300); Check(Shield() == null && Sees("Das Fenster kann in dieser Version keine Klicks abfangen"), "ohne Fläche: nichts verschoben, Klicks aus"); Move(100, 220); Check(Sees("Anton Lindqvist"), "Zeigen geht trotzdem"); Press("Mehr"); Check(!Sees("Größe des Fensters"), "Klick zählt nicht"); s.ClicksAnyway.Value = true; Frame(60); Press("Mehr"); Check(Sees("Größe des Fensters") && !Sees("keine Klicks"), "auf Wunsch doch"); Press("Spieler");
            UnityEngine.Object.Broken = true; Frame(200); Check(Sees("Das Erkennen klappt gerade nicht") || Sees("Anton Lindqvist"), "Oberfläche nicht lesbar"); Press("Spieler"); Frame(5); Check(ui.enabled, "läuft weiter"); var n0 = warnings.Count; Frame(500); Check(warnings.Count == n0, "meldet es nur einmal"); GUI.Broken = true; Frame(5); Check(!ui.enabled && warnings.Last().Contains("IMGUI"), "Zeichnen kaputt: still aus"); GUI.Broken = false;
            if (picture != null) File.WriteAllText(picture, JsonSerializer.Serialize(pictures)); b.Dispose();
        }

        private static readonly Dictionary<string, object> pictures = new Dictionary<string, object>();
        private static void Save(string name)
        {
            var view = (WindowView)typeof(ScoutOverlay).GetField("view", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static).GetValue(null); pictures[name] = Shot(view);
        }
        private static object Shot(WindowView v) => new { h = v.Height, i = v.Items.Select(i => new { x = i.X, y = i.Y, w = i.W, h = i.H, c = i.Color.ToString("x8"), t = i.Text, s = i.Size, b = i.Bold, a = i.Align, r = i.Radius }).ToArray() };

        /* Bilder aller Seiten aus einem echten Auszug: Tests bilder <Ordner> <Datei.json> */
        private static int Pictures(string folder, string file)
        {
            var b = new Bridge(folder); b.Start(); if (!Until(() => b.Stand != null && b.Lists.Club != "", 30000)) return 1; const System.Reflection.BindingFlags F = System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance; Thread.Sleep(500); typeof(Bridge).GetField("state", F).SetValue(b, new LinkState { Running = true, Mode = "ruhig" });
            var v = new WindowView(b, new Settings(new ConfigFile()), (t, size, bold) => MatchPredictor.Tests.Schrift.Breite(t, size, bold)); void Shoot(string n) { v.Build(); pictures[n] = Shot(v); } void Tap(string t) { var i = v.Items.First(x => x.Text == t); v.Hits.First(h => i.X >= h.X - 1 && i.X < h.X + h.W && i.Y >= h.Y && i.Y < h.Y + h.H).Click(); }
            foreach (var (n, l) in new[] { ("kaufen", "Kaufen"), ("kader", "Kader"), ("talente", "Talente"), ("merkliste", "Merkliste"), ("mehr", "Mehr") }) { v.Go(Tab.Player); v.Build(); Tap(l); Shoot(n); if (n == "mehr" || n == "merkliste") continue; var e = b.Lists.Of(n)[0]; v.Go(Tab.Player); v.Point(new Hit { Rows = { b.Stand.ByUid(e.Uid).Row } }); Shoot(n + "-spieler"); }
            File.WriteAllText(file, JsonSerializer.Serialize(pictures)); b.Dispose(); return 0;
        }

        /* Mit einem echten Auszug von ScoutIQ: Tests echt <Ordner> */
        private static int Real(string folder)
        {
            var t = Stopwatch.StartNew(); var before = GC.GetTotalMemory(true); var s = new Stand(Stand.Unpack(File.ReadAllBytes(Path.Combine(folder, "spieler.gz")))); var ms = t.ElapsedMilliseconds; Console.WriteLine(s.Count + " Spieler in " + ms + " ms, " + (GC.GetTotalMemory(true) - before) / 1048576 + " MB"); var f = new Finder(s); int hit = 0, many = 0; t.Restart();
            for (var r = 0; r < s.Count; r += 7) { var p = s.Get(r); var h = f.Find(Box(L(p.Name), L(p.Club), L(((int)(p.Age ?? 0)).ToString()))); if (h != null && s.Get(h.Rows[0]).Uid == p.Uid) hit++; if (h?.Rows.Count > 1) many++; } var n = (s.Count + 6) / 7; Console.WriteLine("wiedergefunden " + hit + " von " + n + ", mehrdeutig " + many + ", je Suche " + (t.Elapsed.TotalMilliseconds / n).ToString("0.000") + " ms"); GC.KeepAlive(s); return hit > n * 0.98 ? 0 : 1;
        }
    }
}
