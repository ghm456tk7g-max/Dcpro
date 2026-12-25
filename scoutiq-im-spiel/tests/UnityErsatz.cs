using System;
using System.Collections.Generic;
using System.Linq;

/* Gerade so viel Unity, wie das Plugin braucht: Zeichnen (merkt sich, was gezeichnet wurde) und ein kleines UI Toolkit mit Pick und Layout */
namespace UnityEngine
{
    public struct Rect { public float x, y, width, height; public Rect(float a, float b, float c, float d) { x = a; y = b; width = c; height = d; } }
    public struct Vector2 { public float x, y; public Vector2(float a, float b) { x = a; y = b; } }
    public struct Color { public float r, g, b, a; public Color(float r, float g, float b, float a) { this.r = r; this.g = g; this.b = b; this.a = a; } public static Color white => new Color(1, 1, 1, 1); }
    public class Texture2D { public static Texture2D whiteTexture { get; } = new Texture2D(); }
    public class Object : Il2CppSystem.Object { public string name = ""; public static readonly List<Object> All = new List<Object>(); public static bool Broken; public static Object[] FindObjectsOfType(Il2CppSystem.Type t) => Broken ? throw new NotSupportedException("Method unstripping failed") : All.ToArray(); }
    public class MonoBehaviour : Object { public bool enabled = true, useGUILayout; public MonoBehaviour() { } public MonoBehaviour(IntPtr p) { } }
    public static class Time { public static float realtimeSinceStartup = 50; }
    public static class Screen { public static int width = 1920, height = 1080; }
    public enum EventType { Repaint, Layout } public enum ScaleMode { StretchToFill } public enum FontStyle { Normal, Bold } public enum TextAnchor { MiddleLeft, MiddleCenter, MiddleRight } public enum TextClipping { Overflow }
    public class Event { public static Event current { get; } = new Event(); public EventType type => EventType.Repaint; }
    public class GUIContent { public string text = ""; }
    public class GUIStyleState { public Color textColor; }
    public class GUIStyle
    {
        public int fontSize; public FontStyle fontStyle; public TextAnchor alignment; public TextClipping clipping; public bool wordWrap, richText; public GUIStyleState normal { get; } = new GUIStyleState();
        public Vector2 CalcSize(GUIContent c) => new Vector2(MatchPredictor.Tests.Schrift.Breite(c.text, fontSize, fontStyle == FontStyle.Bold), fontSize);
        public void Draw(Rect r, GUIContent c, bool a, bool b, bool d, bool e) { if (GUI.Broken) throw new NotSupportedException("Method unstripping failed"); GUI.Log.Add((r, c.text)); }
    }
    public static class GUI
    {
        public static readonly List<(Rect rect, string text)> Log = new List<(Rect, string)>(); public static bool Broken; public static Color color { get; set; }
        public static void DrawTexture(Rect r, Texture2D t) => Log.Add((r, null));
        public static void DrawTexture(Rect r, Texture2D t, ScaleMode m, bool blend, float aspect, Color c, float border, float radius) => Log.Add((r, null));
    }
    public static class GUIUtility { public static string systemCopyBuffer { get; set; } = ""; }
}

namespace Il2CppSystem
{
    public class Type { public string FullName; }
    public class Object { private static long next = 0x1000; public IntPtr Pointer { get; } = new IntPtr(next += 16); public T TryCast<T>() where T : class => this as T; public Type GetIl2CppType() => new Type { FullName = GetType().FullName }; }
}
namespace Il2CppInterop.Runtime { public static class Il2CppType { public static Il2CppSystem.Type Of<T>() => new Il2CppSystem.Type { FullName = typeof(T).FullName }; } }

namespace UnityEngine.UIElements
{
    public enum Position { Relative, Absolute } public enum PickingMode { Position, Ignore } public enum DisplayStyle { Flex, None }
    public struct StyleLength { public float value; public static implicit operator StyleLength(float v) => new StyleLength { value = v }; }
    public struct StyleEnum<T> { public T value; public static implicit operator StyleEnum<T>(T v) => new StyleEnum<T> { value = v }; }
    public class IStyle { public StyleLength left, top, width, height; private StyleEnum<Position> p; public static bool NoPosition; public StyleEnum<Position> position { get => p; set { if (!NoPosition) p = value; } } }
    public class IResolvedStyle { public DisplayStyle display; }
    public class VisualElement : Il2CppSystem.Object
    {
        public string name = ""; public PickingMode pickingMode; public bool visible = true; public Rect worldBound; public Rect layout => worldBound; public IStyle style { get; } = new IStyle(); public IResolvedStyle resolvedStyle { get; } = new IResolvedStyle(); public VisualElement parent; internal IPanel own;
        private readonly List<VisualElement> kids = new List<VisualElement>(); public int childCount => kids.Count; public VisualElement ElementAt(int i) => kids[i]; public IPanel panel => own ?? parent?.panel;
        public void Add(VisualElement e) { e.parent?.kids.Remove(e); e.parent = this; kids.Add(e); }
        public void RemoveFromHierarchy() { parent?.kids.Remove(this); parent = null; }
        public void BringToFront() { var p = parent; p.kids.Remove(this); p.kids.Add(this); }
        /* Die Lage freier Elemente steht erst nach dem nächsten Durchlauf fest, wie im echten Unity */
        public void Layout() { foreach (var k in kids) { if (k.style.position.value == Position.Absolute) k.worldBound = new Rect(worldBound.x + k.style.left.value, worldBound.y + k.style.top.value, k.style.width.value, k.style.height.value); k.Layout(); } }
        internal VisualElement At(Vector2 p) { if (!visible) return null; for (var i = kids.Count - 1; i >= 0; i--) { var h = kids[i].At(p); if (h != null) return h; } return pickingMode == PickingMode.Position && p.x >= worldBound.x && p.x < worldBound.x + worldBound.width && p.y >= worldBound.y && p.y < worldBound.y + worldBound.height ? this : null; }
    }
    public class TextElement : VisualElement { public string text { get; set; } = ""; }
    public class Label : TextElement { }
    public class IPanel : Il2CppSystem.Object { public VisualElement visualTree { get; } public IPanel() { visualTree = new VisualElement { own = this, pickingMode = PickingMode.Ignore }; } public VisualElement Pick(Vector2 p) => visualTree.At(p); }
    public class PanelSettings : Object { public float sortingOrder; }
    public class UIDocument : MonoBehaviour { public VisualElement rootVisualElement; public PanelSettings panelSettings; }
}

namespace MatchPredictor
{
    internal static class Input32
    {
        public static readonly HashSet<int> Keys = new HashSet<int>(); public static bool Focus = true; public static float X, Y;
        public static bool Down(int key) => Keys.Contains(key); public static bool GameHasFocus() => Focus; public static bool Mouse(int w, int h, out float x, out float y) { x = X; y = Y; return true; }
    }
}
