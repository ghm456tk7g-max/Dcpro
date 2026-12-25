using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using System.Text;
using Il2CppInterop.Runtime;
using MatchPredictor;
using UnityEngine;
using UnityEngine.UIElements;

namespace ScoutIQ.ImSpiel
{
    /// <summary>
    /// Zugriff auf die Oberfläche des Spiels (Unity UI Toolkit). Liest nur Texte und legt unter das ScoutIQ-Fenster eine unsichtbare Fläche,
    /// die Klicks abfängt. Am Spiel selbst und am Skin ändert sich nichts. Fehlt etwas in einer neuen Version, schaltet sich nur der betroffene Teil ab.
    /// </summary>
    internal static class GameUi
    {
        private sealed class Layer { public IntPtr Id; public IPanel Panel; public VisualElement Tree, Shield; public float Order; public string Name; }
        private sealed class Node : INode
        {
            private readonly VisualElement e; public Node(VisualElement e) { this.e = e; }
            public long Id => e.Pointer.ToInt64(); public string Text => e.TryCast<TextElement>()?.text; public int Count => e.childCount;
            public INode Parent { get { var p = e.parent; return p == null ? null : new Node(p); } }
            public INode Child(int i) { var c = e.ElementAt(i); return c == null ? null : new Node(c); }
        }

        private static List<Layer> layers = new List<Layer>(); private static bool noShield, reading = true;
        /// <summary>Kann das Plugin Namen lesen? Sonst steht hier, woran es scheitert.</summary>
        public static string ReadProblem { get; private set; } = "";
        public static string ShieldProblem { get; private set; } = "";
        public static int Layers => layers.Count;

        // ------------------------------------------------------------------ Ebenen der Oberfläche

        /// <summary>Sucht die Ebenen neu. Ein paar Mal je Minute genügt.</summary>
        public static void Refresh()
        {
            if (!reading) return;
            try { RefreshNow(); ReadProblem = layers.Count == 0 ? "Die Oberfläche des Spiels ist noch nicht da" : ""; }
            catch (Exception e) { reading = false; ReadProblem = e.GetType().Name + ": " + e.Message; Log.Warn("Oberfläche des Spiels nicht lesbar: " + e); }
        }

        [MethodImpl(MethodImplOptions.NoInlining)] private static void RefreshNow()
        {
            var next = new List<Layer>();
            foreach (var o in UnityEngine.Object.FindObjectsOfType(Il2CppType.Of<UIDocument>()))
            {
                var d = o == null ? null : o.TryCast<UIDocument>(); var root = d?.rootVisualElement; var panel = root?.panel; if (panel == null) continue; var known = false; foreach (var l in next) if (l.Id == panel.Pointer) known = true; if (known) continue;
                var s = d.panelSettings; var old = layers.Find(l => l.Id == panel.Pointer); next.Add(new Layer { Id = panel.Pointer, Panel = panel, Tree = panel.visualTree, Order = s == null ? 0 : s.sortingOrder, Name = s == null ? "" : s.name, Shield = old?.Shield });
            }
            foreach (var l in layers) if (l.Shield != null && !next.Exists(n => n.Id == l.Id)) try { l.Shield.RemoveFromHierarchy(); } catch (Exception) { }   // Ebene ist weg
            next.Sort((a, b) => b.Order.CompareTo(a.Order)); layers = next;
        }

        // ------------------------------------------------------------------ Was liegt unter der Maus?

        /// <summary>u und v: Lage auf dem Bildschirm von 0 bis 1. Liefert je Ebene die Elemente, von oben nach unten.</summary>
        [MethodImpl(MethodImplOptions.NoInlining)] public static IEnumerable<INode> Under(float u, float v)
        {
            var l = new List<INode>();
            foreach (var layer in layers)
            {
                var point = Point(layer, u, v); var hit = layer.Panel.Pick(point); var tree = layer.Tree.Pointer;
                if (hit != null && hit.Pointer != tree && (layer.Shield == null || hit.Pointer != layer.Shield.Pointer)) l.Add(new Node(hit));
                /* Manche Elemente lassen die Maus durch. Dann entscheidet die Lage. */
                var deep = Deep(layer, point); if (deep != null && deep.Pointer != tree && (hit == null || deep.Pointer != hit.Pointer)) l.Add(new Node(deep));
            }
            return l;
        }
        private static Vector2 Point(Layer l, float u, float v) { var r = l.Tree.layout; return new Vector2(u * r.width, v * r.height); }

        private static VisualElement Deep(Layer layer, Vector2 p)
        {
            var at = layer.Tree; var budget = 600;
            for (var depth = 0; depth < 80; depth++)
            {
                VisualElement next = null;
                for (var i = at.childCount - 1; i >= 0 && next == null; i--)
                {
                    if (--budget < 0) return at; var c = at.ElementAt(i); if (c == null || layer.Shield != null && c.Pointer == layer.Shield.Pointer || !c.visible) continue;
                    var b = c.worldBound; if (b.width > 0 && b.height > 0 && p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height && c.resolvedStyle.display != DisplayStyle.None) next = c;
                }
                if (next == null) return at; at = next;
            }
            return at;
        }

