using System;
using System.IO;
using System.Threading;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Unity.IL2CPP;
using HarmonyLib;

namespace MatchPredictor
{
    /// <summary>Einstieg: BepInEx lädt diese Klasse beim Start des Spiels.</summary>
    [BepInPlugin(Id, "Match Predictor", "1.1.0")]
    public class Plugin : BasePlugin
    {
        public const string Id = "matchpredictor.fm27";
        private Harmony harmony;

        public override void Load()
        {
            MatchPredictor.Log.Info = m => base.Log.LogInfo(m);
            MatchPredictor.Log.Warn = m => base.Log.LogWarning(m);

            var settings = new PredictorSettings(Config);
            /* Meist BepInEx\interop. Der Ordner lässt sich in BepInEx verlegen, deshalb zählt, woher Unity geladen wurde. */
            var folder = Path.GetDirectoryName(typeof(UnityEngine.GUI).Assembly.Location);
            var types = new TypeFinder(string.IsNullOrEmpty(folder) ? Path.Combine(Paths.BepInExRootPath, "interop") : folder); RealType.Types = types;
            var names = new GameNames(new ConfigFile(Path.Combine(Paths.ConfigPath, "MatchPredictor.Namen.cfg"), true), types);

            harmony = new Harmony(Id);
            MatchHooks.Apply(harmony, names);

            var ui = AddComponent<MatchOverlayUI>();
            Overlay.Start(settings, names, ui, () => WriteClassList(types));
            AddComponent<MatchPredictorRunner>();

            if (settings.WriteClassList.Value || !File.Exists(ClassList)) { settings.WriteClassList.Value = false; WriteClassList(types); }
            MatchPredictor.Log.Info("Match Predictor ist bereit. Taste: " + settings.ToggleKey.Value);
        }

        private static string ClassList => Path.Combine(Paths.ConfigPath, "MatchPredictor.Klassen.txt");

        /* Im Hintergrund und mit niedrigem Vorrang: Das Durchsuchen aller Klassen dauert ein paar Sekunden */
        private static void WriteClassList(TypeFinder types) => new Thread(() =>
        {
            try { var n = types.WriteList(ClassList); MatchPredictor.Log.Info(n + " Klassen geschrieben nach " + ClassList); }
            catch (Exception e) { MatchPredictor.Log.Warn("Klassenliste: " + e.Message); }
        }) { IsBackground = true, Priority = ThreadPriority.BelowNormal }.Start();

        public override bool Unload() { harmony?.UnpatchSelf(); return true; }
    }
}
