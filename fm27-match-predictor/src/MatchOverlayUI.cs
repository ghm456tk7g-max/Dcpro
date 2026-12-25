using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using UnityEngine;

namespace MatchPredictor
{
    /// <summary>
    /// Zeichnet das Overlay (IMGUI). Diese Komponente ist nur an, solange es etwas zu sehen gibt: Ist das Overlay zu, kostet sie nichts.
    /// Sie zeichnet eine fertige Liste (OverlayView) und baut sie nur bei neuen Daten neu.
    /// </summary>
    public class MatchOverlayUI : MonoBehaviour
    {
        public MatchOverlayUI(IntPtr pointer) : base(pointer) { }
        private void Awake() { useGUILayout = false; enabled = false; }   // spart den zweiten Durchlauf je Bild
        private void OnGUI() => Overlay.Draw();
    }

    /// <summary>Läuft jedes Bild: fragt die Taste ab und stößt fällige Messungen an</summary>
    public class MatchPredictorRunner : MonoBehaviour
    {
        public MatchPredictorRunner(IntPtr pointer) : base(pointer) { }
        private void Update() => Overlay.Tick();
    }

    /// <summary>Die Steuerung dahinter. Bewusst keine Unity-Klasse, damit Il2CppInterop hier nichts übersetzen muss.</summary>
    internal static class Overlay
    {
        private static PredictorSettings settings; private static MatchMonitor monitor; private static OverlayView view; private static IMatchSource game;
        private static MatchOverlayUI ui; private static Action writeClasses;
        private static bool visible, outside, dirty, failed, keyDown, mouseDown, dragging; private static int seenVersion = -1, errors; private static float nextRefresh, dragX, dragY, dragToX, dragToY;
        private static string toast = ""; private static float toastUntil;

        private static readonly Painter painter = new Painter();

        public static void Start(PredictorSettings s, GameNames names, MatchOverlayUI component, Action writeClassList)
        {
            settings = s; ui = component; writeClasses = writeClassList; game = new GameSource(names, s); monitor = new MatchMonitor(s, game, Now);
            view = new OverlayView(monitor, s, names, painter.Measure, Now) { ToggleDemo = ToggleDemo, WriteClasses = () => { view.Note = "Die Liste wird geschrieben: BepInEx\\config\\MatchPredictor.Klassen.txt"; writeClasses(); } };
            s.Changed += () => { monitor.SettingsChanged(); dirty = true; };
        }

        private static float Now() => Time.realtimeSinceStartup;

        // ------------------------------------------------------------------ je Bild

        public static void Tick()
        {
            if (failed || monitor == null) return;
            try
            {
                monitor.Step(); Keys(); News();
                var show = visible || toast != "";
                if (visible) { Mouse(); if (monitor.Version != seenVersion || Now() > nextRefresh) dirty = true; }
                if (ui.enabled != show) ui.enabled = show;
                errors = 0;
            }
            catch (Exception e)
            {
                /* Lieber still aufhören als jedes Bild eine Ausnahme werfen */
                if (++errors >= 5) { failed = true; visible = false; toast = ""; try { ui.enabled = false; } catch (Exception) { } Log.Warn("Overlay abgeschaltet: " + e); }
            }
        }

        private static void Keys()
        {
            var down = Input32.Down((int)settings.ToggleKey.Value) && Input32.GameHasFocus();
            if (down && !keyDown)
            {
                var shift = Input32.Down(0x10);
                if (visible && shift) view.NextPage();
                else if (visible) visible = dragging = outside = false;
                else if (monitor.Active || !settings.OnlyDuringMatch.Value) { visible = true; toast = ""; }
                else if (shift) { visible = outside = true; toast = ""; }
                else Say("Gerade läuft kein Spiel. Umschalt+" + settings.ToggleKey.Value + " öffnet Einstellungen und Beispiel.", 5);
                dirty = true;
            }
            keyDown = down;
            if (monitor.Active) outside = false;
            else if (visible && !outside && settings.OnlyDuringMatch.Value) visible = dragging = false;   // Abpfiff: Overlay zu
        }

        private static void Say(string text, float seconds) { toast = text; toastUntil = Now() + seconds; dirty = true; }

