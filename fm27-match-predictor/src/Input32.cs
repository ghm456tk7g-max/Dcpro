using System;
using System.Runtime.InteropServices;

namespace MatchPredictor
{
    /// <summary>
    /// Taste und Maus direkt von Windows. FM27 nutzt Unitys neues Input System: UnityEngine.Input kann dort Ausnahmen werfen, und IMGUI bekommt keine Eingaben.
    /// Abgefragt werden nur die eingestellte Taste, Umschalt und die linke Maustaste, und nur, solange das Spiel vorne ist.
    /// </summary>
    internal static class Input32
    {
        [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
        [DllImport("user32.dll")] private static extern bool GetCursorPos(out Point p);
        [DllImport("user32.dll")] private static extern bool ScreenToClient(IntPtr window, ref Point p);
        [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr window, out Box r);
        private struct Point { public int X, Y; }
        private struct Box { public int Left, Top, Right, Bottom; }
        private static readonly uint Me = (uint)Environment.ProcessId;

        public static bool Down(int key) => (GetAsyncKeyState(key) & 0x8000) != 0;
        public static bool GameHasFocus() { var w = GetForegroundWindow(); if (w == IntPtr.Zero) return false; GetWindowThreadProcessId(w, out var p); return p == Me; }

        /// <summary>Mausposition in Bildpunkten des Spiels, oben links = 0</summary>
        public static bool Mouse(int width, int height, out float x, out float y)
        {
            x = y = 0; var w = GetForegroundWindow(); if (!GetCursorPos(out var p) || !ScreenToClient(w, ref p) || !GetClientRect(w, out var r) || r.Right <= 0 || r.Bottom <= 0) return false;
            x = p.X * (float)width / r.Right; y = p.Y * (float)height / r.Bottom; return true;
        }
    }
}
