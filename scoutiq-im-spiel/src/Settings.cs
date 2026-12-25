using System;
using BepInEx.Configuration;

namespace ScoutIQ.ImSpiel
{
    /// <summary>Taste fürs Fenster. Die Zahl ist der Tastencode von Windows (F1 = 0x70).</summary>
    internal enum WindowKey { F1 = 0x70, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11, F12 }

    /// <summary>Alle Einstellungen. Sie stehen in BepInEx\config\scoutiq.imspiel.cfg, die wichtigsten auch im Fenster unter „Mehr“.</summary>
    internal sealed class Settings
    {
        public readonly ConfigEntry<WindowKey> Key; public readonly ConfigEntry<bool> Point, ClicksAnyway; public readonly ConfigEntry<float> Rest, Scale, X, Y; public readonly ConfigEntry<string> Folder;
        public event Action Changed;

        public Settings(ConfigFile c)
        {
            Key = c.Bind("1 Bedienung", "Taste", WindowKey.F7, "Öffnet und schließt das Fenster.");
            Point = c.Bind("1 Bedienung", "SpielerUnterDerMaus", true, "true: Bleibt die Maus kurz auf einem Spielernamen stehen, zeigt das Fenster diesen Spieler.");
            Rest = c.Bind("1 Bedienung", "WartezeitSekunden", 0.3f, new ConfigDescription("So lange muss die Maus stehen, bevor nachgesehen wird.", new AcceptableValueRange<float>(0.1f, 3f)));
            Scale = c.Bind("1 Bedienung", "Groesse", 1f, new ConfigDescription("Größe des Fensters", new AcceptableValueRange<float>(0.7f, 1.8f)));
            X = c.Bind("1 Bedienung", "PositionX", 0.985f, new ConfigDescription("0 = links, 1 = rechts", new AcceptableValueRange<float>(0f, 1f)));
            Y = c.Bind("1 Bedienung", "PositionY", 0.12f, new ConfigDescription("0 = oben, 1 = unten", new AcceptableValueRange<float>(0f, 1f)));
            ClicksAnyway = c.Bind("2 Technik", "KlicksImmer", false, "Nur nötig, wenn das Fenster meldet, dass es Klicks nicht abfangen kann. true: Klicks gelten trotzdem, landen dann aber auch im Spiel darunter.");
            Folder = c.Bind("2 Technik", "Datenordner", "", "Leer lassen. Nur ausfüllen, wenn ScoutIQ seine Daten für das Spiel woanders ablegt.");
            c.SettingChanged += (_, _) => Changed?.Invoke();
        }
    }
}
