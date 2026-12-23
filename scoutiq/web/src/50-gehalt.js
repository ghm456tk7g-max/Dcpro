/* ===================================================================
   50 · GEHALTS-CHECK: Wer verdient zu viel, wer zu wenig, und was biete ich beim Verlängern?
   Maßstab sind die 15 ähnlichsten Spieler anderer Vereine: gleiche Position, ähnliche Leistung, Alter, Marktwert und Ligastärke.
   =================================================================== */
const LOHN_NAH = 15, LOHN_MIN = 6, LOHN_WEIT = 2.6, LOHN_TOLERANZ = .15;
Object.assign(URTEIL_ART, { 'ZU TEUER': ['r', 'nein'], 'ÜBLICH': ['g', 'ja'], 'GÜNSTIG': ['m', 'pfeil'] });
const lohnVon = p => p.gehalt == null ? null : Array.isArray(p.gehalt) ? mitte(p.gehalt) : p.gehalt, lohnRund = x => { const f = PRO_JAHR[anzeigeEinheit], w = x / f, s = Math.pow(10, Math.max(1, Math.floor(Math.log10(Math.max(w, 1))) - 1)); return Math.round(w / s) * s * f; };
/* Alle Spieler mit Gehalt und Leistung, nach Position */
function lohnPool() {
  const K = App.K; if (lohnPool.K === K) return lohnPool.M; const M = new Map(); for (const p of K.markt) { const x = p.$, w = lohnVon(p); if (p.pseudo || p.stand !== K.stichtag || !(w > 0) || x.L == null || x.alter == null || x.vereinslos || p.leihe) continue; if (!M.has(x.haupt)) M.set(x.haupt, []); M.get(x.haupt).push({ p, w }); }
  lohnPool.K = K; return lohnPool.M = M;
}
function lohnAbstand(a, b) { let d = ((a.L - b.L) / 8) ** 2 + ((a.alter - b.alter) / 3) ** 2 + (Math.log(a.liga.f / b.liga.f) / .12) ** 2; if (a.wert > 0 && b.wert > 0) d += (Math.log(a.wert / b.wert) / .5) ** 2; return Math.sqrt(d); }
function lohnVergleich(p) {
  const x = p.$; if (x.L == null || x.alter == null) return null; const l = (lohnPool().get(x.haupt) || []).filter(q => q.p !== p).map(q => ({ p: q.p, w: q.w, d: lohnAbstand(x, q.p.$) })).filter(q => q.d <= LOHN_WEIT).sort((a, b) => a.d - b.d).slice(0, LOHN_NAH); if (l.length < LOHN_MIN) return { zuWenig: l.length };
  const s = Float64Array.from(l, q => q.w).sort(); return { l, n: l.length, q25: quantil(s, .25), q50: quantil(s, .5), q75: quantil(s, .75), nah: schnitt(l.map(q => q.d)) };
}
function gehaltsCheck(p) {
  const K = App.K, E = App.E; if (gehaltsCheck.K !== K) { gehaltsCheck.K = K; gehaltsCheck.M = new Map(); } let r = gehaltsCheck.M.get(p.id); if (r) return r; const x = p.$, w = lohnVon(p), s = x.verkauf || {}, v = lohnVergleich(p); r = { p, w, v, urteil: null }; gehaltsCheck.M.set(p.id, r);
  if (p.leihe) { r.grund = 'Er ist ausgeliehen. Seinen Vertrag verhandelt sein Verein.'; return r; } if (w == null) { r.grund = 'Sein Gehalt fehlt.'; return r; } if (!v || v.zuWenig != null) { r.grund = v ? 'Es gibt nur ' + mehrzahl(v.zuWenig, 'ähnlichen Spieler', 'ähnliche Spieler') + ', nötig sind ' + LOHN_MIN + '.' : 'Leistung oder Alter fehlt.'; return r; }
  r.urteil = w > v.q75 * (1 + LOHN_TOLERANZ) ? 'ZU TEUER' : w < v.q25 * (1 - LOHN_TOLERANZ) ? 'GÜNSTIG' : 'ÜBLICH'; r.ueber = Math.max(0, w - v.q75); r.anteil = w / v.q50 - 1;
  /* Rechnet sich die Verlängerung beim Verkauf? Mehrwert des neuen Vertrags gegen höheres Gehalt und Handgeld */
  if (s.bestNeu && s.bestHalten) { const b = s.bestNeu, plus = b.heute - Math.max(s.bestHalten.heute, x.wert || 0); r.plus = plus; r.h = b.h; r.rechnet = Math.max(0, (plus + w * b.h) / (b.h + E.handgeld / 100)); }
  const budget = w + Math.max(0, K.gehaltFrei), grenzen = [['üblich', v.q75]]; if (r.rechnet != null) grenzen.push(r.rechnet >= v.q50 ? ['rechnet', r.rechnet] : ['mitte', v.q50]); grenzen.push(['budget', budget]); const g = grenzen.reduce((a, b) => b[1] < a[1] ? b : a); r.hoechst = lohnRund(g[1]); r.grenze = g[0]; r.start = lohnRund(Math.min(g[1], v.q50, Math.max(v.q25, w)));
  const nah = v.nah; r.sicher = x.ds && x.ds.stufe === 'niedrig' ? 'niedrig' : v.n >= 12 && nah <= 1.2 ? 'hoch' : 'mittel'; return r;
}
const GRENZE_TEXT = { 'üblich': 'drei Viertel der ähnlichen Spieler verdienen höchstens so viel', rechnet: 'mehr holt ein späterer Verkauf nicht wieder herein', mitte: 'die Mitte ähnlicher Spieler, mehr bringt dir beim Verkauf nichts', budget: 'mehr gibt dein Gehaltsbudget nicht her' };
function gehaltsRat(r) {
  const p = r.p, x = p.$, bald = x.rest != null && x.rest <= 1.5;
  if (r.urteil === 'ZU TEUER') return bald ? 'Verlängere nur, wenn er höchstens ' + gehaltText(r.hoechst) + ' nimmt. Sonst lass den Vertrag auslaufen oder verkaufe ihn vorher.' : 'Sein Vertrag läuft noch länger. Ein Verkauf spart dir ' + gehaltText(r.w) + ', ein Nachfolger mit üblichem Gehalt kostet etwa ' + gehaltText(lohnRund(r.v.q50)) + '.';
  if (r.urteil === 'GÜNSTIG') return x.verkauf.status === 'JETZT VERKAUFEN' ? 'Er ist günstig, das macht ihn für Käufer interessant.' : 'Er verdient weniger als üblich. Verlängere früh, bevor er mehr verlangt. Fang bei ' + gehaltText(r.start) + ' an und geh höchstens bis ' + gehaltText(r.hoechst) + '.';
  return bald ? 'Beim Verlängern bei ' + gehaltText(r.start) + ' anfangen und höchstens bis ' + gehaltText(r.hoechst) + ' gehen.' : 'Sein Gehalt passt. Zurzeit ist nichts zu tun.';
}
/* Waagrechte Spannen: was ähnliche Spieler verdienen, dazu der Punkt für mein Gehalt */
function gehaltsBild(l) {
  const f = PRO_JAHR[anzeigeEinheit], zh = 36; return grafik({
    titel: 'Dein Gehalt gegen das übliche', unter: l.length === 1 ? null : 'Die ' + l.length + ' Bestbezahlten, ' + EINHEIT_KURZ[anzeigeEinheit].replace('p. ', 'pro ').replace('W.', 'Woche').replace('M.', 'Monat').replace('J.', 'Jahr'), hoehe: () => l.length * zh + 30, legende: () => legende([['var(--s1)', 'zahlst du'], ['var(--linie2)', 'die mittlere Hälfte ähnlicher Spieler', 'q']]),
    tabelle: () => tabelle(['Spieler', { t: 'zahlst du', z: 1 }, { t: 'üblich von', z: 1 }, { t: 'bis', z: 1 }], l.map(r => [r.p.name, gehaltText(r.w), gehaltText(r.v.q25), gehaltText(r.v.q75)])), fazit: gehaltsFazit(l),
    male(svg, b, ho) {
      const li = b < 480 ? 116 : 190, r0 = 24, max = Math.max(...l.flatMap(r => [r.w, r.v.q75])) * 1.06, fx = v => li + v / max * (b - li - r0);
      for (const v of schoeneTeilung(0, max / f, b < 480 ? 2 : 5)) svg.append(sv('line', { x1: fx(v * f), x2: fx(v * f), y1: 0, y2: l.length * zh, stroke: v ? 'var(--gitter)' : 'var(--achse)' }), sv('text', { x: fx(v * f), y: ho - 8, 'text-anchor': 'middle' }, geld(v)));
      const pts = l.map((r, i) => { const y = i * zh + zh / 2, mz = Math.floor((li - 12) / 7), a = fx(r.v.q25), e = Math.max(a + 3, fx(r.v.q75)); svg.append(sv('text', { x: 0, y: y + 4, style: 'fill:var(--tinte);font-size:13px' }, r.p.name.length > mz ? r.p.name.slice(0, mz - 1) + '…' : r.p.name), sv('rect', { x: a, y: y - 7, width: e - a, height: 14, rx: 4, fill: 'var(--linie2)', 'fill-opacity': .75 }), sv('line', { x1: fx(r.v.q50), x2: fx(r.v.q50), y1: y - 7, y2: y + 7, stroke: 'var(--tinte2)', 'stroke-width': 2 }), sv('circle', { cx: fx(r.w), cy: y, r: 6, fill: 'var(--s1)', stroke: 'var(--chart)', 'stroke-width': 2 }));
        return { px: fx(r.w), py: y, titel: r.p.name, r, tip: [['zahlst du', gehaltText(r.w)], ['üblich', gehaltText(r.v.q25) + ' bis ' + gehaltText(r.v.q75)], ['Mitte', gehaltText(r.v.q50)]] }; });
      naheSchicht(svg, b, ho, pts, p => oeffneSpieler(p.r.p));
    } });
}
function gehaltsFazit(l) { const t = l.filter(r => r.urteil === 'ZU TEUER').sort((a, b) => b.ueber - a.ueber), g = l.filter(r => r.urteil === 'GÜNSTIG'); return (t.length ? 'Am weitesten über dem Üblichen liegt ' + t[0].p.name + '. ' : 'Niemand davon verdient auffällig viel. ') + (g.length ? (g.length === 1 ? g[0].p.name + ' verdient' : g.length + ' verdienen') + ' weniger als üblich, da lohnt sich frühes Verlängern.' : 'Auffällig günstig ist auch niemand.'); }
const GC = App.gehaelter = { filter: '' };
function gehaltsAnsicht() {
  const K = App.K, E = App.E, alle = K.eigene.filter(p => !p.pseudo).map(gehaltsCheck), da = alle.filter(r => r.urteil), ohne = alle.filter(r => !r.urteil), n = u => da.filter(r => r.urteil === u), zu = n('ZU TEUER'), gu = n('GÜNSTIG'), ueber = zu.reduce((a, r) => a + r.ueber, 0), jahr = r => r.p.$.rest;
  if (!da.length) return h('section', { class: 'blatt leer' }, h('h2', null, 'Für den Gehalts-Check fehlen Vergleichsspieler'), h('p', null, 'Er vergleicht deine Spieler mit ähnlichen Spielern anderer Vereine. Dafür müssen Gehälter und Leistungen bekannt sein.'));
  const reih = { 'ZU TEUER': 0, 'GÜNSTIG': 1, 'ÜBLICH': 2 }, l = da.filter(r => !GC.filter || (GC.filter === 'bald' ? jahr(r) != null && jahr(r) <= 1.5 : r.urteil === GC.filter)).sort((a, b) => reih[a.urteil] - reih[b.urteil] || (a.urteil === 'ZU TEUER' ? b.ueber - a.ueber : a.anteil - b.anteil));
  return [h('section', { class: 'blatt' }, h('h2', null, zu.length ? mehrzahl(zu.length, 'Spieler verdient', 'Spieler verdienen') + ' mehr als üblich, zusammen ' + gehaltText(lohnRund(ueber)) : 'Niemand in deinem Kader verdient auffällig viel'), h('p', { class: 'leise' }, 'Verglichen wird jeder mit den ' + LOHN_NAH + ' ähnlichsten Spielern anderer Vereine: gleiche Position, ähnliche Leistung, Alter, Marktwert und Ligastärke. Was ein Spieler wirklich verlangt, erfährst du erst in der Verhandlung.'),
    h('div', { class: 'gitter3' }, kachel('Gehälter zusammen', gehaltText(K.gehaltSumme), 'Budget ' + gehaltText(E.gehaltsbudget)), kachel('Davon über dem Üblichen', ueber ? gehaltText(lohnRund(ueber)) : 'nichts', ueber && K.gehaltSumme ? prozent(ueber / K.gehaltSumme) + ' deiner Gehälter' : null), kachel('Günstige Spieler', gu.length, gu.length ? 'früh verlängern, bevor es teurer wird' : 'niemand verdient auffällig wenig'), kachel('Verträge bis 18 Monate', da.filter(r => jahr(r) != null && jahr(r) <= 1.5).length, 'hier wird bald verhandelt'))),
  h('section', { class: 'blatt' }, gehaltsBild(da.slice().sort((a, b) => b.w - a.w).slice(0, 14))),
  h('section', { class: 'blatt' }, segment([['', 'Alle'], ['ZU TEUER', 'Zu teuer'], ['GÜNSTIG', 'Günstig'], ['bald', 'Vertrag endet bald']], GC.filter, v => { GC.filter = v; zeichne(); }, 'Auswahl'), l.length ? tabelle(['Spieler', 'Urteil', { t: 'Gehalt', z: 1 }, { t: 'Üblich', z: 1 }, { t: 'Vertrag bis', z: 1 }, { t: 'Einstieg', z: 1 }, { t: 'Höchstens anbieten', z: 1 }], l.map(r => ({ klick: () => oeffneSpieler(r.p), z: [h('div', null, h('strong', null, r.p.name), h('div', { class: 'klein leise' }, r.p.$.gruppen.join('/') + ' · Leistung ' + zahl(r.p.$.L))), stempel(r.urteil), h('strong', null, gehaltText(r.w)), geld(r.v.q25 / PRO_JAHR[anzeigeEinheit]) + ' bis ' + geld(r.v.q75 / PRO_JAHR[anzeigeEinheit]), r.p.vertrag ? datumText(r.p.vertrag) : '–', gehaltText(r.start), gehaltText(r.hoechst)] }))) : h('p', { class: 'leise' }, 'Hier ist niemand dabei.'),
    ohne.length ? h('p', { class: 'warn' }, zeichen('info', 'var(--tinte2)'), h('span', null, 'Ohne Urteil: ' + liste(ohne.slice(0, 6).map(r => r.p.name)) + (ohne.length > 6 ? ' und weitere' : '') + '. Hier fehlen Daten, oder es sind Leihspieler.')) : null,
    klappe('So rechnet ScoutIQ', null, () => h('ul', { class: 'faust' }, h('li', null, '„Üblich“ ist die mittlere Hälfte der ähnlichen Spieler. Zu teuer oder günstig heißt: mehr als ' + LOHN_TOLERANZ * 100 + ' % außerhalb davon.'), h('li', null, '„Höchstens anbieten“ ist das Kleinste aus drei Grenzen: was drei Viertel der ähnlichen Spieler verdienen, was dein Gehaltsbudget hergibt und was ein späterer Verkauf wieder hereinholt. Unter das mittlere Gehalt ähnlicher Spieler geht die letzte Grenze nicht, denn er soll ja auch spielen.'), h('li', null, 'Handgeld wird mit ' + E.handgeld + ' % eines Jahresgehalts eingerechnet.')))) ];
}
/* Auf der Seite des Spielers */
function gehaltsTeil(p) {
  const r = gehaltsCheck(p); if (p.leihe) return null; const kopf = h('h3', null, 'Gehalts-Check'); if (!r.urteil) return h('section', { class: 'blatt', id: 'gehaltsteil' }, kopf, h('p', { class: 'leise' }, 'Nicht möglich: ' + r.grund)); const v = r.v;
  return h('section', { class: 'blatt', id: 'gehaltsteil' }, h('div', { class: 'kopfzeile' }, kopf, stempel(r.urteil)), h('p', null, gehaltsRat(r)), h('div', { class: 'gitter3' }, kachel('Verdient heute', gehaltText(r.w), prozentV(r.anteil) + ' zur Mitte'), kachel('Üblich', gehaltText(v.q50), geld(v.q25 / PRO_JAHR[anzeigeEinheit]) + ' bis ' + geld(v.q75 / PRO_JAHR[anzeigeEinheit])), kachel('Höchstens anbieten', gehaltText(r.hoechst), GRENZE_TEXT[r.grenze]), kachel('Datensicherheit', sicher(r.sicher), v.n + ' ähnliche Spieler')),
    r.rechnet == null ? null : h('p', { class: 'klein leise' }, r.plus > 0 ? 'Ein neuer Vertrag macht ihn beim Verkauf in ' + jahrText(r.h) + ' um heute gerechnet ' + geld(r.plus) + ' wertvoller.' : 'Ein neuer Vertrag bringt beim Verkauf keinen Vorteil. Er lohnt sich nur, wenn du ihn auf dem Platz brauchst.'),
    klappe('Mit wem er verglichen wurde', mehrzahl(v.n, 'Spieler', 'Spieler'), () => tabelle(['Spieler', { t: 'Leistung', z: 1 }, { t: 'Alter', z: 1 }, { t: 'Marktwert', z: 1 }, { t: 'Gehalt', z: 1 }], v.l.map(q => ({ klick: () => oeffneSpieler(q.p), z: [h('div', null, h('strong', null, q.p.name), h('div', { class: 'klein leise' }, [q.p.verein, q.p.liga].filter(Boolean).join(' · '))), zahl(q.p.$.L), zahl(Math.floor(q.p.$.alter)), geld(q.p.$.wert), gehaltText(q.w)] })))));
}
