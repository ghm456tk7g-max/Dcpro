using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Linq.Expressions;
using System.Reflection;
using System.Text;
using Il2CppInterop.Runtime;
using Il2CppInterop.Runtime.InteropTypes;

namespace MatchPredictor
{
    // ---------------------------------------------------------------------------------------------
    //  WRAPPER: Hüllen um die Objekte des Spiels. Nur hier und in MatchDataHooks.cs werden sie angefasst.
    //  Welche Eigenschaft gelesen wird, steht in MatchPredictor.Namen.cfg (GameNames.cs).
    // ---------------------------------------------------------------------------------------------

    /// <summary>Hülle um die Match-Engine (Platzhalter: MatchEngine)</summary>
    internal readonly struct MatchEngineWrapper
    {
        private readonly object o; private readonly GameNames n;
        public MatchEngineWrapper(object engine, GameNames names) { o = engine; n = names; }
        public float? Minute => n.Minute.Number(o);
        public bool? MyTeamIsHome => n.MyTeamIsHome.Flag(o);
        public TeamWrapper Team(bool home) => new TeamWrapper((home ? n.HomeTeam : n.AwayTeam).Get(o), n);
    }

    /// <summary>Hülle um eine Mannschaft samt Taktik (Platzhalter: TacticsManager, TeamInstructions)</summary>
    internal readonly struct TeamWrapper
    {
        private readonly object o; private readonly GameNames n;
        public TeamWrapper(object team, GameNames names) { o = team; n = names; }
        public bool Exists => o != null;

        public void ReadInto(TeamSnapshot t)
        {
            if (o == null) return;
            t.Name = n.TeamName.Text(o); t.Formation = n.Formation.Text(o); t.Mentality = n.Mentality.Text(o);
            t.Instructions = InstructionReader.Read(n.TeamInstructions.Get(o), n.InstructionText);
            for (var i = 0; i < t.Stats.Length; i++) t.Stats[i] = n.TeamStats[i].Number(o);
            foreach (var p in GameList.Items(n.Players.Get(o), 30)) { var x = new PlayerSnapshot(); new PlayerWrapper(p, n).ReadInto(x); if (x.Name != "") t.Players.Add(x); }
        }
    }

    /// <summary>Hülle um einen Spieler mit seinen Anweisungen (Platzhalter: PlayerInstructions)</summary>
    internal readonly struct PlayerWrapper
    {
        private readonly object o; private readonly GameNames n;
        public PlayerWrapper(object player, GameNames names) { o = player; n = names; }

        public void ReadInto(PlayerSnapshot p)
        {
            p.Name = n.PlayerName.Text(o); p.Number = n.Number.Number(o) is float f ? (int)f : (int?)null; p.Position = n.Position.Text(o); p.Role = n.Role.Text(o);
            p.OnPitch = n.OnPitch.Flag(o) ?? true;
            if (!p.OnPitch) return;
            p.Instructions = InstructionReader.Read(n.PlayerInstructions.Get(o), n.InstructionText);
            for (var i = 0; i < p.Stats.Length; i++) p.Stats[i] = n.PlayerStats[i].Number(o);
        }
    }

    /// <summary>Verbindet die Hüllen mit dem übrigen Plugin</summary>
    internal sealed class GameSource : IMatchSource
    {
        private readonly GameNames names; private readonly PredictorSettings settings;
        public GameSource(GameNames names, PredictorSettings settings) { this.names = names; this.settings = settings; }
        public long MatchId => MatchEvents.EngineId;

        public bool TryReadHeader(MatchSnapshot s)
        {
            var engine = Engine();
            if (engine == null || MatchEvents.Finished) return false;
            var w = new MatchEngineWrapper(engine, names);
            var minute = w.Minute; s.Minute = minute ?? 0; s.Started = MatchEvents.Started || minute > 0;
            s.MyTeamIsHome = settings.MyTeam.Value switch { MyTeamChoice.Heim => true, MyTeamChoice.Auswaerts => false, _ => w.MyTeamIsHome ?? true };
            return true;
        }

        public void ReadTeam(MatchSnapshot s, bool mine)
        {
            var engine = Engine(); if (engine == null) return;
            new MatchEngineWrapper(engine, names).Team(mine == s.MyTeamIsHome).ReadInto(mine ? s.Mine : s.Opponent);
        }

