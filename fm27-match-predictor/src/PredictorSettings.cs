using System;
using BepInEx.Configuration;

namespace MatchPredictor
{
    /// <summary>Taste fürs Overlay. Die Zahl ist der Tastencode von Windows (F1 = 0x70).</summary>
    internal enum HotKey { F1 = 0x70, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12 }

    internal enum MyTeamChoice { Automatisch, Heim, Auswaerts }

    /// <summary>
    /// Alle Einstellungen. Sie stehen in BepInEx\config\matchpredictor.fm27.cfg, die wichtigsten auch im Overlay.
    /// Die Klassennamen des Spiels stehen getrennt davon in MatchPredictor.Namen.cfg (siehe GameNames.cs).
    /// </summary>
    internal sealed class PredictorSettings
    {
        public readonly ConfigEntry<HotKey> ToggleKey;
        public readonly ConfigEntry<bool> OnlyDuringMatch, NotifyChanges, ScoreForecast, WriteClassList;
        public readonly ConfigEntry<MyTeamChoice> MyTeam;
        public readonly ConfigEntry<float> Interval, Scale, PanelX, PanelY;

        /// <summary>Wird gerufen, wenn sich etwas ändert: im Overlay oder in der Datei</summary>
        public event Action Changed;

        public PredictorSettings(ConfigFile c)
        {
            ToggleKey = c.Bind("1 Bedienung", "Taste", HotKey.F8, "Blendet das Overlay ein und aus. Zusammen mit Umschalt: nächste Seite.");
            OnlyDuringMatch = c.Bind("1 Bedienung", "NurImSpiel", true, "true: Das Overlay öffnet sich nur, während ein Spiel läuft.");
            NotifyChanges = c.Bind("1 Bedienung", "Hinweise", true, "Zeigt kurz einen Hinweis, wenn der Gegner seine Taktik ändert. Auch bei ausgeblendetem Overlay.");
            Scale = c.Bind("1 Bedienung", "Groesse", 1f, new ConfigDescription("Größe des Overlays", new AcceptableValueRange<float>(0.7f, 1.8f)));
            PanelX = c.Bind("1 Bedienung", "PositionX", 0.985f, new ConfigDescription("0 = links, 1 = rechts", new AcceptableValueRange<float>(0f, 1f)));
            PanelY = c.Bind("1 Bedienung", "PositionY", 0.10f, new ConfigDescription("0 = oben, 1 = unten", new AcceptableValueRange<float>(0f, 1f)));

            ScoreForecast = c.Bind("2 Ergebnisprognose", "Aktiv", false, "Schätzt das Endergebnis. Standardmäßig aus.");

            Interval = c.Bind("3 Daten", "AktualisierungSekunden", 1f, new ConfigDescription("So oft wird das Spiel gelesen. Dauert das Lesen zu lange, streckt das Plugin den Abstand selbst.", new AcceptableValueRange<float>(0.5f, 10f)));
            MyTeam = c.Bind("3 Daten", "MeineMannschaft", MyTeamChoice.Automatisch, "Falls das Plugin deine Mannschaft nicht selbst erkennt: Heim oder Auswaerts.");
            WriteClassList = c.Bind("3 Daten", "KlassenlisteSchreiben", false, "Schreibt MatchPredictor.Klassen.txt beim nächsten Start neu, zum Beispiel nach einem Update des Spiels. Beim allerersten Start entsteht die Datei von selbst.");

            c.SettingChanged += (_, _) => Changed?.Invoke();
        }
    }
}
