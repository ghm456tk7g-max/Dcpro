using System;
using System.Collections.Generic;

namespace UnityEngine
{
    /// <summary>Gerade so viel Unity, wie MatchOverlayUI.cs braucht. Merkt sich, was gezeichnet wurde.</summary>
    public struct Rect { public float x, y, width, height; public Rect(float a, float b, float c, float d) { x = a; y = b; width = c; height = d; } }
    public struct Vector2 { public float x, y; }
    public struct Color { public float r, g, b, a; public Color(float r, float g, float b, float a) { this.r = r; this.g = g; this.b = b; this.a = a; } public static Color white => new Color(1, 1, 1, 1); }
    public class Texture2D { public static Texture2D whiteTexture { get; } = new Texture2D(); }
    public class MonoBehaviour { public bool enabled = true, useGUILayout; public MonoBehaviour(IntPtr p) { } }
    public static class Time { public static float realtimeSinceStartup = 9000; }
    public static class Screen { public static int width = 1920, height = 1080; }
    public enum EventType { Repaint, Layout } public enum ScaleMode { StretchToFill } public enum FontStyle { Normal, Bold } public enum TextAnchor { MiddleLeft, MiddleCenter, MiddleRight } public enum TextClipping { Overflow }
    public class Event { public static Event current { get; } = new Event(); public EventType type => EventType.Repaint; }
    public class GUIContent { public string text = ""; }
    public class GUIStyleState { public Color textColor; }
    public class GUIStyle
    {
        public static int Made; public GUIStyle() { Made++; }
        public int fontSize; public FontStyle fontStyle; public TextAnchor alignment; public TextClipping clipping; public bool wordWrap, richText; public GUIStyleState normal { get; } = new GUIStyleState();
        public Vector2 CalcSize(GUIContent c) => new Vector2 { x = MatchPredictor.Tests.Schrift.Breite(c.text, fontSize, fontStyle == FontStyle.Bold), y = fontSize };
        public void Draw(Rect r, GUIContent c, bool a, bool b, bool d, bool e) { if (GUI.Broken) throw new NotSupportedException("Method unstripping failed"); if (GUI.Record) GUI.Log.Add((r, c.text)); }
    }
    public static class GUI
    {
        public static readonly List<(Rect rect, string text)> Log = new List<(Rect, string)>(); public static bool Broken, NoRound, Record = true; public static Color color { get; set; }
        public static void DrawTexture(Rect r, Texture2D t) { if (Record) Log.Add((r, null)); }
        public static void DrawTexture(Rect r, Texture2D t, ScaleMode m, bool blend, float aspect, Color c, float border, float radius) { if (NoRound) throw new NotSupportedException(); if (Record) Log.Add((r, null)); }
    }
}

namespace MatchPredictor
{
    internal static class Input32
    {
        public static readonly HashSet<int> Keys = new HashSet<int>(); public static bool Focus = true; public static float X, Y;
        public static bool Down(int key) => Keys.Contains(key); public static bool GameHasFocus() => Focus; public static bool Mouse(int w, int h, out float x, out float y) { x = X; y = Y; return true; }
    }
}
