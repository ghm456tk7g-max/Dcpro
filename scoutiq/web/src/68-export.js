/* ===================================================================
   68 · KADER-DATEN, CSV-EXPORT und SUCHHILFE für Fitness und Verletzung
   kaderDaten() ist die eine Quelle für alles, was den ganzen Kader braucht: heute die CSV, später der Rollen-Check für das 4-2-3-1.
   Sie liefert rohe Werte ohne Text und Rundung. Was das Spiel nicht nennt, ist null. Geschätzt wird nichts.
   =================================================================== */
/* Diese Technik-Werte zeigt das Spiel auch bei Torhütern, die übrigen nicht */
const TW_TECHNIK = new Set(['ballannahme', 'passen', 'technik', 'freistoesse', 'elfmeter']);
const attrSichtbar = (f, tw) => f.bereich === 'Attribute: Torwart' ? tw : f.bereich !== 'Attribute: Technik' || !tw || TW_TECHNIK.has(f.key);

function kaderSpieler(i) {
  const P = App.paket, S = P.S, da = P.statDa(i), z = k => da ? S[k][i] : null, tw = P.istTW(i), a = {};
  for (const f of FELDER) if (f.attr) a[f.key] = attrSichtbar(f, tw) ? P.attr(i, f.key) : null;
  return {
    i, uid: P.uid(i), id: P.id(i), name: P.name[i], alter: P.alter(i), torwart: tw, mannschaft: P.team(i) || null, verliehen: P.verliehen(i), geliehen: P.geliehen(i) && !P.verliehen(i),
    /* stufen: 0 bis 20 je Position in der Reihenfolge von POS_KURZ. Ab KANN gilt eine Position als beherrscht */
    positionen: { text: P.posText(i) || null, haupt: P.hauptPos[i] === 255 ? null : POS_KURZ[P.hauptPos[i]], stufen: Array.from(S.pos.subarray(15 * i, 15 * i + 15)) },
    fuss: P.fuss(i) || null,
    fitness: null, verletzung: null,   /* Wo FM27 sie ablegt, ist noch nicht bekannt. Hier kommen sie an, sobald die Suchhilfe unten die Stelle gezeigt hat */
    vertragsende: S.vertrag[i] ? datumAusZahl(S.vertrag[i]) : null,
    /* 0 heißt: Das Spiel zählt noch keinen Einsatz. null heißt: ScoutIQ findet keine Saisondaten */
    minuten: z('min'), startelf: z('starts'), einwechslungen: z('einw'), einsaetze: da ? S.starts[i] + S.einw[i] : null, tore: z('tore'), vorlagen: z('vorlagen'), note: da ? P.stat(i, 'note') : null,
    attribute: a
  };
}
const inZweiter = i => App.paket.team(i) === 'Zweite Mannschaft' && !App.paket.verliehen(i);
/* Torwart zuerst, dann nach vorne. In einer Position nach Namen. o.ohneZweite lässt die zweite Mannschaft weg */
function kaderDaten(o) {
  const P = App.paket; if (!P || !P.klub) return null;
  const l = meineZeilen().filter(i => !(o && o.ohneZweite && inZweiter(i))).map(kaderSpieler).sort((a, b) => P.hauptPos[a.i] - P.hauptPos[b.i] || a.name.localeCompare(b.name, 'de'));
  return { datum: P.datum, verein: P.klub.name, umfang: P.kopf.umfang, spieler: l };
}

