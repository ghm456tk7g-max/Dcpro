using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Text;
using BepInEx.Configuration;

namespace MatchPredictor
{
    /// <summary>
    /// HIER VERKNÜPFST DU DAS PLUGIN MIT DEM SPIEL.
    /// Alle Namen stehen in BepInEx\config\MatchPredictor.Namen.cfg. Du trägst dort die echten Namen aus deinem Dump ein,
    /// neu übersetzen musst du nichts. Die Vorgaben unten sind Platzhalter: Sie sind geraten und nicht aus FM27 ausgelesen.
    ///
    /// Schreibweise
    ///   Methode:  Klasse::Methode        zum Beispiel MatchEngine::Update oder FM.Match.MatchEngine::Update
    ///             Klasse::Methode(2)     bei mehreren gleichnamigen: die mit zwei Parametern
    ///   Wert:     HomeTeam.Tactics.Mentality   Punkt = weiter ins nächste Objekt. Eigenschaft, Feld oder Methode ohne Parameter
    ///             CurrentMinute|Minute         senkrechter Strich = wenn es das erste nicht gibt, nimm das zweite
    ///   Leer lassen = gibt es nicht. Das Plugin zeigt dann „–“.
    /// </summary>
    internal sealed class GameNames
    {
        // Methoden, an die sich Harmony hängt (MatchDataHooks.cs)
        public readonly MethodName Tick, KickOff, FullTime, TacticsApplied, Substitution, Shout;
        // Statische Eigenschaft mit der laufenden Match-Engine. Nur nötig, wenn es keine passende Tick-Methode gibt
        public readonly MethodName Instance;

        // Werte ab dem MatchEngine-Objekt
        public readonly MemberPath Minute, HomeTeam, AwayTeam, MyTeamIsHome;
        // Werte ab einem Team-Objekt
        public readonly MemberPath TeamName, Formation, Mentality, TeamInstructions, Players;
        public readonly MemberPath[] TeamStats = new MemberPath[Enum.GetValues(typeof(TeamStat)).Length];
        // Werte ab einem Spieler-Objekt
        public readonly MemberPath PlayerName, Number, Position, Role, PlayerInstructions, OnPitch;
        public readonly MemberPath[] PlayerStats = new MemberPath[Enum.GetValues(typeof(PlayerStat)).Length];
        // Text einer einzelnen Anweisung, falls die Liste Objekte statt Namen enthält
        public readonly MemberPath InstructionText;

        public readonly List<MethodName> Methods = new List<MethodName>();
        public readonly List<MemberPath> Paths = new List<MemberPath>();

