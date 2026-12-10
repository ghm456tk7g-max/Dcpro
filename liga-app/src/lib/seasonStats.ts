import { computeDay } from './logic';
import { avgSeries } from './stats';
import { LeagueState } from './types';

export interface SeasonPlayerStats {
  id: string;
  /** Spieltage anwesend */
  days: number;
  dayWins: number;
  s180: number;
  hf: number;
  best: number;
  s26: number;
  busts: number;
  avg: number | null;
}

export interface SeasonRecord {
  emoji: string;
  label: string;
  who: string[];
  value: string;
  /** Spieltag(e), an denen der Rekord fiel */
  days: number[];
}

const f1 = (v: number) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Saison-Summen aller Specials und Zähler je Spieler */
export function seasonPlayerStats(state: LeagueState): SeasonPlayerStats[] {
  const winners = new Map<string, number>();
  for (const d of state.matchdays) {
    if (!d.started) continue;
    const w = computeDay(d, state.players).winnerId;
    if (w) winners.set(w, (winners.get(w) ?? 0) + 1);
  }
  return state.players.map((p) => {
    const r: SeasonPlayerStats = { id: p.id, days: 0, dayWins: winners.get(p.id) ?? 0, s180: 0, hf: 0, best: 0, s26: 0, busts: 0, avg: avgSeries(state, p.id).mean };
    for (const d of state.matchdays) {
      if (!d.started || !d.attendees.includes(p.id)) continue;
      r.days++;
      const e = d.specials[p.id];
      if (!e) continue;
      r.s180 += e.s180 ?? 0;
      r.hf += e.hf ?? 0;
      r.best = Math.max(r.best, e.bestFinish ?? 0);
      r.s26 += e.s26 ?? 0;
      r.busts += e.busts ?? 0;
    }
    return r;
  });
}

/** Bestwerte eines einzelnen Abends über die ganze Saison */
export function seasonRecords(state: LeagueState): SeasonRecord[] {
  const out: SeasonRecord[] = [];
  const nightBest = (emoji: string, label: string, val: (d: (typeof state.matchdays)[number], id: string) => number, fmt: (v: number) => string) => {
    let best = 0;
    let hits: { id: string; day: number }[] = [];
    for (const d of state.matchdays) {
      if (!d.started) continue;
      for (const id of d.attendees) {
        const v = val(d, id);
        if (v > best) {
          best = v;
          hits = [{ id, day: d.number }];
        } else if (v === best && v > 0) hits.push({ id, day: d.number });
      }
    }
    const who = [...new Set(hits.map((h) => h.id))];
    // geteilte Rekorde mit vielen Spielern sind keine Rekorde
    if (best > 0 && who.length <= 3) out.push({ emoji, label, who, value: fmt(best), days: [...new Set(hits.map((h) => h.day))] });
  };
  nightBest('🎯', 'Höchstes Finish', (d, id) => d.specials[id]?.bestFinish ?? 0, String);
  nightBest('📈', 'Bester Average an einem Abend', (d, id) => d.specials[id]?.avg ?? 0, f1);
  nightBest('🔥', 'Meiste 180er an einem Abend', (d, id) => d.specials[id]?.s180 ?? 0, (v) => `${v}×`);
  nightBest('🛏️', 'Meiste 26er an einem Abend', (d, id) => d.specials[id]?.s26 ?? 0, (v) => `${v}×`);
  return out;
}

/** Saisonbilanz der Specials als Text für die WhatsApp-Gruppe */
export function seasonStatsText(state: LeagueState): string {
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';
  const stats = seasonPlayerStats(state).filter((s) => s.days > 0);
  const played = state.matchdays.filter((d) => d.started).length;
  const L: string[] = [`📊 *Darts & Durstig Liga – Saisonbilanz ${state.settings.seasonName}* (${played} Spieltage)`, ''];
  const top = (emoji: string, label: string, val: (s: SeasonPlayerStats) => number, fmt: (v: number) => string = String, n = 3) => {
    const list = stats.filter((s) => val(s) > 0).sort((a, b) => val(b) - val(a)).slice(0, n);
    if (list.length) L.push(`${emoji} ${label}: ${list.map((s) => `${name(s.id)} ${fmt(val(s))}`).join(' · ')}`);
  };
  top('👑', 'Tagessiege', (s) => s.dayWins);
  top('🔥', '180er', (s) => s.s180);
  top('🎯', 'High-Finishes', (s) => s.hf);
  top('🛏️', '26er', (s) => s.s26);
  top('💥', 'Busts', (s) => s.busts);
  top('📈', 'Ø Average', (s) => s.avg ?? 0, f1);
  const total180 = stats.reduce((a, s) => a + s.s180, 0);
  const total26 = stats.reduce((a, s) => a + s.s26, 0);
  L.push('', `Gesamt: ${total180}× 180 · ${total26}× 26`);
  const rec = seasonRecords(state);
  if (rec.length) {
    L.push('', '🏅 *Rekorde*');
    rec.forEach((r) => L.push(`${r.emoji} ${r.label}: ${r.who.map(name).join(', ')} – ${r.value} (Spieltag ${r.days.join(', ')})`));
  }
  return L.join('\n');
}
