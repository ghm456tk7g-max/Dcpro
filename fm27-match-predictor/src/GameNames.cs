using System;
using System.Collections.Generic;
using System.Collections.Immutable;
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
    /// Alle Namen stehen in BepInEx\config\MatchPredictor.Namen.cfg. Du trägst dort die echten Namen aus deinem Dump ein
    /// und stellst Verbinden auf true. Neu übersetzen musst du nichts. Die Vorgaben unten sind Platzhalter: Sie sind geraten und nicht aus FM27 ausgelesen.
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
        /// <summary>false = nichts einhängen und nichts lesen. So kann das Plugin mit falschen Namen keinen Schaden anrichten.</summary>
        public readonly bool Connected;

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
            Connected = c.Bind("0 Start", "Verbinden", false, "Erst auf true stellen, wenn unten echte Namen stehen. Bei false hängt sich das Plugin nirgends ein.").Value;
            MethodName M(string key, string start, string what) { var m = new MethodName(key, c.Bind("1 Methoden", key, start, what).Value, Connected ? types : null); Methods.Add(m); return m; }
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
            if (types == null) { Problem = "aus, siehe Verbinden"; return null; }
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

        /* Wichtigstes zuerst. Die letzte Gruppe zeigt, wie die Oberfläche an ihre Daten kommt. */
        private static readonly (string title, string[] words)[] Groups =
        {
            ("SPIEL UND TAKTIK", new[] { "match", "tactic", "formation", "instruction", "shout", "substitut", "mentality", "lineup" }),
            ("KADER UND SPIELER", new[] { "squad", "player", "person", "attribute", "contract" }),
            ("SUCHE UND TRANSFERS", new[] { "search", "shortlist", "scout", "recruit", "transfer" }),
            ("DATENWEGE", new[] { "binding", "interop", "datahandler", "gameplugin", "channel" })
        };
        private const int MaxLetters = 12_000_000;

        /// <summary>
        /// Schreibt alle Klassen, die nach Spiel, Taktik, Kader oder Suche klingen, mit Eigenschaften und Methoden in eine Textdatei.
        /// Liest dafür nur die Dateien in BepInEx\interop und lädt keine davon ins Spiel. Läuft im Hintergrund.
        /// </summary>
        public int WriteList(string target)
        {
            var b = new StringBuilder("Match Predictor: Klassen deines Spiels aus BepInEx\\interop\r\nDie passenden Namen kommen in MatchPredictor.Namen.cfg.\r\n"); var done = new HashSet<(string, string)>(); var total = 0;
            var all = Index().Values.SelectMany(l => l).Distinct().Where(x => x.name.IndexOf('<') < 0).OrderBy(x => x.name, StringComparer.Ordinal).ToList(); var open = new Dictionary<string, (PEReader pe, MetadataReader r, Dictionary<string, TypeDefinitionHandle> types)>();
            try
            {
                foreach (var (title, words) in Groups)
                {
                    var hits = all.Where(x => !done.Contains(x) && Fits(x.name, words)).ToList(); b.Append("\r\n==================== ").Append(title).Append(": ").Append(hits.Count).Append(" Klassen\r\n");
                    foreach (var x in hits)
                    {
                        if (b.Length > MaxLetters) { b.Append("\r\n… gekürzt, die Liste wäre zu groß.\r\n"); goto Ende; }
                        done.Add(x); total++; b.Append("\r\n[").Append(Path.GetFileName(x.file)).Append("] ").Append(x.name);
                        try
                        {
                            if (!open.TryGetValue(x.file, out var o)) { var pe = new PEReader(File.OpenRead(x.file)); var r = pe.GetMetadataReader(); o = (pe, r, new Dictionary<string, TypeDefinitionHandle>()); foreach (var h in r.TypeDefinitions) o.types[FullName(r, h)] = h; open[x.file] = o; }
                            Describe(o.r, o.r.GetTypeDefinition(o.types[x.name]), b);
                        }
                        catch (Exception e) { b.Append("\r\n    (nicht lesbar: ").Append(e.GetType().Name).Append(")\r\n"); }
                    }
                }
                Ende: File.WriteAllText(target, b.ToString(), Encoding.UTF8);
            }
            finally { foreach (var o in open.Values) o.pe.Dispose(); }
            return total;
        }

        /* „Information“ enthält „formation“, hat aber nichts damit zu tun */
        private static bool Fits(string name, string[] words) { var n = name.Substring(name.LastIndexOf('.') + 1).ToLowerInvariant().Replace("information", ""); return words.Any(w => n.Contains(w)); }

        private static void Describe(MetadataReader r, TypeDefinition t, StringBuilder b)
        {
            var parent = t.BaseType.IsNil ? "" : t.BaseType.Kind switch { HandleKind.TypeReference => r.GetString(r.GetTypeReference((TypeReferenceHandle)t.BaseType).Name), HandleKind.TypeDefinition => r.GetString(r.GetTypeDefinition((TypeDefinitionHandle)t.BaseType).Name), _ => "" };
            b.Append(parent == "" || parent == "Object" ? "" : " : " + parent).Append("\r\n");
            if (parent == "Enum") { b.Append("    ").Append(string.Join(", ", t.GetFields().Select(f => r.GetString(r.GetFieldDefinition(f).Name)).Where(n => n != "value__").Take(80))).Append("\r\n"); return; }
            foreach (var h in t.GetProperties()) { var p = r.GetPropertyDefinition(h); b.Append("    ").Append(r.GetString(p.Name)).Append(" : ").Append(p.DecodeSignature(TypeText.One, null).ReturnType).Append("\r\n"); }
            foreach (var h in t.GetMethods())
            {
                var m = r.GetMethodDefinition(h); var n = r.GetString(m.Name); if ((m.Attributes & MethodAttributes.SpecialName) != 0 || n.StartsWith("get_", StringComparison.Ordinal) || n.StartsWith("set_", StringComparison.Ordinal)) continue;
                var sig = m.DecodeSignature(TypeText.One, null); var args = m.GetParameters().Select(q => r.GetParameter(q)).Where(q => q.SequenceNumber > 0).OrderBy(q => q.SequenceNumber).Select(q => r.GetString(q.Name)).ToArray();
                b.Append("    ").Append((m.Attributes & MethodAttributes.Static) != 0 ? "static " : "").Append(n).Append('(').Append(string.Join(", ", sig.ParameterTypes.Select((x, i) => x + (i < args.Length ? " " + args[i] : "")))).Append(") : ").Append(sig.ReturnType).Append("\r\n");
            }
        }

        /// <summary>Macht aus den Typangaben einer DLL lesbaren Text, ohne die DLL zu laden</summary>
        private sealed class TypeText : ISignatureTypeProvider<string, object>
        {
            public static readonly TypeText One = new TypeText();
            public string GetPrimitiveType(PrimitiveTypeCode c) => c.ToString();
            public string GetTypeFromDefinition(MetadataReader r, TypeDefinitionHandle h, byte k) => r.GetString(r.GetTypeDefinition(h).Name);
            public string GetTypeFromReference(MetadataReader r, TypeReferenceHandle h, byte k) => r.GetString(r.GetTypeReference(h).Name);
            public string GetTypeFromSpecification(MetadataReader r, object c, TypeSpecificationHandle h, byte k) => r.GetTypeSpecification(h).DecodeSignature(this, c);
            public string GetGenericInstantiation(string t, ImmutableArray<string> a) => (t.IndexOf('`') is var i && i > 0 ? t.Substring(0, i) : t) + "<" + string.Join(", ", a) + ">";
            public string GetSZArrayType(string t) => t + "[]";
            public string GetArrayType(string t, ArrayShape s) => t + "[" + new string(',', s.Rank - 1) + "]";
            public string GetByReferenceType(string t) => "ref " + t;
            public string GetPointerType(string t) => t + "*";
            public string GetPinnedType(string t) => t;
            public string GetModifiedType(string m, string t, bool required) => t;
            public string GetFunctionPointerType(MethodSignature<string> s) => "Funktion";
            public string GetGenericMethodParameter(object c, int i) => "T" + i;
            public string GetGenericTypeParameter(object c, int i) => "T" + i;
        }
    }
}
