/* ===================================================================
   16 · MERKLISTE und SCOUTING
   =================================================================== */
function merkNeu() { return Object.values(App.merk).filter(m => merkMeldungen(m).length).length; }
function merke(p, ziel) {
  const m = App.merk[p.id] || (App.merk[p.id] = { id: p.id, name: p.name, test: p.name.endsWith('(T)') || undefined, seit: App.K.stichtag, ziel: null, staende: [merkStand(App.K, p)] });
  if (ziel !== undefined) m.ziel = ziel; sichereMerk(); return m;
}
function merkKnopf(p) {
  const b = h('button', { type: 'button', class: 'merkk', id: 'merkknopf', onclick: () => { if (App.merk[p.id]) { delete App.merk[p.id]; sichereMerk(); } else merke(p); mal(); if (App.ansicht === 'kaufen') zeichne(); } });
  const mal = () => { const an = !!App.merk[p.id]; b.setAttribute('aria-pressed', String(an)); fuege(leere(b), [zeichen('stern', 'currentColor', 16, an), an ? 'Gemerkt' : 'Merken']); }; mal(); return b;
}
const MELD_ART = { gut: ['ja', 'var(--gut)'], schlecht: ['warn', 'var(--schlecht)'], info: ['info', 'var(--tinte2)'] };
function merkAnsicht() {
  const K = App.K, da = new Map(K.spieler.map(p => [p.id, p]));
  const l = Object.values(App.merk).map(m => ({ m, p: da.get(m.id), s: m.staende[m.staende.length - 1] || {}, n: merkMeldungen(m) })).sort((a, b) => (b.n.length > 0) - (a.n.length > 0) || b.n.filter(x => x.art === 'gut').length - a.n.filter(x => x.art === 'gut').length || a.m.name.localeCompare(b.m.name, 'de'));
  const neu = l.filter(q => q.n.length).length;
  if (!l.length) return h('section', { class: 'blatt leer' }, h('h2', null, 'Deine Merkliste ist leer'), h('p', null, 'Öffne einen Spieler und tippe auf „Merken“. Nach jedem neuen Import siehst du hier, was sich geändert hat: Preis, Vertrag, Leistung, Verein und Urteil.'), knopf('Zur Rangliste', () => { App.kauf.sub = 'liste'; zeichne(); }, 'stark'));
  const zweiter = l.some(q => q.m.staende.length > 1);
  return h('section', { class: 'blatt' }, h('h2', null, neu ? (neu === 1 ? 'Bei einem gemerkten Spieler hat sich etwas getan' : 'Bei ' + neu + ' gemerkten Spielern hat sich etwas getan') : 'Keine Änderungen auf deiner Merkliste'),
    h('p', { class: 'leise' }, zweiter ? 'Verglichen wird mit dem Stand davor. Mit einem Zielpreis bekommst du eine Meldung, sobald er so günstig ist.' : 'Meldungen gibt es ab dem nächsten Import. Mit einem Zielpreis bekommst du eine Meldung, sobald er so günstig ist.'),
    h('div', { class: 'merkl' }, l.map(q => h('article', { class: 'merk1' },
      h('div', { class: 'kopfzeile' }, h('div', null, q.p && q.p.$ ? h('button', { type: 'button', class: 'textknopf', style: 'font-weight:600;font-size:16px', onclick: () => oeffneSpieler(q.p) }, q.m.name) : h('strong', null, q.m.name), h('div', { class: 'klein leise' }, q.p && q.p.$ ? [q.p.$.gruppen.join('/'), q.p.$.alter == null ? null : Math.floor(q.p.$.alter) + ' J.', q.p.$.vereinslos ? 'vereinslos' : q.p.verein, 'gemerkt seit ' + datumText(q.m.seit)].filter(Boolean).join(' · ') : 'gemerkt seit ' + datumText(q.m.seit))), q.s.urteil ? stempel(q.s.urteil) : null),
      q.n.length ? h('ul', { class: 'gruende' }, q.n.map(n => h('li', null, zeichen(MELD_ART[n.art][0], MELD_ART[n.art][1], 17), h('span', null, n.text)))) : h('p', { class: 'leise klein' }, 'Nichts Neues.'),
      h('div', { class: 'merkw' }, q.s.preis != null ? h('div', null, h('span', null, 'Preis'), h('b', null, q.s.preis ? geld(q.s.preis) : 'frei')) : null, q.s.max && q.s.preis ? h('div', null, h('span', null, 'Maximalgebot'), h('b', null, geld(q.s.max))) : null, q.s.erw != null ? h('div', null, h('span', null, 'Erwarteter Gewinn'), h('b', null, farbig(q.s.erw))) : null,
        q.s.eigen ? null : h('label', null, h('span', null, 'Zielpreis'), geldEingabe('ziel_' + q.m.id, q.m.ziel, v => { q.m.ziel = v; sichereMerk(); nachEingabe(zeichne); }, { platz: 'keiner' })), h('button', { type: 'button', class: 'textknopf klein', onclick: () => { delete App.merk[q.m.id]; sichereMerk(); zeichne(); } }, 'Entfernen'))))));
}

