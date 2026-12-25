using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using UnityEngine;

namespace MatchPredictor
{
    internal struct DrawItem { public float X, Y, W, H, Radius; public uint Color; public string Text; public int Size; public bool Bold; public int Align; /* 0 links, 1 mitte, 2 rechts */ }
    internal struct HitArea { public float X, Y, W, H; public Action Click; }

    /// <summary>Ein Fenster als Liste von Rechtecken und Texten. Kennt Unity nicht. Auch „ScoutIQ im Spiel“ benutzt es.</summary>
    internal abstract class Board
    {
        public readonly List<DrawItem> Items = new List<DrawItem>();
        public readonly List<HitArea> Hits = new List<HitArea>();
        public float Height { get; protected set; }
        protected readonly Func<string, int, bool, float> measure;
        protected Board(Func<string, int, bool, float> measure) { this.measure = measure; }

        protected void Fill(float x, float y, float w, float h, uint c, float radius) => Items.Add(new DrawItem { X = x, Y = y, W = w, H = h, Color = c, Radius = radius });
        protected void Text(float x, float y, float w, float h, string t, int size, uint c, bool bold, int align, bool cut = false)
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
    }

    /// <summary>
    /// Zeichnet eine fertige Liste mit IMGUI. Alles wird einmal angelegt und wieder benutzt: kein Müll für den Speicher.
    /// Set und Measure nur in OnGUI rufen: Schriftbreiten misst Unity sicher nur dort.
    /// </summary>
    internal sealed class Painter
    {
        private readonly Dictionary<(int size, bool bold, int align), GUIStyle> styles = new Dictionary<(int, bool, int), GUIStyle>();
        private readonly List<(Rect rect, Color color, float radius, GUIContent content, GUIStyle style)> ready = new List<(Rect, Color, float, GUIContent, GUIStyle)>();
        private readonly Dictionary<(string, int, bool), float> widths = new Dictionary<(string, int, bool), float>();
        private GUIContent probe; private Texture2D white; private bool rounded = true; private int count; private float scale = 1;

        /// <summary>Bildpunkte je Einheit des Fensters</summary>
        public float Scale { get => scale; set { if (scale != value) { widths.Clear(); scale = value; } } }

        public void Set(IEnumerable<DrawItem> items, float x, float y)
        {
            var f = scale; var n = 0;
            foreach (var i in items)
            {
                var rect = new Rect(x + i.X * f, y + i.Y * f, i.W * f, i.H * f); var color = new Color((i.Color >> 24) / 255f, (i.Color >> 16 & 255) / 255f, (i.Color >> 8 & 255) / 255f, (i.Color & 255) / 255f);
                /* GUIContent wiederverwenden: Jedes neue Objekt müsste das Spiel wieder wegräumen */
                var content = n < ready.Count ? ready[n].content : null; if (i.Text != null) { content ??= new GUIContent(); if (content.text != i.Text) content.text = i.Text; }
                var entry = (rect, color, i.Radius * f, content, i.Text == null ? null : Style((int)Math.Round(i.Size * f), i.Bold, i.Align));
                if (n < ready.Count) ready[n] = entry; else ready.Add(entry); n++;
            }
            count = n;
        }

        [MethodImpl(MethodImplOptions.NoInlining)] public void Draw()
        {
            if (white == null) white = Texture2D.whiteTexture;
            var old = GUI.color;
            for (var i = 0; i < count; i++)
            {
                var (rect, color, radius, content, style) = ready[i];
                if (style != null) { GUI.color = color; style.Draw(rect, content, false, false, false, false); continue; }
                if (rounded && radius >= 1) try { GUI.color = Color.white; DrawRound(rect, color, radius); continue; } catch (Exception) { rounded = false; }  // fehlt in manchen Spielen: dann eckig
                GUI.color = color; GUI.DrawTexture(rect, white);
            }
            GUI.color = old;
        }

        /* Eigene Methode: Fehlt die Unity-Funktion ganz, scheitert nur dieser Aufruf und nicht das ganze Zeichnen */
        [MethodImpl(MethodImplOptions.NoInlining)] private void DrawRound(Rect rect, Color color, float radius) => GUI.DrawTexture(rect, white, ScaleMode.StretchToFill, true, 0, color, 0, radius);

        private GUIStyle Style(int size, bool bold, int align)
        {
            size = Math.Max(8, size); if (styles.TryGetValue((size, bold, align), out var s)) return s;
            s = new GUIStyle { fontSize = size, fontStyle = bold ? FontStyle.Bold : FontStyle.Normal, alignment = align == 1 ? TextAnchor.MiddleCenter : align == 2 ? TextAnchor.MiddleRight : TextAnchor.MiddleLeft, clipping = TextClipping.Overflow, wordWrap = false, richText = false };
            var state = s.normal; state.textColor = Color.white; return styles[(size, bold, align)] = s;
        }

        public float Measure(string text, int size, bool bold)
        {
            if (text == "") return 0; if (widths.TryGetValue((text, size, bold), out var w)) return w;
            if (widths.Count > 4000) widths.Clear();
            probe ??= new GUIContent(); probe.text = text; return widths[(text, size, bold)] = Style((int)Math.Round(size * scale), bold, 0).CalcSize(probe).x / scale;
        }
    }
}
