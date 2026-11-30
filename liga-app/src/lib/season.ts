import { computeDayBets } from './bets';
import { potLedger } from './cash';
import { isDayComplete } from './logic';
import { computeDE, euro } from './tournament';
import { LeagueState, MATCHDAY_COUNT } from './types';

export interface SeasonBetRow {
  player: string;
  /** Spieltage, an denen gewettet wurde */
  days: number;
  bets: number;
  hits: number;
  staked: number;
  /** gesammelte Wettgewinne (Treffer, nach dem Ausbullen) = Auszahlung beim Saisonabschluss */
  payout: number;
  bullWins: number;
  /** Gutschrift je Spieltag (Index = Spieltag − 1) */
  perDay: (number | null)[];
}

export interface SeasonClose {
  /** alle 12 Spieltage gestartet und komplett gespielt */
  final: boolean;
  daysDone: number;
  /** noch nicht entschiedene Wetten (Gutschrift kann sich noch ändern) */
  openBets: boolean;
  rows: SeasonBetRow[];
  betTotal: number;
  pot: number;
  /** Turniersieger (Name) oder null */
  champion: string | null;
  /** Bargeld, das in der Kasse liegen muss: Pot + gesammelte Wettgewinne */
  cashBox: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Saisonabschluss: wer bekommt was aus den Wetten, wer bekommt den Pot */
export function seasonClose(state: LeagueState): SeasonClose {
  const map = new Map<string, SeasonBetRow>();
  let openBets = false;
  for (const d of state.matchdays) {
    if (!d.started || !(d.bets ?? []).length) continue;
    const db = computeDayBets(state, d);
    if (!db.settled) openBets = true;
    db.perBettor.forEach((e, p) => {
      const row = map.get(p) ?? { player: p, days: 0, bets: 0, hits: 0, staked: 0, payout: 0, bullWins: 0, perDay: Array(MATCHDAY_COUNT).fill(null) };
      const pay = db.finalPayout.get(p) ?? 0;
      row.days++;
      row.bets += e.bets;
      row.hits += e.hits;
      row.staked = r2(row.staked + e.staked);
      row.payout = r2(row.payout + pay);
      row.perDay[d.number - 1] = pay;
      map.set(p, row);
    });
    if (db.bullOff?.winner && db.bullOff.participants.length >= 2) {
      const w = map.get(db.bullOff.winner);
      if (w) w.bullWins++;
    }
  }
  // alle Liga-Spieler auflisten, auch wer nie gewettet hat
  for (const p of state.players)
    if (!map.has(p.id)) map.set(p.id, { player: p.id, days: 0, bets: 0, hits: 0, staked: 0, payout: 0, bullWins: 0, perDay: Array(MATCHDAY_COUNT).fill(null) });

  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';
  const rows = [...map.values()].sort((a, b) => b.payout - a.payout || b.hits - a.hits || name(a.player).localeCompare(name(b.player)));
  const betTotal = r2(rows.reduce((s, r) => s + r.payout, 0));
  const daysDone = state.matchdays.filter((d) => d.started && isDayComplete(d)).length;
  const pot = potLedger(state).total;
  const t = state.tournament;
  const champId = t.groups ? computeDE(t).champion : null;
  const champion = champId ? t.participants.find((p) => p.id === champId)?.name ?? null : null;
  return { final: daysDone >= MATCHDAY_COUNT && !openBets, daysDone, openBets, rows, betTotal, pot, champion, cashBox: r2(pot + betTotal) };
}

/** Saisonabschluss als Text für die WhatsApp-Gruppe */
export function seasonCloseText(state: LeagueState, s: SeasonClose): string {
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';
  const L: string[] = [];
  L.push(`🏁 *Darts & Durstig Liga – Saisonabschluss ${state.settings.seasonName}*`);
  if (!s.final) L.push(`_(vorläufig – ${s.daysDone} von ${MATCHDAY_COUNT} Spieltagen gespielt)_`);
  L.push('');
  L.push('🎟️ *Aus dem Wettbüro bekommt:*');
  const winners = s.rows.filter((r) => r.payout > 0);
  if (winners.length) winners.forEach((r) => L.push(`   • ${name(r.player)}: *${euro(r.payout)}* (${r.hits}/${r.bets} Treffer${r.bullWins ? `, ${r.bullWins}× Ausbullen gewonnen` : ''})`));
  else L.push('   niemand');
  L.push(`   Gesamt: ${euro(s.betTotal)}`);
  L.push('');
  L.push(`🏆 *Pot: ${euro(s.pot)}* → ${s.champion ? `Turniersieger *${s.champion}*` : 'Turniersieger (steht noch nicht fest)'}`);
  L.push(`💶 In der Kasse müssen liegen: ${euro(s.cashBox)} (Pot + Wettgewinne)`);
  return L.join('\n');
}
