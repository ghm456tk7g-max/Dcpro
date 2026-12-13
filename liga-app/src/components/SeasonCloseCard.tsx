import { useMemo, useState } from 'react';
import { ClipboardCopy, Coins, Flag, Trophy } from 'lucide-react';
import { useLeague } from '../lib/league';
import { seasonClose, seasonCloseText } from '../lib/season';
import { euro } from '../lib/tournament';
import { MATCHDAY_COUNT } from '../lib/types';
import { Btn, Card, CardTitle, PlayerLink } from './ui';

/** Saisonabschluss: Wettgewinne pro Spieler + Pot für Platz 1–3 des Abschlussturniers */
export default function SeasonCloseCard() {
  const { state, toast } = useLeague();
  const s = useMemo(() => seasonClose(state), [state]);
  const text = useMemo(() => seasonCloseText(state, s), [state, s]);
  const [showText, setShowText] = useState(false);
  const [detail, setDetail] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Saisonabschluss kopiert – jetzt in WhatsApp einfügen');
    } catch {
      setShowText(true);
      toast('Kopieren nicht erlaubt – Text bitte selbst markieren', 'error');
    }
  };

  const days = Array.from({ length: MATCHDAY_COUNT }, (_, i) => i + 1).filter((n) => s.rows.some((r) => r.perDay[n - 1] !== null));

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-gold/40 bg-gradient-to-br from-gold/15 via-panel to-panel p-4 shadow-gold sm:p-5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gold">
          <Flag size={16} /> Saisonabschluss {state.settings.seasonName}
        </div>
        <p className="mt-1 text-sm text-muted">
          {s.final ? 'Alle 12 Spieltage sind gespielt – das ist die endgültige Abrechnung.' : `Vorläufig: ${s.daysDone} von ${MATCHDAY_COUNT} Spieltagen gespielt${s.openBets ? ', es sind noch Wetten offen' : ''}. Die Beträge wachsen mit jedem Spieltag.`}
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2">
            <div className="text-[11px] text-muted">Wettgewinne an die Spieler</div>
            <div className="font-display text-2xl font-extrabold tabular-nums text-accent-light">{euro(s.betTotal)}</div>
          </div>
          <div className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-2">
            <div className="text-[11px] text-muted">Pot → Platz 1–3 Abschlussturnier</div>
            <div className="font-display text-2xl font-extrabold tabular-nums text-gold">{euro(s.pot)}</div>
            <div className="flex items-center gap-1 text-xs text-white/80">
              <Trophy size={13} className="text-gold" /> {s.prizes.map((p) => `${p.pct} %`).join(' / ')}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-panel2 px-3 py-2">
            <div className="text-[11px] text-muted">Muss in der Kasse liegen</div>
            <div className="font-display text-2xl font-extrabold tabular-nums">{euro(s.cashBox)}</div>
            <div className="text-xs text-muted">Pot + Wettgewinne · ohne Unternehmenskasse</div>
          </div>
        </div>
      </section>

      <Card>
        <CardTitle>
          <span className="flex items-center gap-2">
            <Trophy size={16} className="text-gold" /> Wer bekommt was aus dem Pot?
          </span>
        </CardTitle>
        <ul className="divide-y divide-line">
          {s.prizes.map((p) => (
            <li key={p.place} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <span className="w-7 text-xl">{['🥇', '🥈', '🥉'][p.place - 1] ?? `${p.place}.`}</span>
              <div className="min-w-0 flex-1">
                <div className={`truncate font-semibold ${p.name ? '' : 'italic text-muted'}`}>{p.name ?? 'steht noch nicht fest'}</div>
                <div className="text-xs text-muted">
                  {p.place}. Platz Abschlussturnier · {p.pct} %
                  {p.name && !p.eligible && (
                    <span className="text-red-300"> · nur {p.attended} von {state.settings.minAttendance} Spieltagen → Anteil bleibt im Pot</span>
                  )}
                </div>
              </div>
              <span className={`font-display text-lg font-bold tabular-nums ${p.name && !p.eligible ? 'text-muted line-through' : 'text-gold'}`}>{euro(p.amount)}</span>
            </li>
          ))}
        </ul>
        {s.prizes.every((p) => p.name) && s.potRest > 0 && (
          <div className="border-t border-line px-4 py-2.5 text-xs text-muted sm:px-5">Bleibt im Pot: {euro(s.potRest)}</div>
        )}
      </Card>

      <Card>
        <CardTitle
          right={
            <button onClick={() => setDetail((v) => !v)} className="text-xs text-muted underline underline-offset-2 hover:text-white">
              {detail ? 'kompakt' : 'pro Spieltag'}
            </button>
          }
        >
          <span className="flex items-center gap-2">
            <Coins size={16} className="text-gold" /> Wer bekommt was aus den Wetten?
          </span>
        </CardTitle>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted">
                <th className="px-4 py-2 sm:px-5">Spieler</th>
                <th className="px-2 py-2 text-right">Treffer</th>
                <th className="px-2 py-2 text-right">Gesetzt</th>
                <th className="px-2 py-2 text-right">🎯</th>
                {detail && days.map((n) => <th key={n} className="px-2 py-2 text-right">ST {n}</th>)}
                <th className="px-4 py-2 text-right sm:px-5">Bekommt</th>
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r, i) => (
                <tr key={r.player} className={`border-t border-line/60 ${r.payout ? '' : 'opacity-50'}`}>
                  <td className="px-4 py-2 sm:px-5">
                    <span className="mr-1.5 text-muted">{i + 1}.</span>
                    <PlayerLink id={r.player} />
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {r.hits}/{r.bets}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums text-muted">{euro(r.staked)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-gold">{r.bullWins || ''}</td>
                  {detail &&
                    days.map((n) => (
                      <td key={n} className="px-2 py-2 text-right tabular-nums text-muted">
                        {r.perDay[n - 1] === null ? '–' : euro(r.perDay[n - 1]!)}
                      </td>
                    ))}
                  <td className={`px-4 py-2 text-right font-display text-base font-bold tabular-nums sm:px-5 ${r.payout ? 'text-accent-light' : 'text-muted'}`}>{euro(r.payout)}</td>
                </tr>
              ))}
              <tr className="border-t border-line">
                <td className="px-4 py-2 font-semibold sm:px-5" colSpan={4 + (detail ? days.length : 0)}>
                  Gesamt
                </td>
                <td className="px-4 py-2 text-right font-display text-base font-extrabold tabular-nums text-accent-light sm:px-5">{euro(s.betTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="px-4 pb-3 pt-2 text-[11px] text-muted sm:px-5">
          Treffer bringen den Einsatz zurück, Ausbullen-Siege den Topf. Die Gewinne werden über die Saison gesammelt und beim Saisonabschluss ausgezahlt. Verlorene Einsätze sind schon im Pot.
        </p>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Btn onClick={copy}>
          <ClipboardCopy size={16} /> Als Text kopieren (WhatsApp)
        </Btn>
        <Btn variant="ghost" onClick={() => setShowText((v) => !v)}>
          {showText ? 'Text ausblenden' : 'Text anzeigen'}
        </Btn>
      </div>
      {showText && (
        <textarea
          id="season-text"
          readOnly
          value={text}
          rows={Math.min(24, text.split('\n').length + 1)}
          className="w-full rounded-xl border border-line bg-bg p-3 font-mono text-xs text-white/90"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}