        /* Hinweis bei Änderungen des Gegners */
        private static void News()
        {
            if (toast != "" && Now() > toastUntil) { toast = ""; dirty = true; }
            if (monitor.News.Count == 0) return;
            var n = monitor.News; var first = n.FirstOrDefault(c => c.Major) ?? n[0];
            if (settings.NotifyChanges.Value && !visible) Say("Gegner, " + first.Minute + ". Minute: " + first.Text + (n.Count > 1 ? " und " + (n.Count - 1) + " mehr" : ""), 7);
            n.Clear(); dirty = true;
        }

        private static void ToggleDemo()
        {
            view.DemoRunning = !view.DemoRunning; monitor.Use(view.DemoRunning ? new DemoMatch(Now) : game); view.Go(Page.Opponent); outside = dirty = true;
        }

        // ------------------------------------------------------------------ Maus

        private static float Factor => settings.Scale.Value * Math.Max(0.6f, Screen.height / 1080f);
        private static (float x, float y) Corner() { var f = Factor; return ((dragging ? dragToX : settings.PanelX.Value) * Math.Max(0, Screen.width - OverlayView.Width * f), (dragging ? dragToY : settings.PanelY.Value) * Math.Max(0, Screen.height - view.Height * f)); }

        private static void Mouse()
        {
            var down = Input32.Down(0x01) && Input32.GameHasFocus(); var pressed = down && !mouseDown; var released = !down && mouseDown; mouseDown = down;
            if (!down && !released) return;
            if (!Input32.Mouse(Screen.width, Screen.height, out var mx, out var my)) return;
            var f = Factor; var (cx, cy) = Corner(); float x = (mx - cx) / f, y = (my - cy) / f;
            if (pressed)
            {
                foreach (var h in view.Hits) if (x >= h.X && x < h.X + h.W && y >= h.Y && y < h.Y + h.H) { h.Click(); dirty = true; return; }
                if (x >= 0 && x < OverlayView.Width && y >= 0 && y < 50) { dragging = true; dragX = x; dragY = y; dragToX = settings.PanelX.Value; dragToY = settings.PanelY.Value; }
            }
            else if (dragging)
            {
                dragToX = Clamp((mx - dragX * f) / Math.Max(1, Screen.width - OverlayView.Width * f)); dragToY = Clamp((my - dragY * f) / Math.Max(1, Screen.height - view.Height * f));
                if (released) { dragging = false; settings.PanelX.Value = dragToX; settings.PanelY.Value = dragToY; }   // erst jetzt speichern
                dirty = true;
            }
        }
        private static float Clamp(float v) => Math.Max(0, Math.Min(1, v));

        // ------------------------------------------------------------------ Zeichnen

        private static readonly List<DrawItem> ToastItems = new List<DrawItem>();

        /* Baut die Liste neu. Läuft nur bei neuen Daten oder nach einem Klick, nicht in jedem Bild. */
        private static void Rebuild()
        {
            var f = Factor; painter.Scale = f;
            dirty = false; seenVersion = monitor.Version; nextRefresh = Now() + 5; IEnumerable<DrawItem> items; float x, y;
            if (visible) { view.Build(); (x, y) = Corner(); items = view.Items; }
            else
            {
                if (toast == "") return;
                ToastItems.Clear(); var l = view.Wrap(toast, 380, 14, true); float h = l.Count * 20 + 16, w = 420;
                ToastItems.Add(new DrawItem { W = w, H = h, Color = OverlayView.Back, Radius = 8 }); ToastItems.Add(new DrawItem { W = 5, H = h, Color = OverlayView.Fresh, Radius = 2 });
                for (var i = 0; i < l.Count; i++) ToastItems.Add(new DrawItem { X = 18, Y = 8 + i * 20, W = w - 30, H = 20, Text = l[i], Size = 14, Bold = true, Color = OverlayView.Ink });
                x = (Screen.width - w * f) / 2; y = 90 * f; items = ToastItems;
            }
            painter.Set(items, x, y);
        }

        public static void Draw()
        {
            if (failed) return;
            try { DrawAll(); }
            catch (Exception e) { failed = true; ui.enabled = false; Log.Warn("IMGUI lässt sich in dieser Version nicht zeichnen: " + e); }
        }

        [MethodImpl(MethodImplOptions.NoInlining)] private static void DrawAll()
        {
            if (Event.current.type != EventType.Repaint) return;
            if (dirty) Rebuild();   // hier und nicht in Update: Schriftbreiten misst Unity sicher nur in OnGUI
            painter.Draw();
        }
    }
}
