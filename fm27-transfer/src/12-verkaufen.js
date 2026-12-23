/* ===================================================================
   12 · VERKAUFEN und KADER
   =================================================================== */
function warnChips(w) { return h('div', { class: 'wchips' }, w.map(q => h('span', { class: 'wchip s' + q.stufe, title: q.text }, q.titel))); }
function ansichtVerkaufen() {
  const K = App.K; if (!K || !K.eigene.length) return ohneDaten('Dein Kader fehlt noch');
  const V = App.verkauf, sub = segment([['status', 'Verkaufsstatus'], ['leihe', 'Leih-Check'], ['plan', 'Kaderplan']], V.sub, v => { V.sub = v; zeichne(); }, 'Verkaufsbereich');
  return [h('div', null, sub), { status: statusAnsicht, leihe: leihAnsicht, plan: kaderplanAnsicht }[V.sub]()];
}
function statusAnsicht() {
  const K = App.K;
  const U = App.verkauf, reih = { 'JETZT VERKAUFEN': 0, 'ERST VERLÄNGERN': 1, 'HALTEN': 2 };
  const l = K.eigene.slice().sort((a, b) => reih[a.$.verkauf.status] - reih[b.$.verkauf.status] || (a.$.verkauf.status === 'JETZT VERKAUFEN' ? b.$.verkauf.wartenKostet - a.$.verkauf.wartenKostet : 0) || nz(b.$.wert) - nz(a.$.wert)), n = s => l.filter(p => p.$.verkauf.status === s);
  const v = n('JETZT VERKAUFEN'), e = n('ERST VERLÄNGERN'), ha = n('HALTEN'), sum = a => a.reduce((q, p) => q + (p.$.wert || 0), 0), f = U.status ? n(U.status) : l;
  return [h('section', { class: 'blatt' }, h('h2', null, v.length === 1 ? 'Ein Verkaufskandidat: ' + v[0].name : v.length ? v.length + ' Verkaufskandidaten, zuerst ' + v[0].name : 'Kein dringender Verkauf'), h('p', { class: 'leise' }, (v.length ? 'Oben steht, bei wem Warten am meisten kostet. Verkaufe Stammspieler erst, wenn der Nachfolger feststeht. ' : '') + 'Verglichen wird, was ein Spieler heute bringt, was er später wert ist und was ein neuer Vertrag ändert.'),
    h('div', { class: 'gitter3' }, kachel('Jetzt verkaufen', v.length, 'Marktwert zusammen ' + geld(sum(v))), kachel('Erst verlängern', e.length, 'Marktwert zusammen ' + geld(sum(e))), kachel('Halten', ha.length, 'Marktwert zusammen ' + geld(sum(ha)))),
    segment([['', 'Alle ' + l.length], ['JETZT VERKAUFEN', 'Jetzt verkaufen'], ['ERST VERLÄNGERN', 'Erst verlängern'], ['HALTEN', 'Halten']], U.status, s => { U.status = s; zeichne(); }, 'Status')),
  h('section', { class: 'blatt' }, tabelle(['Spieler', 'Status', { t: 'Marktwert', z: 1 }, { t: 'Fairer Wert', z: 1 }, { t: 'Mindestpreis', z: 1 }, { t: 'Wunschpreis', z: 1 }, 'Vertrag bis', 'Warnungen'], f.map(p => { const s = p.$.verkauf; return { klick: () => oeffneSpieler(p), z: [h('div', null, h('strong', null, p.name), h('div', { class: 'klein leise' }, p.$.gruppen.join('/') + ' · ' + (p.$.alter == null ? '?' : Math.floor(p.$.alter)) + ' J. · Leistung ' + zahl(p.$.L))), h('div', null, stempel(s.status), s.status === 'JETZT VERKAUFEN' ? h('div', { class: 'klein leise' }, 'Warten kostet ' + geld(s.wartenKostet)) : null), geld(p.$.wert), geld(p.$.fair), geld(s.mindest), geld(s.wunsch), datumText(p.vertrag), s.warnungen.length ? warnChips(s.warnungen) : h('span', { class: 'leise' }, 'keine')] }; })))];
}