        public GameNames(ConfigFile c, TypeFinder types)
        {
            MethodName M(string key, string start, string what) { var m = new MethodName(key, c.Bind("1 Methoden", key, start, what).Value, types); Methods.Add(m); return m; }
            MemberPath P(string part, string key, string start, string what) { var p = new MemberPath(part + " / " + key, c.Bind(part, key, start, what).Value); Paths.Add(p); return p; }

            Tick = M("Takt", "MatchEngine::Update", "Läuft während des Spiels regelmäßig. Liefert das MatchEngine-Objekt. Nimm keine Methode, die für jeden Spieler einzeln läuft.");
            KickOff = M("Anpfiff", "MatchEngine::OnKickOff", "Läuft einmal beim Anpfiff.");
            FullTime = M("Abpfiff", "MatchEngine::OnFullTime", "Läuft einmal am Ende.");
            TacticsApplied = M("TaktikGesetzt", "TacticsManager::ApplyTactics", "Läuft, wenn eine Mannschaft eine neue Taktik bekommt.");
            Substitution = M("Auswechslung", "TacticsManager::MakeSubstitution", "Läuft bei jeder Auswechslung.");
            Shout = M("Zuruf", "TacticsManager::UseShout", "Läuft bei jedem Zuruf.");
            Instance = M("Instanz", "", "Nur falls es keine Takt-Methode gibt: statische Eigenschaft mit der laufenden MatchEngine, zum Beispiel MatchEngine::Instance.");

            const string spiel = "2 Spiel", team = "3 Mannschaft", spieler = "4 Spieler";
            Minute = P(spiel, "Minute", "CurrentMinute|Minute|MatchTime", "Spielminute als Zahl");
            HomeTeam = P(spiel, "Heim", "HomeTeam", "Objekt der Heimmannschaft");
            AwayTeam = P(spiel, "Auswaerts", "AwayTeam", "Objekt der Auswärtsmannschaft");
            MyTeamIsHome = P(spiel, "IchBinHeim", "IsUserHome|HomeTeam.IsUserControlled|HomeTeam.IsHuman", "true, wenn du die Heimmannschaft trainierst");

            TeamName = P(team, "Name", "Name|ShortName", "");
            Formation = P(team, "Formation", "Tactics.Formation|Formation", "Text, Name oder Objekt mit Namen");
            Mentality = P(team, "Mentalitaet", "Tactics.Mentality|Mentality", "");
            TeamInstructions = P(team, "Anweisungen", "Tactics.TeamInstructions|TeamInstructions", "Liste, oder ein Objekt mit einer Eigenschaft je Anweisung");
            Players = P(team, "Spieler", "Players|Lineup", "Liste der Spieler, auch der Bank");
            string[] ts = { "Goals", "Shots", "ShotsOnTarget", "ExpectedGoals|XG", "Possession", "PassesAttempted", "PassesCompleted", "LongPasses", "ProgressivePasses", "FinalThirdEntries", "RedCards" };
            string[] tn = { "Tore", "Schuesse", "SchuesseAufsTor", "xG", "Ballbesitz", "Paesse", "PaesseAngekommen", "LangePaesse", "ProgressivePaesse", "ImLetztenDrittel", "RoteKarten" };
            for (var i = 0; i < ts.Length; i++) TeamStats[i] = P(team, tn[i], Prefix("Stats.", ts[i]), "");

            PlayerName = P(spieler, "Name", "Name|Player.Name", "");
            Number = P(spieler, "Nummer", "ShirtNumber|Number", "");
            Position = P(spieler, "Position", "Position", "");
            Role = P(spieler, "Rolle", "Role", "");
            PlayerInstructions = P(spieler, "Anweisungen", "PlayerInstructions|Instructions", "Liste, oder ein Objekt mit einer Eigenschaft je Anweisung");
            InstructionText = P(spieler, "AnweisungText", "Name|DisplayName|Type", "Text einer einzelnen Anweisung, falls die Liste Objekte enthält");
            OnPitch = P(spieler, "AufDemPlatz", "IsOnPitch|OnPitch", "false = Bank oder ausgewechselt");
            string[] ps = { "MinutesPlayed|Minutes", "Rating", "PassesAttempted", "PassesCompleted", "LongPasses", "ProgressivePasses", "Crosses", "Dribbles", "Shots", "Pressures", "Tackles", "AveragePositionX" };
            string[] pn = { "Minuten", "Note", "Paesse", "PaesseAngekommen", "LangePaesse", "ProgressivePaesse", "Flanken", "Dribblings", "Schuesse", "Pressing", "Tacklings", "DurchschnittX" };
            for (var i = 0; i < ps.Length; i++) PlayerStats[i] = P(spieler, pn[i], Prefix("Stats.", ps[i]), i == (int)PlayerStat.AverageX ? "Mittlere Position, 0 = eigenes Tor, 100 = Tor des Gegners" : "");
        }

        private static string Prefix(string p, string names) => string.Join("|", names.Split('|').Select(n => p + n));
    }

    /// <summary>„Klasse::Methode“ aus der Datei. Sucht die Methode genau einmal und merkt sich das Ergebnis.</summary>
    internal sealed class MethodName
    {
        public readonly string Key, Text;
        private readonly TypeFinder types;
        private bool searched;
        private MethodInfo found;
        public string Problem { get; private set; }

        public MethodName(string key, string text, TypeFinder types) { Key = key; Text = (text ?? "").Trim(); this.types = types; }

        public MethodInfo Resolve()
        {
            if (searched) return found;
            searched = true;
            if (Text == "") { Problem = "nicht eingetragen"; return null; }
            var cut = Text.IndexOf("::", StringComparison.Ordinal);
            if (cut <= 0) { Problem = "Schreibweise: Klasse::Methode"; return null; }
            string type = Text.Substring(0, cut), name = Text.Substring(cut + 2); int count = -1;
            if (name.EndsWith(")") && name.IndexOf('(') is var o && o > 0) { if (!int.TryParse(name.Substring(o + 1, name.Length - o - 2), out count)) count = name.EndsWith("()") ? 0 : -1; name = name.Substring(0, o); }
            var t = types.Find(type);
            if (t == null) { Problem = "Klasse „" + type + "“ gibt es nicht"; return null; }
            const BindingFlags all = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static;
            var l = t.GetMethods(all).Where(m => (m.Name == name || m.Name == "get_" + name) && !m.IsAbstract && !m.ContainsGenericParameters && (count < 0 || m.GetParameters().Length == count)).ToArray();
            if (l.Length == 0) { Problem = "„" + t.FullName + "“ hat keine Methode „" + name + "“"; return null; }
            found = l[0];
            if (l.Length > 1) Log.Warn(Key + ": „" + Text + "“ gibt es " + l.Length + "-mal. Ich nehme die mit " + found.GetParameters().Length + " Parametern. Mit " + type + "::" + name + "(Anzahl) wählst du selbst.");
            return found;
        }
    }

