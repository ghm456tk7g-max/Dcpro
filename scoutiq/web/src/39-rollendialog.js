/* ===================================================================
   39 · ROLLEN ÄNDERN und eigene Rollen anlegen
   =================================================================== */
const ROLLEN_STATS = FELDER.filter(f => f.stat && f.key !== 'fehler90').map(f => f.key);
function gewichtZeile(name, wert, max, tun) {
  const b = Array.from({ length: max + 1 }, (_, v) => h('button', { type: 'button', 'aria-pressed': String(v === wert), 'aria-label': name + ': ' + (v || 'zählt nicht'), onclick: () => { b.forEach((e, j) => e.setAttribute('aria-pressed', String(j === v))); z.classList.toggle('an', v > 0); tun(v); } }, v || '–'));
  const z = h('div', { class: 'gew1' + (wert ? ' an' : '') }, h('span', null, name), h('div', { role: 'group', 'aria-label': name }, b)); return z;
}
/* k: Rolle zum Ändern. Ohne k entsteht eine eigene Rolle, „vorlage“ ist die Rolle, mit der sie beginnt */
function rollenDialog(k, vorlage) {
  const P = App.paket, alt = k && rolleZu(k), d = h('dialog', { class: 'frage breitd rollend', 'aria-label': alt ? alt.n : 'Eigene Rolle' }), zu = () => { d.close(); d.remove(); }, w = h('div', { class: 'teile' }), eigen = !alt || !!alt.eigen;
  let von = alt || rolleZu(vorlage) || HROLLEN.ST[0], n = alt ? alt.n : '', g = von.g, a = Object.assign({}, von.a), s = von.s ? Object.assign({}, von.s) : null, nr = 0; d.addEventListener('cancel', e => { e.preventDefault(); zu(); });
  const schau = h('p', { class: 'klein', role: 'status' }), zeig = () => { const r = { k: 'vorschau' + ++nr, a: mischGewichte(a) }; if (!P || !P.klub) return; const l = Object.keys(r.a).length ? meineZeilen().filter(i => P.gruppen[i] >> GRUPPEN.indexOf(g) & 1).map(i => [Scout.eignung(i, r), i]).filter(q => !isNaN(q[0])).sort((x, y) => y[0] - x[0]).slice(0, 4) : []; schau.textContent = l.length ? 'Am besten passen in deinem Kader: ' + liste(l.map(([e, i]) => P.name[i] + ' ' + komma(e, 1))) + '.' : Object.keys(r.a).length ? 'In deinem Kader spielt niemand auf dieser Position.' : 'Wähle mindestens ein Attribut.'; };
  const mal = () => {
    leere(w); const tw = g === 'TW', block = b => h('div', null, h('h4', null, b), FELDER.filter(f => f.bereich === 'Attribute: ' + b).map(f => gewichtZeile(f.name, a[f.key] || 0, 3, v => { a[f.key] = v; zeig(); })));
    fuege(w, [eigen ? h('div', { class: 'filter breiter' }, feldBox('Name', h('input', { type: 'text', id: 'r_name', value: n, maxlength: 40, placeholder: 'zum Beispiel Mein Knipser', oninput: e => { n = e.target.value; } })),
        alt ? null : feldBox('Beginnen mit', rollenWahl('r_von', GRUPPEN, von.k, v => { von = rolleZu(v); g = von.g; a = Object.assign({}, von.a); s = von.s ? Object.assign({}, von.s) : null; mal(); }), 'Übernimmt Position und Gewichte')) : null,
      h('p', { class: 'leise' }, 'Position: ' + GRUPPE_NAME[g] + '. Gewicht 3 zählt dreimal so viel wie 1, ein Strich zählt gar nicht.'), h('div', { class: 'gewichte' }, (tw ? ['Torwart', 'Mental', 'Physis'] : ['Technik', 'Mental', 'Physis']).map(block)), tw ? klappe('Technik', '', () => h('div', { class: 'gewichte' }, block('Technik'))) : null, schau,
      eigen ? h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'r_modell', checked: !!s, onchange: e => { s = e.target.checked ? Object.assign({}, von.s || HROLLEN[g].find(r => r.s).s) : null; mal(); } }), h('span', null, 'Auch beim Kaufcheck und Verkaufsstatus verwenden. Dafür braucht die Rolle auch Statistikwerte.')) : null,
      s ? klappe('Statistik für die Bewertung', Object.values(s).filter(Boolean).length + ' Werte', () => h('div', { class: 'gewichte' }, ROLLEN_STATS.filter(x => tw || !NUR_TW.has(x)).map(x => gewichtZeile(FELD[x].name, s[x] || 0, 4, v => { s[x] = v; })))) : null]); zeig();
  };
  const fertig = () => {
    const A = mischGewichte(a), S_ = s ? mischGewichte(s) : null; n = n.trim(); if (eigen && !n) { melde('Gib der Rolle einen Namen.'); $id('r_name').focus(); return; } if (eigen && SROLLEN[g].some(r => r !== alt && normName(r.n) === normName(n))) { melde('Auf dieser Position gibt es schon eine Rolle mit diesem Namen.'); $id('r_name').focus(); return; }
    if (!Object.keys(A).length) { melde('Wähle mindestens ein Attribut.'); return; } if (S_ && !Object.keys(S_).length) { melde('Wähle mindestens einen Statistikwert, oder nimm das Häkchen weg.'); return; }
    const R = rollenAblage(); if (!eigen) { const q = ROLLEN_START.get(k), gleich = (x, y) => JSON.stringify(Object.entries(mischGewichte(x)).sort()) === JSON.stringify(Object.entries(mischGewichte(y)).sort()); if (gleich(A, q.a) && (!S_ || gleich(S_, q.s))) delete R.anders[k]; else R.anders[k] = S_ ? { a: A, s: S_ } : { a: A }; } else if (alt) Object.assign(R.eigen.find(e => e.nr === alt.eigen), { n, a: A, s: S_ }); else R.eigen.push({ nr: R.nr++, g, n, a: A, s: S_ });
    zu(); rollenGeaendert(); melde('Rolle „' + (eigen ? n : alt.n) + '“ gespeichert.');
  };
  fuege(d, [h('h2', null, alt ? alt.n : 'Eigene Rolle anlegen'), h('div', { class: 'rollenrumpf' }, w), h('div', { class: 'reihe' }, knopf('Speichern', fertig, 'stark'), knopf('Abbrechen', zu), alt && alt.anders ? knopf('Auf Standard zurücksetzen', () => { delete rollenAblage().anders[k]; zu(); rollenGeaendert(); melde('„' + alt.n + '“ ist wieder wie am Anfang.'); }) : null, alt && alt.eigen ? knopf('Rolle löschen', async () => { if (!await frage('„' + alt.n + '“ löschen?', 'Gespeicherte Suchen mit dieser Rolle zeigen dann alle Rollen.', [['ja', 'Ja, löschen']])) return; const R = rollenAblage(); R.eigen = R.eigen.filter(e => e.nr !== alt.eigen); zu(); rollenGeaendert(); melde('Rolle gelöscht.'); }) : null)]);
  mal(); document.body.append(d); d.showModal(); const f = $id('r_name'); if (f && !alt) f.focus();
}
/* Nach jeder Änderung: einsetzen, speichern und neu bewerten, falls das Bewertungsmodell betroffen ist */
function rollenGeaendert() {
  const vor = rollenGeaendert.k; rollenAnwenden(); sichereProgramm(); positionsMass.p = null; const jetzt = rollenGeaendert.k = rollenKennung(); for (const F of [SU.F]) if (F.rolle && !Scout.feld(F.rolle)) F.rolle = ''; if (!Scout.feld(SU.sort.k)) SU.sort = { k: 'wert', r: -1 }; if (App.P.spalten) App.P.spalten = App.P.spalten.filter(k => Scout.feld(k)); for (const k of ['x', 'y']) if (!Scout.feld(SU[k])) SU[k] = k === 'x' ? 'npxg90' : 'xa90';
  if (App.paket && (vor === undefined || vor !== jetzt)) { rechne(false).then(() => { if (App.hinter) lerneNebenbei(App.hinter); }); if (App.ansicht === 'einst' || App.ansicht === 'scout') zeichne(); } else { zeichne(); if (App.blatt) oeffneSpieler(spielerZu(App.blatt), true, App.blattFrei); }
}
function rollenBlatt() {
  const l = GRUPPEN.flatMap(g => SROLLEN[g].filter(r => r.eigen || r.anders)), z = new Set(GRUPPEN.flatMap(g => SROLLEN[g].map(r => r.n))).size;
  return h('section', { class: 'blatt', id: 'rollenblatt' }, h('h2', null, 'Rollen'), h('p', null, 'ScoutIQ kennt ' + z + ' Rollen. Du kannst bei jeder bestimmen, welche Attribute wie viel zählen, oder eigene anlegen. Das gilt dann überall: im Scout, beim Training und in der Bewertung.'),
    h('div', { class: 'reihe' }, h('div', { class: 'rollenauswahl' }, rollenWahl('r_wahl', GRUPPEN, '', v => { if (v) rollenDialog(v); $id('r_wahl').value = ''; }, 'Rolle ansehen oder ändern')), knopf('Eigene Rolle anlegen', () => rollenDialog(null))),
    l.length ? h('div', null, l.map(r => h('button', { type: 'button', class: 'szeile', onclick: () => rollenDialog(r.k) }, h('span', { class: 'n' }, r.n, h('small', null, GRUPPE_NAME[r.g] + (r.eigen && !r.s ? ', nur Scout und Training' : ''))), h('b', null, r.eigen ? 'eigene' : 'geändert')))) : null);
}
/* Rollen aus einer Sicherung oder dem alten ScoutIQ dazunehmen. Ergebnis: alter Schlüssel → neuer Schlüssel */
function uebernimmRollen(R) {
  const um = {}, P = rollenAblage(), ok = o => o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([k, v]) => FELD[k] && v > 0 && v <= 4)) : null; let n = 0; if (!R || typeof R !== 'object') return { um, n };
  for (const [k, x] of Object.entries(R.anders || {})) { const q = ROLLEN_START.get(k), a = ok(x && x.a); if (!q || !a || !Object.keys(a).length || P.anders[k]) continue; P.anders[k] = { a }; const s = ok(x.s); if (q.s && s && Object.keys(s).length) P.anders[k].s = s; n++; }
  for (const e of Array.isArray(R.eigen) ? R.eigen : []) { const a = ok(e && e.a), s = ok(e && e.s); if (!e || !GRUPPEN.includes(e.g) || typeof e.n !== 'string' || !e.n.trim() || !a || !Object.keys(a).length) continue; const da = P.eigen.find(x => x.g === e.g && normName(x.n) === normName(e.n)); let nr = da && da.nr; if (!da) { nr = P.nr++; P.eigen.push({ nr, g: e.g, n: e.n.trim().slice(0, 40), a, s: s && Object.keys(s).length ? s : null }); n++; } um['r_' + e.g + '_e' + e.nr] = 'r_' + e.g + '_e' + nr; }
  if (n) { rollenAnwenden(); sichereProgramm(); positionsMass.p = null; } return { um, n };
}
