import { BracketView, computeDay, computeKo, pruneKoResults as pruneLegacy, roundName } from './logic';
import { buildDEPlan, deLabel, deQueue, DEView, orderDE, QueueItem, resolveDE } from './tournament';
import { Matchday, Player } from './types';

/**
 * K.O.-Phase am Spieltag: Double Elimination wie im Turnier.
 * Obere Hälfte der Tages-Tabelle startet im Winners Bracket (2 Leben), untere Hälfte im Losers Bracket (1 Leben),
 * im Finale spielt der Sieger des Winners Brackets gegen den Sieger des Losers Brackets (ein Spiel, kein Reset-Finale).
 *
 * Spieltage, die noch mit dem alten Modus (zwei getrennte K.O.-Bäume) gespielt wurden, bleiben so erhalten.
 */
export const isLegacyKo = (d: Matchday) => Object.keys(d.koResults).some((k) => k.startsWith('U-') || k.startsWith('L-'));

export interface KoGame {
  id: string;
  p1: string;
  p2: string;
  s1: number;
  s2: number;
  winner: string;
  label: string;
  /** Turniersieg des Abends mit diesem Spiel entschieden */
  title: boolean;
  playedAt: string | null;
}

export interface DayKo {
  ready: boolean;
  legacy: boolean;
  /** neuer Modus */
  de: DEView | null;
  /** alter Modus */
  upper: BracketView | null;
  lower: BracketView | null;
  /** K.O.-Sieger des Abends (nur neuer Modus) */
  champion: string | null;
  second: string | null;
  /** Sieger Winners Bracket / Losers Bracket (= die beiden Finalisten) */
  wbWinner: string | null;
  lbWinner: string | null;
  /** alle gespielten K.O.-Partien */
  games: KoGame[];
  /** Platz in der Tages-Tabelle, z. B. "1." */
  tags: Map<string, string>;
}

export function computeDayKo(day: Matchday, players: Player[]): DayKo {
  const res = computeDay(day, players);
  const order = res.rows.map((r) => r.playerId);
  const tags = new Map(order.map((id, i) => [id, `${i + 1}.`]));
  const ready = res.complete && order.length >= 2;

  if (isLegacyKo(day)) {
    const ko = computeKo(day, players);
    const games: KoGame[] = [];
    for (const b of [ko.upper, ko.lower])
      b.rounds.forEach((round, ri) =>
        round.forEach((m) => {
          if (m.s1 === null || m.s2 === null || !m.p1 || !m.p2 || !m.winner) return;
          const last = ri === b.rounds.length - 1;
          games.push({
            id: m.id,
            p1: m.p1,
            p2: m.p2,
            s1: m.s1,
            s2: m.s2,
            winner: m.winner,
            label: `${roundName(m.round, b.rounds.length)} (${b.key === 'U' ? 'Gewinner' : 'Loser'}-Bracket)`,
            title: last,
            playedAt: day.koResults[m.id]?.playedAt ?? null,
          });
        }),
      );
    return {
      ready: ko.ready,
      legacy: true,
      de: null,
      upper: ko.upper,
      lower: ko.lower,
      champion: null,
      second: null,
      wbWinner: ko.upper.rounds.length ? ko.upper.champion : null,
      lbWinner: ko.lower.rounds.length ? ko.lower.champion : null,
      games,
      tags,
    };
  }

  const half = Math.ceil(order.length / 2);
  const plan = buildDEPlan(ready ? order.slice(0, half) : [], ready ? order.slice(half) : [], false);
  const de: DEView = { ready, order: orderDE(plan), ...resolveDE(plan, day.koResults) };
  const gf = de.byId.get('GF');
  const games: KoGame[] = de.matches
    .filter((m) => m.winner && m.p1 && m.p2 && m.s1 !== null && m.s2 !== null)
    .map((m) => ({
      id: m.id,
      p1: m.p1!,
      p2: m.p2!,
      s1: m.s1!,
      s2: m.s2!,
      winner: m.winner!,
      label: deLabel(m, plan),
      title: m.id === 'GF',
      playedAt: day.koResults[m.id]?.playedAt ?? null,
    }));
  return {
    ready,
    legacy: false,
    de,
    upper: null,
    lower: null,
    champion: de.champion,
    second: de.second,
    wbWinner: ready ? gf?.p1 ?? null : null,
    lbWinner: ready ? gf?.p2 ?? null : null,
    games,
    tags,
  };
}

/** Nächste Partien fürs Board (neuer Modus) */
export function dayKoQueue(day: Matchday, ko: DayKo): QueueItem[] {
  if (!ko.de || !ko.ready) return [];
  const played = Object.values(day.koResults).sort((x, y) => (x.playedAt < y.playedAt ? 1 : -1));
  const last = played[0] ? [played[0].p1, played[0].p2] : [];
  const prev = played[1] ? [played[1].p1, played[1].p2] : [];
  return deQueue(ko.de, day.koResults, last, prev);
}

/** K.O.-Ergebnisse entfernen, deren Paarung nach einer Änderung nicht mehr existiert. */
export function pruneKoResults(day: Matchday, players: Player[]) {
  if (isLegacyKo(day)) return pruneLegacy(day, players);
  const ko = computeDayKo(day, players);
  for (const id of Object.keys(day.koResults)) {
    const m = ko.de?.byId.get(id);
    if (!m || m.s1 === null) delete day.koResults[id];
  }
}
