/* ===================================================================
   31 · SCOUT: Filter, Tabelle, Grafik, Bestenlisten
   =================================================================== */
const SPALTEN = {
  ueberblick: ['Überblick', ['pos', 'alter', 'wert', 'gehalt', 'rest', 'min', 'note', 'beste', 'L', 'erw']],
  geld: ['Geld und Vertrag', ['pos', 'alter', 'wert', 'fair', 'unter', 'preis', 'erw', 'gehalt', 'rest']],
  sturm: ['Abschluss', ['pos', 'alter', 'wert', 'min', 'tore90', 'nptore90', 'npxg90', 'plus90', 'schuss90', 'storq', 'konv', 'xgschuss']],
  kreativ: ['Kreativität', ['pos', 'alter', 'wert', 'min', 'vorl90', 'xa90', 'kp90', 'chc90', 'fl90', 'flq', 'npxgxa90']],
  ball: ['Ball und Pässe', ['pos', 'alter', 'wert', 'min', 'pass90', 'passq', 'prog90', 'drb90', 'verl90', 'gefoult90']],
  abwehr: ['Defensive', ['pos', 'alter', 'wert', 'min', 'tck90', 'tckq', 'int90', 'klar90', 'blk90', 'kopf90', 'kopfq', 'gew90', 'press90']],
  tor: ['Torwart', ['alter', 'wert', 'min', 'xgp90', 'svq', 'xsvq', 'par90', 'gg90', 'zn90', 'elfq']],
  technik: ['Attribute: Technik', ['pos', 'alter', 'wert'].concat(FELDER.filter(f => f.bereich === 'Attribute: Technik').map(f => f.key))],
  mental: ['Attribute: Mental', ['pos', 'alter', 'wert'].concat(FELDER.filter(f => f.bereich === 'Attribute: Mental').map(f => f.key))],
  physis: ['Attribute: Physis', ['pos', 'alter', 'wert', 'groesse', 'fuss'].concat(FELDER.filter(f => f.bereich === 'Attribute: Physis').map(f => f.key))],
  torattr: ['Attribute: Torwart', ['alter', 'wert'].concat(FELDER.filter(f => f.bereich === 'Attribute: Torwart').map(f => f.key))],
  entwicklung: ['Entwicklung', ['pos', 'alter', 'wert', 'dWert', 'mittel', 'dAttr', 'min', 'note', 'L']],
  talente: ['Talente', ['pos', 'alter', 'talent', 'mit24', 'beste', 'wert', 'rest', 'min', 'dAttr']],
  person: ['Person', ['pos', 'alter', 'nation', 'verein', 'liga', 'groesse', 'fuss', 'starts', 'einw', 'tore', 'vorlagen']]
};
/* Views: dieselben Spalten wie im Spiel. Der Verein steht hier schon unter dem Namen, und wonach sortiert wird, rückt nach vorn */
for (const [k, v] of Object.entries(VIEWS)) if (!v.kader) SPALTEN[k] = [v.n, ['pos', v.sort[0]].concat(v.sp.filter(x => x !== 'pos' && x !== 'verein' && x !== v.sort[0]))];
const SU = App.scout = { F: kopie(Scout.LEER), satz: 'ueberblick', sort: { k: 'wert', r: -1 }, sicht: 'tabelle', x: 'npxg90', y: 'xa90', auf: false, name: '' };
const eigeneSpalten = () => App.P.spalten && App.P.spalten.length ? App.P.spalten : ['pos', 'alter', 'wert', 'gehalt', 'note', 'beste'];
const spaltenListe = () => { const l = (SU.satz === 'eigen' ? eigeneSpalten() : SPALTEN[SU.satz][1]).filter(k => Scout.feld(k)).slice(); if (SU.F.rolle && !l.includes(SU.F.rolle)) l.splice(1, 0, SU.F.rolle); for (const r of SU.F.regeln) if (r.k && !l.includes(r.k) && Scout.feld(r.k)) l.push(r.k); return ohneAttribute(l); };