/* ---------- Kader-Graphen ---------- */
const kurzName = n => { const t = n.replace(/ \(T\)$/, '').split(' '); return t[t.length - 1]; };
function auffaellig(l, f, n) { return new Set(l.slice().sort((a, b) => f(b) - f(a)).slice(0, n)); }
function ansichtKader() {
  const K = App.K; if (!K || !K.eigene.length) return ohneDaten('Dein Kader fehlt noch');
  const l = K.eigene, mitW = l.filter(p => p.$.wert != null && p.$.alter != null), klick = q => oeffneSpieler(q.p);
  const pkt = (liste, x, y, stark, tip) => liste.map(p => ({ p, titel: p.name, kurz: kurzName(p.name), x: x(p), y: y(p), stark: stark.has(p), tip: tip(p) }));
  const jung = mitW.filter(p => p.$.alter < 24), wS = mitW.reduce((a, p) => a + p.$.wert, 0), wJ = jung.reduce((a, p) => a + p.$.wert, 0), alt = mitW.filter(p => p.$.alter >= 29), wA = alt.reduce((a, p) => a + p.$.wert, 0);
  const g1 = streudiagramm({ titel: 'Alter gegen Marktwert', punkte: pkt(mitW, p => p.$.alter, p => p.$.wert, auffaellig(mitW, p => p.$.wert, 5), p => [['Alter', Math.floor(p.$.alter)], ['Marktwert', geld(p.$.wert)], ['Status', p.$.verkauf.status]]), xName: 'Alter', yName: 'Marktwert', xf: v => zahl(v), yf: geld, yNull: 1, hatStark: 1, klick,
    fazit: mitW.length ? 'Spieler unter 24 machen ' + prozent(wJ / wS) + ' deines Kaderwerts aus. ' + (alt.length ? (alt.length === 1 ? 'In einem Spieler' : 'In ' + alt.length + ' Spielern') + ' ab 29 stecken noch ' + geld(wA) + ', die bald an Wert verlieren.' : 'Kein Spieler ist 29 oder älter, dein Wert ist gut geschützt.') : null });
  const mitG = l.filter(p => p.gehalt != null && p.$.L != null), gm = median(mitG.map(p => mitte(p.gehalt))), lm = median(mitG.map(p => p.$.L)), teuer = mitG.filter(p => mitte(p.gehalt) > gm && p.$.L < lm).sort((a, b) => mitte(b.gehalt) - mitte(a.gehalt)), guenstig = mitG.filter(p => mitte(p.gehalt) <= gm && p.$.L >= lm).sort((a, b) => b.$.L - a.$.L);
  const g2 = streudiagramm({ titel: 'Leistung gegen Gehalt', punkte: pkt(mitG, p => mitte(p.gehalt) / PRO_JAHR[anzeigeEinheit], p => p.$.L, new Set(teuer.slice(0, 2).concat(guenstig.slice(0, 3))), p => [['Leistung', zahl(p.$.L)], ['Gehalt', gehaltText(mitte(p.gehalt))]]), xName: 'Gehalt ' + EINHEIT_KURZ[anzeigeEinheit], yName: 'Leistung (Prozentrang)', xf: geld, yf: v => zahl(v), hatStark: 1, klick, leer: 'Für diese Grafik fehlt die Spalte „Gehalt“ in deinem Kaderimport.',
    fazit: mitG.length > 1 ? (guenstig.length ? 'Am meisten Leistung fürs Geld bringt ' + guenstig[0].name + '. ' : 'Kein Spieler bringt überdurchschnittliche Leistung für wenig Geld. ') + (teuer.length ? 'Zu teuer für seine Leistung ist vor allem ' + teuer[0].name + ' mit ' + gehaltText(mitte(teuer[0].gehalt)).replace(/\.$/, '') + '.' : 'Kein Gutverdiener fällt mit schwacher Leistung auf.') : null });
  const mitF = l.filter(p => p.$.wert > 0 && p.$.fair), abw = p => Math.abs(Math.log(p.$.wert / p.$.fair)), u = mitF.slice().sort((a, b) => a.$.wert / a.$.fair - b.$.wert / b.$.fair)[0], o = mitF.slice().sort((a, b) => b.$.wert / b.$.fair - a.$.wert / a.$.fair)[0];
  const g3 = streudiagramm({ titel: 'Marktwert gegen fairen Wert', unter: 'Über der Linie: Der Markt unterschätzt ihn. Darunter: Der Markt zahlt zu viel. Skala in Vielfachen.', punkte: pkt(mitF, p => p.$.wert, p => p.$.fair, auffaellig(mitF, abw, 5), p => [['Marktwert', geld(p.$.wert)], ['Fairer Wert', geld(p.$.fair)], ['Markt zahlt', prozentV(p.$.wert / p.$.fair - 1)]]), xName: 'Marktwert', yName: 'Fairer Wert', xf: geld, yf: geld, logX: 1, logY: 1, linie: { name: 'Marktwert = fairer Wert', f: x => x }, hatStark: 1, klick, leer: 'Für den fairen Wert fehlt der Markt. Importiere eine Spielersuche.',
    fazit: mitF.length > 1 ? (o.$.wert > o.$.fair ? 'Für ' + o.name + ' zahlt der Markt am ehesten zu viel, das ist ein Verkaufskandidat. ' : 'Der Markt zahlt für keinen deiner Spieler zu viel. ') + (u.$.wert < u.$.fair ? 'Am stärksten unterschätzt wird ' + u.name + ', ihn solltest du nicht unter Wert abgeben.' : 'Unterschätzt wird keiner.') : null });
  const dA = schnitt(mitW.map(p => p.$.alter));
  return [h('section', { class: 'blatt' }, h('h2', null, 'Dein Kader'), h('div', { class: 'gitter3' }, kachel('Kaderwert', geld(wS), mitW.length + ' Spieler mit Marktwert'), kachel('Fairer Wert', geld(mitF.reduce((a, p) => a + p.$.fair, 0)), 'laut Modell'), kachel('Durchschnittsalter', komma(dA, 1)), kachel('Gehälter', geld(K.gehaltSumme / PRO_JAHR[anzeigeEinheit]), 'pro ' + EINHEIT_WORT[anzeigeEinheit] + (K.gehaltFehlt ? ', ' + K.gehaltFehlt + ' Spieler ohne Angabe' : ' im ganzen Kader')))), h('div', { class: 'gitter2' }, h('section', { class: 'blatt' }, g1), h('section', { class: 'blatt' }, g2)), h('section', { class: 'blatt' }, g3)];
}
