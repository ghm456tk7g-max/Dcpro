/* ===================================================================
   14 · HANDELSBUCH
   =================================================================== */
function rechneBuch(b) {
  const ein = b.kauf.abloese == null ? null : b.kauf.abloese + (b.kauf.neben || 0), v = b.verkauf, st = App.db.stichtag, p = b.spielerId && App.db.spieler.find(q => q.id === b.spielerId);
  const wert = v ? v.abloese - (v.abzug || 0) : p && p.eigen && p.$ ? p.$.wert : null, bis = v ? v.datum : st;
  const j = b.kauf.datum && bis && bis > b.kauf.datum ? jahre(b.kauf.datum, bis) : 0;
  const ohne = wert == null || ein == null ? null : wert - ein, lohn = b.kauf.gehalt == null ? null : b.kauf.gehalt * j, mit = ohne == null || lohn == null ? null : ohne - lohn;
  let prog = null; if (b.prognose && b.kauf.datum) { const w = [{ h: 0, r: b.prognose.start }].concat(b.prognose.werte).filter(q => q.r != null), t = jahre(b.prognose.datum, bis || b.prognose.datum); for (let i = 0; i < w.length - 1; i++) if (t >= w[i].h && t <= w[i + 1].h) prog = w[i].r + (w[i + 1].r - w[i].r) * (t - w[i].h) / (w[i + 1].h - w[i].h); if (prog == null && w.length && t > w[w.length - 1].h) prog = w[w.length - 1].r; if (t < .2) prog = null; }
  return { ein, wert, j, ohne, lohn, mit, prog, ist: v ? v.abloese : wert, offen: !v, rend: ein > 5000 && wert != null && j > .2 ? Math.pow(Math.max(wert, 0) / ein, 1 / j) - 1 : null };
}
function buchSumme() {
  const zu = App.buch.filter(b => b.verkauf).map(rechneBuch).filter(r => r.ohne != null), auf = App.buch.filter(b => !b.verkauf).map(rechneBuch).filter(r => r.ohne != null);
  const s = (a, f) => a.reduce((q, r) => q + (r[f] || 0), 0); const ein = s(zu, 'ein');
  return { n: zu.length, ohne: s(zu, 'ohne'), mit: zu.some(r => r.mit == null) ? null : s(zu, 'mit'), ein, rend: ein > 0 ? s(zu, 'ohne') / ein : null, offen: s(auf, 'ohne'), nOffen: auf.length };
}
function ansichtBuch() {
  const l = App.buch.slice().sort((a, b) => ((b.verkauf && b.verkauf.datum) || b.kauf.datum || '') < ((a.verkauf && a.verkauf.datum) || a.kauf.datum || '') ? -1 : 1), s = buchSumme(), form = App.buchForm;
  const teile = [];
  if (form) teile.push(buchFormular(form));
  teile.push(h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, 'Handelsbuch'), form ? null : h('div', { class: 'reihe' }, knopf('Kauf eintragen', () => { App.buchForm = { art: 'neu', b: { spielerId: null, name: '', kauf: { datum: App.db.stichtag || '2026-07-01', abloese: null, neben: null, gehalt: null }, prognose: null, verkauf: null } }; zeichne(); }, 'stark'))),
    App.buch.length ? h('div', { class: 'gitter3' }, kachel('Gewinn ohne Gehalt', geldV(s.ohne), s.n + (s.n === 1 ? ' abgeschlossener Verkauf' : ' abgeschlossene Verkäufe')), kachel('Gewinn mit Gehalt', s.mit == null ? '–' : geldV(s.mit), s.mit == null ? 'Gehalt fehlt bei einem Spieler' : null), kachel('Rendite', prozentV(s.rend), 'Gewinn im Verhältnis zum Einsatz'), kachel('Noch nicht verkauft', geldV(s.offen), 'Buchgewinn bei ' + s.nOffen + ' Spielern laut Marktwert')) : h('p', { class: 'leise' }, 'Trage Käufe und Verkäufe ein. Dann siehst du deinen Gewinn und wie gut die Prognosen waren. Aus dem Kaufcheck heraus wird die Prognose automatisch mitgespeichert.')));
  if (!l.length) return teile;
  const R = l.map(b => ({ b, r: rechneBuch(b) })), fertig = R.filter(q => q.r.ohne != null);
  teile.push(h('section', { class: 'blatt' }, tabelle(['Spieler', 'Kauf', 'Verkauf', { t: 'Einsatz', z: 1 }, { t: 'Erlös oder Marktwert', z: 1 }, { t: 'Gewinn ohne Gehalt', z: 1 }, { t: 'mit Gehalt', z: 1 }, { t: 'Rendite pro Jahr', z: 1 }, ''], R.map(({ b, r }) => [h('strong', null, b.name), b.kauf.datum ? datumText(b.kauf.datum) : 'unbekannt', b.verkauf ? datumText(b.verkauf.datum) : h('span', { class: 'leise' }, 'im Kader'), geld(r.ein), r.wert == null ? h('span', { class: 'leise' }, 'unbekannt') : geld(r.wert) + (r.offen ? ' *' : ''), farbig(r.ohne), r.mit == null ? '–' : farbig(r.mit), prozentV(r.rend), h('div', { class: 'reihe', style: 'gap:4px 12px;justify-content:flex-end' }, b.verkauf ? null : h('button', { type: 'button', class: 'textknopf', onclick: () => { App.buchForm = { art: 'verkauf', b, preis: r.wert ? Math.round(r.wert) : null }; zeichne(); scrollTo(0, 0); } }, 'Verkaufen'), h('button', { type: 'button', class: 'textknopf', onclick: () => { App.buchForm = { art: 'neu', b, alt: true }; zeichne(); scrollTo(0, 0); } }, 'Ändern'), h('button', { type: 'button', class: 'textknopf', onclick: () => { if (confirm('Eintrag „' + b.name + '“ löschen?')) { App.buch = App.buch.filter(q => q !== b); sichereBuch(); zeichneKopf(); zeichne(); } } }, 'Löschen'))])), R.some(q => q.r.offen && q.r.wert != null) ? h('p', { class: 'klein leise' }, '* Marktwert aus dem letzten Kaderimport, noch kein echter Erlös.') : null));
  const zu = fertig.filter(q => !q.r.offen), g = [];
  if (zu.length) { const w = zu.slice().sort((a, b) => b.r.ohne - a.r.ohne), top = w[0], fl = w[w.length - 1]; g.push(h('section', { class: 'blatt' }, balken({ titel: 'Gewinn pro Verkauf', unter: 'ohne Gehalt', vorzeichen: 1, werte: w.map(q => ({ name: q.b.name, w: q.r.ohne, tip: [['Einsatz', geld(q.r.ein)], ['Erlös', geld(q.r.wert)], ['Gewinn ohne Gehalt', geldV(q.r.ohne)], ['mit Gehalt', geldV(q.r.mit)]] })), fmt: geldV, wertTitel: 'Gewinn', nameTitel: 'Spieler', fazit: punkt((top.r.ohne > 0 ? 'Dein bestes Geschäft war ' + top.b.name + ' mit ' + geldV(top.r.ohne) + '. ' : 'Bisher hat kein Verkauf Gewinn gebracht. ') + (fl.r.ohne < 0 ? 'Am meisten verloren hast du bei ' + fl.b.name + '.' : 'Kein Verkauf war ein Verlust.')) }))); }
  const pr = R.filter(q => q.r.prog && q.r.ist); if (pr.length) { const ab = pr.map(q => q.r.ist / q.r.prog - 1), m = median(ab.map(Math.abs)), t = median(ab); g.push(h('section', { class: 'blatt' }, hantel({ titel: 'Prognose gegen Wirklichkeit', unter: 'Realistische Prognose zum selben Zeitpunkt gegen Verkaufspreis oder heutigen Marktwert', werte: pr.map(q => ({ name: q.b.name, p: q.r.prog, i: q.r.ist })), fazit: 'Die Prognosen lagen im Mittel ' + prozent(m) + ' daneben. ' + (Math.abs(t) < .05 ? 'Sie waren weder zu hoch noch zu niedrig.' : t > 0 ? 'Meist war die Wirklichkeit besser als vorhergesagt.' : 'Meist war die Wirklichkeit schlechter als vorhergesagt, plane also vorsichtiger.') }))); }
  if (g.length) teile.push(h('div', { class: 'gitter2' }, g));
  return teile;
}
function buchFormular(f) {
  const b = f.b, neu = f.art === 'neu', w = { name: b.name, kd: b.kauf.datum, ka: b.kauf.abloese, kn: b.kauf.neben, kg: b.kauf.gehalt, vd: b.verkauf ? b.verkauf.datum : App.db.stichtag || heuteISO(), va: b.verkauf ? b.verkauf.abloese : f.preis, vz: b.verkauf ? b.verkauf.abzug : null }, f1 = PRO_JAHR[anzeigeEinheit];
  const dat = (id, k) => h('input', { type: 'date', id, value: w[k] || '', onchange: e => { w[k] = e.target.value || null; } });
  const kauf = [feldBox('Kaufdatum', dat('bkd', 'kd')), feldBox('Ablöse', geldEingabe('bka', w.ka, v => { w.ka = v; }, { platz: '0 bei ablösefrei' })), feldBox('Nebenkosten', geldEingabe('bkn', w.kn, v => { w.kn = v; }), 'Handgeld und Berater'), feldBox('Gehalt ' + EINHEIT_KURZ[anzeigeEinheit], geldEingabe('bkg', w.kg, v => { w.kg = v; }, { faktor: f1 }))];
  const verkauf = !neu || b.verkauf ? [feldBox('Verkaufsdatum', dat('bvd', 'vd')), feldBox('Verkaufspreis', geldEingabe('bva', w.va, v => { w.va = v; })), feldBox('Abzüge', geldEingabe('bvz', w.vz, v => { w.vz = v; }), 'z. B. Weiterverkaufsbeteiligung')] : [];
  return h('section', { class: 'blatt' }, h('h2', null, neu ? (f.alt ? 'Eintrag ändern' : 'Kauf eintragen') : 'Verkauf eintragen: ' + b.name),
    neu ? h('div', { class: 'filter' }, h('div', { class: 'breit' }, feldBox('Spieler', h('input', { type: 'text', id: 'bname', value: w.name, list: 'spielernamen', autocomplete: 'off', oninput: e => { w.name = e.target.value; } })))) : null,
    !neu && b.kauf.abloese == null ? h('p', { class: 'leise' }, 'Zu diesem Spieler gibt es noch keinen Kauf im Buch. Trage den Einkaufspreis ein, bei Eigengewächsen 0.') : null, h('div', { class: 'filter' }, kauf, verkauf),
    neu && b.prognose ? h('p', { class: 'klein leise' }, 'Gespeicherte Prognose vom ' + datumText(b.prognose.datum) + ': ' + b.prognose.werte.map(q => 'in ' + jahrText(q.h) + ' ' + geld(q.r)).join(', ') + '.') : null,
    h('div', { class: 'reihe' }, knopf('Speichern', () => {
      if (!w.name.trim()) { melde('Bitte einen Spielernamen eintragen.'); return; } if (w.ka == null) { melde('Bitte die Ablöse eintragen, bei ablösefrei 0.'); return; } if (!neu && (w.va == null || !w.vd)) { melde('Bitte Verkaufspreis und Datum eintragen.'); return; } if ((!neu || b.verkauf) && w.kd && w.vd < w.kd) { melde('Das Verkaufsdatum liegt vor dem Kaufdatum.'); return; }
      const p = b.spielerId ? null : App.db.spieler.find(q => q.name === w.name.trim());
      Object.assign(b, { name: w.name.trim(), kauf: { datum: w.kd, abloese: w.ka, neben: w.kn, gehalt: w.kg } }); if (p) { b.spielerId = p.id; if (!b.prognose && p.$ && p.$.proj && w.kd === App.db.stichtag) b.prognose = { datum: w.kd, start: p.$.wert, werte: p.$.proj.map(q => ({ h: q.h, v: q.v, r: q.r, o: q.o })) }; }
      if (!neu || b.verkauf) b.verkauf = { datum: w.vd, abloese: w.va, abzug: w.vz };
      if (!b.id) { b.id = Date.now().toString(36); App.buch.push(b); } App.buchForm = null; sichereBuch(); zeichneKopf(); zeichne(); melde(neu ? 'Gespeichert.' : 'Verkauf gespeichert.');
    }, 'stark'), knopf('Abbrechen', () => { App.buchForm = null; zeichne(); })), namensListe());
}
function namensListe() { const l = App.K && !App.K.leer ? App.K.eigene.concat(App.K.markt.filter(p => p.$.u && p.$.u.urteil !== 'FINGER WEG')).slice(0, 800) : []; return h('datalist', { id: 'spielernamen' }, l.map(p => h('option', { value: p.name }))); }
