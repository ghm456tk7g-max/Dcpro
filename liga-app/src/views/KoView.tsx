import { useMemo, useState } from 'react';
import { GitBranch, Hourglass, Trophy } from 'lucide-react';
import { useLeague } from '../lib/league';
import { KoMatchView, playedCount, roundName } from '../lib/logic';
import { computeDayKo, dayKoQueue, pruneKoResults } from '../lib/dayko';
import { DEMatchView, deLabel } from '../lib/tournament';
import Bracket from '../components/Bracket';
import DoubleElim from '../components/DoubleElim';
import ResultModal, { ResultTarget } from '../components/ResultModal';
import { Card, EmptyState, MatchdayPicker, ProgressBar } from '../components/ui';

export default function KoView({ day: dayNo, setDay }: { day: number; setDay(n: number): void }) {
  const { state, canEdit, update } = useLeague();
  const [target, setTarget] = useState<ResultTarget | null>(null);
  const day = state.matchdays[dayNo - 1];
  const idx = dayNo - 1;
  const names = useMemo(() => new Map(state.players.map((p) => [p.id, p.name])), [state.players]);

  if (!state.seasonStarted || !day)
    return <EmptyState icon={<GitBranch size={30} />} title="Keine Saison aktiv" text="Die K.O.-Phase wird pro Spieltag aus der Tages-Tabelle erzeugt." />;

  const ko = computeDayKo(day, state.players);
  const queue = dayKoQueue(day, ko);
  const played = playedCount(day);
  const bestOf = state.settings.koLegs * 2 - 1;

  const save = (id: string, p1: string, p2: string) => (s1: number, s2: number) =>
    update((s) => {
      const d = s.matchdays[idx];
      d.koResults[id] = { p1, p2, s1, s2, playedAt: d.koResults[id]?.playedAt ?? new Date().toISOString() };
      pruneKoResults(d, s.players);
    }, 'K.O.-Ergebnis gespeichert');
  const clear = (id: string) => () =>
    update((s) => {
      const d = s.matchdays[idx];
      delete d.koResults[id];
      pruneKoResults(d, s.players);
    }, 'K.O.-Ergebnis gelöscht');

  const onDEMatch = (m: DEMatchView) => {
    if (!canEdit || !m.p1 || !m.p2 || !ko.de) return;
    setTarget({
      title: `${deLabel(m, ko.de.plan)} · ${m.id}`,
      p1: m.p1,
      p2: m.p2,
      s1: m.s1,
      s2: m.s2,
      firstTo: state.settings.koLegs,
      onSave: save(m.id, m.p1, m.p2),
      onClear: clear(m.id),
    });
  };

  const onLegacyMatch = (b: 'U' | 'L') => (m: KoMatchView) => {
    if (!canEdit || !m.p1 || !m.p2) return;
    const total = (b === 'U' ? ko.upper : ko.lower)!.rounds.length;
    setTarget({
      title: `${b === 'U' ? 'Gewinner' : 'Loser'}-Bracket · ${roundName(m.round, total)}`,
      p1: m.p1,
      p2: m.p2,
      s1: m.s1,
      s2: m.s2,
      firstTo: state.settings.koLegs,
      onSave: save(m.id, m.p1, m.p2),
      onClear: clear(m.id),
    });
  };

  const next = queue[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tablet:text-4xl">K.O.-Phase · Spieltag {dayNo}</h1>
          <p className="text-sm text-muted">
            {ko.legacy
              ? `Alter Modus: obere Hälfte → Gewinner-Bracket, untere Hälfte → Loser-Bracket · Best of ${bestOf}`
              : `Double Elimination: obere Hälfte der Tages-Tabelle → Winners Bracket, untere Hälfte → Losers Bracket · Finale Sieger gegen Sieger · Best of ${bestOf}`}
          </p>
        </div>
      </div>
      <Card className="p-3 sm:p-4">
        <MatchdayPicker value={dayNo} onChange={setDay} />
      </Card>

      {!ko.ready ? (
        <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <Hourglass className="text-amber-300" size={30} />
          <div className="font-display text-xl font-bold">Ligaphase läuft noch</div>
          <p className="max-w-md text-sm text-muted">
            Der K.O.-Baum wird automatisch aus der Tages-Tabelle ermittelt, sobald alle Ligaspiele von Spieltag {dayNo} eingetragen sind.
          </p>
          <div className="w-full max-w-xs">
            <ProgressBar pct={day.matches.length ? (played / day.matches.length) * 100 : 0} />
            <div className="mt-1 text-xs text-muted">
              {played} / {day.matches.length} Ligaspiele
            </div>
          </div>
        </Card>
      ) : ko.legacy ? (
        <>
          <Bracket view={ko.upper!} title="Gewinner-Bracket (Upper)" accent="gold" onMatchClick={canEdit ? onLegacyMatch('U') : undefined} />
          <Bracket view={ko.lower!} title="Loser-Bracket (Lower)" accent="silver" onMatchClick={canEdit ? onLegacyMatch('L') : undefined} />
          <p className="px-1 text-xs text-muted">
            Dieser Spieltag wurde noch im alten Modus (zwei getrennte K.O.-Bäume) gespielt und bleibt so erhalten.
          </p>
        </>
      ) : (
        <>
          {ko.champion ? (
            <Card className="flex items-center gap-3 border-gold/40 p-4">
              <Trophy className="shrink-0 text-gold" size={26} />
              <div>
                <div className="text-xs uppercase tracking-wider text-muted">K.O.-Sieger Spieltag {dayNo}</div>
                <div className="font-display text-xl font-bold">{names.get(ko.champion)}</div>
                <div className="text-xs text-muted">+1 Bonuspunkt in der Gesamttabelle{ko.second ? ` · Finale gegen ${names.get(ko.second)}` : ''}</div>
              </div>
            </Card>
          ) : (
            next && (
              <Card className="flex flex-wrap items-center justify-between gap-2 border-amber-400/40 p-4">
                <div>
                  <div className="text-xs uppercase tracking-wider text-amber-300">Jetzt am Board · {next.label}</div>
                  <div className="font-display text-lg font-bold">
                    {names.get(next.a)} <span className="text-muted">vs.</span> {names.get(next.b)}
                  </div>
                </div>
                {queue[1] && (
                  <div className="text-xs text-muted">
                    Danach: {names.get(queue[1].a)} vs. {names.get(queue[1].b)}
                  </div>
                )}
              </Card>
            )
          )}
          <DoubleElim de={ko.de!} names={names} tags={ko.tags} currentId={ko.champion ? null : next?.id ?? null} onClick={canEdit ? onDEMatch : undefined} />
          <p className="px-1 text-xs text-muted">
            Die Zahl vor dem Namen ist der Platz in der Tages-Tabelle. Wer im Winners Bracket verliert, bekommt im Losers Bracket eine zweite Chance; im
            Losers Bracket ist man nach einer Niederlage raus. Das Finale entscheidet ein einziges Spiel; der K.O.-Sieger bekommt +1 Bonuspunkt in der Gesamttabelle (nicht in der Tages-Tabelle). Die nächste Partie wählt die App so, dass
            möglichst niemand zweimal direkt hintereinander ans Board muss.
          </p>
        </>
      )}
      <ResultModal target={target} onClose={() => setTarget(null)} />
    </div>
  );
}
