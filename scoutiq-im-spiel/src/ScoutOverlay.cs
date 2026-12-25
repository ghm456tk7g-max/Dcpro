using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.CompilerServices;
using MatchPredictor;
using UnityEngine;

namespace ScoutIQ.ImSpiel
{
    /// <summary>Zeichnet das Fenster (IMGUI). Nur an, solange es etwas zu sehen gibt.</summary>
    public class ScoutWindow : MonoBehaviour
    {
        public ScoutWindow(IntPtr pointer) : base(pointer) { }
        private void Awake() { useGUILayout = false; enabled = false; }
        private void OnGUI() => ScoutOverlay.Draw();
    }

    /// <summary>Läuft jedes Bild: Taste, Maus, Neuigkeiten</summary>
    public class ScoutRunner : MonoBehaviour
    {
        public ScoutRunner(IntPtr pointer) : base(pointer) { }
        private void Update() => ScoutOverlay.Tick();
    }

    /// <summary>Die Steuerung dahinter. Bewusst keine Unity-Klasse, damit Il2CppInterop hier nichts übersetzen muss.</summary>
    internal static class ScoutOverlay
    {
        private static Settings settings; private static Bridge bridge; private static WindowView view; private static ScoutWindow ui; private static string probeFile;
        private static readonly Painter painter = new Painter(); private static readonly List<DrawItem> toastItems = new List<DrawItem>();
        private static bool visible, dirty, failed, keyDown, mouseDown, dragging, looked, shieldFine; private static int seen = -1, errors, lookErrors, shieldMisses; private static string toast = "";
        private static float toastUntil, dragX, dragY, dragToX, dragToY, nextRefresh, nextLook, nextCheck, lastX, lastY, movedAt; private static (float x, float y, float w, float h) placed; private static Finder finder; private static Stand finderFor;

        public static void Start(Settings s, Bridge b, ScoutWindow component, string probe)
        {
            settings = s; bridge = b; ui = component; probeFile = probe;
            view = new WindowView(b, s, painter.Measure) { Close = Hide, Launch = b.Launch, Wish = b.Wish, Copy = t => { try { CopyNow(t); } catch (Exception e) { view.Message = "Kopieren klappt in dieser Version nicht."; Log.Warn("Zwischenablage: " + e.Message); } } };
            s.Changed += () => dirty = true;
        }
        [MethodImpl(MethodImplOptions.NoInlining)] private static void CopyNow(string t) => GUIUtility.systemCopyBuffer = t;

        private static float Now() => Time.realtimeSinceStartup;

        // ------------------------------------------------------------------ je Bild

        public static void Tick()
        {
            if (failed || view == null) return;
            try
            {
                Keys(); if (toast != "" && Now() > toastUntil) { toast = ""; dirty = true; }
                if (visible)
                {
                    if (Now() >= nextRefresh) { nextRefresh = Now() + 3; GameUi.Refresh(); placed = default; /* neue Ebenen brauchen die Fläche auch */ if (view.ReadProblem != GameUi.ReadProblem) { view.ReadProblem = GameUi.ReadProblem; dirty = true; } }
                    Shield(); Mouse(); if (bridge.Version != seen) dirty = true;
                }
                var show = visible || toast != ""; if (ui.enabled != show) ui.enabled = show; errors = 0;
            }
            catch (Exception e)
            {
                /* Lieber still aufhören als jedes Bild eine Ausnahme werfen */
                if (++errors >= 5) { failed = true; visible = false; toast = ""; try { GameUi.Unshield(); ui.enabled = false; } catch (Exception) { } bridge.Dispose(); Log.Warn("Fenster abgeschaltet: " + e); }
            }
        }

        private static void Keys()
        {
            var down = Input32.Down((int)settings.Key.Value) && Input32.GameHasFocus();
            if (down && !keyDown) { if (Input32.Down(0x10)) Probe(); else if (visible) Hide(); else { visible = true; toast = ""; nextRefresh = nextLook = 0; looked = false; movedAt = Now(); bridge.Open = true; dirty = true; } }
            keyDown = down;
        }
        private static void Hide() { visible = dragging = false; bridge.Open = false; GameUi.Unshield(); placed = default; shieldFine = false; shieldMisses = 0; dirty = true; }
        private static void Say(string t, float seconds) { toast = t; toastUntil = Now() + seconds; dirty = true; }

