using System;
using System.Collections.Generic;

namespace BepInEx.Configuration
{
    /// <summary>Kleiner Ersatz für die Einstellungsdatei von BepInEx, damit die Tests ohne BepInEx laufen</summary>
    public class SettingChangedEventArgs : EventArgs { }
    public class AcceptableValueRange<T> where T : IComparable { public readonly T Min, Max; public AcceptableValueRange(T a, T b) { Min = a; Max = b; } }
    public class ConfigDescription { public ConfigDescription(string d, object range = null) { } }
    public class ConfigEntry<T> { internal ConfigFile File; private T v; public T Value { get => v; set { if (Equals(v, value)) return; v = value; File.Raise(); } } internal ConfigEntry<T> Start(T x) { v = x; return this; } }
    public class ConfigFile
    {
        public readonly Dictionary<string, string> Text = new Dictionary<string, string>();
        public event EventHandler<SettingChangedEventArgs> SettingChanged;
        internal void Raise() => SettingChanged?.Invoke(this, new SettingChangedEventArgs());
        public ConfigEntry<T> Bind<T>(string s, string k, T d, string t) => Bind(s, k, d, new ConfigDescription(t));
        public ConfigEntry<T> Bind<T>(string s, string k, T d, ConfigDescription c = null)
        {
            /* Diese Zeichen verbietet auch das echte BepInEx */
            foreach (var x in s + k) if ("=\n\t\\\"'[]".IndexOf(x) >= 0) throw new ArgumentException("verbotenes Zeichen in " + s + "/" + k);
            return new ConfigEntry<T> { File = this }.Start(Text.TryGetValue(k, out var o) ? (T)(typeof(T) == typeof(bool) ? (object)bool.Parse(o) : o) : d);
        }
    }
}
