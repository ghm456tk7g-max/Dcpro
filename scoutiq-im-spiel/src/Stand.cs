using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Text;

namespace ScoutIQ.ImSpiel
{
    /// <summary>Ein Spieler, wie ScoutIQ ihn bewertet hat. null heißt: ScoutIQ kennt den Wert nicht. Er wird dann als „–“ gezeigt und nie geschätzt.</summary>
    internal sealed class Player
    {
        public int Row, Uid, Groups; public string Name, Position, Club, League, Nation, ContractEnd, Role, Level, Rank, Kind, LoanFrom, Safety, Verdict, Advice;
        public double? Age, Value, Wage, Minutes, Rating, Season, Suits, Talent, At24, Strength, Fair, Price, MaxBid, Gain;
        public List<(char sign, string text)> Reasons = new List<(char, string)>();
        /// <summary>Hat ScoutIQ ihn durchgerechnet? Für die übrigen gibt es nur Grunddaten.</summary>
        public bool Rated => Verdict != "";
        public bool Mine => Kind == "mein" || Kind == "jugend";
    }

    /// <summary>
    /// Alle Spieler aus „spieler.gz“. Die Datei bleibt als Bytes im Speicher, gelesen wird nur die Zeile, die gerade gebraucht wird:
    /// 60.000 Spieler kosten so rund 25 MB statt mehrerer hundert. Nach dem Laden ändert sich hier nichts mehr.
    /// </summary>
    internal sealed class Stand
    {
        public readonly string Date; public int Count => starts.Length;
        private readonly byte[] data; private readonly int[] starts; private readonly Dictionary<string, int> columns = new Dictionary<string, int>();
        private readonly Dictionary<int, int> byUid; private readonly Dictionary<ulong, int> first = new Dictionary<ulong, int>(); private readonly List<(int row, int next)> chain = new List<(int, int)>(); private readonly HashSet<ulong> places = new HashSet<ulong>();

        public Stand(byte[] b)
        {
            data = b; var lines = new List<int>(); for (int i = 0, s = 0; i < b.Length; i++) if (b[i] == '\n') { if (i > s) lines.Add(s); s = i + 1; }
            var head = lines.Count > 1 ? Line(lines[0]) : new[] { "" }; if (head[0] != "ScoutIQ-Spieler 1") throw new InvalidDataException("Der Auszug passt nicht zu diesem Plugin. Hol beide aus derselben ScoutIQ-Fassung.");
            Date = head.Length > 1 ? head[1] : ""; var names = Line(lines[1]); for (var i = 0; i < names.Length; i++) columns[names[i]] = i;
            foreach (var need in new[] { "uid", "name", "verein", "art" }) if (!columns.ContainsKey(need)) throw new InvalidDataException("Im Auszug fehlt die Spalte „" + need + "“.");
            starts = lines.GetRange(2, lines.Count - 2).ToArray(); byUid = new Dictionary<int, int>(starts.Length); var keys = new List<string>(); int cu = columns["uid"], cn = columns["name"], ca = columns["art"], cv = columns["verein"], cl = columns.TryGetValue("liga", out var x) ? x : cv, cna = columns.TryGetValue("nation", out x) ? x : cv;
            for (var r = 0; r < starts.Length; r++)
            {
                var f = Line(starts[r]); if (f.Length <= cn || !int.TryParse(f[cu], NumberStyles.None, CultureInfo.InvariantCulture, out var uid)) continue; byUid[uid] = r;
                Names.KeysOf(Names.Normal(f[cn]), ca < f.Length && f[ca] != "", keys);
                foreach (var k in keys) { var h = Names.Hash(k); chain.Add((r, first.TryGetValue(h, out var n) ? n : -1)); first[h] = chain.Count - 1; }
                foreach (var c in new[] { cv, cl, cna }) if (c < f.Length && f[c] != "") places.Add(Names.Hash(Names.Normal(f[c])));
            }
        }

        private string[] Line(int s) { var e = Array.IndexOf(data, (byte)'\n', s); return Encoding.UTF8.GetString(data, s, (e < 0 ? data.Length : e) - s).Split('\t'); }

        /// <summary>Zeilen der Spieler, die unter diesem Schlüssel stehen</summary>
        public void Find(string key, List<int> into) { if (first.TryGetValue(Names.Hash(key), out var i)) for (; i >= 0; i = chain[i].next) if (!into.Contains(chain[i].row)) into.Add(chain[i].row); }
        /// <summary>Ist das ein Verein, eine Liga oder ein Land? „Santos“ meint dann nicht den Spieler.</summary>
        public bool IsPlace(string normal) => places.Contains(Names.Hash(normal));
        public Player ByUid(int uid) => byUid.TryGetValue(uid, out var r) ? Get(r) : null;