    /// <summary>
    /// Findet Klassen in BepInEx\interop. Liest dafür nur die Namenstabellen der Dateien und lädt erst die DLL, in der die Klasse steckt.
    /// So kostet der Start kaum Zeit, auch bei über hundert DLLs.
    /// </summary>
    internal sealed class TypeFinder
    {
        private static readonly string[] Skip = { "Unity", "Il2Cpp", "System", "mscorlib", "netstandard", "Mono.", "Newtonsoft", "__Generated" };
        private readonly string folder;
        private Dictionary<string, List<(string file, string name)>> index;
        public int Files { get; private set; }

        public TypeFinder(string interopFolder) { folder = interopFolder; }

        private Dictionary<string, List<(string file, string name)>> Index() { lock (Skip) return index ??= Build(); }

        private Dictionary<string, List<(string file, string name)>> Build()
        {
            var index = new Dictionary<string, List<(string file, string name)>>(StringComparer.Ordinal);
            foreach (var f in GameFiles())
                try
                {
                    using var pe = new PEReader(File.OpenRead(f));
                    if (!pe.HasMetadata) continue;
                    var r = pe.GetMetadataReader(); Files++;
                    foreach (var h in r.TypeDefinitions)
                    {
                        var full = FullName(r, h); var shortName = full.Substring(full.LastIndexOfAny(new[] { '.', '+' }) + 1);
                        if (shortName.Length == 0 || shortName[0] == '<') continue;
                        foreach (var k in shortName == full ? new[] { full } : new[] { shortName, full }) { if (!index.TryGetValue(k, out var l)) index[k] = l = new List<(string, string)>(); l.Add((f, full)); }
                    }
                }
                catch (Exception e) { Log.Warn(Path.GetFileName(f) + " lässt sich nicht lesen: " + e.Message); }
            return index;
        }

        private IEnumerable<string> GameFiles() => !Directory.Exists(folder) ? Array.Empty<string>() : Directory.GetFiles(folder, "*.dll").Where(f => !Skip.Any(s => Path.GetFileName(f).StartsWith(s, StringComparison.OrdinalIgnoreCase))).OrderBy(f => f);

        private static string FullName(MetadataReader r, TypeDefinitionHandle h)
        {
            var t = r.GetTypeDefinition(h); var n = r.GetString(t.Name); var outer = t.GetDeclaringType();
            if (!outer.IsNil) return FullName(r, outer) + "+" + n;
            var ns = r.GetString(t.Namespace); return ns.Length == 0 ? n : ns + "." + n;
        }

        public Type Find(string name)
        {
            if (!Index().TryGetValue(name.Replace('/', '+'), out var l)) return null;
            if (l.Count > 1) Log.Warn("„" + name + "“ gibt es mehrmals: " + string.Join(", ", l.Select(x => x.name).Take(5)) + ". Ich nehme " + l[0].name + ". Besser den vollen Namen eintragen.");
            return Load(l[0].file).GetType(l[0].name, false);
        }

        /* Über den Namen laden, damit BepInEx dieselbe Datei nicht zweimal lädt */
        private static Assembly Load(string file) { try { return Assembly.Load(new AssemblyName(Path.GetFileNameWithoutExtension(file))); } catch (Exception) { return Assembly.LoadFrom(file); } }

        private static readonly string[] Words = { "match", "tactic", "formation", "instruction", "shout", "substitut", "mentality", "lineup" };

        /// <summary>Schreibt alle Klassen, die nach Spiel oder Taktik klingen, mit ihren Eigenschaften und Methoden in eine Textdatei. Läuft im Hintergrund.</summary>
        public int WriteList(string target)
        {
            var hits = Index().Values.SelectMany(l => l).Distinct().Where(x => Words.Any(w => x.name.IndexOf(w, StringComparison.OrdinalIgnoreCase) >= 0) && x.name.IndexOf('<') < 0).OrderBy(x => x.name, StringComparer.Ordinal).ToList();
            var b = new StringBuilder("Klassen in " + folder + ", die nach Spiel oder Taktik klingen: " + hits.Count + "\r\nDie passenden Namen trägst du in MatchPredictor.Namen.cfg ein.\r\n");
            const BindingFlags own = BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly;
            foreach (var (file, name) in hits)
            {
                b.Append("\r\n[").Append(Path.GetFileName(file)).Append("] ").Append(name).Append("\r\n");
                try
                {
                    var t = Load(file).GetType(name, false); if (t == null) continue;
                    foreach (var p in t.GetProperties(own)) if (!p.Name.StartsWith("Native", StringComparison.Ordinal)) b.Append("    ").Append(p.Name).Append(" : ").Append(p.PropertyType.Name).Append("\r\n");
                    foreach (var m in t.GetMethods(own)) if (!m.IsSpecialName) b.Append("    ").Append(m.Name).Append('(').Append(string.Join(", ", m.GetParameters().Select(q => q.ParameterType.Name + " " + q.Name))).Append(")\r\n");
                }
                catch (Exception e) { b.Append("    (nicht lesbar: ").Append(e.GetType().Name).Append(")\r\n"); }
            }
            File.WriteAllText(target, b.ToString(), Encoding.UTF8);
            return hits.Count;
        }
    }
}
