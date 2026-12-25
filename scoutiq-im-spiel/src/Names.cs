using System;
using System.Collections.Generic;
using System.Text;

namespace ScoutIQ.ImSpiel
{
    /// <summary>Macht aus den Schreibweisen im Spiel vergleichbare Namen: „Müller, Thomas“, „T. Müller“ und „Thomas Müller“</summary>
    internal static class Names
    {
        /* Buchstaben ohne Akzent für U+00C0 bis U+024F */
        private const string Plain = "aaaaaaaceeeeiiiidnooooo ouuuuytsaaaaaaaceeeeiiiidnooooo ouuuuytyaaaaaaccccccccddddeeeeeeeeeegggggggghhhhiiiiiiiiii  jjkkkllllll  llnnnnnnnnnoooooooorrrrrrssssssssttttttuuuuuuuuuuuuwwyyyzzzzzzs               e                oo             uu                            aaiioouuuuuuuuuu aaaa    ggkkoooo  j   gg  nnaa    aaaaeeeeiiiioooorrrruuuusstt  hh      aaeeooooooooyy                            ";

        /// <summary>Klein, ohne Akzente, Wörter mit genau einem Leerzeichen. Alles, was kein Buchstabe und keine Ziffer ist, trennt; Apostrophe fallen weg.</summary>
        public static string Normal(string t)
        {
            var b = new StringBuilder(t.Length); var gap = false;
            foreach (var c in t)
            {
                char x;
                if (c >= 'a' && c <= 'z' || c >= '0' && c <= '9') x = c; else if (c >= 'A' && c <= 'Z') x = (char)(c + 32);
                else if (c >= 0xC0 && c < 0x250) x = Plain[c - 0xC0]; else if (c == '\'' || c == '’' || c == '‘' || c == '`' || c == '´' || c >= 0x300 && c < 0x370) continue;
                else if (c > 0x250 && char.IsLetter(c)) x = char.ToLowerInvariant(c); else x = ' ';
                if (x == ' ') { gap = b.Length > 0; continue; }
                if (gap) { b.Append(' '); gap = false; } b.Append(x);
            }
            return b.ToString();
        }

        /// <summary>Unter diesen Schlüsseln steht ein Spieler im Verzeichnis. Eigene Spieler zusätzlich nur mit Nachnamen.</summary>
        public static void KeysOf(string normal, bool mine, List<string> into)
        {
            into.Clear(); if (normal == "") return; into.Add(normal); var i = normal.IndexOf(' '); if (i < 0) return;
            var rest = normal.Substring(i + 1); var last = normal.Substring(normal.LastIndexOf(' ') + 1); into.Add(normal[0] + ". " + rest); if (last != rest) into.Add(normal[0] + ". " + last);
            if (mine) { into.Add("~" + rest); if (last != rest) into.Add("~" + last); }
        }

        /// <summary>So könnte ein Text aus dem Spiel im Verzeichnis stehen. strong: Vor- und Nachname, das kann kaum etwas anderes sein.</summary>
        public static void KeysFor(string text, List<(string key, bool strong)> into)
        {
            into.Clear(); if (text.Length < 2 || text.Length > 60) return; var comma = text.IndexOf(',');
            if (comma > 0 && text.IndexOf(',', comma + 1) < 0) { Add(text.Substring(comma + 1).Trim(), text.Substring(0, comma).Trim(), into); return; }
            Add(text, "", into);
        }
        private static void Add(string a, string b, List<(string, bool)> into)
        {
            var letters = 0; foreach (var c in a) if (char.IsLetter(c)) letters++; foreach (var c in b) if (char.IsLetter(c)) letters++; if (letters < 2) return;
            var n = Normal(b == "" ? a : a + " " + b); if (n == "") return; var i = n.IndexOf(' '); if (i < 0) { into.Add((n, false)); into.Add(("~" + n, false)); return; }
            into.Add((n, true)); if (i == 1) into.Add((n[0] + ". " + n.Substring(2), n.Length > 4)); else into.Add(("~" + n, false));   // „van Dijk“ beim eigenen Spieler
        }

        /// <summary>
        /// Texte im Spiel enthalten Verweise (\x01…\x02Name\x01) und Auszeichnungen (&lt;b&gt;). Steckt ein Verweis darin, zählt jeder Verweis für sich.
        /// </summary>
        public static void Parts(string raw, List<string> into)
        {
            into.Clear(); if (string.IsNullOrEmpty(raw) || raw.Length > 4000) return; var i = raw.IndexOf('\x02');
            if (i < 0 && raw.IndexOf('<') < 0 && raw.IndexOf('\x01') < 0) { if (raw.Length <= 60) { raw = raw.Trim(); if (raw != "") into.Add(raw); } return; }
            while (i >= 0) { var end = raw.IndexOf('\x01', i); var t = NoTags(end < 0 ? raw.Substring(i + 1) : raw.Substring(i + 1, end - i - 1)); if (t != "") into.Add(t); i = end < 0 ? -1 : raw.IndexOf('\x02', end); }
            if (into.Count == 0) { var t = NoTags(raw.Replace("\x01", "").Replace("\x02", "")); if (t != "" && t.Length <= 60) into.Add(t); }
        }
        private static string NoTags(string t)
        {
            if (t.IndexOf('<') < 0) return t.Trim(); var b = new StringBuilder(t.Length); var tag = false;
            for (var i = 0; i < t.Length; i++) { var c = t[i]; if (tag) { if (c == '>') tag = false; } else if (c == '<' && t.IndexOf('>', i) > 0) tag = true; else b.Append(c); }
            return b.ToString().Trim();
        }

        public static ulong Hash(string t) { var h = 14695981039346656037UL; foreach (var c in t) { h ^= c; h *= 1099511628211UL; } return h; }
    }
}
