using System.IO;
using BepInEx;
using BepInEx.Unity.IL2CPP;

namespace ScoutIQ.ImSpiel
{
    /// <summary>Einstieg: BepInEx lädt diese Klasse beim Start des Spiels.</summary>
    [BepInPlugin("scoutiq.imspiel", "ScoutIQ im Spiel", Version)]
    public class Plugin : BasePlugin
    {
        public const string Version = "1.0.0";
        private Bridge bridge;

        public override void Load()
        {
            MatchPredictor.Log.Info = m => base.Log.LogInfo(m);
            MatchPredictor.Log.Warn = m => base.Log.LogWarning(m);
            var settings = new Settings(Config); bridge = new Bridge(settings.Folder.Value.Trim());
            ScoutOverlay.Start(settings, bridge, AddComponent<ScoutWindow>(), Path.Combine(Paths.ConfigPath, "ScoutIQ.Probe.txt"));
            AddComponent<ScoutRunner>(); bridge.Start();
            MatchPredictor.Log.Info("ScoutIQ im Spiel ist bereit. Taste: " + settings.Key.Value);
        }

        public override bool Unload() { bridge?.Dispose(); return true; }
    }
}
