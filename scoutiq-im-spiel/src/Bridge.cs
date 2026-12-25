using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading;
using MatchPredictor;

namespace ScoutIQ.ImSpiel
{
    /// <summary>Was ScoutIQ gerade tut. Ändert sich nie, bei Neuigkeiten kommt ein neues Objekt.</summary>
    internal sealed class LinkState { public bool Running; public string Mode = "aus", Text = ""; public float Share; }

    /// <summary>
    /// Verbindung zu ScoutIQ. Alles läuft in einem eigenen Thread, damit das Spiel nie wartet: Dateien lesen, nachfragen, Wünsche schicken.
    /// Es geht nur um diesen PC: gelesen wird aus einem Ordner, gesprochen nur mit 127.0.0.1.
    /// </summary>
    internal sealed class Bridge : IDisposable
    {
        private readonly string folder; private readonly HttpClient web; private readonly ConcurrentQueue<string> wishes = new ConcurrentQueue<string>(); private readonly AutoResetEvent wake = new AutoResetEvent(false);
        private volatile Stand stand; private volatile Lists lists = new Lists(); private volatile LinkState state = new LinkState(); private volatile string problem = "", program = "", note = ""; private volatile bool open, stop; private int version;
        private DateTime playersSeen, listsSeen, linkSeen, noteUntil; private string address = "", key = "";

        public Stand Stand => stand; public Lists Lists => lists; public LinkState State => state;
        /// <summary>Warum gibt es keine Daten? Leer, wenn alles gut ist.</summary>
        public string Problem => problem;
        /// <summary>Antwort auf den letzten Wunsch</summary>
        public string Note => note;
        public string Program => program;
        /// <summary>Zählt bei jeder Neuigkeit hoch</summary>
        public int Version => Volatile.Read(ref version);
        /// <summary>Ist das Fenster offen? Dann wird öfter nachgefragt.</summary>
        public bool Open { set { if (open == value) return; open = value; wake.Set(); } }

        public Bridge(string folder)
        {
            this.folder = folder == "" ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ScoutIQ 2", "Im Spiel") : folder;
            web = new HttpClient(new SocketsHttpHandler { UseProxy = false, AllowAutoRedirect = false, ConnectTimeout = TimeSpan.FromSeconds(2) }) { Timeout = TimeSpan.FromSeconds(4) };
        }

        public void Start() => new Thread(Loop) { IsBackground = true, Name = "ScoutIQ", Priority = ThreadPriority.BelowNormal }.Start();
        public void Dispose() { stop = true; wake.Set(); }

        /// <summary>Bittet ScoutIQ um etwas: „merk 123“, „entmerk 123“, „bewerte 123“ oder „laden“</summary>
        public void Wish(string w) { Quiet(); wishes.Enqueue(w); wake.Set(); }

        private void Loop()
        {
            var ask = DateTime.MinValue;
            while (!stop)
            {
                try
                {
                    Files(); var now = DateTime.UtcNow; if (note != "" && now > noteUntil) { note = ""; News(); }
                    while (wishes.TryDequeue(out var w)) { var ok = Send(HttpMethod.Post, "wunsch", w); Tell(ok ? w == "laden" ? "ScoutIQ liest den Spielstand." : w.StartsWith("bewerte") ? "ScoutIQ rechnet. Das dauert ein paar Sekunden." : "" : "ScoutIQ läuft nicht. Starte es unter „Mehr“, dann klappt es."); ask = now; }
                    if (now - ask >= TimeSpan.FromSeconds(open ? 1.5 : 8)) { ask = now; Send(HttpMethod.Get, "stand", null); }
                }
                catch (Exception e) { Trouble(e.Message); }
                wake.WaitOne(open ? 700 : 2500);
            }
        }
        private void News() => Interlocked.Increment(ref version);
        private void Tell(string t) { note = t; noteUntil = DateTime.UtcNow.AddSeconds(12); News(); }
        /// <summary>Nimmt den letzten Hinweis weg</summary>
        public void Quiet() => note = "";
        private void Trouble(string t) { if (problem == t) return; problem = t; if (t != "") Log.Warn("Daten von ScoutIQ: " + t); News(); }