        public Player Get(int row)
        {
            var f = Line(starts[row]); string T(string c) => columns.TryGetValue(c, out var i) && i < f.Length ? f[i] : ""; double? N(string c) => double.TryParse(T(c), NumberStyles.Float, CultureInfo.InvariantCulture, out var v) ? v : (double?)null;
            var p = new Player
            {
                Row = row, Uid = (int)(N("uid") ?? 0), Groups = (int)(N("gruppen") ?? 0), Name = T("name"), Position = T("pos"), Club = T("verein"), League = T("liga"), Nation = T("nation"), ContractEnd = T("vertrag"), Role = T("rolle"), Level = T("stufe"), Rank = T("platz"), Kind = T("art"), LoanFrom = T("leihe"), Safety = T("sicher"), Verdict = T("urteil"), Advice = T("tun"),
                Age = N("alter"), Value = N("wert"), Wage = N("gehalt"), Minutes = N("min"), Rating = N("note"), Season = N("saison"), Suits = N("eignung"), Talent = N("talent"), At24 = N("mit24"), Strength = N("leistung"), Fair = N("fair"), Price = N("preis"), MaxBid = N("max"), Gain = N("gewinn"),
            };
            foreach (var g in T("gruende").Split('\x1f')) if (g.Length > 1) p.Reasons.Add((g[0], g.Substring(1)));
            return p;
        }

        public static byte[] Unpack(byte[] gz)
        {
            /* Die letzten vier Bytes nennen die Länge. Nur als Richtwert für den Speicher, gelesen wird bis zum Ende */
            var size = gz.Length > 18 ? BitConverter.ToInt32(gz, gz.Length - 4) : 0; using var o = new MemoryStream(size > 0 && size < 200_000_000 ? size : 0);
            using (var z = new GZipStream(new MemoryStream(gz), CompressionMode.Decompress)) z.CopyTo(o); return o.Length == o.Capacity ? o.GetBuffer() : o.ToArray();
        }
    }

    internal struct Entry { public int Uid; public string Badge, Main, Sub, Note; }

    /// <summary>Die Listen für die Reiter aus „listen.gz“, dazu Vereinsfarbe und Merkliste</summary>
    internal sealed class Lists
    {
        public string Date = "", Club = "", Unit = "woche"; public bool Expert; public uint Accent = 0x4366F2FF, OnAccent = 0xFFFFFFFF, Link = 0x8FA3F7FF; public string[] Groups = new string[0];
        public readonly HashSet<int> Marked = new HashSet<int>(); public readonly Dictionary<string, List<Entry>> All = new Dictionary<string, List<Entry>>();
        public List<Entry> Of(string key) => All.TryGetValue(key, out var l) ? l : Empty; private static readonly List<Entry> Empty = new List<Entry>();

        public Lists() { }
        public Lists(string text)
        {
            var lines = text.Split('\n'); if (!lines[0].StartsWith("ScoutIQ-Listen 1\t")) throw new InvalidDataException("Der Auszug passt nicht zu diesem Plugin. Hol beide aus derselben ScoutIQ-Fassung."); Date = lines[0].Split('\t')[1]; List<Entry> list = null;
            foreach (var line in lines)
            {
                var f = line.Split('\t'); if (f.Length < 2) continue; var v = f[1];
                switch (f[0])
                {
                    case "verein": Club = v; break; case "einheit": Unit = v; break; case "experte": Expert = v == "1"; break; case "gruppen": Groups = v.Split(','); break;
                    case "farbe": Accent = Hex(v, Accent); break; case "auf": OnAccent = Hex(v, OnAccent); break; case "link": Link = Hex(v, Link); break;
                    case "gemerkt": foreach (var u in v.Split(',')) if (int.TryParse(u, out var n)) Marked.Add(n); break;
                    case "liste": All[v] = list = new List<Entry>(); break;
                    case "z": if (list != null && f.Length >= 6 && int.TryParse(v, out var uid)) list.Add(new Entry { Uid = uid, Badge = f[2], Main = f[3], Sub = f[4], Note = f[5] }); break;
                }
            }
        }
        private static uint Hex(string t, uint or) => t.Length == 7 && t[0] == '#' && uint.TryParse(t.Substring(1), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var v) ? v << 8 | 255 : or;
    }

    /// <summary>Zahlen, Geld und Daten wie in ScoutIQ</summary>
    internal static class Format
    {
        private static readonly NumberFormatInfo De = new NumberFormatInfo { NumberDecimalSeparator = ",", NumberGroupSeparator = ".", NegativeSign = "−" };
        private static string Fixed(double v, int digits) => Math.Round(v, digits, MidpointRounding.AwayFromZero).ToString("N" + digits, De);
        public static string Number(double? v, int digits = 0) => v is double x ? Fixed(x, digits) : "–";
        public static string Money(double? v)
        {
            if (!(v is double x)) return "–"; var a = Math.Abs(x); var s = x < 0 ? "−€" : "€";
            if (a >= 999500) { var m = a / 1e6; var t = Fixed(m, m >= 100 ? 0 : m >= 10 ? 1 : 2); if (m < 10) t = t.TrimEnd('0').TrimEnd(','); return s + t + " Mio."; }
            return a >= 9995 ? s + Fixed(a / 1e3, 0) + " Tsd." : s + Fixed(a, 0);
        }
        public static string Signed(double? v) => v is double x && x > 0 ? "+" + Money(v) : Money(v);
        public static string Wage(double? v, string unit) => v is double x ? Money(x / (unit == "woche" ? 52 : unit == "monat" ? 12 : 1)) + (unit == "woche" ? " p. W." : unit == "monat" ? " p. M." : " p. J.") : "–";
        /// <summary>„2027-07-01“ oder „20270701“ → „1.7.2027“</summary>
        public static string Date(string d) { d = d.Replace("-", ""); return d.Length == 8 && int.TryParse(d, out var n) && n > 0 ? n % 100 + "." + n / 100 % 100 + "." + n / 10000 : "–"; }
    }
}
