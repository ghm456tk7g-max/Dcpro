import { useMemo, useState } from 'react';
import { Lock, LockOpen, Minus, Plus, Settings2, Ticket, Trash2 } from 'lucide-react';
import { useLeague } from '../lib/league';
import {
  betsOpen,
  computeDayBets,
  dayMarkets,
  MarketDef,
  MARKETS,
  marketById,
  remainingBudget,
  seasonBetStats,
  validateBet,
} from '../lib/bets';
import { euro } from '../lib/tournament';
import { dayBetPot } from '../lib/cash';
import { Matchday, uid } from '../lib/types';
import { Btn, Card, CardTitle } from '../components/ui';


export default function BettingOffice({ day }: { day: Matchday }) {
  const { state, canEdit, update, toast } = useLeague();
  const idx = day.number - 1;
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—';
  const pickLabel = (p: string) => (p === 'yes' ? 'Ja' : p === 'no' ? 'Nein' : name(p));
  const db = useMemo(() => computeDayBets(state, day), [state, day]);
  const active = dayMarkets(state, day);
  const open = betsOpen(day);

  const [menuOpen, setMenuOpen] = useState(false);
  const [bettor, setBettor] = useState<string | null>(null);
  const [market, setMarket] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);

  if (!day.started)
    return (
      <Card className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        <Ticket className="text-gold" size={30} />
        <div className="font-display text-xl font-bold">Wettbüro öffnet mit dem Spieltag</div>
        <p className="max-w-md text-sm text-muted">Sobald Spieltag {day.number} gestartet ist und die Anwesenden eingetragen sind, hat jeder {euro(state.settings.betBudget)} zum Wetten.</p>
      </Card>
    );

  const upd = (fn: (d: Matchday) => void, msg?: string) => update((s) => fn(s.matchdays[idx]), msg);
  const def = market ? marketById(market) : null;

  const stake = state.settings.betUnit || 1;
  const betPot = dayBetPot(day, state.settings, state);
  const place = () => {
    if (!bettor || !market || !pick) return;
    const err = validateBet(state, day, bettor, market, pick, stake);
    if (err) return toast(err, 'error');
    upd((d) => {
      d.bets = [...(d.bets ?? []), { id: uid(), bettor, market, pick, stake, at: new Date().toISOString() }];
    }, `${name(bettor)}: ${euro(stake)} auf „${pickLabel(pick)}“ (${def!.title})`);
    setPick(null);
  };

  const toggleMarket = (id: string) =>
    upd((d) => {
      const cur = d.betMarkets ?? state.settings.defaultMarkets;
      d.betMarkets = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    });

  const setEvent = (patch: Partial<NonNullable<Matchday['events']>>) => upd((d) => void (d.events = { ...(d.events ?? {}), ...patch }));
  const setCounter = (pid: string, key: 's26' | 'busts', v: number) =>
    upd((d) => void (d.specials[pid] = { ...(d.specials[pid] ?? { s180: 0, hf: 0, bestFinish: 0 }), [key]: Math.max(0, v) }));

  const needs = (id: string) => active.includes(id);
  const freeOf = (id: string) => remainingBudget(state, day, id);

  const MarketChip = ({ m }: { m: MarketDef }) => {
    const on = active.includes(m.id);
    return (
      <button
        onClick={() => toggleMarket(m.id)}
        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition ${on ? 'border-gold/60 bg-gold/10 text-white' : 'border-line bg-panel2 text-muted hover:text-white'}`}
      >
        <span className="text-lg leading-none">{m.emoji}</span>
        <span>
          <span className="font-semibold">{m.title}</span>
          <span className="block text-[11px] text-muted">{m.hint}</span>
        </span>
      </button>
    );
  };

  const season = seasonBetStats(state);

  return (
    <div className="flex flex-col gap-4">
      {/* Kopf */}
      <section className="relative overflow-hidden rounded-2xl border border-gold/40 bg-gradient-to-br from-gold/15 via-panel to-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gold">
              <Ticket size={15} /> Wettbüro · Spieltag {day.number}
            </div>
            <div className="mt-1 font-display text-3xl font-extrabold tabular-nums text-gold">{euro(db.staked)} im Spiel</div>
            <div className="text-sm text-muted">
              {day.attendees.length} Anwesende × {euro(state.settings.betBudget)} Wettguthaben aus dem Startgeld · {(day.bets ?? []).length} Wetten · nicht gesetztes Guthaben geht in den Pot · niemand zahlt nach
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${db.settled ? 'bg-accent/15 text-accent-light' : open ? 'bg-gold/15 text-gold' : 'bg-white/10 text-white/80'}`}>
              {db.settled ? 'Abgerechnet' : open ? 'Wettannahme offen' : 'Wettannahme geschlossen'}
            </span>
            {canEdit && !db.settled && (
              <Btn variant="ghost" onClick={() => upd((d) => void (d.betsClosed = open), open ? 'Wettannahme geschlossen' : 'Wettannahme wieder offen')} className="py-1.5">
                {open ? <Lock size={15} /> : <LockOpen size={15} />} {open ? 'Schließen' : 'Öffnen'}
              </Btn>
            )}
            {canEdit && (
              <Btn variant="ghost" onClick={() => setMenuOpen((v) => !v)} className="py-1.5">
                <Settings2 size={15} /> Wettmenü
              </Btn>
            )}
          </div>
        </div>
        {open && <p className="mt-2 text-xs text-muted">Die Annahme schließt automatisch, sobald das erste Ergebnis des Abends eingetragen wird.</p>}
      </section>

      {/* Wettmenü */}
      {canEdit && menuOpen && (
        <Card className="p-4 sm:p-5">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold uppercase tracking-[0.14em] text-white/80">Wettmenü für Spieltag {day.number}</div>
            <button
              onClick={() => update((s) => void (s.settings.defaultMarkets = [...active]), 'Als Standard für neue Spieltage gespeichert')}
              className="text-xs font-semibold text-accent-light hover:underline"
            >
              Auswahl als Standard speichern
            </button>
          </div>
          <p className="mb-3 text-xs text-muted">Antippen zum An- und Abwählen. {active.length} Wetten aktiv – 4 bis 6 sind für einen Abend ideal.</p>
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Wertet die App automatisch aus</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MARKETS.filter((m) => m.auto).map((m) => (
              <MarketChip key={m.id} m={m} />
            ))}
          </div>
          <div className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Mit Zähler (im Bereich „Ereignisse des Abends“ eintragen)</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MARKETS.filter((m) => !m.auto).map((m) => (
              <MarketChip key={m.id} m={m} />
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Wettschein */}
        {canEdit && open ? (
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-white/80">
              <Ticket size={16} className="text-gold" /> Wettschein
            </div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">1 · Wer wettet?</div>
            <div className="flex flex-wrap gap-1.5">
              {day.attendees.map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    setBettor(id);
                    setPick(null);
                  }}
                  disabled={freeOf(id) <= 0}
                  className={`rounded-lg border px-2.5 py-1.5 text-sm transition disabled:opacity-35 ${bettor === id ? 'border-gold bg-gold/15 text-white' : 'border-line bg-panel2 text-white/80 hover:border-gold/50'}`}
                >
                  {name(id)} <span className="text-[11px] text-muted">{euro(freeOf(id))}</span>
                </button>
              ))}
            </div>
            {bettor && (
              <>
                <div className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">2 · Auf welche Wette?</div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {active.map((id) => {
                    const m = marketById(id)!;
                    return (
                      <button
                        key={id}
                        onClick={() => {
                          setMarket(id);
                          setPick(null);
                        }}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition ${market === id ? 'border-gold bg-gold/15' : 'border-line bg-panel2 hover:border-gold/50'}`}
                      >
                        <span className="text-base">{m.emoji}</span>
                        <span className="min-w-0 flex-1 truncate">{m.title}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            {bettor && def && (
              <>
                <div className="mb-1.5 mt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">3 · Tipp – {def.hint}</div>
                <div className="flex flex-wrap gap-1.5">
                  {(def.kind === 'yesno' ? ['yes', 'no'] : day.attendees.filter((id) => id !== bettor)).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPick(p)}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${pick === p ? 'border-accent bg-accent/15 text-white' : 'border-line bg-panel2 text-white/80 hover:border-accent/50'}`}
                    >
                      {pickLabel(p)}
                    </button>
                  ))}
                </div>
                {def.kind === 'player' && <p className="mt-1 text-[11px] text-muted">Auf sich selbst wetten ist nicht erlaubt.</p>}
                <p className="mt-4 text-xs text-muted">
                  Einsatz: <b className="text-white">{euro(stake)}</b> pro Wette · {name(bettor)} hat noch <b className="text-white">{Math.floor(freeOf(bettor) / stake + 1e-9)}</b> {Math.floor(freeOf(bettor) / stake + 1e-9) === 1 ? 'Wette' : 'Wetten'} frei. Treffer = Einsatz zurück, daneben = Pot.
                </p>
                <Btn variant="gold" onClick={place} disabled={!pick || stake > freeOf(bettor) + 1e-9} className="mt-3 w-full py-3">
                  <Ticket size={16} /> {pick ? `${euro(stake)} auf „${pickLabel(pick)}“ setzen` : 'Tipp auswählen'}
                </Btn>
              </>
            )}
          </Card>
        ) : (
          <Card className="p-4 text-sm text-muted sm:p-5">
            {db.settled
              ? 'Alle Wetten sind entschieden. Unten stehen die Abrechnung und das Ausbullen.'
              : open
                ? 'Wetten trägt der Admin ein (Schloss oben rechts).'
                : 'Die Wettannahme ist geschlossen – jetzt wird gespielt. Die Wetten werden automatisch ausgewertet.'}
          </Card>
        )}

        {/* Töpfe */}
        <div className="flex flex-col gap-3">
          {db.markets.map((m) => {
            const byPick = new Map<string, number>();
            m.bets.forEach((b) => byPick.set(b.pick, (byPick.get(b.pick) ?? 0) + b.stake));
            return (
              <Card key={m.def.id} className={m.resolution.decided ? 'border-accent/30' : ''}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 sm:px-5">
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="text-lg">{m.def.emoji}</span> {m.def.title}
                  </div>
                  <div className="text-right">
                    <span className="font-display text-lg font-bold tabular-nums text-gold">{euro(m.pool)}</span>
                  </div>
                </div>
                <div className="px-4 pb-3 text-xs sm:px-5">
                  {m.resolution.decided ? (
                    <span className="text-accent-light">
                      Ergebnis: <b>{m.resolution.winners.map(pickLabel).join(', ') || 'niemand'}</b>
                      {m.toPot > 0 && <span className="text-muted"> · {euro(m.toPot)} verlorene Einsätze → Pot</span>}
                    </span>
                  ) : (
                    <span className="text-muted">läuft …</span>
                  )}
                </div>
                {m.bets.length > 0 && (
                  <ul className="border-t border-line/60">
                    {m.bets.map((b) => {
                      const pay = m.payouts.get(b.id);
                      const lost = m.resolution.decided && !pay;
                      return (
                        <li key={b.id} className={`flex items-center gap-2 border-t border-line/40 px-4 py-1.5 text-sm first:border-0 sm:px-5 ${lost ? 'opacity-45' : ''}`}>
                          <span className="min-w-0 flex-1 truncate">
                            <b>{name(b.bettor)}</b> <span className="text-muted">→</span> {pickLabel(b.pick)}
                          </span>
                          <span className="tabular-nums text-muted">{euro(b.stake)}</span>
                          <span className={`w-20 text-right font-semibold tabular-nums ${pay ? 'text-accent-light' : 'text-muted'}`}>
                            {pay ? `${euro(pay)} zurück` : lost ? '→ Pot' : 'offen'}
                          </span>
                          {canEdit && open && (
                            <button onClick={() => upd((d) => void (d.bets = (d.bets ?? []).filter((x) => x.id !== b.id)), 'Wette gelöscht')} className="rounded p-1 text-muted hover:text-red-300" aria-label="Wette löschen">
                              <Trash2 size={13} />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            );
          })}
          {db.markets.length === 0 && <Card className="p-4 text-sm text-muted">Noch keine Wetten im Menü. Der Admin wählt sie über „Wettmenü“ aus.</Card>}
        </div>
      </div>

      {/* Ereignisse des Abends */}
      {canEdit && ['most26', 'mostBusts', 'bullFinish', 'madhouse', 'first180'].some(needs) && (
        <Card>
          <CardTitle>Ereignisse des Abends</CardTitle>
          <div className="flex flex-col gap-4 px-4 pb-4 sm:px-5">
            {(needs('most26') || needs('mostBusts')) && (
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {day.attendees.map((id) => {
                  const e = day.specials[id] ?? { s180: 0, hf: 0, bestFinish: 0 };
                  return (
                    <div key={id} className="flex items-center gap-2 rounded-xl border border-line bg-panel2 px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium">{name(id)}</span>
                      {(['s26', 'busts'] as const)
                        .filter((k) => needs(k === 's26' ? 'most26' : 'mostBusts'))
                        .map((k) => (
                          <span key={k} className="flex items-center gap-1">
                            <span className="text-[10px] uppercase text-muted">{k === 's26' ? '26er' : 'Bust'}</span>
                            <button onClick={() => setCounter(id, k, (e[k] ?? 0) - 1)} className="rounded border border-line p-0.5 text-muted" aria-label="weniger">
                              <Minus size={12} />
                            </button>
                            <span className="w-5 text-center font-bold tabular-nums">{e[k] ?? 0}</span>
                            <button onClick={() => setCounter(id, k, (e[k] ?? 0) + 1)} className="rounded bg-gold/20 p-0.5 text-gold" aria-label="mehr">
                              <Plus size={12} />
                            </button>
                          </span>
                        ))}
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['bullFinish', 'Bull-Finish passiert'],
                  ['madhouse', 'Madhouse (Doppel 1)'],
                ] as const
              )
                .filter(([k]) => needs(k))
                .map(([k, label]) => {
                  const on = !!day.events?.[k];
                  return (
                    <button
                      key={k}
                      onClick={() => setEvent({ [k]: !on })}
                      className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${on ? 'border-accent bg-accent/15 text-white' : 'border-line bg-panel2 text-muted hover:text-white'}`}
                    >
                      {marketById(k)!.emoji} {label}: <b>{on ? 'Ja' : 'Nein'}</b>
                    </button>
                  );
                })}
              {needs('first180') && (
                <label className="flex items-center gap-2 rounded-xl border border-line bg-panel2 px-3 py-1.5 text-sm">
                  ⚡ Erste 180:
                  <select
                    value={day.events?.first180 ?? ''}
                    onChange={(e) => setEvent({ first180: e.target.value || null })}
                    className="rounded-md border border-line bg-bg px-2 py-1 text-sm"
                  >
                    <option value="">noch keine</option>
                    {day.attendees.map((id) => (
                      <option key={id} value={id}>
                        {name(id)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <p className="text-[11px] text-muted">Tagessieger, Finishes, 180er und Average kommen automatisch aus „Spieltag“ und „Specials“.</p>
          </div>
        </Card>
      )}

      {/* Abrechnung & Ausbullen */}
      {(day.bets ?? []).length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Card>
            <CardTitle right={<span className="text-xs text-muted">{db.settled ? 'endgültig' : 'vorläufig'}</span>}>Abrechnung</CardTitle>
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-sm">
                <thead>
                  <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                    <th className="px-4 py-2 text-left font-semibold sm:px-5">Spieler</th>
                    <th className="px-2 py-2 text-right font-semibold">Treffer</th>
                    <th className="px-2 py-2 text-right font-semibold">Einsatz</th>
                    <th className="px-2 py-2 text-right font-semibold">→ Pot</th>
                    <th className="px-4 py-2 text-right font-semibold sm:px-5">Bekommt</th>
                  </tr>
                </thead>
                <tbody>
                  {[...db.perBettor.entries()]
                    .map(([p, e]) => ({ p, e, pay: db.finalPayout.get(p) ?? 0 }))
                    .sort((a, b) => b.pay - a.pay || b.e.hits - a.e.hits)
                    .map(({ p, e, pay }) => (
                      <tr key={p} className="border-b border-line/60 last:border-0">
                        <td className="px-4 py-2 font-medium sm:px-5">
                          {db.bullOff?.winner === p && (db.bullOff?.participants.length ?? 0) >= 2 && <span className="mr-1">🎯</span>}
                          {name(p)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">
                          {e.hits}/{e.bets}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums text-muted">{euro(e.staked)}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-muted">{euro(Math.max(0, e.staked - e.payout))}</td>
                        <td className={`px-4 py-2 text-right font-display font-bold tabular-nums sm:px-5 ${pay > 0 ? 'text-accent-light' : 'text-muted'}`}>{euro(pay)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/30 bg-gold/5 px-3 py-2 text-sm sm:mx-5">
              <span>
                <b className="text-gold">Wett-Pot Spieltag {day.number}</b>
                <span className="block text-xs text-muted">
                  Wettgeld {euro(betPot.money)}
                  {betPot.returned > 0 && <> − zurück {euro(betPot.returned)}</>}
                  {betPot.open > 0 && <> − offen {euro(betPot.open)}</>} · geht in den Pot dieses Spieltags
                </span>
              </span>
              <span className="font-display text-xl font-extrabold tabular-nums text-gold">{euro(betPot.toPot)}</span>
            </div>
            <p className="px-4 pb-3 pt-2 text-[11px] text-muted sm:px-5">
              Je Wette {euro(stake)}: Treffer = Einsatz zurück, daneben = Pot. Gesetzt werden nur die {euro(state.settings.betBudget)} Wettguthaben aus dem Startgeld – niemand zahlt nach.
            </p>
          </Card>

          {/* Ausbullen */}
          <Card className={`p-5 ${db.bullOff?.winner ? 'border-gold/50 shadow-gold' : ''}`}>
            <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gold">🎯 Ausbullen</div>
            {!db.settled ? (
              <p className="text-sm text-muted">Sobald alle Wetten entschieden sind, kann jeder, der etwas zurückbekommen hat, seinen Gewinn setzen. Wer am nächsten am Bull ist, bekommt alles.</p>
            ) : db.eligible.length === 0 ? (
              <p className="text-sm text-muted">Heute hat niemand etwas zurückbekommen – kein Ausbullen.</p>
            ) : (
              (() => {
                const chosen = day.bullOff?.participants ?? [];
                const parts = db.bullOff?.participants ?? [];
                const winner = db.bullOff?.winner ?? null;
                const setBull = (fn: (b: NonNullable<Matchday['bullOff']>) => void, msg?: string) =>
                  upd((d) => {
                    const b = d.bullOff ?? { participants: [], winner: null, at: new Date().toISOString() };
                    fn(b);
                    d.bullOff = b;
                  }, msg);
                return (
                  <div className="flex flex-col gap-3">
                    <p className="text-sm text-muted">
                      Wer macht mit? Jeder setzt seinen <b className="text-white">ganzen Gewinn</b>, dann geht es an die Scheibe: <b className="text-white">am nächsten am Bull</b> gewinnt alles.
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {db.eligible.map((p) => {
                        const on = chosen.includes(p);
                        const amount = db.perBettor.get(p)?.payout ?? 0;
                        return (
                          <div key={p} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${winner === p ? 'border-gold bg-gold/10' : on ? 'border-accent/50 bg-accent/10' : 'border-line bg-panel2'}`}>
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {winner === p && '🏆 '}
                              {name(p)}
                            </span>
                            <span className="text-sm tabular-nums text-muted">{euro(amount)}</span>
                            {canEdit && !winner && (
                              <button
                                onClick={() => setBull((b) => void (b.participants = on ? b.participants.filter((x) => x !== p) : [...b.participants, p]))}
                                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${on ? 'bg-accent text-bg' : 'border border-line text-muted hover:text-white'}`}
                              >
                                {on ? 'macht mit' : 'behält'}
                              </button>
                            )}
                            {!canEdit && !winner && <span className={`text-xs ${on ? 'text-accent-light' : 'text-muted'}`}>{on ? 'macht mit' : 'behält'}</span>}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-gold/40 bg-gold/10 px-3 py-2">
                      <span className="text-sm text-gold">Im Topf fürs Ausbullen</span>
                      <span className="font-display text-xl font-extrabold tabular-nums text-gold">{euro(db.bullOff?.pot ?? 0)}</span>
                    </div>
                    {winner ? (
                      <div className="text-center">
                        <div className="font-display text-2xl font-extrabold text-gold">🎯 {name(winner)} gewinnt das Ausbullen!</div>
                        <div className="text-sm text-muted">
                          bekommt {euro(db.bullOff?.pot ?? 0)} · {parts.filter((p) => p !== winner).map(name).join(', ')} gehen leer aus
                        </div>
                        {canEdit && (
                          <button onClick={() => setBull((b) => void (b.winner = null), 'Sieger zurückgesetzt')} className="mt-2 text-xs text-muted underline hover:text-white">
                            Sieger ändern
                          </button>
                        )}
                      </div>
                    ) : parts.length >= 2 ? (
                      canEdit ? (
                        <div>
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">Wer war am nächsten am Bull?</div>
                          <div className="flex flex-wrap gap-1.5">
                            {parts.map((p) => (
                              <Btn key={p} variant="gold" onClick={() => setBull((b) => void ((b.winner = p), (b.at = new Date().toISOString())), `${name(p)} gewinnt das Ausbullen!`)} className="py-2">
                                🎯 {name(p)}
                              </Btn>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-muted">Jetzt wird an der Scheibe ausgebullt …</p>
                      )
                    ) : (
                      <p className="text-sm text-muted">Mindestens 2 müssen mitmachen. Wer nicht mitmacht, behält seinen Gewinn.</p>
                    )}
                  </div>
                );
              })()
            )}
          </Card>
        </div>
      )}

      {/* Saison */}
      {season.length > 0 && (
        <Card>
          <CardTitle right={<span className="text-xs text-muted">Auszahlung: Rangliste → Saisonabschluss</span>}>Wettbüro – Saison</CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-2 text-left font-semibold sm:px-5">Spieler</th>
                  <th className="px-2 py-2 text-right font-semibold">Treffer</th>
                  <th className="px-2 py-2 text-right font-semibold">Quote</th>
                  <th className="px-2 py-2 text-right font-semibold">🎯 Ausbullen</th>
                  <th className="px-4 py-2 text-right font-semibold sm:px-5">Bilanz</th>
                </tr>
              </thead>
              <tbody>
                {season.map((r, i) => (
                  <tr key={r.player} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-2 font-medium sm:px-5">
                      <span className="mr-2 text-xs text-muted">{i + 1}.</span>
                      {name(r.player)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {r.hits}/{r.bets}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted">{r.bets ? Math.round((r.hits / r.bets) * 100) : 0} %</td>
                    <td className="px-2 py-2 text-right tabular-nums text-gold">{r.bullWins || ''}</td>
                    <td className={`px-4 py-2 text-right font-display font-bold tabular-nums sm:px-5 ${r.net > 0 ? 'text-accent-light' : r.net < 0 ? 'text-red-300/80' : 'text-muted'}`}>
                      {r.net > 0 ? '+' : ''}
                      {euro(r.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 pb-3 pt-2 text-[11px] text-muted sm:px-5">Bilanz = was man zurückbekommen hat minus Einsatz (inkl. Ausbullen).</p>
        </Card>
      )}
    </div>
  );
}