        // ------------------------------------------------------------------ Dateien

        private void Files()
        {
            var link = Path.Combine(folder, "verbindung.txt");
            if (Newer(link, ref linkSeen)) { var l = Encoding.UTF8.GetString(Read(link)).Split('\n'); if (l.Length >= 3) { address = l[0].Trim(); key = l[1].Trim(); program = l[2].Trim(); News(); } }
            var file = Path.Combine(folder, "listen.gz"); if (Newer(file, ref listsSeen)) { lists = new Lists(Encoding.UTF8.GetString(Stand.Unpack(Read(file)))); News(); }
            file = Path.Combine(folder, "spieler.gz"); if (Newer(file, ref playersSeen)) { var watch = Stopwatch.StartNew(); stand = new Stand(Stand.Unpack(Read(file))); Log.Info(stand.Count + " Spieler gelesen, Stand " + stand.Date + ", in " + watch.ElapsedMilliseconds + " ms"); Quiet(); News(); }
            Trouble("");
        }
        private static bool Newer(string f, ref DateTime seen) { if (!File.Exists(f)) return false; var t = File.GetLastWriteTimeUtc(f); if (t == seen) return false; seen = t; return true; }
        /* ScoutIQ darf die Datei jederzeit austauschen, auch während wir lesen */
        private static byte[] Read(string f) { using var s = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete); var b = new byte[s.Length]; var n = 0; while (n < b.Length) { var k = s.Read(b, n, b.Length - n); if (k <= 0) break; n += k; } return b; }

        // ------------------------------------------------------------------ Nachfragen

        private bool Send(HttpMethod how, string what, string body)
        {
            var next = new LinkState(); var ok = false;
            if (Port(address))
                try
                {
                    using var q = new HttpRequestMessage(how, "http://" + address + "/api/spiel/" + what); q.Headers.Add("X-ScoutIQ-Spiel", key); if (body != null) q.Content = new StringContent(body);
                    using var a = web.Send(q); using var r = new StreamReader(a.Content.ReadAsStream(), Encoding.UTF8); var t = r.ReadToEnd().Split('\t'); ok = a.IsSuccessStatusCode && t.Length >= 3;
                    if (ok) { float.TryParse(t[1], NumberStyles.Float, CultureInfo.InvariantCulture, out var share); next = new LinkState { Running = true, Mode = t[0], Share = share, Text = t[2] }; }
                }
                catch (Exception e) when (e is HttpRequestException || e is OperationCanceledException || e is IOException) { }
            var old = state; if (old.Running != next.Running || old.Mode != next.Mode || old.Share != next.Share || old.Text != next.Text) { state = next; News(); }
            return ok;
        }
        /* Nur dieser PC, nie eine andere Adresse */
        private static bool Port(string a) => a.StartsWith("127.0.0.1:") && int.TryParse(a.Substring(10), NumberStyles.None, CultureInfo.InvariantCulture, out var p) && p > 0 && p < 65536;

        /// <summary>Startet ScoutIQ über den Explorer. So zählt Steam es nicht zum Spiel.</summary>
        public void Launch()
        {
            var p = program; if (p == "" || !p.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) || p.IndexOf('"') >= 0 || !File.Exists(p)) { Tell("Ich finde ScoutIQ nicht. Starte es einmal selbst."); return; }
            try { Process.Start(new ProcessStartInfo("explorer.exe", "\"" + p + "\"") { UseShellExecute = false })?.Dispose(); Tell("ScoutIQ startet."); } catch (Exception e) { Tell("ScoutIQ lässt sich nicht starten: " + e.Message); }
        }
    }
}
