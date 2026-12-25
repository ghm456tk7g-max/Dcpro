using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Threading;
using HarmonyLib;
using Il2CppInterop.Runtime.InteropTypes;

namespace MatchPredictor
{
    // ---------------------------------------------------------------------------------------------
    //  PLATZHALTER-HOOKS
    //
    //  Jede Klasse hängt sich mit Harmony an eine Methode des Spiels. An welche, steht in
    //  BepInEx\config\MatchPredictor.Namen.cfg im Abschnitt „1 Methoden“. Gibt es den Namen nicht,
    //  liefert Prepare() false: Dieser eine Hook entfällt, alles andere läuft weiter.
    //
    //  Lieber fest im Code? Dann die Interop-DLL in der .csproj verlinken und zum Beispiel aus
    //
    //      [HarmonyPatch]
    //      internal static class TickHook { static bool Prepare() … static MethodBase TargetMethod() … }
    //
    //  dies machen (Prepare und TargetMethod löschen):
    //
    //      [HarmonyPatch(typeof(MatchEngine), nameof(MatchEngine.Update))]
    //      internal static class TickHook { static void Postfix(MatchEngine __instance) => MatchEvents.OnTick(__instance); }
    //
    //  WICHTIG: Harmony erreicht nur Methoden aus GameAssembly.dll, also was im Il2CppDumper-Output steht.
    //  Die Spielberechnung von FM27 selbst liegt in game_plugin.dll (C++) und steht dort nicht. Näheres in der README.
    //
    //  Die Hooks laufen mitten im Spiel. Sie merken sich deshalb nur, DASS etwas passiert ist. Gelesen und gerechnet wird später.
    // ---------------------------------------------------------------------------------------------

    /// <summary>Läuft regelmäßig während des Spiels und liefert das MatchEngine-Objekt</summary>
    [HarmonyPatch]
    internal static class TickHook
    {
        private static bool Prepare() => MatchHooks.Names.Tick.Resolve() != null;
        private static MethodBase TargetMethod() => MatchHooks.Names.Tick.Resolve();
        private static void Postfix(object __instance) => MatchEvents.OnTick(__instance);
    }

    /// <summary>Anpfiff: Ab hier rechnet die Prognose</summary>
    [HarmonyPatch]
    internal static class KickOffHook
    {
        private static bool Prepare() => MatchHooks.Names.KickOff.Resolve() != null;
        private static MethodBase TargetMethod() => MatchHooks.Names.KickOff.Resolve();
        private static void Postfix() => MatchEvents.OnKickOff();
    }

    /// <summary>Abpfiff: Das Overlay schließt sich, die Objekte des Spiels werden losgelassen</summary>
    [HarmonyPatch]
    internal static class FullTimeHook
    {
        private static bool Prepare() => MatchHooks.Names.FullTime.Resolve() != null;
        private static MethodBase TargetMethod() => MatchHooks.Names.FullTime.Resolve();
        private static void Postfix() => MatchEvents.OnFullTime();
    }

    /// <summary>Eine Mannschaft bekommt eine neue Taktik (du oder der Gegner)</summary>
    [HarmonyPatch]
    internal static class TacticsHook
    {
        private static bool Prepare() => MatchHooks.Names.TacticsApplied.Resolve() != null;
        private static MethodBase TargetMethod() => MatchHooks.Names.TacticsApplied.Resolve();
        private static void Postfix() => MatchEvents.Add(GameEventKind.Tactics, "");
    }

    /// <summary>Auswechslung</summary>
    [HarmonyPatch]
    internal static class SubstitutionHook
    {
        private static bool Prepare() => MatchHooks.Names.Substitution.Resolve() != null;
        private static MethodBase TargetMethod() => MatchHooks.Names.Substitution.Resolve();
        private static void Postfix() => MatchEvents.Add(GameEventKind.Substitution, "");
    }

    /// <summary>Zuruf. Der erste Text oder Enum unter den Parametern wird als Name gezeigt</summary>
    [HarmonyPatch]
    internal static class ShoutHook
    {
        private static bool Prepare() => MatchHooks.Names.Shout.Resolve() != null;
        private static MethodBase TargetMethod() => MatchHooks.Names.Shout.Resolve();
        private static void Postfix(object[] __args) => MatchEvents.Add(GameEventKind.Shout, MatchHooks.FirstText(__args));
    }

