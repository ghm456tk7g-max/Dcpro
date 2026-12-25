using System;
using System.Collections.Generic;

namespace MatchPredictor
{
    /// <summary>Zahlen einer Mannschaft. Was das Spiel nicht liefert, bleibt null und wird als „–“ gezeigt.</summary>
    internal enum TeamStat { Goals, Shots, ShotsOnTarget, Xg, Possession, PassesTried, PassesDone, LongPasses, ProgressivePasses, FinalThirdEntries, RedCards }

    /// <summary>Zahlen eines Spielers. AverageX: 0 = eigenes Tor, 100 = Tor des Gegners.</summary>
    internal enum PlayerStat { Minutes, Rating, PassesTried, PassesDone, LongPasses, ProgressivePasses, Crosses, Dribbles, Shots, Pressures, Tackles, AverageX }

    internal sealed class PlayerSnapshot
    {
        public string Name = "";
        public int? Number;
        public string Position = "", Role = "";
        /// <summary>null = nicht lesbar, leer = keine Anweisungen</summary>
        public string[] Instructions;
        public bool OnPitch = true;
        public readonly float?[] Stats = new float?[Enum.GetValues(typeof(PlayerStat)).Length];

        public float? this[PlayerStat s] { get => Stats[(int)s]; set => Stats[(int)s] = value; }
        public string Key => (Number?.ToString() ?? "") + "|" + Name;
        /// <summary>Wert auf 90 Minuten umgerechnet</summary>
        public float? Per90(PlayerStat s) => this[s] is float v && this[PlayerStat.Minutes] is float m && m > 0 ? v * 90f / m : (float?)null;
    }

    internal sealed class TeamSnapshot
    {
        public string Name = "", Formation = "", Mentality = "";
        /// <summary>null = nicht lesbar, leer = keine Anweisungen</summary>
        public string[] Instructions;
        public List<PlayerSnapshot> Players = new List<PlayerSnapshot>();
        public readonly float?[] Stats = new float?[Enum.GetValues(typeof(TeamStat)).Length];

        public float? this[TeamStat s] { get => Stats[(int)s]; set => Stats[(int)s] = value; }
        public float? Share(TeamStat part, TeamStat whole) => this[part] is float p && this[whole] is float w && w > 0 ? p / w : (float?)null;
    }

    /// <summary>Ein Moment des Spiels, einmal gelesen und danach nicht mehr verändert</summary>
    internal sealed class MatchSnapshot
    {
        public float Minute;
        public bool Started;
        public bool MyTeamIsHome;
        public bool IsDemo;
        public TeamSnapshot Mine = new TeamSnapshot(), Opponent = new TeamSnapshot();

        public TeamSnapshot Home => MyTeamIsHome ? Mine : Opponent;
        public TeamSnapshot Away => MyTeamIsHome ? Opponent : Mine;
    }

    /// <summary>Woher die Daten kommen: aus dem Spiel (GameSource) oder aus dem Beispiel (DemoMatch)</summary>
    internal interface IMatchSource
    {
        /// <summary>false, wenn gerade kein Spiel läuft</summary>
        bool TryReadHeader(MatchSnapshot into);
        void ReadTeam(MatchSnapshot into, bool mine);
        /// <summary>Wechselt, sobald ein anderes Spiel läuft</summary>
        long MatchId { get; }
    }
}
