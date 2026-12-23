/* ===================================================================
   51 · NACHRICHTEN: Was ist seit einem früheren Stand in der Welt passiert?
   Verglichen werden zwei Stände: Verein, Marktwert und Vertragsende. Ablösesummen stehen dort nicht.
   =================================================================== */
const NR = App.nachrichten = { sub: 'ueber', kreis: 'mich', seit: null, pos: '', art: '', richtung: 'plus', nach: 'geld', n: 40 };
const WERT_AB = 5e4, WERT_ANTEIL = .1, WECHSEL_ARTEN = { transfer: 'Wechsel', leihe: 'Leihe', rueck: 'Leihende', neu: 'Neuer Verein', frei: 'Vereinslos' };
const letzterStand = () => { const P = App.paket; return P ? App.zeit.filter(q => q.datum < P.datum).pop() || null : null; };
const nachrichtenStand = () => NR.seit && App.zeit.find(z => z.datum === NR.seit && z.datum < App.paket.datum) || letzterStand();
function neuigkeiten(z) {
  const P = App.paket, N = neuigkeiten; if (N.P !== P) { N.P = P; N.M = new Map(); } let r = N.M.get(z.datum); if (r) return r; r = { z, wechsel: [], wert: [], vertrag: [], dabei: 0 }; const S = P.S;
  for (let i = 0; i < P.n; i++) {
    const j = zeitPlatz(z, P.uid(i)); if (j < 0) continue; r.dabei++; const v0 = z.verein[j] ? z.vereinId[j] : 0, v1 = S.verein[i] ? S.vereinId[i] : 0, b0 = z.besitzer[j] ? z.besitzerId[j] : v0, b1 = S.besitzer[i] ? S.besitzerId[i] : v1;   /* ein Besitzer steht nur bei Leihspielern */
    if (b0 !== b1) r.wechsel.push({ i, j, art: b0 && b1 ? 'transfer' : b1 ? 'neu' : 'frei' }); else if (v0 !== v1) r.wechsel.push({ i, j, art: v1 !== b1 ? 'leihe' : 'rueck' });
    else if (b1 && z.vertrag[j] && S.vertrag[i] && tage(datumAusZahl(z.vertrag[j]), datumAusZahl(S.vertrag[i])) > 60) r.vertrag.push({ i, j });
    const w0 = z.wert[j] > 0 ? Math.round(z.wert[j] * P.kurs) : null, w1 = P.wert(i); if (w0 && w1 != null && Math.abs(w1 - w0) >= WERT_AB && Math.abs(w1 / w0 - 1) >= WERT_ANTEIL) r.wert.push({ i, j, w0, w1, d: w1 - w0, p: w1 / w0 - 1 });
  }
  const wert = q => P.S.wert[q.i]; r.wechsel.sort((a, b) => wert(b) - wert(a)); r.vertrag.sort((a, b) => wert(b) - wert(a)); r.wert.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)); N.M.set(z.datum, r); return r;
}
/* Meine, gemerkte, ehemalige und gehandelte Spieler */
function meinKreis() { const P = App.paket, s = new Set(); for (const k of App.kaderAlt) for (const d of k.saetze) s.add(+d.uid); for (const id in App.merk) if (id[0] === 'u') s.add(+id.slice(1)); for (const b of App.buch) if (b.spielerId && b.spielerId[0] === 'u') s.add(+b.spielerId.slice(1)); if (P) for (let i = 0; i < P.n; i++) if (P.mein(i)) s.add(P.uid(i)); return s; }
function imKreis(z, kreis) {
  const P = App.paket; if (kreis === 'welt') return () => true; if (kreis === 'liga') { const L = App.E.liga; return q => P.liga(q.i) === L || z.ligen[z.liga[q.j]] === L; } const s = meinKreis(), mk = P.klub ? P.klub.uid | 0 : null; return q => s.has(P.uid(q.i)) || mk != null && gehoerte(z, q.j) === mk;
}
const verein0 = (z, j) => z.vereine[z.verein[j]] || '', besitzer0 = (z, j) => z.vereine[z.besitzer[j] || z.verein[j]] || '', gehoerte = (z, j) => z.besitzer[j] ? z.besitzerId[j] : z.vereinId[j], besitzerName = i => App.paket.besitzer(i) || App.paket.verein(i) || '';
/* Eine Nachricht in Worten: [Zeichen, Farbe, Schlagzeile, Zusatz] */
function schlagzeile(z, q) {
  const P = App.paket, i = q.i, n = P.name[i], v = P.verein(i), b = besitzerName(i), alt = verein0(z, q.j), altB = besitzer0(z, q.j), mk = P.klub ? P.klub.uid | 0 : null, w = P.wert(i), wer = [P.posText(i), P.alter(i) == null ? null : P.alter(i) + ' J.'].filter(Boolean).join(', '), wt = w == null ? null : 'Marktwert ' + geld(w);
  if (q.d != null) return [q.d > 0 ? 'pfeil' : 'ab', q.d > 0 ? 'var(--gut)' : 'var(--schlecht)', n + ' ist jetzt ' + geld(q.w1) + ' wert', [wer, v || 'vereinslos', 'vorher ' + geld(q.w0) + ' (' + prozentV(q.p) + ')'].filter(Boolean).join(' · ')];
  if (!q.art) return ['stift', 'var(--tinte2)', n + ' verlängert bei ' + b + ' bis ' + datumText(datumAusZahl(P.S.vertrag[i])), [wer, 'bisher bis ' + datumText(datumAusZahl(z.vertrag[q.j])), wt].filter(Boolean).join(' · ')];
  const zu = mk != null && P.mein(i) && (P.verliehen(i) || !P.geliehen(i)), ab = mk != null && gehoerte(z, q.j) === mk, ende = z.vertrag[q.j] && z.vertrag[q.j] <= zahlAusDatum(P.datum) ? 'sein Vertrag lief bis ' + datumText(datumAusZahl(z.vertrag[q.j])) : null, rest = (...t) => [wer, ...t, wt].filter(Boolean).join(' · ');
  if (q.art === 'transfer') return ['pfeil', 'var(--link)', zu ? 'Du hast ' + n + ' von ' + altB + ' geholt' : ab ? n + ' hat dich verlassen und spielt für ' + v : b + ' holt ' + n + ' von ' + altB, rest(ende, P.geliehen(i) ? 'bleibt leihweise bei ' + v : null)];
  if (q.art === 'neu') return ['ja', 'var(--gut)', (zu ? 'Du hast ' : b + ' holt ') + 'den vereinslosen ' + n + (zu ? ' geholt' : ''), rest()];
  if (q.art === 'frei') return ['auge', 'var(--mittel)', n + ' ist ohne Verein', rest('zuletzt bei ' + (altB || alt), ende)];
  if (q.art === 'leihe') return ['pfeil', 'var(--tinte2)', v + ' leiht ' + n + ' aus', rest('gehört ' + b)]; return ['halt', 'var(--tinte2)', n + ' ist zurück bei ' + v, rest('war ausgeliehen an ' + alt)];
}
const nachricht = (z, q) => { const [zz, f, t, u] = schlagzeile(z, q); return h('button', { type: 'button', class: 'szeile nachricht', onclick: () => oeffneSpieler(spielerZu(App.paket.id(q.i))) }, zz === 'ab' ? h('i', { class: 'runter' }, zeichen('pfeil', f, 17)) : zeichen(zz, f, 17), h('span', { class: 'n' }, t, h('small', null, u))); };
/* Was mich angeht, in der Reihenfolge der Wichtigkeit */
function fuerMich(z) { const r = neuigkeiten(z), k = imKreis(z, 'mich'); return r.wechsel.filter(k).concat(r.wert.filter(k).slice(0, 12), r.vertrag.filter(k)); }
/* Zahl im Menü: Vereinswechsel und Verlängerungen meiner Leute, bis ich sie gelesen habe */
function neueNachrichten() { const kr = karriere(), z = App.zeitDa && App.paket ? letzterStand() : null; if (!z || kr && kr.gelesen === App.paket.datum) return 0; const r = neuigkeiten(z), k = imKreis(z, 'mich'); return r.wechsel.filter(k).length + r.vertrag.filter(k).length; }
function bereichNachrichten() {
  const P = App.paket, z = App.zeitDa ? nachrichtenStand() : null; if (!z) { const warte = !App.zeitDa && App.staende.length > 1; return h('section', { class: 'blatt leer' }, h('h2', null, warte ? 'Frühere Stände werden geladen' : 'Nachrichten gibt es ab dem zweiten Laden'), h('p', null, warte ? 'Einen Moment noch.' : 'Spiel ein paar Wochen weiter und lade neu. ScoutIQ vergleicht dann beide Stände: Wer hat den Verein gewechselt, wer ist mehr wert, wer hat verlängert?')); }
  const kr = karriere(); if (kr && kr.gelesen !== P.datum) { kr.gelesen = P.datum; sichereProgramm(); setTimeout(zeichneSeite); } const staende = App.zeit.filter(q => q.datum < P.datum).map(q => q.datum).reverse();
  return [reiter([['ueber', 'Überblick'], ['wechsel', 'Vereinswechsel'], ['wert', 'Marktwerte'], ['vertrag', 'Verträge']], NR.sub, v => { NR.sub = v; NR.n = 40; zeichne(); }, 'Nachrichten'),
    staende.length > 1 ? h('div', { class: 'reihe seit' }, h('label', null, h('span', null, 'Verglichen mit dem Stand vom'), auswahl('nr_seit', staende.map(d => [d, datumText(d)]), z.datum, v => { NR.seit = v; NR.n = 40; zeichne(); }))) : null, { ueber: nachrichtenUeberblick, wechsel: nachrichtenWechsel, wert: nachrichtenWert, vertrag: nachrichtenVertrag }[NR.sub](z)];
}
function nachrichtenUeberblick(z) {
  const P = App.paket, r = neuigkeiten(z), m = fuerMich(z), t = r.wechsel.find(q => q.art === 'transfer'), auf = r.wert.find(q => q.d > 0), ab = r.wert.find(q => q.d < 0), welt = r.wechsel.filter(q => q.art === 'transfer').slice(0, 7).concat(r.wert.filter(q => q.d > 0).slice(0, 4), r.wert.filter(q => q.d < 0).slice(0, 3), r.wechsel.filter(q => q.art === 'frei').slice(0, 3));
  return [h('section', { class: 'blatt' }, h('h2', null, r.wechsel.length ? mehrzahl(r.wechsel.length, 'Spieler hat', 'Spieler haben') + ' seit dem ' + datumText(z.datum) + ' den Verein gewechselt' : 'Seit dem ' + datumText(z.datum) + ' hat niemand den Verein gewechselt'), h('p', { class: 'leise' }, 'Verglichen wurden ' + zahl(r.dabei) + ' Spieler, die in beiden Ständen vorkommen. Ablösesummen stehen dort nicht, deshalb siehst du hier Marktwerte.'),
    h('div', { class: 'gitter3' }, t ? kachel('Wertvollster Wechsel', geld(P.wert(t.i)), P.name[t.i] + ' zu ' + besitzerName(t.i)) : null, auf ? kachel('Größter Aufsteiger', h('span', { class: 'gut' }, geldV(auf.d)), P.name[auf.i]) : null, ab ? kachel('Größter Verlierer', h('span', { class: 'schlecht' }, geldV(ab.d)), P.name[ab.i]) : null, kachel('Neue Verträge', zahl(r.vertrag.length), 'verlängert beim selben Verein'))),
  h('div', { class: 'gitter2' }, h('section', { class: 'blatt' }, h('h3', null, 'Für dich'), h('p', { class: 'klein leise' }, 'Deine, gemerkte und ehemalige Spieler.'), m.length ? h('div', null, m.slice(0, 14).map(q => nachricht(z, q))) : h('p', { class: 'leise' }, 'Bei deinen Leuten ist nichts Neues passiert.')), h('section', { class: 'blatt' }, h('h3', null, 'Aus aller Welt'), h('p', { class: 'klein leise' }, 'Die größten Wechsel und Sprünge beim Marktwert.'), welt.length ? h('div', null, welt.map(q => nachricht(z, q))) : h('p', { class: 'leise' }, 'Alles ruhig.')))];
}
function nachrichtenListe(z, l, titel, kopf, zeile, extra) {
  const P = App.paket, k = imKreis(z, NR.kreis), f = l.filter(q => k(q) && (!NR.pos || P.gruppen[q.i] >> GRUPPEN.indexOf(NR.pos) & 1)), setze = o => { Object.assign(NR, o, { n: 40 }); zeichne(); };
  return h('section', { class: 'blatt' }, h('h2', null, titel(f)), segment([['mich', 'Meine Leute'], ['liga', 'Meine Liga'], ['welt', 'Ganze Welt']], NR.kreis, v => setze({ kreis: v }), 'Wer'), h('div', { class: 'filter tfilter' }, feldBox('Position', auswahl('nr_pos', [['', 'Alle']].concat(GRUPPEN.map(g => [g, GRUPPE_NAME[g]])), NR.pos, v => setze({ pos: v }))), extra ? extra(setze) : null),
    f.length ? tabelle(kopf, f.slice(0, NR.n).map(q => ({ klick: () => oeffneSpieler(spielerZu(P.id(q.i))), z: zeile(q) }))) : h('p', { class: 'leise' }, 'Hier ist nichts passiert.' + (NR.kreis === 'mich' ? ' Schau in deiner Liga oder in der ganzen Welt nach.' : '')), f.length > NR.n ? knopf('Weitere zeigen (' + zahl(f.length - NR.n) + ')', () => { NR.n += 40; zeichne(); }) : null);
}
const nrSpieler = (i, u) => { const P = App.paket; return h('div', null, h('strong', null, P.name[i]), h('div', { class: 'klein leise' }, [P.posText(i), P.alter(i) == null ? null : P.alter(i) + ' J.', u].filter(Boolean).join(' · '))); }, nrVerein = (v, l) => v ? h('div', null, v, l ? h('div', { class: 'klein leise' }, l) : null) : h('span', { class: 'leise' }, 'vereinslos');
function nachrichtenWechsel(z) {
  const P = App.paket, r = neuigkeiten(z), l = r.wechsel.filter(q => !NR.art || q.art === NR.art); return nachrichtenListe(z, l, f => f.length ? mehrzahl(f.length, 'Vereinswechsel', 'Vereinswechsel') + ' seit dem ' + datumText(z.datum) : 'Keine Vereinswechsel gefunden', ['Spieler', 'Von', 'Nach', 'Art', { t: 'Marktwert damals', z: 1 }, { t: 'heute', z: 1 }],
    q => [nrSpieler(q.i), nrVerein(q.art === 'rueck' || q.art === 'leihe' ? verein0(z, q.j) : besitzer0(z, q.j), z.ligen[z.liga[q.j]]), q.art === 'transfer' && P.geliehen(q.i) ? nrVerein(besitzerName(q.i), 'leihweise bei ' + P.verein(q.i)) : nrVerein(P.verein(q.i), P.liga(q.i)), WECHSEL_ARTEN[q.art], z.wert[q.j] < 0 ? '–' : geld(z.wert[q.j] * P.kurs), P.wert(q.i) == null ? '–' : geld(P.wert(q.i))], setze => feldBox('Art', auswahl('nr_art', [['', 'Alle Arten']].concat(Object.entries(WECHSEL_ARTEN)), NR.art, v => setze({ art: v }))));
}
function nachrichtenWert(z) {
  const P = App.paket, r = neuigkeiten(z), plus = NR.richtung === 'plus', l = r.wert.filter(q => q.d > 0 === plus).sort(NR.nach === 'geld' ? (a, b) => Math.abs(b.d) - Math.abs(a.d) : (a, b) => Math.abs(b.p) - Math.abs(a.p));
  return nachrichtenListe(z, l, f => f.length ? 'Bei ' + mehrzahl(f.length, 'Spieler', 'Spielern') + ' ist der Marktwert deutlich ' + (plus ? 'gestiegen' : 'gefallen') : 'Kein Marktwert ist deutlich ' + (plus ? 'gestiegen' : 'gefallen'), ['Spieler', 'Verein', { t: 'Damals', z: 1 }, { t: 'Heute', z: 1 }, { t: 'Veränderung', z: 1 }, { t: 'in Prozent', z: 1 }],
    q => [nrSpieler(q.i), nrVerein(P.verein(q.i), P.liga(q.i)), geld(q.w0), geld(q.w1), farbig(q.d), prozentV(q.p)], setze => [feldBox('Richtung', auswahl('nr_richtung', [['plus', 'Gestiegen'], ['minus', 'Gefallen']], NR.richtung, v => setze({ richtung: v }))), feldBox('Sortiert nach', auswahl('nr_nach', [['geld', 'Betrag'], ['prozent', 'Prozent']], NR.nach, v => setze({ nach: v })))]);
}
function nachrichtenVertrag(z) {
  const P = App.paket, r = neuigkeiten(z); return nachrichtenListe(z, r.vertrag, f => f.length ? mehrzahl(f.length, 'Spieler hat', 'Spieler haben') + ' verlängert' : 'Niemand hat verlängert', ['Spieler', 'Verein', { t: 'Bisher bis', z: 1 }, { t: 'Jetzt bis', z: 1 }, { t: 'Gehalt damals', z: 1 }, { t: 'heute', z: 1 }],
    q => { const g0 = z.gehalt[q.j] < 0 ? null : Math.round(z.gehalt[q.j] * P.kurs * 52); return [nrSpieler(q.i, P.wert(q.i) == null ? null : geld(P.wert(q.i))), nrVerein(besitzerName(q.i), P.liga(q.i)), datumText(datumAusZahl(z.vertrag[q.j])), datumText(datumAusZahl(P.S.vertrag[q.i])), gehaltText(g0), gehaltText(P.gehalt(q.i))]; });
}