        private static void Probe()
        {
            string say;
            try { say = Pointer(out var u, out var v) ? ProbeNow(u, v) : "Die Maus ist nicht im Spiel."; } catch (Exception e) { say = "Das hat nicht geklappt: " + e.Message; Log.Warn("Fehlersuche: " + e); }
            if (visible) { view.Message = say; dirty = true; } else Say(say, 7);
        }
        private static string ProbeNow(float u, float v)
        {
            var text = "ScoutIQ im Spiel " + Plugin.Version + ", Fenster " + Screen.width + " x " + Screen.height + Environment.NewLine + GameUi.Describe(u, v); File.AppendAllText(probeFile, text + Environment.NewLine + new string('-', 60) + Environment.NewLine);
            return "Aufgeschrieben in BepInEx\\config\\ScoutIQ.Probe.txt";
        }

        // ------------------------------------------------------------------ Lage

        private static float Factor => settings.Scale.Value * Math.Max(0.6f, Screen.height / 1080f);
        private static (float x, float y) Corner() { var f = Factor; return ((dragging ? dragToX : settings.X.Value) * Math.Max(0, Screen.width - WindowView.Width * f), (dragging ? dragToY : settings.Y.Value) * Math.Max(0, Screen.height - view.Height * f)); }
        private static bool Pointer(out float u, out float v) { u = v = 0; if (!Input32.Mouse(Screen.width, Screen.height, out var x, out var y) || x < 0 || y < 0 || x >= Screen.width || y >= Screen.height) return false; u = x / Screen.width; v = y / Screen.height; return true; }
        private static float Clamp(float v) => Math.Max(0, Math.Min(1, v));

        /* Die unsichtbare Fläche liegt immer genau unter dem Fenster. Kurz danach wird geprüft, ob sie Klicks wirklich abfängt. */
        private static void Shield()
        {
            if (view.Height <= 0) return; var f = Factor; var (x, y) = Corner(); var now = (x / Screen.width, y / Screen.height, WindowView.Width * f / Screen.width, view.Height * f / Screen.height);
            if (now != placed && GameUi.Shield(now.Item1, now.Item2, now.Item3, now.Item4)) { placed = now; if (!shieldFine) nextCheck = Now() + 0.3f; }
            if (Now() < nextCheck) return; nextCheck = Now() + 1; if (dragging) return;
            var ok = GameUi.Shielded(now.Item1 + now.Item3 / 2, now.Item2 + now.Item4 / 2) && GameUi.Shielded(now.Item1 + now.Item3 * 0.1f, now.Item2 + now.Item4 * 0.95f); if (!ok) GameUi.Shield(now.Item1, now.Item2, now.Item3, now.Item4);
            shieldMisses = ok ? 0 : shieldMisses + 1; shieldFine = ok; var blocked = shieldMisses >= 3 && !settings.ClicksAnyway.Value; if (view.ClicksBlocked != blocked) { view.ClicksBlocked = blocked; dirty = true; }
        }

        // ------------------------------------------------------------------ Maus

