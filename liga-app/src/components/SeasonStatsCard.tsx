import { useMemo, useState } from 'react';
import { ClipboardCopy } from 'lucide-react';
import { useLeague } from '../lib/league';
import { SeasonPlayerStats, seasonPlayerStats, seasonRecords, seasonStatsText } from '../lib/seasonStats';
import { Btn, Card, CardTitle, PlayerLink, usePlayerName } from './ui';

type Key = 'dayWins' | 's180' | 'hf' | 'best' | 's26' | 'busts' | 'avg' | 'days';

const COLS: { key: Key; label: string; title: string; color?: string }[] = [
  { key: 'days', label: 'Tage', title: 'Spieltage anwesend' },
  { key: 'dayWins', label: '👑', title: 'Tagessiege', color: 'text-gold' },
  { key: 's180', label: '180er', title: '180er gesamt', color: 'text-accent-light' },
  { key: 'hf', label: 'HF', title: 'High-Finishes (100+)' },
  { key: 'best', label: 'Höchstes', title: 'Höchstes Finish', color: 'text-gold' },
  { key: 's26', label: '26er', title: '26er gesamt' },
  { key: 'busts', label: 'Busts', title: 'Busts gesamt' },
  { key: 'avg', label: 'Ø Avg', title: 'Durchschnitt der eingetragenen Averages', color: 'text-accent-light' },
];

const f1 = (v: number) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Saisonbilanz: alle Specials summiert, sortierbar, mit Rekorden und WhatsApp-Text */
export default function SeasonStatsCard() {
  const { state, toast } = useLeague();
  const name = usePlayerName();
  const [sort, setSort] = useState<Key>('s180');
  const stats = useMemo(() => seasonPlayerStats(state), [state]);
  const records = useMemo(() => seasonRecords(state), [state]);
  const val = (s: SeasonPlayerStats, k: Key) => (k === 'avg' ? s.avg ?? -1 : s[k]);
  const rows = [...stats].sort((a, b) => val(b, sort) - val(a, sort) || b.s180 - a.s180 || name(a.id).localeCompare(name(b.id)));
  const total180 = stats.reduce((a, s) => a + s.s180, 0);
  const total26 = stats.reduce((a, s) => a + s.s26, 0);
  const totalHf = stats.reduce((a, s) => a + s.hf, 0);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(seasonStatsText(state));
      toast('Saisonbilanz kopiert – jetzt in WhatsApp einfügen');
    } catch {
      toast('Kopieren nicht erlaubt', 'error');
    }
  };

  return (
    <Card>
      <CardTitle
        right={
          <Btn variant="ghost" onClick={copy} className="px-2.5 py-1.5 text-xs">
            <ClipboardCopy size={14} /> Als Text
          </Btn>
        }
      >
        Saisonbilanz
      </CardTitle>

      <div className="grid grid-cols-3 gap-2 px-4 pb-3 sm:px-5">
        {[
          ['180er gesamt', total180],
          ['High-Finishes', totalHf],
          ['26er gesamt', total26],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border border-line bg-panel2 px-3 py-2 text-center">
            <div className="font-display text-2xl font-extrabold tabular-nums">{v}</div>
            <div className="text-[11px] text-muted">{l}</div>
          </div>
        ))}
      </div>

      {records.length > 0 && (
        <div className="grid grid-cols-1 gap-2 px-4 pb-3 sm:grid-cols-2 sm:px-5">
          {records.map((r) => (
            <div key={r.label} className="flex items-center gap-2.5 rounded-xl border border-gold/30 bg-gold/5 px-3 py-2">
              <span className="text-xl">{r.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] text-muted">{r.label}</span>
                <span className="block truncate text-sm font-semibold">
                  {r.who.map(name).join(', ')} <span className="font-normal text-muted">· ST {r.days.join(', ')}</span>
                </span>
              </span>
              <span className="font-display text-lg font-extrabold tabular-nums text-gold">{r.value}</span>
            </div>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm tablet:text-base">
          <thead>
            <tr className="border-y border-line text-[11px] uppercase tracking-wider text-muted">
              <th className="px-4 py-2 text-left font-semibold sm:px-5">Spieler</th>
              {COLS.map((c) => (
                <th key={c.key} className="px-2 py-2 text-right font-semibold last:pr-4 sm:last:pr-5">
                  <button onClick={() => setSort(c.key)} title={`${c.title} – sortieren`} className={`uppercase ${sort === c.key ? 'text-white underline underline-offset-4' : 'hover:text-white'}`}>
                    {c.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.id} className={`border-b border-line/60 last:border-0 ${s.days ? '' : 'opacity-45'}`}>
                <td className="px-4 py-2.5 sm:px-5">
                  <span className="mr-2 text-xs text-muted">{i + 1}.</span>
                  <PlayerLink id={s.id} className="font-semibold" />
                </td>
                {COLS.map((c) => {
                  const v = c.key === 'avg' ? (s.avg !== null ? f1(s.avg) : '–') : c.key === 'best' ? s.best || '–' : s[c.key];
                  return (
                    <td key={c.key} className={`px-2 py-2.5 text-right font-display font-bold tabular-nums last:pr-4 sm:last:pr-5 ${sort === c.key ? 'bg-white/[0.03]' : ''} ${c.color ?? ''}`}>
                      {v}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-4 pb-3 pt-2 text-[11px] text-muted sm:px-5">Spaltenkopf antippen zum Sortieren. 26er und Busts werden im Wettbüro unter „Ereignisse des Abends“ gezählt.</p>
    </Card>
  );
}