        // ------------------------------------------------------------------ Schild gegen Klicks ins Spiel

        /// <summary>Legt die Fläche unter das Fenster (Lage von 0 bis 1). Liefert false, wenn das in dieser Version nicht geht.</summary>
        public static bool Shield(float u, float v, float w, float h)
        {
            if (noShield || layers.Count == 0) return false;
            try { foreach (var l in layers) Place(l, u, v, w, h); return true; }
            catch (Exception e) { ShieldOff(e.GetType().Name + ": " + e.Message); return false; }
        }
        public static void ShieldOff(string why) { noShield = true; ShieldProblem = why; Unshield(); Log.Warn("Klicks lassen sich nicht abfangen: " + why); }

        [MethodImpl(MethodImplOptions.NoInlining)] private static void Place(Layer l, float u, float v, float w, float h)
        {
            var size = l.Tree.layout; if (!(size.width > 0 && size.height > 0)) return; var fresh = l.Shield == null; var e = l.Shield ?? new VisualElement(); var s = e.style;
            if (fresh)
            {
                /* Erst frei schwebend machen, dann einhängen: Sonst würde die Fläche die Oberfläche des Spiels verschieben */
                s.position = Position.Absolute; if (s.position.value != Position.Absolute) throw new NotSupportedException("Position lässt sich nicht setzen"); e.name = "ScoutIQ"; e.pickingMode = PickingMode.Position;
            }
            s.left = u * size.width; s.top = v * size.height; s.width = w * size.width; s.height = h * size.height;
            if (fresh) { l.Tree.Add(e); l.Shield = e; }
            else { var n = l.Tree.childCount; if (n > 0 && l.Tree.ElementAt(n - 1).Pointer != e.Pointer) e.BringToFront(); }   // das Spiel hat etwas darübergelegt
        }

        /// <summary>Kommt ein Klick an dieser Stelle wirklich bei der Fläche an?</summary>
        public static bool Shielded(float u, float v)
        {
            if (noShield || layers.Count == 0) return false;
            try { return ShieldedNow(u, v); } catch (Exception e) { ShieldOff(e.GetType().Name + ": " + e.Message); return false; }
        }
        [MethodImpl(MethodImplOptions.NoInlining)] private static bool ShieldedNow(float u, float v)
        {
            foreach (var l in layers) { var hit = l.Panel.Pick(Point(l, u, v)); if (hit != null && hit.Pointer != l.Tree.Pointer && (l.Shield == null || hit.Pointer != l.Shield.Pointer)) return false; }
            return true;
        }

        public static void Unshield() { foreach (var l in layers) { if (l.Shield != null) try { l.Shield.RemoveFromHierarchy(); } catch (Exception) { } l.Shield = null; } }

        // ------------------------------------------------------------------ Fehlersuche

        /// <summary>Beschreibt, was unter der Maus liegt. Damit lässt sich herausfinden, warum ein Name nicht erkannt wird.</summary>
        [MethodImpl(MethodImplOptions.NoInlining)] public static string Describe(float u, float v)
        {
            Refresh(); var b = new StringBuilder(); b.AppendLine("Ebenen: " + layers.Count + (ReadProblem == "" ? "" : "  Problem: " + ReadProblem) + (ShieldProblem == "" ? "" : "  Klicks: " + ShieldProblem));
            foreach (var l in layers)
            {
                var r = l.Tree.layout; var p = Point(l, u, v); b.AppendLine().AppendLine("Ebene „" + l.Name + "“ Reihenfolge " + l.Order + ", Größe " + r.width + " x " + r.height + ", Maus " + (int)p.x + " / " + (int)p.y);
                foreach (var (what, e) in new[] { ("Oberstes Element", l.Panel.Pick(p)), ("Nach Lage", Deep(l, p)) })
                {
                    b.AppendLine(what + ":"); var at = e; for (var i = 0; at != null && i < 14; i++, at = at.parent) b.AppendLine("  " + Show(at)); if (e == null) continue;
                    b.AppendLine("  Inhalt:"); var left = 80; Tree(e, 2, ref left, b); var up = e.parent?.parent; if (up != null && left > 0) { b.AppendLine("  Zwei Ebenen höher:"); left = 120; Tree(up, 2, ref left, b); }
                }
            }
            return b.ToString();
        }
        private static string Show(VisualElement e) { var t = e.TryCast<TextElement>()?.text; var type = e.GetIl2CppType(); return (type == null ? "?" : type.FullName) + (string.IsNullOrEmpty(e.name) ? "" : " #" + e.name) + " Kinder " + e.childCount + (t == null ? "" : "  „" + (t.Length > 200 ? t.Substring(0, 200) + "…" : t).Replace("\x01", "\\x01").Replace("\x02", "\\x02").Replace("\n", "\\n") + "“"); }
        private static void Tree(VisualElement e, int depth, ref int left, StringBuilder b) { if (--left < 0) return; b.AppendLine(new string(' ', depth * 2) + Show(e)); for (var i = 0; i < e.childCount && left > 0; i++) { var c = e.ElementAt(i); if (c != null) Tree(c, depth + 1, ref left, b); } }
    }
}
