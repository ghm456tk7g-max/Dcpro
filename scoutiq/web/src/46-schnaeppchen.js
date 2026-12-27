/* ===================================================================
   46 · SCHNÄPPCHEN: Spieler, bei denen der Verein Gründe hat, sie abzugeben
   Jeder Grund ist eine Tatsache aus dem Spiel. Erst ab zwei Gründen steht jemand auf der Liste.
   =================================================================== */
const BANK_ANTEIL = .35, SAISON_MIN = 900, UNTERWERT = .8;
const DOPPELT = { TW: 3, IV: 5, AV: 5, DM: 4, ZM: 5, OM: 4, FL: 5, ST: 5 };   /* ab so vielen auf einer Position ist der Kader dort voll (Annahme) */
/* Alles über die Vereine: meiste Minuten, Spieler je Position, Gehälter. Jugendmannschaften zählen nicht mit */
const eignungHaupt = i => { const M = vereinsLage(), g = App.paket.haupt[i]; let e = M.e.get(i); if (e === undefined) M.e.set(i, e = Scout.besteRolle(i, 1 << g).e); return e; };
function vereinsLage() {
  const P = App.paket; if (vereinsLage.P === P) return vereinsLage.M; const M = new Map(), S = P.S; M.e = new Map();
  for (let i = 0; i < P.n; i++) { if (S.verein[i] === 0 || P.haupt[i] > 7 || JUGEND.test(P.team(i))) continue; let v = M.get(S.vereinId[i]); if (!v) M.set(S.vereinId[i], v = { max: 0, g: {}, lohn: [] }); if (S.min[i] > v.max) v.max = S.min[i]; (v.g[P.haupt[i]] = v.g[P.haupt[i]] || []).push(i); if (S.gehalt[i] > 0) v.lohn.push(S.gehalt[i]); }
  for (const v of M.values()) v.lohn.sort((a, b) => b - a); vereinsLage.P = P; return vereinsLage.M = M;
}
function druckGruende(p, i) {
  const P = App.paket, S = P.S, x = p.$, v = JUGEND.test(P.team(i)) ? null : vereinsLage().get(S.vereinId[i]), g = P.haupt[i], l = []; if (S.verein[i] === 0 || P.geliehen(i)) return l;
  if (x.rest != null && x.rest <= 1) l.push({ k: 'vertrag', kurz: 'Vertrag endet', text: () => 'Sein Vertrag endet am ' + datumText(datumAusZahl(S.vertrag[i])) + '. ' + (x.rest <= .5 ? 'Danach geht er ablösefrei.' : 'Danach bekommt sein Verein nichts mehr.') });
  if (v && v.max >= SAISON_MIN && S.min[i] < BANK_ANTEIL * v.max) {
    const e = eignungHaupt(i), vor = v.g[g].filter(k => k !== i && S.min[k] > Math.max(SAISON_MIN / 2, 1.5 * S.min[i])).map(k => ({ k, e: eignungHaupt(k) })).filter(q => q.e < e - STAMM_LUFT).sort((a, b) => S.min[b.k] - S.min[a.k])[0];
    l.push({ k: 'bank', kurz: 'Spielt kaum', text: () => 'Er kommt nur auf ' + zahl(S.min[i]) + ' Minuten, das ist ' + prozent(S.min[i] / v.max) + ' der Zeit des Meistgespielten.' });
    if (vor) l.push({ k: 'besser', kurz: 'Besser als der Stammspieler', text: () => P.name[vor.k] + ' spielt öfter (' + zahl(S.min[vor.k]) + ' Minuten), ist nach Attributen aber schwächer' + (experte() ? '.' : ': ' + komma(vor.e, 1) + ' gegen ' + komma(e, 1) + '.') });
    const nr = v.lohn.indexOf(S.gehalt[i]); if (v.lohn.length >= 15 && nr >= 0 && nr < 5) l.push({ k: 'lohn', kurz: 'Teuer auf der Bank', text: () => 'Er hat das ' + (nr ? nr + 1 + '.-höchste' : 'höchste') + ' Gehalt im Verein und spielt trotzdem kaum.' });
  }
  if (v && v.g[g] && v.g[g].length >= DOPPELT[GRUPPEN[g]]) l.push({ k: 'voll', kurz: 'Kader ist voll', text: () => 'Sein Verein hat ' + v.g[g].length + ' ' + GRUPPE_PLURAL[GRUPPEN[g]].replace(/^(\w+)en /, '$1e ') + '.' });
  if (x.wert > 0 && x.fair > 0 && x.wert <= UNTERWERT * x.fair) l.push({ k: 'wert', kurz: 'Unterbewertet', text: () => 'Sein Marktwert liegt ' + prozent(1 - x.wert / x.fair) + ' unter dem fairen Wert von ' + geld(x.fair) + '.' });
  return l;
}
function schnaeppchen() {
  const K = App.K, P = App.paket; if (schnaeppchen.K === K && schnaeppchen.P === P) return schnaeppchen.l; const l = [];
  for (const p of K.markt) { if (p.pseudo || p.stand !== K.stichtag || !p.$.k || p.$.k.preis == null || p.$.L == null) continue; const i = P.platz(p.id); if (i < 0) continue; const g = druckGruende(p, i); if (g.length >= 2) l.push({ p, i, g }); }
  const stark = q => q.p.$.u.urteil === 'KAUFEN' ? 3 : q.p.$.k.maxGebot >= q.p.$.k.preis ? 2 : q.p.$.k.maxGebot > 0 ? 1 : 0; schnaeppchen.K = K; schnaeppchen.P = P; return schnaeppchen.l = l.sort((a, b) => stark(b) - stark(a) || b.g.length - a.g.length || nz(b.p.$.k.erwartet) - nz(a.p.$.k.erwartet));
}
const DRUCK_ARTEN = [['vertrag', 'Vertrag endet'], ['bank', 'Spielt kaum'], ['besser', 'Besser als der Stammspieler'], ['lohn', 'Teuer auf der Bank'], ['voll', 'Kader ist voll'], ['wert', 'Unterbewertet']];
function schnaeppchenAnsicht() {
  const U = App.kauf, W = U.druck || (U.druck = { machbar: true, pos: '', grund: '', gewinn: true, n: 25 }), alle = schnaeppchen(), l = alle.filter(q => (!W.machbar || machbar(q.i)) && (!W.pos || q.p.$.gruppen.includes(W.pos)) && (!W.grund || q.g.some(x => x.k === W.grund)) && (!W.gewinn || q.p.$.k.erwartet > 0)), neu = k => v => { W[k] = v; W.n = 25; zeichne(); }, haken = (k, t) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'sn_' + k, checked: W[k], onchange: e => neu(k)(e.target.checked) }), h('span', null, t));
  const saison = [...vereinsLage().values()].filter(v => v.max >= SAISON_MIN).length;
  return [h('section', { class: 'blatt' }, h('h2', null, l.length ? 'Bei ' + mehrzahl(l.length, 'Spieler', 'Spielern') + ' hat der Verein Gründe zu verkaufen' : 'Kein passendes Schnäppchen gefunden'), h('p', { class: 'leise' }, 'Hier steht, wer mindestens zwei Gründe mitbringt, warum sein Verein ihn hergeben könnte. Nutze sie in der Verhandlung und biete zuerst weniger als den Marktwert. Oben stehen die, für die du nach deinen Regeln bieten kannst. Mehr als das Maximalgebot solltest du nie zahlen.'), saison ? null : h('p', { class: 'warn' }, zeichen('warn', 'var(--mittel)'), h('span', null, 'Die Saison ist noch jung. Wer kaum spielt, sehe ich erst, wenn in einem Verein jemand auf 900 Minuten kommt.')),
    h('div', { class: 'filter tfilter' }, feldBox('Position', auswahl('sn_pos', [['', 'Alle']].concat(GRUPPEN.map(g => [g, GRUPPE_NAME[g]])), W.pos, neu('pos'))), feldBox('Grund', auswahl('sn_grund', [['', 'Alle Gründe']].concat(DRUCK_ARTEN), W.grund, neu('grund')))), h('div', { class: 'schalterliste' }, haken('machbar', 'Nur Spieler, die ich mir leisten kann und die wohl zu mir kämen'), haken('gewinn', 'Nur mit erwartetem Gewinn'))),
    l.length ? h('section', { class: 'blatt' }, h('div', { class: 'merkl' }, l.slice(0, W.n).map(q => { const p = q.p, k = p.$.k; return h('article', { class: 'merk1' }, h('div', { class: 'kopfzeile' }, h('div', null, h('button', { type: 'button', class: 'textknopf mname', onclick: () => oeffneSpieler(p) }, p.name), h('div', { class: 'klein leise' }, [App.paket.posText(q.i), App.paket.alter(q.i) == null ? null : App.paket.alter(q.i) + ' J.', p.verein, p.liga].filter(Boolean).join(' · '))), stempel(p.$.u.urteil)),
      h('ul', { class: 'gruende' }, q.g.map(x => h('li', null, zeichen('ja', 'var(--gut)', 17), h('span', null, h('b', null, x.kurz + ': '), x.text())))), h('div', { class: 'merkw' }, [['Marktwert', p.$.wert == null ? '–' : geld(p.$.wert)], ['Voraussichtlicher Preis', geld(k.preis)], ['Maximalgebot', k.maxGebot ? geld(k.maxGebot) : 'keins']].map(([n, w]) => h('div', null, h('span', null, n), h('b', null, w))), k.erwartet == null ? null : h('div', null, h('span', null, 'Erwarteter Gewinn'), h('b', null, farbig(k.erwartet))))); })), l.length > W.n ? knopf('Weitere zeigen (' + zahl(l.length - W.n) + ')', () => { W.n += 25; zeichne(); }) : null)
      : h('section', { class: 'blatt leer' }, h('p', null, alle.length ? 'Insgesamt gibt es ' + mehrzahl(alle.length, 'Schnäppchen', 'Schnäppchen') + '. Lockere einen Filter, um mehr zu sehen.' : 'Bei niemandem kommen zwei Gründe zusammen.'))];
}