        /* Ohne Takt-Methode hilft die statische Eigenschaft „Instanz“ */
        private object Engine()
        {
            if (names.Tick.Resolve() != null) return MatchEvents.Engine;
            var m = names.Instance.Resolve(); if (m == null || !m.IsStatic) return MatchEvents.Engine;
            object o; try { o = m.Invoke(null, null); } catch (Exception) { return null; }
            if (o == null) MatchEvents.Forget(); else MatchEvents.OnTick(o);
            return o;
        }
    }

    /// <summary>
    /// Ein Weg wie „Tactics.Mentality|Mentality“. Der Zugriff wird je Klasse einmal übersetzt und danach nur noch aufgerufen,
    /// das ist rund hundertmal schneller als gewöhnliche Reflection. Ein Weg, der dreimal hintereinander scheitert, wird bis zum nächsten Spiel
    /// nicht mehr versucht: Ausnahmen sind teuer und würden sonst jede Sekunde ruckeln.
    /// </summary>
    internal sealed class MemberPath
    {
        public readonly string Key, Way;
        private readonly string[][] ways;
        private int errors, good = -1;
        /// <summary>null = noch nicht versucht, sonst ob schon einmal etwas ankam</summary>
        public bool? Works { get; private set; }

        public MemberPath(string key, string text) { Key = key; Way = (text ?? "").Trim(); ways = Way.Split('|').Select(w => w.Trim()).Where(w => w != "").Select(w => w.Split('.')).ToArray(); }

        public void Reset() { errors = 0; good = -1; }

        public object Get(object root)
        {
            if (root == null || ways.Length == 0 || errors >= 3) return null;
            try
            {
                for (var i = good < 0 ? 0 : good; i < ways.Length; i++) if (Walk(root, ways[i], out var v)) { good = i; errors = 0; if (v != null || Works == null) Works = v != null; return v; }
                Works ??= false; return null;
            }
            catch (Exception e) { Works ??= false; if (++errors == 3) Log.Warn(Key + " („" + Way + "“) lässt sich nicht lesen und ruht bis zum nächsten Spiel: " + (e.InnerException ?? e).Message); return null; }
        }

        private static bool Walk(object o, string[] way, out object value)
        {
            value = null;
            foreach (var step in way) { if (o == null) return true; var f = Members.Getter(o.GetType(), step); if (f == null) { o = RealType.Of(o); f = Members.Getter(o.GetType(), step); if (f == null) return false; } o = f(o); }
            value = o; return true;
        }

        public float? Number(object root) => Members.Number(Get(root));
        public bool? Flag(object root) { var v = Get(root); return v is bool b ? b : Members.Number(v) is float f ? f != 0 : (bool?)null; }
        public string Text(object root) => Members.Text(Get(root));
    }

    /// <summary>
    /// Il2CppInterop gibt ein Objekt immer als die Klasse zurück, die an der Eigenschaft steht. Steht dort nur die Grundklasse,
    /// fehlen die Eigenschaften der echten Klasse. Dann fragt diese Hilfe das Spiel nach der echten Klasse und tauscht die Hülle.
    /// </summary>
    internal static class RealType
    {
        public static TypeFinder Types;
        private static readonly Dictionary<IntPtr, ConstructorInfo> Cache = new Dictionary<IntPtr, ConstructorInfo>();

        public static object Of(object o)
        {
            if (Types == null || !(o is Il2CppObjectBase b)) return o;
            var k = IL2CPP.il2cpp_object_get_class(b.Pointer);
            if (!Cache.TryGetValue(k, out var make)) { var t = Types.Find(Name(k)); Cache[k] = make = t != null && t != o.GetType() && o.GetType().IsAssignableFrom(t) ? t.GetConstructor(new[] { typeof(IntPtr) }) : null; }
            return make == null ? o : make.Invoke(new object[] { b.Pointer });
        }

        private static string Name(IntPtr k)
        {
            var outer = IL2CPP.il2cpp_class_get_declaring_type(k); var n = IL2CPP.il2cpp_class_get_name_(k);
            if (outer != IntPtr.Zero) return Name(outer) + "+" + n;
            var ns = IL2CPP.il2cpp_class_get_namespace_(k); return string.IsNullOrEmpty(ns) ? n : ns + "." + n;
        }
    }