function bereichScout() {
  const w = h('div', { id: 'scoutflaeche', class: 'scout' + (SU.auf ? ' auf' : '') }), filter = h('section', { class: 'sfilter', 'aria-label': 'Filter' }), feld = h('div', { class: 'sfeld' });
  Scout.alles = false; let liste = null; const zahlAn = h('b'), sicht = h('div', { class: 'ssicht' }), kopf = h('div', { class: 'skopf' }), marken = h('div', { class: 'marken' });
  /* such.neu merkt sich, dass die Filter selbst neu gezeichnet werden müssen. Sonst geht das verloren, wenn gleich danach etwas anderes geändert wird */
  const such = (ohneFilter, warte) => { clearTimeout(such.uhr); such.neu = such.neu || !ohneFilter; such.uhr = setTimeout(() => { liste = Scout.filtere(SU.F); zahlAn.textContent = zahl(liste.length) + ' Spieler'; if (such.neu) { such.neu = false; zeichneFilter(filter, such, w); } zeichneMarken(marken, such); zeichneSicht(); }, warte || 0); };
  const zeichneSicht = () => { leere(kopf); kopf.append(...sichtKopf(zahlAn, () => liste, zeichneSicht, w)); if (SU.sicht === 'tabelle') { if (!sicht.tab) { leere(sicht); sicht.tab = datenTabelle({ klick: i => oeffneSpieler(spielerZu(App.paket.id(i))), sort: k => { const s = SU.sort; if (s.k === k) s.r = -s.r; else { s.k = k; const f = Scout.feld(k); s.r = f.text || f.neg || f.jung || k === 'rest' ? 1 : -1; } zeichneSicht(); } }); sicht.append(sicht.tab.el); } sicht.tab.setze(Scout.sortiere(liste, SU.sort.k, SU.sort.r), spaltenListe(), SU.sort); } else { sicht.tab = null; leere(sicht); fuege(sicht, [SU.sicht === 'karten' ? kartenAnsicht(liste) : SU.sicht === 'grafik' ? scoutGrafik(liste) : bestenlisten(liste)]); } };
  Scout.zeig = () => { liste = Scout.filtere(SU.F); zahlAn.textContent = zahl(liste.length) + ' Spieler'; zeichneSicht(); };
  feld.append(kopf, marken, sicht); w.append(filter, feld); zeichneFilter(filter, such, w); liste = Scout.filtere(SU.F); zahlAn.textContent = zahl(liste.length) + ' Spieler'; zeichneMarken(marken, such); zeichneSicht(); return w;
}

function sichtKopf(zahlAn, liste, neu, w) {
  const l = [viewLeiste(), h('button', { type: 'button', class: 'knopf filterknopf', 'aria-expanded': String(SU.auf), onclick: () => { SU.auf = !SU.auf; w.classList.toggle('auf', SU.auf); neu(); } }, SU.auf ? 'Filter schließen' : 'Filter'), h('p', { class: 'sanzahl', role: 'status' }, zahlAn), segment([['tabelle', 'Tabelle'], ['karten', 'Karten'], ['grafik', 'Grafik'], ['besten', 'Bestenlisten']], SU.sicht, v => { SU.sicht = v; neu(); }, 'Ansicht')];
  if (SU.sicht === 'tabelle') l.push(h('label', { class: 'sspalten' }, h('span', null, 'Spalten'), satzWahl(v => { SU.satz = v; if (v === 'eigen' && !App.P.spalten) spaltenDialog(neu); neu(); })), SU.satz === 'eigen' ? h('button', { type: 'button', class: 'textknopf', onclick: () => spaltenDialog(neu) }, 'Spalten wählen') : null, h('button', { type: 'button', class: 'textknopf', onclick: () => alsCsv(liste(), spaltenListe(), SU.sort) }, 'Als Tabelle speichern'));
  return l.filter(Boolean);
}