    internal static class MatchHooks
    {
        public static GameNames Names;
        private static readonly Type[] All = { typeof(TickHook), typeof(KickOffHook), typeof(FullTimeHook), typeof(TacticsHook), typeof(SubstitutionHook), typeof(ShoutHook) };

        /// <summary>Hängt jeden Hook einzeln ein. Scheitert einer, laufen die anderen trotzdem.</summary>
        public static void Apply(Harmony harmony, GameNames names)
        {
            Names = names;
            if (!names.Connected) { Log.Info("Noch nicht verbunden: In MatchPredictor.Namen.cfg steht Verbinden = false."); return; }
            foreach (var t in All)
                try { harmony.CreateClassProcessor(t).Patch(); }
                catch (Exception e) { Log.Warn(t.Name + " ließ sich nicht einhängen: " + (e.InnerException ?? e).Message); }
            foreach (var m in names.Methods) if (m.Text != "") Log.Info(m.Resolve() != null ? m.Key + ": verbunden mit " + m.Text : m.Key + ": " + m.Problem);
        }

        public static string FirstText(object[] args)
        {
            try { return args == null ? "" : args.Where(a => a is string || a is Enum).Select(Members.Text).FirstOrDefault(s => s != "") ?? ""; }
            catch (Exception) { return ""; }
        }
    }

    internal enum GameEventKind { KickOff, Tactics, Substitution, Shout }

    /// <summary>Briefkasten zwischen den Hooks und dem Plugin. Die Hooks dürfen aus jedem Thread kommen.</summary>
    internal static class MatchEvents
    {
        private const long ForgetAfterMs = 10 * 60 * 1000;
        private static readonly ConcurrentQueue<(GameEventKind kind, string text)> Queue = new ConcurrentQueue<(GameEventKind, string)>();
        private static object engine;
        private static long engineId, lastTick;
        private static int started, finished;

        public static object Engine { get { if (engine != null && Environment.TickCount64 - Interlocked.Read(ref lastTick) > ForgetAfterMs) Forget(); return Volatile.Read(ref engine); } }
        public static long EngineId => Interlocked.Read(ref engineId);
        public static bool Started => Volatile.Read(ref started) == 1;
        public static bool Finished => Volatile.Read(ref finished) == 1;

        public static void OnTick(object instance)
        {
            if (instance == null) return;
            var id = IdOf(instance); var now = Environment.TickCount64;
            /* Neues Objekt, oder nach dem Abpfiff war es still und dieselbe Adresse meldet sich wieder: neues Spiel */
            if (id != Interlocked.Read(ref engineId) || Finished && now - Interlocked.Read(ref lastTick) > 10000) { Volatile.Write(ref started, 0); Volatile.Write(ref finished, 0); Volatile.Write(ref engine, instance); Interlocked.Exchange(ref engineId, id); }
            else if (Volatile.Read(ref engine) == null && Volatile.Read(ref finished) == 0) Volatile.Write(ref engine, instance);
            Interlocked.Exchange(ref lastTick, now);
        }

        public static void OnKickOff() { Volatile.Write(ref started, 1); Volatile.Write(ref finished, 0); Add(GameEventKind.KickOff, ""); }

        /* Die Hülle hält das Objekt des Spiels im Speicher fest. Nach dem Spiel muss sie weg. */
        public static void OnFullTime() { Volatile.Write(ref finished, 1); Volatile.Write(ref started, 0); Volatile.Write(ref engine, null); }
        public static void Forget() { Volatile.Write(ref engine, null); Interlocked.Exchange(ref engineId, 0); Volatile.Write(ref started, 0); }

        public static void Add(GameEventKind kind, string text) { if (Queue.Count < 64) Queue.Enqueue((kind, text)); }
        public static bool TryTake(out (GameEventKind kind, string text) e) => Queue.TryDequeue(out e);

        /* Il2CppInterop baut bei jedem Aufruf eine neue Hülle. Gleich ist nur die Adresse darunter. */
        private static long IdOf(object o) => o is Il2CppObjectBase b ? b.Pointer.ToInt64() : RuntimeHelpers.GetHashCode(o) + 1L;
    }
}