    internal static class Members
    {
        private static readonly Dictionary<(Type, string), Func<object, object>> Cache = new Dictionary<(Type, string), Func<object, object>>();
        private const BindingFlags All = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.FlattenHierarchy;

        public static Func<object, object> Getter(Type t, string name)
        {
            if (Cache.TryGetValue((t, name), out var f)) return f;
            return Cache[(t, name)] = Build(t, name, StringComparison.Ordinal) ?? Build(t, name, StringComparison.OrdinalIgnoreCase);
        }

        private static Func<object, object> Build(Type t, string name, StringComparison how)
        {
            var arg = Expression.Parameter(typeof(object)); var self = Expression.Convert(arg, t); Expression body = null;
            var p = t.GetProperties(All).FirstOrDefault(x => string.Equals(x.Name, name, how) && x.CanRead && x.GetIndexParameters().Length == 0);
            if (p != null) body = Expression.Property(self, p);
            else if (t.GetFields(All).FirstOrDefault(x => string.Equals(x.Name, name, how)) is FieldInfo fi) body = Expression.Field(self, fi);
            else if (t.GetMethods(All).FirstOrDefault(x => string.Equals(x.Name, name, how) && x.GetParameters().Length == 0 && x.ReturnType != typeof(void) && !x.ContainsGenericParameters) is MethodInfo m) body = Expression.Call(self, m);
            return body == null ? null : Expression.Lambda<Func<object, object>>(Expression.Convert(body, typeof(object)), arg).Compile();
        }

        public static float? Number(object v)
        {
            switch (v)
            {
                case null: case bool _: return null;
                case float f: return float.IsNaN(f) || float.IsInfinity(f) ? (float?)null : f;
                case int i: return i;
                case string s: return float.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var x) ? x : (float?)null;
                case IConvertible c when !(v is Enum): try { var d = c.ToSingle(CultureInfo.InvariantCulture); return float.IsNaN(d) || float.IsInfinity(d) ? (float?)null : d; } catch (Exception) { return null; }
                default: return null;
            }
        }

        /// <summary>Text, Name eines Enums, Zahl oder „Name“ eines Objekts</summary>
        public static string Text(object v)
        {
            switch (v)
            {
                case null: return "";
                case string s: return s.Trim();
                case Enum e: return Nice(e.ToString());
                case IConvertible c: return c.ToString(CultureInfo.InvariantCulture);
            }
            foreach (var n in new[] { "DisplayName", "Name", "name" }) { var f = Getter(v.GetType(), n); if (f != null && f(v) is string s && s != "") return s.Trim(); }
            var text = v.ToString(); return text == null || text == v.GetType().FullName || text == v.GetType().Name ? "" : text;
        }