/* ---------- CSV ---------- */
/* Excel hielte einen Text, der mit = oder + beginnt, für eine Formel */
const csvZelle = w => { if (typeof w === 'number') return isNaN(w) ? '' : String(w).replace('.', ','); let s = String(w == null ? '' : w); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csvText = zeilen => '\ufeff' + zeilen.map(z => z.map(csvZelle).join(';')).join('\r\n');
const csvDatum = d => d ? d.slice(8) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : null;
const KADER_SPALTEN = [
  ['Name', s => s.name], ['Alter', s => s.alter], ['Positionen', s => s.positionen.text], ['Starker Fuß', s => s.fuss], ['Fitness', s => s.fitness], ['Verletzung', s => s.verletzung], ['Vertragsende', s => csvDatum(s.vertragsende)],
  ['Einsätze', s => s.einsaetze], ['Tore', s => s.tore], ['Vorlagen', s => s.vorlagen], ['Durchschnittsnote', s => s.note == null ? null : s.note.toFixed(2).replace('.', ',')]
];
function kaderCsv(d) {
  const sp = KADER_SPALTEN.concat(experte() ? [] : ['Technik', 'Mental', 'Physis', 'Torwart'].flatMap(b => FELDER.filter(f => f.bereich === 'Attribute: ' + b).map(f => [f.name, s => s.attribute[f.key]])));
  return csvText([sp.map(s => s[0])].concat(d.spieler.map(s => sp.map(f => f[1](s)))));
}

const EX = App.export = { an: false, text: '', fehler: '', datei: false };
async function exportiereKader() {
  if (EX.an || S_laeuft()) return; const d = kaderDaten({ ohneZweite: App.P.csvOhneZweite }); if (!d || !d.spieler.length) { melde('In deinem Kader ist niemand.'); return; } EX.an = true; EX.fehler = EX.text = ''; exportNeu();
  try { const r = await (await dienst('POST', 'export/kader', kaderCsv(d))).json(); EX.text = 'Gespeichert: ' + r.name + ' mit ' + d.spieler.length + ' Spielern, Stand ' + datumText(d.datum) + '.'; EX.datei = true; if (r.ausZip) EX.fehler = AUS_ZIP; }
  catch (e) { EX.fehler = e.message + (e.hinweis ? ' ' + e.hinweis : ''); }
  EX.an = false; exportNeu();
}
const AUS_ZIP = 'ScoutIQ läuft gerade aus der ZIP-Datei heraus. Windows löscht diesen Ordner bald wieder. Entpacke die ZIP, starte ScoutIQ dort und speichere noch einmal.';
const oeffneExport = () => dienst('POST', 'export/ordner').catch(e => melde(e.message));
function exportBlatt() { const b = h('section', { class: 'blatt', id: 'exportblatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, 'Kader als Tabelle'), h('div', { class: 'reihe', id: 'exportknoepfe' })), h('div', { id: 'exportlage' })); exportNeu(b); return b; }
function exportNeu(b) {
  b = b || $id('exportblatt'); if (!b) return; const zweite = App.paket ? meineZeilen().filter(inZweiter).length : 0, k = knopf(EX.an ? 'Speichere …' : 'Kader als CSV', exportiereKader, 'stark'); k.id = 'kadercsv'; k.disabled = EX.an;
  fuege(leere(b.querySelector('#exportknoepfe')), [k, EX.datei ? knopf('Ordner öffnen', oeffneExport) : null]);
  fuege(leere(b.querySelector('#exportlage')), [EX.fehler ? h('p', { class: 'schlecht', role: 'alert' }, EX.fehler) : null, EX.text ? h('p', { role: 'status' }, EX.text) : h('p', { class: 'leise' }, 'Eine Zeile je Spieler' + (experte() ? '' : ' mit allen sichtbaren Attributen') + ', passend für Excel. Die Datei landet im Ordner „exports“ neben ScoutIQ.'),
    zweite ? h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'csvzweite', checked: !App.P.csvOhneZweite, onchange: x => { App.P.csvOhneZweite = !x.target.checked; sichereProgramm(); } }), h('span', null, 'Zweite Mannschaft mit in die Datei (' + (zweite === 1 ? 'ein' : zahl(zweite)) + ' Spieler)')) : null,
    h('p', { class: 'klein leise' }, 'Fitness und Verletzung bleiben noch leer. ScoutIQ weiß nicht, wo das Spiel sie ablegt. ', h('button', { type: 'button', class: 'textknopf', onclick: () => { MESS.offen = true; gehe('daten'); const e = $id('messblatt'); if (e) e.scrollIntoView({ block: 'start' }); } }, 'Beim Suchen helfen'))]);
}

/* ---------- Suchhilfe: Wo stehen Fitness und Verletzung? ---------- */
/* Die Eingaben liegen hier, damit sie ein Neuzeichnen der Seite überstehen. Der Dienst liest nur und übernimmt nichts */
const MESS = App.mess = { offen: false, art: 'stufe', rest: true, w: new Map(), an: false, text: '', fehler: '', datei: false };
const MESS_STUFEN = [['', '–'], [5, 'grün'], [4, 'gelbgrün'], [3, 'gelb'], [2, 'orange'], [1, 'rot']];
const messWert = uid => { let w = MESS.w.get(uid); if (!w) MESS.w.set(uid, w = { p: null, s: 0, v: '' }); return w; };
const messGefuellt = w => !!w && ((MESS.art === 'prozent' ? w.p != null : w.s > 0) || w.v !== '');
function messAngaben() { return kaderDaten().spieler.map(s => { const w = MESS.w.get(s.uid), g = messGefuellt(w); return { uid: s.uid, name: s.name, gefuellt: g || MESS.rest, fitness: g && MESS.art === 'prozent' ? w.p : null, stufe: g && MESS.art !== 'prozent' ? w.s : 0, verletzt: g ? w.v : '' }; }); }
function messBlatt() {
  const d = kaderDaten(); if (!d || !d.spieler.length) return null;
  const k = klappe('Fitness und Verletzung finden', 'hilft beim Kader-Export', () => h('div', { id: 'messinnen' }, messInnen(d)), MESS.offen); k.addEventListener('toggle', () => { MESS.offen = k.open; });
  return h('section', { class: 'blatt', id: 'messblatt' }, k);
}
function messInnen(d) {
  const prozent = MESS.art === 'prozent', neu = () => { const e = $id('messinnen'); if (e) fuege(leere(e), messInnen(kaderDaten())); };
  return [h('p', null, 'ScoutIQ weiß noch nicht, wo FM27 diese beiden Werte ablegt. Trag ein, wer verletzt ist. ScoutIQ liest dann den Speicher rund um deine Spieler und sucht Stellen, die dazu passen. Am Spiel ändert es nichts.'),
    h('ol', null, h('li', null, 'Öffne im Football Manager deinen Kader und spiel nicht weiter, bis du fertig bist.'), h('li', null, 'Trag bei jedem Verletzten ein, was im Spiel steht, zum Beispiel „Muskelfaserriss“. Wer frei bleibt, gilt als gesund.'), h('li', null, 'Haben deine Spieler verschiedenfarbige Herzen, trag auch die Farben ein. Sind alle grün, lass sie weg.'), h('li', null, 'Klick auf „Messen“ und schick die Datei in den Chat, in dem ScoutIQ entsteht. Sie enthält deine Angaben und einen Ausschnitt aus dem Speicher des Spiels.')),
    h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'mess_rest', checked: MESS.rest, onchange: e => { MESS.rest = e.target.checked; } }), h('span', null, 'Alle ohne Eintrag sind gesund')),
    feldBox('Wie zeigt FM27 die Fitness?', auswahl('mess_art', [['stufe', 'Als farbiges Herz'], ['prozent', 'Als Zahl in Prozent']], MESS.art, v => { MESS.art = v; neu(); })),
    tabelle(['Spieler', 'Position', 'Fitness', 'Verletzung (leer = nicht verletzt)'], d.spieler.map(s => { const w = MESS.w.get(s.uid) || { p: null, s: 0, v: '' }; return [h('strong', null, s.name), s.positionen.text || '–',
      prozent ? zahlEingabe('mess_f' + s.uid, w.p, v => { messWert(s.uid).p = v; }, { min: 0, max: 100, step: 'any', platz: '%' }) : auswahl('mess_f' + s.uid, MESS_STUFEN, w.s || '', v => { messWert(s.uid).s = +v; }),
      h('input', { type: 'text', id: 'mess_v' + s.uid, value: w.v, maxlength: 80, placeholder: 'so wie im Spiel', 'aria-label': 'Verletzung von ' + s.name, onchange: e => { messWert(s.uid).v = e.target.value.trim(); } })]; })),
    h('div', { class: 'reihe', id: 'messknoepfe' }), h('div', { id: 'messlage' })].map(e => { if (e.id === 'messknoepfe') messKnoepfe(e); if (e.id === 'messlage') messLage(e); return e; });
}
function messKnoepfe(e) { const k = knopf(MESS.an ? 'Messe …' : 'Messen', messe, 'stark'); k.id = 'messen'; k.disabled = MESS.an; fuege(leere(e), [k, MESS.datei ? knopf('Ordner öffnen', oeffneExport) : null]); }
function messLage(e) { fuege(leere(e), [MESS.fehler ? h('p', { class: 'schlecht', role: 'alert' }, MESS.fehler) : null, MESS.text ? h('p', { role: 'status' }, MESS.text) : null]); }
const messFund = (name, f) => name + ': ' + (!f.genug ? 'zu wenige Angaben.' : f.anzahl === 0 ? 'auf Anhieb passt keine Stelle zu allen Angaben. Schick die Datei trotzdem, wenn sie stimmen.' : f.anzahl === 1 ? 'eine Stelle passt.' : zahl(f.anzahl) + ' Stellen passen.');
async function messe() {
  if (MESS.an || S_laeuft()) return; const l = messAngaben(), n = l.filter(a => a.gefuellt).length, zeig = () => { const a = $id('messknoepfe'), b = $id('messlage'); if (a) messKnoepfe(a); if (b) messLage(b); };
  MESS.text = MESS.fehler = ''; if (!l.some(a => a.verletzt) && !l.some(a => a.fitness != null || a.stufe)) { MESS.fehler = 'Trag bitte zuerst mindestens einen Verletzten ein.'; zeig(); return; } if (n < 6) { MESS.fehler = 'Das sind zu wenige Spieler zum Vergleichen. Setz den Haken bei „Alle ohne Eintrag sind gesund“ oder trag mindestens sechs ein.'; zeig(); return; } MESS.an = true; zeig();
  try { const r = await dienstJson('POST', 'export/messung', l); MESS.datei = true; MESS.text = 'Gespeichert: ' + r.name + '. ' + (l.some(a => a.fitness != null || a.stufe) ? messFund('Fitness', r.fitness) + ' ' : '') + messFund('Verletzung', r.verletzung) + ' In den Export kommt erst etwas, wenn die Datei geprüft ist.'; if (r.ausZip) MESS.fehler = AUS_ZIP; }
  catch (e) { MESS.fehler = e.message + (e.hinweis ? ' ' + e.hinweis : ''); }
  MESS.an = false; zeig();
}