        private static void Mouse()
        {
            var focus = Input32.GameHasFocus(); var down = Input32.Down(0x01) && focus; var pressed = down && !mouseDown; var released = !down && mouseDown; mouseDown = down;
            if (!focus || !Input32.Mouse(Screen.width, Screen.height, out var mx, out var my)) { if (released) dragging = false; return; }
            var f = Factor; var (cx, cy) = Corner(); float x = (mx - cx) / f, y = (my - cy) / f; var inside = x >= 0 && x < WindowView.Width && y >= 0 && y < view.Height;
            if (pressed && inside)
            {
                if (!shieldFine && !settings.ClicksAnyway.Value) return;   // sonst träfe der Klick das Spiel darunter
                foreach (var h in view.Hits) if (x >= h.X && x < h.X + h.W && y >= h.Y && y < h.Y + h.H) { h.Click(); dirty = true; return; }
                if (y < WindowView.Bar) { dragging = true; dragX = x; dragY = y; dragToX = settings.X.Value; dragToY = settings.Y.Value; }
            }
            else if (dragging)
            {
                dragToX = Clamp((mx - dragX * f) / Math.Max(1, Screen.width - WindowView.Width * f)); dragToY = Clamp((my - dragY * f) / Math.Max(1, Screen.height - view.Height * f));
                if (released) { dragging = false; settings.X.Value = dragToX; settings.Y.Value = dragToY; }   // erst jetzt speichern
                dirty = true;
            }
            else if (!down) Look(mx, my, inside);
        }

        /* Steht die Maus kurz still, wird einmal nachgesehen, danach jede Sekunde: Unter der ruhenden Maus kann eine neue Seite aufgehen. */
        private static void Look(float mx, float my, bool inside)
        {
            if (Math.Abs(mx - lastX) > 3 || Math.Abs(my - lastY) > 3) { lastX = mx; lastY = my; movedAt = Now(); looked = false; return; }
            if (inside || lookErrors >= 5 || !settings.Point.Value || view.Tab != Tab.Player || view.Pinned || bridge.Stand == null) return;
            if (looked ? Now() < nextLook : Now() - movedAt < settings.Rest.Value) return; looked = true; nextLook = Now() + 1; if (!Pointer(out var u, out var v)) return;
            try
            {
                if (finderFor != bridge.Stand) { finderFor = bridge.Stand; finder = new Finder(finderFor); }
                foreach (var n in GameUi.Under(u, v)) { var h = finder.Find(n); if (h == null) continue; if (view.Point(h)) dirty = true; break; }
                lookErrors = 0;
            }
            catch (Exception e)
            {
                nextRefresh = 0;   // vielleicht hat das Spiel seine Oberfläche gerade neu aufgebaut
                if (++lookErrors >= 5) { view.ReadProblem = e.GetType().Name + ": " + e.Message; dirty = true; Log.Warn("Erkennen unter der Maus abgeschaltet: " + e); }
            }
        }

        // ------------------------------------------------------------------ Zeichnen

        /* Läuft nur bei Neuigkeiten oder nach einem Klick, nicht in jedem Bild. */
        private static void Rebuild()
        {
            var f = Factor; painter.Scale = f; dirty = false; seen = bridge.Version;
            if (visible) { view.Build(); var (x, y) = Corner(); painter.Set(view.Items, x, y); return; }
            toastItems.Clear(); if (toast != "")
            {
                var l = view.Wrap(toast, 380, 14, true); float h = l.Count * 20 + 16, w = 420; toastItems.Add(new DrawItem { W = w, H = h, Color = WindowView.Back, Radius = 8 }); toastItems.Add(new DrawItem { W = 5, H = h, Color = bridge.Lists.Accent, Radius = 2 });
                for (var i = 0; i < l.Count; i++) toastItems.Add(new DrawItem { X = 18, Y = 8 + i * 20, W = w - 30, H = 20, Text = l[i], Size = 14, Bold = true, Color = WindowView.Ink });
            }
            painter.Set(toastItems, (Screen.width - 420 * f) / 2, 90 * f);
        }

        public static void Draw()
        {
            if (failed) return;
            try { DrawAll(); }
            catch (Exception e) { failed = true; visible = false; try { ui.enabled = false; GameUi.Unshield(); } catch (Exception) { } bridge.Dispose(); Log.Warn("IMGUI lässt sich in dieser Version nicht zeichnen: " + e); }
        }
        [MethodImpl(MethodImplOptions.NoInlining)] private static void DrawAll()
        {
            if (Event.current.type != EventType.Repaint) return;
            if (dirty) Rebuild();   // hier und nicht in Update: Schriftbreiten misst Unity sicher nur in OnGUI
            painter.Draw();
        }
    }
}