        /// <summary>„PlayOutOfDefence“ und „PLAY_OUT_OF_DEFENCE“ werden zu „Play Out Of Defence“. „Formation_4_4_2“ wird zu „4-4-2“.</summary>
        public static string Nice(string s)
        {
            var digits = s.Where(char.IsDigit).ToArray();
            if (digits.Length >= 3 && digits.Length <= 5 && digits.Sum(d => d - '0') == 10 && s.Count(char.IsLetter) <= 10) return string.Join("-", digits);
            var b = new StringBuilder(); var shout = s.Any(char.IsLetter) && !s.Any(char.IsLower);
            for (var i = 0; i < s.Length; i++)
            {
                var ch = s[i]; if (ch == '_') { if (b.Length > 0 && b[b.Length - 1] != ' ') b.Append(' '); continue; }
                if (!shout && i > 0 && char.IsUpper(ch) && (char.IsLower(s[i - 1]) || i + 1 < s.Length && char.IsLower(s[i + 1]) && char.IsLetter(s[i - 1]))) if (b.Length > 0 && b[b.Length - 1] != ' ') b.Append(' ');
                b.Append(shout && b.Length > 0 && b[b.Length - 1] != ' ' ? char.ToLowerInvariant(ch) : ch);
            }
            return b.ToString().Trim();
        }
    }

    /// <summary>Listen des Spiels: IL2CPP-Arrays, Il2CppSystem…List und gewöhnliche Listen</summary>
    internal static class GameList
    {
        private static readonly Dictionary<Type, (Func<object, object> count, MethodInfo item)> Cache = new Dictionary<Type, (Func<object, object>, MethodInfo)>();

        public static bool IsList(object o) => o != null && !(o is string) && (o is IEnumerable || Shape(o.GetType()).item != null);

        public static List<object> Items(object o, int max)
        {
            var l = new List<object>(); if (o == null || o is string) return l;
            if (o is IEnumerable e) { foreach (var x in e) { if (x != null) l.Add(x); if (l.Count >= max) break; } return l; }
            var (count, item) = Shape(o.GetType()); if (item == null) return l;
            try { var n = Math.Min((int)(Members.Number(count(o)) ?? 0), max); var a = new object[1]; for (var i = 0; i < n; i++) { a[0] = i; if (item.Invoke(o, a) is object x) l.Add(x); } }
            catch (Exception) { /* Die Liste ändert sich gerade: beim nächsten Mal */ }
            return l;
        }

        private static (Func<object, object> count, MethodInfo item) Shape(Type t)
        {
            if (Cache.TryGetValue(t, out var s)) return s;
            var c = Members.Getter(t, "Count") ?? Members.Getter(t, "Length");
            var g = t.GetMethods(BindingFlags.Public | BindingFlags.Instance).FirstOrDefault(m => m.Name == "get_Item" && m.GetParameters().Length == 1 && m.GetParameters()[0].ParameterType == typeof(int));
            if (t.GetMethod("ContainsKey") != null) g = null; // Wörterbuch: get_Item(int) wäre hier der Schlüssel, nicht der Platz
            return Cache[t] = c != null && g != null ? (c, g) : (null, null);
        }
    }

    /// <summary>
    /// Anweisungen lesen. Zwei Bauarten sind üblich und beide gehen: eine Liste von Namen, Enums oder Objekten
    /// oder ein Objekt mit einer Eigenschaft je Anweisung (bool oder Enum). Was auf „aus“ oder Standard steht, wird weggelassen.
    /// </summary>
    internal static class InstructionReader
    {
        private static readonly string[] Off = { "none", "default", "normal", "standard", "off", "unset", "notset", "balanced" };
        private static readonly Dictionary<Type, (string name, Func<object, object> get)[]> Cache = new Dictionary<Type, (string, Func<object, object>)[]>();

        public static string[] Read(object o, MemberPath text)
        {
            if (o == null) return null;
            if (o is string s) return s.Split(new[] { ',', ';', '\n' }, StringSplitOptions.RemoveEmptyEntries).Select(x => x.Trim()).Where(x => x != "").ToArray();
            if (GameList.IsList(o)) return GameList.Items(o, 40).Select(x => x is string || x is IConvertible ? Members.Text(x) : FirstOf(text.Text(x), Members.Text(x))).Where(x => x != "" && !Off.Contains(x.ToLowerInvariant())).Distinct().ToArray();
            var l = new List<string>();
            foreach (var (name, get) in Properties(o.GetType()))
            {
                object v; try { v = get(o); } catch (Exception) { continue; }
                if (v is bool b) { if (b) l.Add(Members.Nice(name)); }
                else if (v is Enum e && Convert.ToInt64(e) != 0 && !Off.Contains(e.ToString().ToLowerInvariant())) l.Add(Members.Nice(name) + ": " + Members.Nice(e.ToString()));
            }
            return l.ToArray();
        }

        private static string FirstOf(string a, string b) => a != "" ? a : b;

        private static (string name, Func<object, object> get)[] Properties(Type t)
        {
            if (Cache.TryGetValue(t, out var l)) return l;
            /* Nur die eigenen Eigenschaften der Klasse, nicht die von Il2CppObjectBase (Pointer, WasCollected …) */
            l = t.GetProperties(BindingFlags.Public | BindingFlags.Instance).Where(p => p.CanRead && p.GetIndexParameters().Length == 0 && (p.PropertyType == typeof(bool) || p.PropertyType.IsEnum) && p.DeclaringType != null && p.DeclaringType.Namespace?.StartsWith("Il2CppInterop", StringComparison.Ordinal) != true).Select(p => (p.Name, Members.Getter(t, p.Name))).Where(x => x.Item2 != null).ToArray();
            return Cache[t] = l;
        }
    }
}