/* ---------- Filter ---------- */
/* Kleines Spielfeld: jede Position ist ein Knopf */
const FELD_ORT = [[50, 91], [50, 80.5], [16, 70], [50, 70], [84, 70], [50, 51], [16, 41], [50, 38], [84, 41], [16, 20], [50, 25], [84, 20], [50, 9], [16, 55.5], [84, 55.5]];
function spielfeld(an, tun, klein) {
  const linie = sv('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ['M1 1h98v98H1z', 'M1 50h98', 'M28 1v13h44V1', 'M28 99V86h44v13'].map(d => sv('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' })), sv('ellipse', { cx: 50, cy: 50, rx: 13, ry: 9.500, fill: 'none', stroke: 'currentColor', 'vector-effect': 'non-scaling-stroke' }));
  return h('div', { class: 'platz' + (klein ? ' mini' : ''), role: klein ? 'img' : 'group', 'aria-label': klein ? 'Positionen: ' + FELD_ORT.map((_, j) => an(j) ? POS_LANG[j] : null).filter(Boolean).join(', ') : 'Positionen wählen' }, linie, FELD_ORT.map(([x, y], j) => { if (j === 1 && !klein) return null; const s = an(j); if (klein) return s ? h('i', { class: 's' + s, style: `left:${x}%;top:${y}%`, title: POS_LANG[j] }, POS_KURZ[j]) : null; return h('button', { type: 'button', style: `left:${x}%;top:${y}%`, 'aria-pressed': String(!!s), title: POS_LANG[j], onclick: () => tun(j) }, POS_KURZ[j]); }));
}
function zeichneFilter(el, such, w) {
  const F = SU.F, p = App.paket, offen = el.querySelector('.srollen'), oben = offen ? offen.scrollTop : 0, setze = (k, warte) => v => { F[k] = v; such(true, warte); }, zl = (k, o) => zahlEingabe('sf_' + k, F[k], setze(k), Object.assign({ min: 0 }, o)); leere(el);
  const gruppen = F.pos.length ? [...new Set(F.pos.map(j => POS_GRUPPE[j]))] : [...Array(8).keys()];
  const rollen = rollenWahl('sf_rolle', gruppen.map(g => GRUPPEN[g]), F.rolle, v => { F.rolle = v; if (F.rolle) SU.sort = { k: F.rolle, r: -1 }; else if (/^r_/.test(SU.sort.k)) SU.sort = { k: 'wert', r: -1 }; such(true); }, 'Alle Rollen');
  const innen = h('div', { class: 'srollen' });
  fuege(innen, [h('div', { class: 'feld' }, spielfeld(j => F.pos.includes(j), j => { F.pos = F.pos.includes(j) ? F.pos.filter(x => x !== j) : F.pos.concat(j); if (F.rolle && F.pos.length && !F.pos.some(x => F.rolle.startsWith('r_' + GRUPPEN[POS_GRUPPE[x]]))) { F.rolle = ''; if (/^r_/.test(SU.sort.k)) SU.sort = { k: 'wert', r: -1 }; } such(); }), F.pos.length ? h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'sf_haupt', checked: F.nurHaupt, onchange: e => { F.nurHaupt = e.target.checked; such(true); } }), h('span', null, 'Nur wenn es seine beste Position ist')) : null),
    experte() ? null : feldBox('Rolle', rollen, F.rolle ? 'Eignung: seine Attribute, gewichtet für diese Rolle' : null),
    h('div', { class: 'feld' }, h('span', null, 'Alter'), h('div', { class: 'mm' }, zl('aMin', { platz: 'von', max: 60 }), zl('aMax', { platz: 'bis', max: 60 }))),
    h('div', { class: 'feld' }, h('span', null, 'Marktwert'), h('div', { class: 'mm' }, geldEingabe('sf_wMin', F.wMin, setze('wMin'), { platz: 'von' }), geldEingabe('sf_wMax', F.wMax, setze('wMax'), { platz: 'bis' }))),
    feldBox('Gehalt höchstens ' + EINHEIT_KURZ[anzeigeEinheit], geldEingabe('sf_gMax', F.gMax, setze('gMax'), { faktor: PRO_JAHR[anzeigeEinheit], platz: 'egal' })),
    feldBox('Vertrag', auswahl('sf_vertrag', [['', 'egal'], ['6', 'läuft in 6 Monaten aus'], ['12', 'läuft in 12 Monaten aus'], ['18', 'läuft in 18 Monaten aus'], ['24', 'läuft in 2 Jahren aus']], F.vertrag, setze('vertrag'))),
    feldBox('Gespielte Minuten mindestens', zl('minMin', { platz: 'egal', step: 90 })),
    mehrfach('Liga', 'sf_liga', p.L.liga, F.ligen, such), mehrfach('Nation', 'sf_nation', p.L.nation, F.nationen, such),
    feldBox('Starker Fuß', auswahl('sf_fuss', [['', 'egal'], ['Links', 'Links'], ['Rechts', 'Rechts']], F.fuss, setze('fuss'))),
    h('div', { class: 'feld' }, h('span', null, 'Größe in cm'), h('div', { class: 'mm' }, zl('grMin', { platz: 'von', max: 230 }), zl('grMax', { platz: 'bis', max: 230 }))),
    Object.keys(App.merk).length || F.merk ? feldBox('Merkliste', auswahl('sf_merk', [['', 'egal'], ['*', 'nur gemerkte Spieler']].concat(merkOrdner().map(o => ['o:' + o, 'Ordner „' + o + '“'])), F.merk, setze('merk'))) : null,
    h('div', { class: 'schalterliste' }, [['vereinslos', 'Nur Vereinslose'], ['leihe', 'Ausgeliehene weglassen'], ['eigene', 'Meine Spieler auch zeigen']].map(([k, t]) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'sf_' + k, checked: F[k], onchange: e => { F[k] = e.target.checked; such(true); } }), h('span', null, t)))),
    regelTeil(F, such), suchenTeil(F, such)]);
  el.append(h('div', { class: 'sfk' }, h('h2', null, 'Filter'), h('button', { type: 'button', class: 'textknopf', onclick: () => { SU.F = kopie(Scout.LEER); SU.name = ''; if (/^r_/.test(SU.sort.k)) SU.sort = { k: 'wert', r: -1 }; such(); } }, 'Zurücksetzen')), h('input', { type: 'search', id: 'sf_text', placeholder: 'Name oder Verein', 'aria-label': 'Name oder Verein', value: F.text, oninput: e => { F.text = e.target.value; such(true, 180); } }), innen); innen.scrollTop = oben;
}
/* Mehrere Werte aus einer Liste wählen */
function mehrfach(name, id, werte, wahl, such) {
  const l = id + '_l', nimm = e => { const v = werte.find(x => x && normName(x) === normName(e.target.value)); if (v) { if (!wahl.includes(v)) wahl.push(v); such(); } else if (e.target.value) { melde('„' + e.target.value + '“ kenne ich nicht. Wähle einen Eintrag aus der Liste.'); e.target.value = ''; } };
  if (!mehrfach.da) mehrfach.da = {}; let dl = $id(l); if (dl && dl.quelle !== werte) { dl.remove(); dl = null; } if (!dl) { dl = h('datalist', { id: l }, werte.filter(Boolean).sort((a, b) => a.localeCompare(b, 'de')).map(x => h('option', { value: x }))); dl.quelle = werte; document.body.append(dl); }
  return h('div', { class: 'feld' }, h('label', { for: id }, name), h('input', { type: 'text', id, list: l, placeholder: wahl.length ? 'weitere' : 'alle', autocomplete: 'off', onchange: nimm }), wahl.length ? h('div', { class: 'marken' }, wahl.map(v => marke(v, () => { wahl.splice(wahl.indexOf(v), 1); such(); }))) : null);
}
const marke = (t, weg) => h('span', { class: 'marke1' }, t, h('button', { type: 'button', 'aria-label': t + ' entfernen', onclick: weg }, zeichen('nein', null, 12)));
/* Ein Auswahlfeld mit allen Zahlenfeldern, nach Gruppen */
function feldAuswahl(id, wert, tun, platz) {
  const g = new Map(); for (const f of Scout.felder) if (!f.text) { if (!g.has(f.gr)) g.set(f.gr, []); g.get(f.gr).push(f); }
  return h('select', { id, onchange: e => tun(e.target.value) }, platz ? h('option', { value: '' }, platz) : null, [...g].map(([n, l]) => h('optgroup', { label: n }, l.map(f => h('option', { value: f.k, selected: f.k === wert }, f.name)))));
}
function regelTeil(F, such) {
  return h('div', { class: 'feld' }, h('span', null, 'Eigene Regeln'), F.regeln.map((r, i) => { const f = Scout.feld(r.k), geldF = f && f.geld && r.art !== 'rang', setze = w => { r.w = w; such(true); };
    return h('div', { class: 'regel1' }, feldAuswahl('sr_k' + i, r.k, k => { r.k = k; r.w = null; if (!(Scout.feld(k).stat || Scout.feld(k).attr)) r.art = 'wert'; such(); }), h('button', { type: 'button', class: 'weg', 'aria-label': 'Regel entfernen', onclick: () => { F.regeln.splice(i, 1); such(); } }, zeichen('nein', null, 14)),
      auswahl('sr_o' + i, [['>|wert', 'mindestens'], ['<|wert', 'höchstens']].concat(f && (f.stat || f.attr) ? [['>|rang', 'besser als (% auf seiner Position)']] : []), r.op + '|' + r.art, v => { [r.op, r.art] = v.split('|'); r.w = null; such(); }),
      geldF ? geldEingabe('sr_w' + i, r.w, setze, { platz: 'Betrag', faktor: f.geld === 2 ? PRO_JAHR[anzeigeEinheit] : 1 }) : zahlEingabe('sr_w' + i, r.w, setze, { step: 'any', platz: r.art === 'rang' ? 'z. B. 80' : f && (f.k === 'unter' || PROZENTIG.has(f.k)) ? 'in %' : f && f.attr ? '1 bis 20' : f && f.einheit || 'Wert' })); }),
    h('button', { type: 'button', class: 'knopf klein', id: 'regelneu', onclick: () => { F.regeln.push({ k: F.pos.length === 1 && F.pos[0] === 0 ? 'svq' : 'note', op: '>', art: 'wert', w: null }); such(); } }, 'Regel hinzufügen'));
}
function suchenTeil(F, such) {
  const l = App.suchen, eing = h('input', { type: 'text', id: 'suchname', placeholder: 'Name der Suche', value: SU.name, maxlength: 60, oninput: e => { SU.name = e.target.value; } });
  const speichere = () => { const n = eing.value.trim(); if (!n) { eing.focus(); melde('Gib der Suche einen Namen.'); return; } const p = App.paket, t = Array.from(Scout.filtere(F), i => p.uid(i)), alt = l.find(s => s.name === n), s = { id: alt ? alt.id : 's' + Date.now(), name: n, F: kopie(F), satz: SU.satz, sort: kopie(SU.sort), stand: p.datum, bekannt: t.slice(0, 20000), treffer: t.length, neu: 0, neuListe: [] }; if (alt) l[l.indexOf(alt)] = s; else l.push(s); Speicher.schreib('suchen', l); melde('Suche „' + n + '“ gespeichert. Nach dem nächsten Laden zeige ich dir neue Treffer.'); such(); };
  return h('div', { class: 'feld suchen' }, h('span', null, 'Suche merken'), h('div', { class: 'suchneu' }, eing, knopf('Speichern', speichere, 'klein')), l.length ? h('ul', null, l.map(s => h('li', null, h('button', { type: 'button', class: 'textknopf', onclick: () => ladeSuche(s) }, s.name), h('small', null, zahl(s.treffer) + ' Treffer'), s.neu ? h('em', null, s.neu + ' neu') : null, h('button', { type: 'button', class: 'weg', 'aria-label': 'Suche ' + s.name + ' löschen', onclick: () => { App.suchen = l.filter(x => x !== s); Speicher.schreib('suchen', App.suchen); zeichneSeite(); such(); } }, zeichen('nein', null, 13))))) : null);
}
function ladeSuche(s) { SU.F = Object.assign(kopie(Scout.LEER), kopie(s.F)); SU.satz = SPALTEN[s.satz] || s.satz === 'eigen' ? s.satz : 'ueberblick'; if (SU.F.rolle && !Scout.feld(SU.F.rolle)) SU.F.rolle = ''; if (s.sort && Scout.feld(s.sort.k)) SU.sort = kopie(s.sort); SU.name = s.name; SU.sicht = 'tabelle'; if (expertenSuche()) melde('Diese Suche nutzt Attribute. Im Experten-Modus lasse ich sie weg.'); Scout.alles = true; if (App.ansicht === 'scout') zeichne(); else gehe('scout'); }
/* Was gerade filtert, als Marken über der Tabelle. Ein Klick nimmt den Filter weg */
function zeichneMarken(el, such) {
  const F = SU.F, l = [], weg = (t, o) => l.push(marke(t, () => { Object.assign(F, o); if (o.rolle === '' && /^r_/.test(SU.sort.k)) SU.sort = { k: 'wert', r: -1 }; such(); }));
  if (F.text) weg('„' + F.text + '“', { text: '' }); if (F.pos.length) weg(F.pos.map(j => POS_KURZ[j]).join(', '), { pos: [], nurHaupt: false }); if (F.rolle) weg('Rolle ' + Scout.feld(F.rolle).kurz, { rolle: '' });
  const sp = (a, b, f) => a != null && b != null ? f(a) + ' bis ' + f(b) : a != null ? 'ab ' + f(a) : 'bis ' + f(b);
  if (F.aMin != null || F.aMax != null) weg(sp(F.aMin, F.aMax, String) + ' Jahre', { aMin: null, aMax: null }); if (F.wMin != null || F.wMax != null) weg('Marktwert ' + sp(F.wMin, F.wMax, geld), { wMin: null, wMax: null }); if (F.gMax != null) weg('Gehalt bis ' + gehaltText(F.gMax), { gMax: null });
  if (F.vertrag) weg('Vertrag endet in ' + F.vertrag + ' Monaten', { vertrag: '' }); if (F.minMin) weg('ab ' + zahl(F.minMin) + ' Minuten', { minMin: null }); for (const v of F.ligen) l.push(marke(v, () => { F.ligen = F.ligen.filter(x => x !== v); such(); })); for (const v of F.nationen) l.push(marke(v, () => { F.nationen = F.nationen.filter(x => x !== v); such(); }));
  if (F.fuss) weg('Fuß ' + F.fuss, { fuss: '' }); if (F.grMin != null || F.grMax != null) weg(sp(F.grMin, F.grMax, String) + ' cm', { grMin: null, grMax: null }); if (F.vereinslos) weg('vereinslos', { vereinslos: false }); if (F.leihe) weg('ohne Ausgeliehene', { leihe: false }); if (F.eigene) weg('mit meinen Spielern', { eigene: false }); if (F.merk) weg(F.merk === '*' ? 'auf der Merkliste' : 'Ordner „' + F.merk.slice(2) + '“', { merk: '' });
  for (const r of F.regeln) if (r.w != null && Scout.feld(r.k)) { const f = Scout.feld(r.k); l.push(marke(f.name + (r.art === 'rang' ? ' besser als ' + komma(r.w) + ' %' : (r.op === '<' ? ' ≤ ' : ' ≥ ') + (f.geld ? f.fmt(r.w) : r.w.toLocaleString('de-DE') + (f.k === 'unter' || PROZENTIG.has(f.k) ? ' %' : ''))), () => { F.regeln.splice(F.regeln.indexOf(r), 1); such(); })); }
  leere(el); el.hidden = !l.length; el.append(...l);
}
/* Eigene Spalten auswählen */
function spaltenDialog(neu) {
  const wahl = new Set(eigeneSpalten()), d = h('dialog', { class: 'frage breitd', 'aria-label': 'Spalten wählen' }), zu = ok => { if (ok) { App.P.spalten = [...wahl]; sichereProgramm(); SU.satz = 'eigen'; } d.close(); d.remove(); neu(); }, g = new Map(); d.addEventListener('cancel', e => { e.preventDefault(); zu(false); });
  for (const f of Scout.felder) if (f.k !== 'name') { if (!g.has(f.gr)) g.set(f.gr, []); g.get(f.gr).push(f); }
  fuege(d, [h('h2', null, 'Welche Spalten?'), h('p', null, 'Die Reihenfolge entspricht der Reihenfolge deiner Auswahl.'), h('div', { class: 'spaltenwahl' }, [...g].map(([n, l], i) => { const e = h('details', { open: i < 4 }, h('summary', null, n), h('div', null, l.map(f => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', checked: wahl.has(f.k), onchange: e => { if (e.target.checked) wahl.add(f.k); else wahl.delete(f.k); } }), h('span', null, f.name))))); return e; })), h('div', { class: 'reihe' }, knopf('Übernehmen', () => zu(true), 'stark'), knopf('Abbrechen', () => zu(false)))]);
  document.body.append(d); d.showModal();
}

/* ---------- Tabelle: nur sichtbare Zeilen stehen im Dokument, erste Spalte bleibt stehen ---------- */
function rangBalken(r) { return h('i', { class: 'rb', style: 'width:' + Math.round(r) + '%' }); }
function zelle(f, i, ohneRang) {
  const p = App.paket;
  if (f.k === 'pos') return [h('b', null, p.posText(i) || '–')]; if (f.k === 'fuss') return p.fuss(i) || '–'; if (f.k === 'verein') return p.verein(i) || 'vereinslos'; if (f.text) return p.L[f.liste][p.S[f.liste][i]] || '–';
  if (f.zeig) return f.zeig(i); const v = Scout.werte(f.k)[i]; if (isNaN(v)) return h('span', { class: 'leise' }, '–'); const t = f.k === 'gehalt' ? geld(v / PRO_JAHR[anzeigeEinheit]) : f.fmt(v);
  if (f.k === 'erw' || f.k === 'dAttr' || f.k === 'dWert') return h('span', { class: v > 0 ? 'gut' : v < 0 ? 'schlecht' : '' }, t); if (f.k === 'unter') return h('span', { class: v < 0 ? 'gut' : '' }, t); if (f.k === 'L') return [t, rangBalken(v)];
  if (ohneRang || !(f.stat || f.attr || f.rolle)) return t; const r = f.stat && p.S.min[i] < 90 ? null : Scout.rang(f.k, i); return r == null ? t : [t, h('i', { class: 'rb' + (f.stat && p.S.min[i] < REF_MINUTEN ? ' wenig' : ''), style: 'width:' + Math.round(r) + '%' })];
}
function datenTabelle(o) {
  const H = 48, wurzel = h('div', { class: 'dt', role: 'grid', tabindex: -1 }), kopf = h('div', { class: 'dtk', role: 'row' }), koerper = h('div', { class: 'dtb', role: 'rowgroup' }), leer = h('p', { class: 'dtleer', hidden: true }, 'Kein Spieler passt zu diesen Filtern. Nimm oben eine Marke weg.');
  let zeilen = [], F = [], von = -1, bis = -1, sort; wurzel.append(kopf, leer, koerper);
  const nameZ = i => { const p = App.paket, id = p.id(i), v = App.vergleich.includes(id); return h('div', { class: 'dn', role: 'rowheader' }, h('button', { type: 'button', class: 'plus', tabindex: -1, 'aria-pressed': String(v), title: v ? 'Aus dem Vergleich nehmen' : 'Zum Vergleich', onclick: e => { e.stopPropagation(); vergleiche(id); male(true); } }, v ? '✓' : '+'), h('div', null, h('div', { class: 'n' }, App.merk[id] ? h('span', { class: 'gemerkt', title: 'Auf deiner Merkliste' }, zeichen('stern', 'var(--mittelF)', 13, true)) : null, p.name[i]), h('div', { class: 'u' }, (p.verein(i) || 'vereinslos') + (p.liga(i) ? ' · ' + p.liga(i) : '')))); };
  function male(zwang) {
    const a = Math.max(0, Math.floor(wurzel.scrollTop / H) - 5), b = Math.min(zeilen.length, Math.ceil((wurzel.scrollTop + (wurzel.clientHeight || 700)) / H) + 5); if (!zwang && a === von && b === bis) return; von = a; bis = b; const akt = koerper.contains(document.activeElement) ? document.activeElement.dataset.nr : null, l = [];
    for (let j = a; j < b; j++) { const i = zeilen[j]; l.push(h('div', { class: 'dtz', role: 'row', tabindex: 0, 'data-nr': j, 'aria-rowindex': j + 2, style: 'top:' + j * H + 'px', onclick: () => o.klick(i), onkeydown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) o.klick(i); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const z = klemme(j + (e.key === 'ArrowDown' ? 1 : -1), 0, zeilen.length - 1), t = z * H; if (t < wurzel.scrollTop) wurzel.scrollTop = t; else if (t + H > wurzel.scrollTop + wurzel.clientHeight - 46) wurzel.scrollTop = t + H - wurzel.clientHeight + 46; male(true); const q = koerper.querySelector('[data-nr="' + z + '"]'); if (q) q.focus({ preventScroll: true }); } } }, nameZ(i), F.map(f => h('div', { class: f.text || f.k === 'beste' ? 't' : 'z', role: 'gridcell', title: f.k === 'pos' ? App.paket.posText(i) : f.liste ? App.paket.L[f.liste][App.paket.S[f.liste][i]] : null }, zelle(f, i))))); }
    koerper.replaceChildren(...l); if (akt != null) { const q = koerper.querySelector('[data-nr="' + akt + '"]'); if (q) q.focus({ preventScroll: true }); }
  }
  wurzel.addEventListener('scroll', () => requestAnimationFrame(() => male()), { passive: true }); new ResizeObserver(() => male()).observe(wurzel);
  return { el: wurzel, setze(z, spalten, s) {
    const neueSort = !sort || sort.k !== s.k || sort.r !== s.r || z.length !== zeilen.length; zeilen = z; F = spalten.map(Scout.feld); sort = Object.assign({}, s); const N = Scout.feld('name');
    wurzel.style.setProperty('--sp', 'var(--dn) ' + F.map(f => 'minmax(' + Math.round(f.b) + 'px,' + (f.text ? 1.4 : 1) + 'fr)').join(' ')); wurzel.style.setProperty('--breit', F.reduce((a, f) => a + f.b + 12, 24) + 'px'); wurzel.setAttribute('aria-rowcount', z.length + 1);
    leere(kopf); for (const f of [N, ...F]) kopf.append(h('div', { class: f.text || f.k === 'beste' ? 't' : 'z', role: 'columnheader', 'aria-sort': s.k === f.k ? s.r > 0 ? 'ascending' : 'descending' : null }, h('button', { type: 'button', title: f.name, onclick: () => o.sort(f.k) }, f.k === 'gehalt' ? 'Gehalt ' + EINHEIT_KURZ[anzeigeEinheit] : f.kurz, s.k === f.k ? s.r > 0 ? ' ▲' : ' ▼' : '')));
    koerper.style.height = z.length * H + 'px'; leer.hidden = z.length > 0; if (neueSort) wurzel.scrollTop = 0; male(true);
  } };
}
function alsCsv(l, spalten, sort) {
  const p = App.paket, F = ['name', 'verein', 'liga'].concat(spalten.filter(k => k !== 'verein' && k !== 'liga')).map(Scout.feld), OHNE = new Set(['min', 'starts', 'einw']);
  const z = [['ID'].concat(F.map(f => f.name))]; for (const i of Scout.sortiere(l.slice(), sort.k, sort.r)) z.push([p.uid(i)].concat(F.map(f => { if (f.k === 'name') return p.name[i]; if (f.k === 'pos') return p.posText(i); if (f.k === 'fuss') return p.fuss(i); if (f.text) return p.L[f.liste][p.S[f.liste][i]]; const v = Scout.werte(f.k)[i]; return isNaN(v) || OHNE.has(f.k) && !p.statDa(i) ? null : +(Math.round(v * 1000) / 1000); })));
  speichereDatei('ScoutIQ-Spieler-' + p.datum + '.csv', csvText(z), 'text/csv'); melde(zahl(l.length) + ' Spieler gespeichert. Du findest die Datei bei deinen Downloads.');
}
function speichereDatei(name, inhalt, art) { const u = URL.createObjectURL(new Blob([inhalt], { type: art })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2e4); }

/* ---------- Vergleich vormerken ---------- */
function vergleiche(id) { const l = App.vergleich, i = l.indexOf(id); if (i >= 0) l.splice(i, 1); else if (l.length >= 4) { melde('Mehr als vier Spieler auf einmal gehen nicht. Nimm erst einen heraus.'); return; } else l.push(id); zeichneVergleichsleiste(); }
function zeichneVergleichsleiste() {
  let e = $id('vleiste'); if (e) e.remove(); if (!App.vergleich.length || App.ansicht === 'vergleich' || !App.paket) return; const p = App.paket;
  document.body.append(h('div', { id: 'vleiste', role: 'region', 'aria-label': 'Vergleich' }, App.vergleich.map(id => { const i = p.platz(id); return marke(i < 0 ? '?' : p.name[i], () => { vergleiche(id); Scout.auffrischen(); }); }), knopf(App.vergleich.length < 2 ? 'Noch einen wählen' : 'Vergleichen', () => { App.vergleichSub = 'direkt'; gehe('vergleich'); }, 'stark klein')));
}
