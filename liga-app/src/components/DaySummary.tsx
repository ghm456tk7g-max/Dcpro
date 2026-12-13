import { ReactNode, useMemo, useRef, useState } from 'react';
import { ClipboardCopy, Crown, FileText, Ticket } from 'lucide-react';
import { useLeague } from '../lib/league';
import { daySummary, summaryText } from '../lib/summary';
import { formatDate, formatDiff } from '../lib/logic';
import { euro } from '../lib/tournament';
import { Matchday } from '../lib/types';
import { Btn, Modal } from './ui';

/** Abendbilanz: Karte im Spieltag + ausführliches Fenster mit Text zum Kopieren */
export default function DaySummaryCard({ day }: { day: Matchday }) {
  const { state, toast } = useLeague();
  const [open, setOpen] = useState(false);
  const [showText, setShowText] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const s = useMemo(() => daySummary(state, day), [state, day]);
  const text = useMemo(() => summaryText(state, day, s), [state, day, s]);
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Bilanz kopiert – jetzt in WhatsApp einfügen');
    } catch {
      // Fallback: Text markieren, damit man ihn selbst kopieren kann
      setShowText(true);
      setTimeout(() => textRef.current?.select(), 50);
      toast('Kopieren nicht erlaubt – Text ist markiert, bitte selbst kopieren', 'error');
    }
  };

  const winners = s.payouts.filter((p) => p.payout > 0);
  const Section = ({ title, children }: { title: string; children: ReactNode }) => (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-muted">{title}</div>
      {children}
    </section>
  );

  return (
    <>
      {/* Kurzfassung im Spieltag */}
      <section className="relative overflow-hidden rounded-2xl border border-accent/40 bg-gradient-to-br from-accent/15 via-panel to-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-light">
              <FileText size={15} /> Abendbilanz · Spieltag {day.number}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              {s.dayWinner && (
                <span className="font-display text-xl font-extrabold">
                  <Crown size={18} className="mr-1 inline text-gold" />
                  {name(s.dayWinner)}
                </span>
              )}
              <span className="text-sm text-muted">
                {winners.length ? `${winners.length} Wettgewinner · ${euro(winners.reduce((a, p) => a + p.payout, 0))} Auszahlung` : s.hasBets ? 'keine Wettgewinne' : 'keine Wetten'} · Pot +{euro(s.cash.toPot)}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <Btn variant="ghost" onClick={copy}>
              <ClipboardCopy size={16} /> Als Text kopieren
            </Btn>
            <Btn onClick={() => setOpen(true)}>
              <FileText size={16} /> Bilanz anzeigen
            </Btn>
          </div>
        </div>
      </section>

      <Modal
        open={open}
        wide
        onClose={() => {
          setOpen(false);
          setShowText(false);
        }}
        title={
          <span className="flex items-center gap-2">
            <FileText size={18} className="text-accent" /> Abendbilanz · Spieltag {day.number}
            {day.date && <span className="text-sm font-normal text-muted">{formatDate(day.date)}</span>}
          </span>
        }
      >
        <div className="flex flex-col gap-3 p-4 sm:p-5">
          {!s.complete && <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">Vorläufig – noch nicht alle Spiele eingetragen.</div>}

          <div className="grid gap-3 md:grid-cols-2">
            <Section title="Sportlich">
              {s.dayWinner ? (
                <div className="mb-3 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2.5">
                  <Crown className="text-gold" size={26} />
                  <div>
                    <div className="font-display text-xl font-extrabold text-gold">{name(s.dayWinner)}</div>
                    <div className="text-xs text-muted">Tagessieger · +2 Bonuspunkte{s.manualWinner ? ' · nach Stechen' : ''}</div>
                  </div>
                </div>
              ) : (
                <p className="mb-3 text-sm text-muted">Tagessieger steht noch nicht fest.</p>
              )}
              <ol className="space-y-1 text-sm">
                {s.top3.map((r, i) => (
                  <li key={r.player} className="flex items-center gap-2">
                    <span className="w-5 text-muted">{i + 1}.</span>
                    <span className="flex-1 font-medium">{name(r.player)}</span>
                    <span className="tabular-nums text-muted">
                      {r.wins}/{r.played} Siege · {formatDiff(r.diff)}
                    </span>
                  </li>
                ))}
              </ol>
              {(s.koChampion || s.koUpper || s.koLower) && (
                <div className="mt-3 space-y-1 border-t border-line pt-2 text-sm">
                  {s.koChampion && (
                    <div>
                      🏆 K.O.-Sieger: <b>{name(s.koChampion)}</b> <span className="text-muted">· +1 Bonuspunkt</span>
                      {s.koSecond && <span className="text-muted"> · Finale gegen {name(s.koSecond)}</span>}
                    </div>
                  )}
                  {s.koUpper && (
                    <div>
                      🥇 Winners Bracket: <b>{name(s.koUpper)}</b>
                    </div>
                  )}
                  {s.koLower && (
                    <div>
                      🥈 Losers Bracket: <b>{name(s.koLower)}</b>
                    </div>
                  )}
                </div>
              )}
            </Section>

            <Section title="Highlights">
              {s.highlights.length ? (
                <ul className="space-y-1.5 text-sm">
                  {s.highlights.map((h) => (
                    <li key={h.label} className="flex items-center gap-2">
                      <span className="w-6 text-center">{h.emoji}</span>
                      <span className="flex-1">
                        {h.label}
                        {h.who.length > 0 && <b className="ml-1.5">{h.who.map(name).join(', ')}</b>}
                      </span>
                      <span className="font-display font-bold tabular-nums">{h.value}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Noch keine Specials eingetragen.</p>
              )}
            </Section>
          </div>

          {s.hasBets && (
            <Section title={`Wettbüro${s.betsSettled ? '' : ' (vorläufig)'}`}>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
                    <Ticket size={15} className="text-gold" /> Wettgewinne (Auszahlung beim Saisonabschluss)
                  </div>
                  {winners.length ? (
                    <ul className="space-y-1 text-sm">
                      {winners.map((p) => (
                        <li key={p.player} className="flex items-center gap-2">
                          {s.bull?.winner === p.player && <span>🎯</span>}
                          <span className="flex-1 font-medium">{name(p.player)}</span>
                          <span className="text-xs text-muted">Einsatz {euro(p.staked)}</span>
                          <span className="w-20 text-right font-display font-bold tabular-nums text-accent-light">{euro(p.payout)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Heute keine Wettgewinne.</p>
                  )}
                  {s.bull?.winner && (
                    <p className="mt-2 text-xs text-muted">
                      🎯 Ausbullen: <b className="text-gold">{name(s.bull.winner)}</b> gewinnt {euro(s.bull.pot)} gegen {s.bull.participants.filter((p) => p !== s.bull!.winner).map(name).join(', ')}
                    </p>
                  )}
                </div>
                <div>
                  <div className="mb-1.5 text-sm font-semibold">Ergebnisse der Wetten</div>
                  <ul className="space-y-1 text-sm">
                    {s.marketResults.map((m) => (
                      <li key={m.title} className="flex items-center gap-2">
                        <span className="w-6 text-center">{m.emoji}</span>
                        <span className="min-w-0 flex-1">
                          {m.title}: <b>{m.winners}</b>
                          <span className="block text-[11px] text-muted">
                            Topf {euro(m.pool)} · {m.note}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Section>
          )}

          <Section title="Kasse">
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {[
                ['Startgeld (ohne Wettgeld)', s.cash.fees],
                ['180er-Runden', s.cash.bonus180],
                [`Wett-Pot Spieltag ${day.number}`, s.cash.betPot],
                ['Heute in den Pot', s.cash.toPot],
              ].map(([l, v]) => (
                <div key={l as string} className="rounded-lg border border-line bg-panel2 px-3 py-2">
                  <div className="text-[11px] text-muted">{l}</div>
                  <div className={`font-display text-lg font-bold tabular-nums ${l === 'Heute in den Pot' ? 'text-gold' : ''}`}>{euro(v as number)}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm">
              <span className="text-sky-200">Unternehmenskasse +{euro(s.cash.club)}</span>
              <span>
                Aktueller Pot gesamt: <b className="font-display text-gold">{euro(s.cash.potTotal)}</b>
              </span>
            </div>
          </Section>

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
              id="summary-text"
              ref={textRef}
              readOnly
              value={text}
              rows={Math.min(24, text.split('\n').length + 1)}
              className="w-full rounded-xl border border-line bg-bg p-3 font-mono text-xs text-white/90"
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
        </div>
      </Modal>
    </>
  );
}
