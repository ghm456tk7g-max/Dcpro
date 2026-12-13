import { computeDayBets } from './bets';
import { clubCash, dayCash, potLedger } from './cash';
import { computeDay, formatDate, isDayComplete } from './logic';
import { computeDayKo } from './dayko';
import { euro } from './tournament';
import { LeagueState, Matchday } from './types';

export interface Highlight {
  emoji: string;
  label: string;
  /** Spieler-IDs (bei Gleichstand mehrere) */
  who: string[];
  value: string;
}

export interface Payout {
  player: string;
  staked: number;
  payout: number;
}

export interface DaySummary {
  complete: boolean;
  dayWinner: string | null;
  manualWinner: boolean;
  top3: { player: string; wins: number; played: number; diff: number }[];
  /** K.O.-Sieger des Abends und Finalgegner */
  koChampion: string | null;
  koSecond: string | null;
  /** Sieger Winners / Losers Bracket (solange kein K.O.-Sieger feststeht, bzw. alter Modus) */
  koUpper: string | null;
  koLower: string | null;
  highlights: Highlight[];
  hasBets: boolean;
  betsSettled: boolean;
  payouts: Payout[];
  bull: { winner: string | null; pot: number; participants: string[] } | null;
  marketResults: { emoji: string; title: string; winners: string; pool: number; note: string }[];
  cash: { fees: number; bonus180: number; betPot: number; betMoney: number; betReturned: number; betOpen: number; toPot: number; club: number; potTotal: number };
}

const f1 = (v: number) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Alles, was an einem Spieltag gewonnen, geworfen und bezahlt wurde */
export function daySummary(state: LeagueState, d: Matchday): DaySummary {
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';
  const res = computeDay(d, state.players);
  const ko = computeDayKo(d, state.players);
  const sp = (id: string) => d.specials[id];
  const top = (val: (id: string) => number) => {
    const best = Math.max(0, ...d.attendees.map(val));
    return { best, who: best > 0 ? d.attendees.filter((id) => val(id) === best) : [] };
  };

  const highlights: Highlight[] = [];
  const h180 = top((id) => sp(id)?.s180 ?? 0);
  if (h180.who.length) highlights.push({ emoji: '🔥', label: 'Meiste 180er', who: h180.who, value: `${h180.best}×` });
  const total180 = d.attendees.reduce((s, id) => s + (sp(id)?.s180 ?? 0), 0);
  const hf = top((id) => sp(id)?.bestFinish ?? 0);
  if (hf.who.length) highlights.push({ emoji: '🎯', label: 'Höchstes Finish', who: hf.who, value: String(hf.best) });
  const avg = top((id) => sp(id)?.avg ?? 0);
  if (avg.who.length) highlights.push({ emoji: '📈', label: 'Bester Average', who: avg.who, value: f1(avg.best) });
  const s26 = top((id) => sp(id)?.s26 ?? 0);
  if (s26.who.length) highlights.push({ emoji: '🛏️', label: 'Meiste 26er', who: s26.who, value: `${s26.best}×` });
  if (total180) highlights.push({ emoji: '💥', label: '180er gesamt', who: [], value: String(total180) });

  const db = computeDayBets(state, d);
  const payouts: Payout[] = [...db.perBettor.entries()]
    .map(([player, e]) => ({ player, staked: e.staked, payout: db.finalPayout.get(player) ?? 0 }))
    .sort((a, b) => b.payout - a.payout || a.player.localeCompare(b.player));
  const pick = (w: string) => (w === 'yes' ? 'Ja' : w === 'no' ? 'Nein' : name(w));
  const marketResults = db.markets.map((m) => ({
    emoji: m.def.emoji,
    title: m.def.title,
    winners: !m.resolution.decided
      ? 'offen'
      : m.resolution.winners.map(pick).join(', ') || 'niemand',
    pool: m.pool,
    note: !m.resolution.decided ? 'läuft noch' : m.payouts.size ? `${m.payouts.size} ${m.payouts.size === 1 ? 'Gewinn' : 'Gewinne'}` : m.pool ? 'keiner richtig → Pot' : 'keine Einsätze',
  }));

  const c = dayCash(d, state.settings, state);
  return {
    complete: isDayComplete(d),
    dayWinner: res.winnerId,
    manualWinner: res.manual,
    top3: res.rows.slice(0, 3).map((r) => ({ player: r.playerId, wins: r.wins, played: r.played, diff: r.diff })),
    koChampion: ko.champion,
    koSecond: ko.second,
    koUpper: ko.champion ? null : ko.wbWinner,
    koLower: ko.champion ? null : ko.lbWinner,
    highlights,
    hasBets: (d.bets ?? []).length > 0,
    betsSettled: db.settled,
    payouts,
    bull: db.bullOff && db.bullOff.participants.length >= 2 ? { winner: db.bullOff.winner, pot: db.bullOff.pot, participants: db.bullOff.participants } : null,
    marketResults,
    cash: { fees: c.baseFees, bonus180: c.bonus, betPot: c.bet.toPot, betMoney: c.bet.money, betReturned: c.bet.returned, betOpen: c.bet.open, toPot: c.total, club: clubCash(d, state).amount, potTotal: potLedger(state).total },
  };
}

