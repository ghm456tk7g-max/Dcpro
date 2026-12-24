/* ===================================================================
   64 · KARTEN: viele Leistungsräder nebeneinander
   Im Scout für alle Treffer, auf der Merkliste für die gemerkten Spieler. Seitenweise, damit es auch mit 57.000 Spielern flüssig bleibt.
   =================================================================== */
const KARTEN_SEITE = 24, KT = App.karten = { seite: 0, sort: 'swert', von: null };
const KARTEN_SORT = [['swert', 'Saisonwertung', -1], ['erw', 'Erwarteter Gewinn', -1], ['L', 'Leistung im Modell', -1], ['talent', 'Talentwert', -1], ['wert', 'Marktwert, hoch zuerst', -1], ['alter', 'Alter, jung zuerst', 1], ['min', 'Minuten', -1]];
const WERTUNG_KLEIN = () => 'Die Zahl oben rechts ist die Saisonwertung: Platz 0 bis 100 unter allen auf seiner Position, aus allen Ligen, ab ' + REF_MINUTEN + ' Minuten.';
/* Saisonwertung gegen alle Ligen, auch als Spalte und Regel im Scout */
function saisonWert(i) { const P = App.paket, g = P.haupt[i]; if (g > 7 || P.S.min[i] < REF_MINUTEN) return NaN; const R = saisonPool(P, g, -1); if (R.n < 8 || R.alle.length < 8) return NaN; const r = R.roh(i); return r == null ? NaN : 100 * rangAnteil(R.alle, r); }
function spielerRadKarte(i, o) {
  o = o || {}; const P = App.paket, id = P.id(i), d = P.S.min[i] >= REF_MINUTEN ? radDaten(i, null, false) : null, auf = () => oeffneSpieler(spielerZu(id)), im = App.vergleich.includes(id), g = App.merk[id];
  const satz = d ? [d.da.filter(q => q.r >= 50).slice(0, 2), d.da.filter(q => q.r < 50).slice(-1)] : null, wie = (t, l) => l.length ? h('p', null, t + ' ', l.map((q, j) => [j ? ', ' : '', q.f.kurz + ' ', h('b', null, Math.round(q.r))])) : null;
  const w = P.wert(i), kl = (n, t) => h('div', null, h('span', null, n), h('b', null, t));
  return h('article', { class: 'rkarte' }, h('div', { class: 'rk-kopf' }, h('div', null, h('button', { type: 'button', class: 'rk-name', onclick: auf }, P.name[i]), h('p', null, [P.posText(i), P.verein(i) || 'vereinslos'].filter(Boolean).join(' · '))), d && d.wertung != null ? radMarke(d.wertung) : null),
    h('div', { class: 'rk-rad' }, d ? radMini(d, 168) : h('p', null, !P.S.min[i] ? 'Noch keine Minute gespielt.' : P.S.min[i] < REF_MINUTEN ? 'Erst ' + zahl(P.S.min[i]) + ' Minuten. Das reicht noch nicht für ein Rad.' : 'Das Spiel liefert für ihn zu wenige Statistiken.')),
    satz ? h('div', { class: 'rk-satz' }, wie('Am besten:', satz[0]), wie('Am schwächsten:', satz[1])) : null,
    h('div', { class: 'rk-werte' }, kl('Alter', P.alter(i) == null ? '–' : P.alter(i)), kl('Marktwert', w == null ? '–' : geld(w)), kl('Minuten', zahl(P.S.min[i]))), o.mehr || null,
    h('div', { class: 'rk-tun' }, h('button', { type: 'button', class: 'merkk', 'aria-pressed': String(im), onclick: e => { vergleiche(id); const an = App.vergleich.includes(id); e.currentTarget.setAttribute('aria-pressed', String(an)); e.currentTarget.textContent = an ? '✓ Im Vergleich' : 'Vergleichen'; } }, im ? '✓ Im Vergleich' : 'Vergleichen'), o.ohneMerken || !g && !merkbar(i) ? null : h('button', { type: 'button', class: 'merkk', 'aria-pressed': String(!!g), onclick: e => { const b = e.currentTarget; kartenMerken(i); const an = !!App.merk[id]; b.setAttribute('aria-pressed', String(an)); b.textContent = an ? '✓ Gemerkt' : 'Merken'; } }, g ? '✓ Gemerkt' : 'Merken')));
}
/* Merken geht nur bei bewerteten Spielern, denn zur Merkliste gehört der Preis von heute */
const merkbar = i => { const q = Scout.modellZu(i); return !!(q && q.$ && q.$.k && !q.eigen); };
function kartenMerken(i) { const id = App.paket.id(i); if (App.merk[id]) { delete App.merk[id]; sichereMerk(); } else merke(Scout.modellZu(i)); zeichneSeite(); }
/* Alle Treffer als Karten, mit Sortierung und Seiten */
function kartenAnsicht(liste) {
  const P = App.paket, w = h('div', { class: 'kartenfeld' }), da = KARTEN_SORT.filter(s => Scout.feld(s[0]) && zeigbar(s[0]) && (s[0] === 'swert' || Array.prototype.some.call(liste, i => !isNaN(Scout.werte(s[0])[i])))), S = da.find(s => s[0] === KT.sort) || da[0]; if (KT.von !== liste.length + '|' + P.datum + JSON.stringify(SU.F)) { KT.seite = 0; KT.von = liste.length + '|' + P.datum + JSON.stringify(SU.F); }
  if (!liste.length) return h('section', { class: 'blatt leer' }, h('p', null, 'Kein Spieler passt zu diesen Filtern. Nimm oben eine Marke weg.')); const l = Scout.sortiere(Uint32Array.from(liste), S[0], S[2]), n = Math.ceil(l.length / KARTEN_SEITE);
  const mal = hoch => { KT.seite = klemme(KT.seite, 0, n - 1); const a = KT.seite * KARTEN_SEITE, b = Math.min(l.length, a + KARTEN_SEITE), blaettern = () => n > 1 ? h('div', { class: 'reihe blaettern' }, h('button', { type: 'button', class: 'knopf klein', disabled: !KT.seite, onclick: () => { KT.seite--; mal(true); } }, 'Zurück'), h('span', { class: 'leise' }, zahl(a + 1) + ' bis ' + zahl(b) + ' von ' + zahl(l.length)), h('button', { type: 'button', class: 'knopf klein', disabled: KT.seite >= n - 1, onclick: () => { KT.seite++; mal(true); } }, 'Weiter')) : null;
    fuege(leere(w), [h('div', { class: 'kopfzeile kartenkopf' }, h('label', { class: 'sspalten' }, h('span', null, 'Sortiert nach'), auswahl('ksort', da.map(s => [s[0], s[1]]), S[0], v => { KT.sort = v; KT.seite = 0; w.replaceWith(kartenAnsicht(liste)); })), blaettern()), radLegende(), h('p', { class: 'klein leise' }, 'Je größer ein Stück, desto besser ist er in dieser Statistik als andere auf seiner Position. Tippe auf ein Stück, dann siehst du den Wert. ' + WERTUNG_KLEIN()), h('div', { class: 'rkarten' }, Array.from(l.subarray(a, b), i => spielerRadKarte(i))), blaettern()]); if (hoch) { const s = w.closest('.ssicht'); if (s) s.scrollTop = 0; w.scrollIntoView({ block: 'start' }); } };
  mal(); return w;
}
/* Gemerkte Spieler als Karten: dazu Urteil, Preis und die neueste Meldung */
function merkKarten(l) {
  const weg = l.filter(q => !(q.i >= 0)); return h('div', { class: 'kartenfeld' }, h('div', { class: 'rkarten' }, l.filter(q => q.i >= 0).map(q => spielerRadKarte(q.i, { ohneMerken: true, mehr: h('div', { class: 'rk-merk' }, q.s.urteil ? stempel(q.s.urteil) : null, q.s.preis != null ? h('span', null, q.s.preis ? 'Preis ' + geld(q.s.preis) : 'ablösefrei') : null, q.n.length ? h('p', null, zeichen(MELD_ART[q.n[0].art][0], MELD_ART[q.n[0].art][1], 15), h('span', null, q.n[0].text)) : null) }))), weg.length ? h('p', { class: 'klein leise' }, 'Nicht mehr im Spiel gefunden: ' + liste(weg.map(q => q.m.name)) + '.') : null);
}
