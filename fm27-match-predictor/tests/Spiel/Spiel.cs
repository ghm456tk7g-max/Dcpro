using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;

namespace FM.Match
{
    public enum Formation { None, Formation_4_4_2, Formation_3_4_3, Formation_4_2_3_1 }
    public enum Mentality { VeryDefensive, Defensive, Cautious, Balanced, Positive, Attacking, VeryAttacking }
    public enum PassingStyle { Standard, ShorterPassing, MoreDirectPassing }
    public enum PlayerInstruction { None, GetFurtherForward, HoldPosition, CrossMoreOften, ShootMoreOften, CloseDownMore, DribbleMore }
    public enum ShoutType { Encourage, DemandMore, Berate }

    /// <summary>Wie Il2CppSystem.Collections.Generic.List: Count und Index, aber kein IEnumerable</summary>
    public class SpielListe<T> { private readonly List<T> l = new List<T>(); public int Count => l.Count; public T this[int i] { get => l[i]; set => l[i] = value; } public void Add(T x) => l.Add(x); public void Clear() => l.Clear(); }

    public class TeamInstructions { public PassingStyle Passing { get; set; } public bool CounterPress { get; set; } public bool MuchMorePressing { get; set; } public bool WasteTime { get; set; } }
    public class Tactics { public Formation Formation { get; set; } public Mentality Mentality { get; set; } public TeamInstructions TeamInstructions { get; set; } = new TeamInstructions(); }
    public class PlayerStats { public int MinutesPlayed; public float Rating; public int PassesAttempted, PassesCompleted, LongPasses, ProgressivePasses, Crosses, Dribbles, Shots, Pressures, Tackles; public float AveragePositionX; }
    public class MatchPlayer { public string Name { get; set; } = ""; public byte ShirtNumber { get; set; } public string Position { get; set; } = ""; public bool IsOnPitch { get; set; } = true; public SpielListe<PlayerInstruction> PlayerInstructions { get; } = new SpielListe<PlayerInstruction>(); public PlayerStats Stats { get; } = new PlayerStats(); }
    public class TeamStats { public int Goals, Shots, ShotsOnTarget, PassesAttempted, PassesCompleted, LongPasses, ProgressivePasses, FinalThirdEntries, RedCards; public double ExpectedGoals; public float Possession; }
    public class MatchTeam { public string Name { get; set; } = ""; public Tactics Tactics { get; set; } = new Tactics(); public SpielListe<MatchPlayer> Players { get; } = new SpielListe<MatchPlayer>(); public TeamStats Stats { get; } = new TeamStats(); public bool IsUserControlled { get; set; } }

    public class MatchEngine
    {
        public float CurrentMinute { get; set; }
        public MatchTeam HomeTeam { get; } = new MatchTeam();
        public MatchTeam AwayTeam { get; } = new MatchTeam();
        public int Broken => throw new InvalidOperationException("absichtlich kaputt");
        public int Calls;
        [MethodImpl(MethodImplOptions.NoInlining)] public void Update() { Calls++; }
        [MethodImpl(MethodImplOptions.NoInlining)] public void OnKickOff() { Calls++; }
        [MethodImpl(MethodImplOptions.NoInlining)] public void OnFullTime() { Calls++; }
        public class Inner { [MethodImpl(MethodImplOptions.NoInlining)] public void Run() { } [MethodImpl(MethodImplOptions.NoInlining)] public void Run(int a, int b) { } }
    }

    public class TacticsManager
    {
        [MethodImpl(MethodImplOptions.NoInlining)] public void ApplyTactics(MatchTeam t, Tactics x) { t.Tactics = x; }
        [MethodImpl(MethodImplOptions.NoInlining)] public void MakeSubstitution(MatchTeam t, MatchPlayer off, MatchPlayer on) { off.IsOnPitch = false; on.IsOnPitch = true; }
        [MethodImpl(MethodImplOptions.NoInlining)] public void UseShout(int team, ShoutType type) { }
    }
}
namespace FM.Other { public class MatchEngineView { } }
