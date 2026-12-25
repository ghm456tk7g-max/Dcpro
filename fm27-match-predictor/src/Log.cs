using System;

namespace MatchPredictor
{
    /// <summary>Ausgabe ins BepInEx-Protokoll. Der übrige Code kennt BepInEx dadurch nicht und lässt sich ohne das Spiel testen.</summary>
    internal static class Log
    {
        public static Action<string> Info = _ => { };
        public static Action<string> Warn = _ => { };
    }
}
