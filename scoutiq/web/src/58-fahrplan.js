/* ===================================================================
   58 · FAHRPLAN: was ist wann zu tun, zum Abhaken
   Die Aufgaben kommen aus den Daten: Verträge, Verkäufe, Leihen, Merkliste, Handelsbuch, Saisonabschluss. Eigene lassen sich dazuschreiben.
   Ein Datum steht nur da, wo es aus einem Vertrag folgt. Transferfenster kennt ScoutIQ nicht.
   =================================================================== */
const FP_WIEDER = 28, FP_BALD = 92, FAHRPLAN_LEER = () => ({ fertig: {}, nie: {}, eigen: [], nr: 1 });
const FP = App.fahrplansicht = { alle: new Set() }, fahrplan = () => App.fahrplan && App.fahrplan.fertig ? App.fahrplan : (App.fahrplan = FAHRPLAN_LEER()), sichereFahrplan = () => Speicher.schreib('fahrplan', App.fahrplan);
function fahrplanAufgaben() {
  const K = App.K, P = App.paket, l = [], heute = P.datum, halb = v => plusJahre(v, -.5), neu = (key, t, warum, o) => l.push(Object.assign({ key, t, warum, am: null, geld: null, reihe: 0 }, o)), auf = p => () => oeffneSpieler(p); if (!K || K.leer) return l;
  const verkauf = K.eigene.filter(p => p.$.verkauf.status === 'JETZT VERKAUFEN').sort((a, b) => b.$.verkauf.wartenKostet - a.$.verkauf.wartenKostet), weg = new Set(verkauf);
  for (const p of verkauf) neu('verkauf|' + p.id, p.name + ' verkaufen', 'Mindestens ' + geld(p.$.verkauf.mindest) + '. Ein Jahr warten kostet dich etwa ' + geld(p.$.verkauf.wartenKostet) + '.', { geld: p.$.verkauf.mindest, tun: auf(p), reihe: 3 });
  for (const p of K.eigene) {
    const x = p.$, s = x.verkauf.status; if (p.leihe || weg.has(p) || !p.vertrag || x.rest == null || x.rest > 1.5 || x.rest < 0) continue; const am = halb(p.vertrag), frei = am <= heute;
    neu('vertrag|' + p.id + '|' + p.vertrag, s === 'ERST VERLÄNGERN' ? 'Mit ' + p.name + ' verlängern' : 'Über den Vertrag von ' + p.name + ' entscheiden', 'Sein Vertrag endet am ' + datumText(p.vertrag) + '. ' + (frei ? 'Er darf in vielen Ligen schon jetzt woanders unterschreiben.' : 'Ab dem ' + datumText(am) + ' darf er in vielen Ligen woanders unterschreiben.') + (x.wert ? ' Marktwert: ' + geld(x.wert) + '.' : ''), { am, geld: x.wert, tun: auf(p), reihe: s === 'ERST VERLÄNGERN' ? 1 : 4 });
  }
  for (const q of leihCheck(K)) if (q.rat === 'VERLEIHEN' && !weg.has(q.p)) neu('leihe|' + q.p.id, q.p.name + ' verleihen', 'Bei dir kommt er auf etwa ' + Math.round(q.anteil * 100) + ' % der Minuten. Nach einer Leihe wäre er in einem Jahr etwa ' + geld(q.plus) + ' mehr wert.', { tun: () => { App.verkauf.sub = 'leihe'; gehe('verkaufen'); }, reihe: 5 });
  for (const p of [...K.elf.typen ? Object.values(K.elf.typen) : []].filter(t => t.stamm.length < t.n)) neu('platz|' + p.typ, 'Jemanden für die Position ' + platzName(p.typ) + ' holen', 'In deiner ersten Elf ist dieser Platz leer.', { tun: () => { App.kauf.sub = 'position'; gehe('kaufen'); }, reihe: 0 });
  const sk = saisonKarte(); if (sk) for (const x of sk.r.L.filter(x => saisonFest(x, sk.d) === 'NEU BESETZEN')) neu('neu|' + x.p.id + '|' + sk.d, 'Nachfolger für ' + x.p.name + ' finden', 'Vorschlag aus dem Saisonabschluss, ' + punkt(saisonKurz(x, 'NEU BESETZEN')), { tun: () => zeugnis(x.p.id, sk.d, sk.r.L.filter(y => saisonFest(y, sk.d) === 'NEU BESETZEN').map(y => y.p.id)), reihe: 2 });
  for (const m of Object.values(App.merk)) {
    const p = spielerZu(m.id), n = merkMeldungen(m), auf2 = () => { if (p) oeffneSpieler(p); else { App.kauf.sub = 'merk'; gehe('kaufen'); } }; if (n.length) neu('merk|' + m.id + '|' + (m.staende[m.staende.length - 1] || {}).d, m.name + ' ansehen', n[0].text, { tun: auf2, reihe: 6 });
    if (p && p.$ && !p.eigen && !p.$.vereinslos && p.vertrag && p.$.rest != null && p.$.rest >= 0 && p.$.rest <= 1) { const am = halb(p.vertrag); neu('frei|' + m.id + '|' + p.vertrag, m.name + ' ohne Ablöse holen', 'Er steht auf deiner Merkliste. Sein Vertrag endet am ' + datumText(p.vertrag) + '. Ab dem ' + datumText(am) + ' darfst du in vielen Ligen mit ihm verhandeln.', { am, ab: true, tun: auf2, reihe: 2 }); }
  }
  const wx = kaderWechsel(); if (wx.length) neu('buch|' + wx.map(q => q.art + q.u).sort().join(','), 'Handelsbuch ergänzen', 'Bei ' + (wx.length === 1 ? 'einem Wechsel fehlt' : wx.length + ' Wechseln fehlt') + ' noch der Betrag: ' + liste(wx.slice(0, 3).map(q => q.d.name)) + (wx.length > 3 ? ' und weitere' : '') + '.', { tun: () => { App.buchSub = 'buch'; gehe('buch'); }, reihe: 7 });
  return l;
}
/* Ordnet nach Zeit. Abgehakt und vier Wochen später immer noch nicht passiert: Dann kommt die Aufgabe wieder */
function fahrplanStand() {
  const stempel_ = () => JSON.stringify([fahrplan(), App.saison, App.buch.length, Object.keys(App.merk).length, App.wechselWeg, SA.pakete.size, App.kaderAlt.length]); if (fahrplanStand.K === App.K && fahrplanStand.n === stempel_()) return fahrplanStand.r;
  const F = fahrplan(), heute = App.paket.datum, offen = [], alle = fahrplanAufgaben(), r = { jetzt: [], bald: [], spaeter: [], fertig: [], nie: [] };
  for (const a of alle) { const f = F.fertig[a.key]; if (F.nie[a.key]) { r.nie.push(a); continue; } if (f && f.am <= heute) { if (tage(f.am, heute) < FP_WIEDER || a.key.startsWith('merk|')) continue; a.wieder = f.am; } offen.push(a); }
  for (const e of F.eigen) if (!e.fertig || e.fertig > heute) offen.push({ key: 'eigen|' + e.id, t: e.t, warum: null, am: e.am || null, eigen: e, reihe: 1 });
  for (const a of offen) { const t = a.am ? tage(heute, a.am) : 0; a.tage = t; (t <= 0 ? r.jetzt : t <= FP_BALD ? r.bald : r.spaeter).push(a); }
  r.jetzt.sort((a, b) => a.reihe - b.reihe || nz(b.geld) - nz(a.geld)); for (const k of ['bald', 'spaeter']) r[k].sort((a, b) => a.am < b.am ? -1 : a.am > b.am ? 1 : a.reihe - b.reihe || nz(b.geld) - nz(a.geld));
  r.fertig = Object.entries(F.fertig).filter(([k, f]) => f.am <= heute && !offen.some(a => a.key === k)).map(([key, f]) => ({ key, t: f.t, am: f.am })).concat(F.eigen.filter(e => e.fertig && e.fertig <= heute).map(e => ({ key: 'eigen|' + e.id, t: e.t, am: e.fertig, eigen: e }))).sort((a, b) => a.am < b.am ? 1 : -1);
  fahrplanStand.K = App.K; fahrplanStand.n = stempel_(); return fahrplanStand.r = r;
}
const fahrplanZahl = () => App.K && !App.K.leer && !App.laeuft && App.paket ? fahrplanStand().jetzt.length : 0;
function hakeAb(a, ja) {
  const F = fahrplan(), d = App.paket.datum; if (a.eigen) a.eigen.fertig = ja ? d : null; else if (ja) F.fertig[a.key] = { am: d, t: a.t }; else delete F.fertig[a.key];
  const alt = Object.entries(F.fertig).sort((x, y) => x[1].am < y[1].am ? 1 : -1).slice(300); for (const [k] of alt) delete F.fertig[k]; sichereFahrplan(); zeichne();
}
function fahrplanAnsicht() {
  const F = fahrplan(), r = fahrplanStand(), heute = App.paket.datum, offen = r.jetzt.length + r.bald.length + r.spaeter.length;
  const wann = a => a.eigen ? (a.am ? (a.tage < 0 ? 'seit dem ' : 'am ') + datumText(a.am) : null) : a.am && a.tage > 0 ? (a.ab ? 'ab ' : 'bis ') + datumText(a.am) : null;
  const zeile = a => h('li', { class: 'aufgabe' }, h('input', { type: 'checkbox', 'aria-label': a.t + ' erledigt', onchange: () => hakeAb(a, true) }), h('div', null, a.tun ? h('button', { type: 'button', class: 'textknopf', onclick: a.tun }, a.t) : h('strong', null, a.t), a.warum ? h('p', { class: 'klein leise' }, a.warum) : null, a.wieder ? h('p', { class: 'klein nochoffen' }, 'Am ' + datumText(a.wieder) + ' abgehakt, aber noch nicht passiert.') : null), wann(a) ? h('span', { class: 'wann' + (a.tage < 0 ? ' schlecht' : '') }, wann(a)) : h('span'),
    h('button', { type: 'button', class: 'weg', 'aria-label': a.t + (a.eigen ? ' löschen' : ' ausblenden'), title: a.eigen ? 'Löschen' : 'Ausblenden', onclick: () => { if (a.eigen) F.eigen = F.eigen.filter(e => e !== a.eigen); else F.nie[a.key] = 1; sichereFahrplan(); zeichne(); } }, zeichen('nein', null, 13)));
  const gruppe = (k, titel, leer) => { const l = r[k], auf = FP.alle.has(k) || l.length <= 14; if (!l.length && !leer) return null; return h('section', { class: 'blatt', id: 'fp_' + k }, h('div', { class: 'kopfzeile' }, h('h3', null, titel), l.length ? h('span', { class: 'leise klein' }, mehrzahl(l.length, 'Aufgabe', 'Aufgaben')) : null), l.length ? h('ul', { class: 'aufgaben' }, (auf ? l : l.slice(0, 12)).map(zeile)) : h('p', { class: 'leise' }, leer), auf ? null : knopf('Alle ' + l.length + ' zeigen', () => { FP.alle.add(k); zeichne(); }, 'klein')); };
  const text = h('input', { type: 'text', id: 'fp_text', maxlength: 120, placeholder: 'Zum Beispiel: Neuen Torwarttrainer suchen', autocomplete: 'off' }), am = h('input', { type: 'date', id: 'fp_am', min: heute });
  const dazu = e => { e.preventDefault(); const t = text.value.trim(); if (!t) { text.focus(); return; } F.eigen.push({ id: F.nr++, t, am: /^\d{4}-\d\d-\d\d$/.test(am.value) ? am.value : null, fertig: null }); sichereFahrplan(); zeichne(); const f = $id('fp_text'); if (f) f.focus(); };
  const alsText = () => ['Fahrplan ' + (App.E.verein || '') + ', ' + datumText(heute)].concat([['jetzt', 'Jetzt'], ['bald', 'In den nächsten drei Monaten'], ['spaeter', 'Später']].flatMap(([k, t]) => r[k].length ? ['', t].concat(r[k].map(a => '- ' + a.t + (wann(a) ? ' (' + wann(a) + ')' : ''))) : [])).join('\n');
  return [h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, r.jetzt.length ? mehrzahl(r.jetzt.length, 'Aufgabe steht', 'Aufgaben stehen') + ' jetzt an' : offen ? 'Jetzt ist nichts zu tun' : 'Alles erledigt'), offen ? h('button', { type: 'button', class: 'textknopf', onclick: async () => { try { await navigator.clipboard.writeText(alsText()); melde('Fahrplan kopiert.'); } catch (e) { melde('Kopieren hat nicht geklappt.'); } } }, 'Liste kopieren') : null),
      h('p', { class: 'leise' }, 'ScoutIQ füllt den Fahrplan aus deinen Daten. Ist eine Aufgabe im Spiel erledigt, verschwindet sie beim nächsten Laden von selbst.'),
      h('form', { class: 'neuaufgabe', onsubmit: dazu }, h('label', { class: 'feld' }, h('span', null, 'Eigene Aufgabe'), text), h('label', { class: 'feld' }, h('span', null, 'Datum im Spiel, wenn du magst'), am), h('button', { type: 'submit', class: 'knopf' }, 'Hinzufügen'))),
    gruppe('jetzt', 'Jetzt', offen ? 'Gerade ist nichts dringend.' : 'Nichts offen. Mit dem nächsten Laden kommt vielleicht Neues dazu.'), gruppe('bald', 'In den nächsten drei Monaten'), gruppe('spaeter', 'Später'),
    r.fertig.length ? klappe('Erledigt', mehrzahl(r.fertig.length, 'Aufgabe', 'Aufgaben'), () => h('ul', { class: 'aufgaben' }, r.fertig.slice(0, 40).map(a => h('li', { class: 'aufgabe fertig' }, h('input', { type: 'checkbox', checked: true, 'aria-label': a.t + ' wieder öffnen', onchange: () => hakeAb(a, false) }), h('div', null, a.t), h('span', { class: 'wann' }, datumText(a.am)), a.eigen ? h('button', { type: 'button', class: 'weg', 'aria-label': a.t + ' löschen', onclick: () => { F.eigen = F.eigen.filter(e => e !== a.eigen); sichereFahrplan(); zeichne(); } }, zeichen('nein', null, 13)) : h('span'))))) : null,
    r.nie.length ? klappe('Ausgeblendet', mehrzahl(r.nie.length, 'Aufgabe', 'Aufgaben'), () => h('ul', { class: 'aufgaben' }, r.nie.map(a => h('li', { class: 'aufgabe fertig' }, h('span'), h('div', null, a.t), h('button', { type: 'button', class: 'textknopf klein', onclick: () => { delete F.nie[a.key]; sichereFahrplan(); zeichne(); } }, 'Wieder zeigen'), h('span'))))) : null];
}