/* ---------- Scouting ---------- */
function scoutAnsicht() {
  const K = App.K, { liste: l, ohne } = scoutListe(K), n = l.filter(q => q.nurDaten || q.kauf).length;
  const danach = q => q.kauf ? h('span', { class: 'gut' }, 'KAUFEN, vor dem Gebot absichern') : q.nurDaten ? h('span', { class: 'gut' }, 'KAUFEN möglich, nur Daten fehlen') : h('span', { class: 'leise' }, 'offen: ' + liste(q.aus.map(r => r.name)));
  return [h('section', { class: 'blatt' }, h('h2', null, l.length ? l.length === 1 ? 'Einen Spieler solltest du scouten' : l.length > 40 ? 'Die 40 lohnendsten Scouting-Aufträge' : l.length + ' Spieler solltest du scouten' : 'Zurzeit lohnt sich kein Scouting-Auftrag'),
    h('p', { class: 'leise' }, 'Bezahlbare Spieler mit positivem erwartetem Gewinn, bei denen noch wichtige Angaben fehlen oder nur als Spanne bekannt sind. Oben steht, wo ein Scout am meisten bringt. Danach exportierst du sie noch einmal.' + (n ? ' Bei ' + (n === 1 ? 'einem Spieler' : n + ' Spielern') + ' spricht sonst nichts gegen einen Kauf.' : '')), ohne ? h('p', { class: 'klein leise' }, (ohne === 1 ? 'Ein weiterer bezahlbarer Spieler hat' : zahl(ohne) + ' weitere bezahlbare Spieler haben') + ' gar keine Leistungsdaten und lassen sich nicht einschätzen.') : null),
  l.length ? h('section', { class: 'blatt' }, tabelle(['Spieler', 'Was fehlt', { t: 'Preis', z: 1 }, { t: 'Gewinn realistisch', z: 1 }, { t: 'Gewinn optimistisch', z: 1 }, 'Datensicherheit', 'Nach dem Scouting'], l.slice(0, 40).map(q => ({ klick: () => oeffneSpieler(q.p), z: [h('div', null, h('strong', null, q.p.name), h('div', { class: 'klein leise' }, q.p.$.gruppen.join('/') + ' · ' + Math.floor(q.p.$.alter) + ' J. · ' + (q.p.$.vereinslos ? 'vereinslos' : q.p.verein))), liste(q.luecke), q.p.$.k.preis ? geld(q.p.$.k.preis) : 'frei', farbig(q.r), farbig(q.o), h('span', null, sicher(q.p.$.ds.stufe), ' (' + q.p.$.ds.wert + ')'), danach(q)] })))) : null];
}