/** Bilanz als Text, z. B. für die WhatsApp-Gruppe */
export function summaryText(state: LeagueState, d: Matchday, s: DaySummary): string {
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';
  const L: string[] = [];
  L.push(`🎯 *Darts & Durstig Liga – Spieltag ${d.number}*${d.date ? ` (${formatDate(d.date)})` : ''}`);
  if (!s.complete) L.push('_(vorläufig – noch nicht alle Spiele eingetragen)_');
  L.push('');
  if (s.dayWinner) L.push(`👑 Tagessieger: *${name(s.dayWinner)}* (+2 Punkte)${s.manualWinner ? ' – nach Stechen' : ''}`);
  if (s.top3.length) L.push(`🏆 Top 3: ${s.top3.map((r, i) => `${i + 1}. ${name(r.player)} (${r.wins} Siege, ${r.diff > 0 ? '+' : ''}${r.diff})`).join(' · ')}`);
  if (s.koChampion) L.push(`🏆 K.O.-Sieger: *${name(s.koChampion)}* (+1 Punkt)${s.koSecond ? ` – Finale gegen ${name(s.koSecond)}` : ''}`);
  if (s.koUpper) L.push(`🥇 Sieger Winners Bracket: ${name(s.koUpper)}`);
  if (s.koLower) L.push(`🥈 Sieger Losers Bracket: ${name(s.koLower)}`);
  if (s.highlights.length) {
    L.push('');
    s.highlights.forEach((h) => L.push(`${h.emoji} ${h.label}: ${h.who.length ? `${h.who.map(name).join(', ')} – ` : ''}${h.value}`));
  }
  if (s.hasBets) {
    L.push('');
    L.push(`🎟️ *Wettbüro*${s.betsSettled ? '' : ' (vorläufig)'}`);
    s.marketResults.forEach((m) => L.push(`${m.emoji} ${m.title}: ${m.winners}`));
    const winners = s.payouts.filter((p) => p.payout > 0);
    if (winners.length) {
      L.push('💶 Wettgewinne (werden gesammelt, Auszahlung beim Saisonabschluss):');
      winners.forEach((p) => L.push(`   • ${name(p.player)}: ${euro(p.payout)}`));
    } else L.push('💶 Heute keine Wettgewinne.');
    if (s.bull?.winner) L.push(`🎯 Ausbullen: *${name(s.bull.winner)}* gewinnt ${euro(s.bull.pot)} (gegen ${s.bull.participants.filter((p) => p !== s.bull!.winner).map(name).join(', ')})`);
  }
  L.push('');
  if (s.cash.betMoney) L.push(`🎟️ Wett-Pot Spieltag ${d.number}: ${euro(s.cash.betMoney)} Wettgeld${s.cash.betReturned ? ` − ${euro(s.cash.betReturned)} zurück` : ''}${s.cash.betOpen ? ` − ${euro(s.cash.betOpen)} offen` : ''} = *${euro(s.cash.betPot)}* in den Pot`);
  L.push(`💰 Heute in den Pot: ${euro(s.cash.toPot)} (Startgeld ${euro(s.cash.fees)} + 180er ${euro(s.cash.bonus180)} + Wett-Pot ${euro(s.cash.betPot)}) · Unternehmenskasse: +${euro(s.cash.club)}`);
  L.push(`🏦 Aktueller Pot: *${euro(s.cash.potTotal)}*`);
  return L.join('\n');
}
