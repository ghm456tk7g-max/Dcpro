/* ===================================================================
   10 · APP: Zustand, Ablauf, Navigation
   =================================================================== */
const App = {
  E: null, importe: [], buch: [], deals: {}, db: { spieler: [], stichtag: null }, K: null,
  ansicht: 'daten', laeuft: false, offen: false, blatt: null,
  kauf: { sub: 'liste', suche: '', pos: '', liga: '', urteil: '', aMin: null, aMax: null, pMax: null, bezahlbar: true, sort: { k: 'erw', r: -1 }, platz: null, wahl: null, freiSort: 'erw', freiBezahlbar: true, ligaPos: '' },
  verkauf: { sub: 'status', status: '' }, hilfe: {}, merk: {}, lern: null, plan: { verkauf: [] }, verh: new Map()
};
const kopie = o => JSON.parse(JSON.stringify(o));
function mitStandard(e) { const s = kopie(STANDARD); if (!e) return s; for (const k in s) if (e[k] !== undefined) s[k] = (typeof s[k] === 'object' && !Array.isArray(s[k])) ? Object.assign({}, s[k], e[k]) : e[k]; for (const t in s.rollen) if (s.rollen[t] === 'Ballspielender Torhüter') s.rollen[t] = 'Ballspielender Torwart'; return s; }
const hatTest = () => App.importe.some(i => i.test);

async function start() {
  await Speicher.start();
  App.E = mitStandard(await Speicher.lies('einst')); anzeigeEinheit = App.E.gehaltEinheit;
  App.buch = await Speicher.lies('buch') || []; App.deals = await Speicher.lies('deals') || {}; App.merk = await Speicher.lies('merk') || {}; App.lern = await Speicher.lies('lern') || null;
  for (const k of await Speicher.schluessel()) if (String(k).startsWith('imp:')) { const i = await Speicher.lies(k); if (i) App.importe.push(i); }
  if (App.importe.length) App.ansicht = 'kaufen';
  zeichneKopf(); zeichne(); if (App.importe.length) await rechne(true); if (!BRUECKE) await ordnerStart();
}
const sichereEinst = () => Speicher.schreib('einst', App.E);
const sichereBuch = () => Speicher.schreib('buch', App.buch);
const sichereMerk = () => Speicher.schreib('merk', App.merk);

/* Rechnen läuft nie doppelt: kommt eine Änderung dazwischen, wird danach neu gerechnet */
async function rechne(zusammen) {
  App.zusammen = App.zusammen || zusammen; if (App.laeuft) { App.offen = true; return App.warten; }
  App.laeuft = true;
  App.warten = (async () => {
    const lade = h('div', { class: 'lade', role: 'progressbar', 'aria-label': 'Rechnet' }, h('i')); document.body.append(lade); $id('haupt').style.opacity = '.55';
    try {
      do {
        App.offen = false; await new Promise(r => setTimeout(r));
        if (App.zusammen) { App.db = fuehreZusammen(App.importe, App.E); App.zusammen = false; }
        for (const p of App.db.spieler) p.deal = App.deals[p.id] || null;
        /* Lernen nur, wenn sich Importe oder passende Einstellungen geändert haben */
        if (App.E.lernen && App.importe.length && (!App.lern || App.lern.schluessel !== lernSchluessel(App.importe, App.E))) { App.lern = await lerne(App.importe, App.E, () => new Promise(r => setTimeout(r))); Speicher.schreib('lern', App.lern); }
        App.K = await berechne(App.db, App.E, a => { lade.firstChild.style.width = Math.round(a * 100) + '%'; }, App.lern);
        App.planErg = null; if (!App.K.leer && Object.keys(App.merk).length) { merkPflege(App.merk, App.K); sichereMerk(); }
      } while (App.offen);
    } catch (e) { console.error(e); melde('Beim Rechnen ist ein Fehler aufgetreten: ' + e.message); }
    App.laeuft = false; lade.remove(); $id('haupt').style.opacity = '';
    zeichneKopf(); if (!(App.ansicht === 'einst' && $id('haupt').contains(document.activeElement) && /^(INPUT|SELECT)$/.test(document.activeElement.tagName))) zeichne(); if (App.blatt) { const p = App.db.spieler.find(q => q.id === App.blatt); if (p) oeffneSpieler(p, true); }
  })();
  return App.warten;
}
let einstUhr;
function aendere(k, w) { App.E[k] = w; sichereEinst(); clearTimeout(einstUhr); einstUhr = setTimeout(() => rechne(k === 'liga' || k === 'verein'), 350); zeichneKopf(); }

/* ---------- Kopf und Navigation ---------- */
const ANSICHTEN = [['daten', 'Daten'], ['kaufen', 'Kaufen'], ['verkaufen', 'Verkaufen'], ['kader', 'Kader'], ['buch', 'Handelsbuch'], ['modell', 'Modell'], ['einst', 'Einstellungen']];
function zeichneKopf() {
  const E = App.E, K = App.K, st = App.db.stichtag, k = $id('kopf'); leere(k);
  const kw = K && !K.leer ? K.eigene.reduce((a, p) => a + (p.$.wert || 0), 0) : null, b = buchSumme();
  k.append(h('div', { class: 'oben' },
    h('div', null, h('h1', null, E.verein + ' · Transferbüro'), h('p', { class: 'unter' }, st ? E.liga + ' · Datenstand ' + datumText(st) + ' · ' + zahl(App.db.spieler.length) + ' Spieler' : E.liga + ' · noch keine Daten')), importKnopf(),
    h('div', { class: 'kennz' }, [['Transferbudget', geld(E.transferbudget)], ['Gehalt frei', K && !K.leer ? gehaltText(K.gehaltFrei) : gehaltText(E.gehaltsbudget)], ['Kaderwert', kw ? geld(kw) : '–'], ['Gewinn im Handelsbuch', b.n ? geldV(b.ohne) : '–']].map(([n, w]) => h('div', null, h('span', null, n), h('b', null, w))))),
    h('nav', { class: 'haupt', 'aria-label': 'Bereiche' }, ANSICHTEN.map(([v, t]) => h('button', { type: 'button', 'aria-current': App.ansicht === v ? 'page' : null, onclick: () => gehe(v) }, t))));
  const l = $id('hinweise'); leere(l);
  if (hatTest()) l.append(h('div', { class: 'hinweis' }, h('strong', null, 'Testdaten: alle Spieler mit (T) sind frei erfunden.'), h('button', { type: 'button', class: 'textknopf', onclick: () => loescheTestdaten() }, 'Testdaten löschen')));
  if (K && !K.leer && K.eigene.length && K.gehaltFrei <= 0) l.append(h('div', { class: 'hinweis', id: 'gehaltvoll' }, h('span', null, h('strong', null, 'Dein Gehaltsbudget ist aufgebraucht, deshalb gibt es kein KAUFEN. '), 'Der Kader kostet ' + gehaltText(K.gehaltSumme) + ', eingestellt sind ' + gehaltText(E.gehaltsbudget) + '. '), h('button', { type: 'button', class: 'textknopf', onclick: () => { gehe('einst'); const f = $id('e_gehaltsbudget'); if (f) { f.focus(); f.select(); } } }, 'Budget anpassen')));
  if (Speicher.defekt) l.append(h('div', { class: 'hinweis' }, 'Dieser Browser speichert hier nichts dauerhaft. Sichere deine Daten unter „Daten“ als Datei.'));
}
function gehe(v) { App.ansicht = v; schliesse(); zeichneKopf(); zeichne(); scrollTo(0, 0); const a = document.querySelector('nav.haupt [aria-current]'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
function zeichne() {
  if (App.laeuft) return; const m = leere($id('haupt')); Tip.weg();
  const f = { daten: ansichtDaten, kaufen: ansichtKaufen, verkaufen: ansichtVerkaufen, kader: ansichtKader, buch: ansichtBuch, modell: ansichtModell, einst: ansichtEinst }[App.ansicht];
  fuege(m, [f()]);
}
function ohneDaten(was) { return h('section', { class: 'blatt leer' }, h('h2', null, was), h('p', null, 'Importiere zuerst deinen Kader und eine Spielersuche aus dem Football Manager. Zum Ausprobieren gibt es erfundene Testdaten.'), h('div', { class: 'reihe', style: 'justify-content:center' }, knopf('Zum Import', () => gehe('daten'), 'stark'), knopf('Testdaten laden', () => ladeTestdaten()))); }

/* ===================================================================
   DATEN: Import, Verlauf, Sicherung
   =================================================================== */
let imp = null;   /* laufender Import */
function ansichtDaten() {
  const teile = [];
  if (imp) teile.push(importDialog());
  else {
    if (BRUECKE) teile.push(spielBlatt());
    const datei = h('input', { type: 'file', id: 'dateien', multiple: true, accept: '.csv,.html,.htm,.txt', style: 'display:none', onchange: e => nimmDateien([...e.target.files]) });
    teile.push(h('section', { class: 'ablage', id: 'ablage' }, h('h2', null, 'FM-Tabellen hierher ziehen'), h('p', { class: 'leise' }, 'CSV- und HTML-Dateien, auch mehrere zusammen. Gleiche Spieler aus verschiedenen Dateien werden zusammengeführt.'), datei, h('div', { class: 'reihe', style: 'justify-content:center' }, knopf('Dateien auswählen', () => datei.click(), BRUECKE ? '' : 'stark'), knopf('Testdaten laden', () => ladeTestdaten())), h('p', { class: 'klein leise' }, 'Am wichtigsten ist eine große Spielersuche mit Spielern jeden Alters: Aus ihr lernt das Modell die Preise. Dazu kommt dein eigener Kader.')));
  }
  if (!imp && !BRUECKE) teile.push(ordnerBlatt(), spielBlatt());
  if (App.importe.length) {
    teile.push(h('section', { class: 'blatt' }, h('h3', null, 'Gespeicherte Importe'), tabelle(['Datum im Spiel', 'Art', 'Dateien', { t: 'Spieler', z: 1 }, { t: 'Doppelte vereint', z: 1 }, ''], sortiereImporte(App.importe).reverse().map(i => [datumText(i.datum), i.typ === 'verein' ? 'Mein Verein' : 'Markt', i.dateien.join(', '), zahl(i.spieler != null ? i.spieler : i.saetze.length), zahl(i.doppelt || 0), h('button', { type: 'button', class: 'textknopf', onclick: () => loescheImport(i) }, 'Löschen')]))));
    teile.push(spaltenCheck());
  }
  const lader = h('input', { type: 'file', id: 'sicherung', accept: '.json', style: 'display:none', onchange: e => e.target.files[0] && ladeSicherung(e.target.files[0]) });
  teile.push(h('section', { class: 'blatt' }, h('h3', null, 'Sicherung'), h('p', { class: 'leise' }, 'Alles liegt nur in diesem Browser. Eine Sicherungsdatei schützt dich, wenn du den Browser wechselst oder seine Daten löschst.'), h('div', { class: 'reihe' }, knopf('Sicherung speichern', speichereSicherung), knopf('Sicherung laden', () => lader.click()), lader, App.importe.length || App.buch.length ? knopf('Alles löschen', async () => { if (!confirm('Alle Importe, das Handelsbuch und die Einstellungen in diesem Browser löschen?')) return; await Speicher.leere(); App.ordner = null; App.ordnerListe = null; App.importe = []; App.buch = []; App.deals = {}; App.merk = {}; App.lern = null; App.plan.verkauf = []; App.verh.clear(); App.E = mitStandard(); App.K = null; App.db = { spieler: [], stichtag: null }; zeichneKopf(); zeichne(); }) : null)));
  return teile;
}
async function nimmDateien(dateien) {
  const gut = dateien.filter(d => /\.(csv|html?|txt|json)$/i.test(d.name)); if (!gut.length) { melde('Bitte CSV- oder HTML-Dateien verwenden.'); return; }
  const js = gut.find(d => /\.json$/i.test(d.name)); if (js) return ladeSicherung(js);
  melde('Lese ' + gut.length + (gut.length === 1 ? ' Datei …' : ' Dateien …')); await new Promise(r => setTimeout(r, 30));
  schliesse(); const tabs = imp ? imp.tabs : [], fehler = [];
  for (const d of gut) {
    try { const t = leseDatei(d.name, dekodiere(await d.arrayBuffer()), App.E.spalten); if (!t.length) fehler.push(d.name + ': keine Tabelle gefunden'); for (const q of t) q.quelle = { name: d.name, zeit: d.lastModified || 0 }; tabs.push(...t); }
    catch (e) { console.error(e); fehler.push(d.name + ': ' + e.message); }
  }
  if (!tabs.length) { melde('Nichts gelesen. ' + fehler.join('; ')); return; }
  if (!imp) tabs.splice(0, tabs.length, ...teileScoutIQ(tabs)); const datum = datumScoutIQ(tabs);
  const teile = imp ? null : teileNachArt(tabs); if (teile) { startImport(Object.assign(teile[0], { datum, fehler, rest: teile.slice(1), nr: 1, von: teile.length })); return; }
  const vereine = {}; for (const t of tabs) { const s = t.spalten.find(q => q.feld === 'verein'); if (s) for (const z of t.zeilen) { const v = normName(z[s.nr] || ''); vereine[v] = (vereine[v] || 0) + 1; } }
  const n = tabs.reduce((a, t) => a + t.zeilen.length, 0), mein = vereine[normName(App.E.verein)] || 0;
  startImport(Object.assign(imp || { datum }, { tabs, fehler, typ: imp && imp.typ || (mein > n * .6 || (n <= 60 && !Object.keys(vereine).length) ? 'verein' : 'markt') }));
}
function startImport(neu, leise) {
  const letzte = App.importe.filter(i => !i.test).map(i => i.datum).sort().pop();
  imp = Object.assign(neu, { datum: neu.datum || letzte || '2026-07-01', alle: false });
  schaetzeDatum(); App.ansicht = 'daten'; zeichneKopf(); zeichne(); scrollTo(0, 0); const m = $id('meldung'); if (m && !leise) m.remove();
}
function schaetzeDatum() {
  const s = []; for (const t of imp.tabs) { if (!t.spalten.some(q => q.feld === 'geb') || !t.spalten.some(q => q.feld === 'alter' || q.feld === 'geb')) continue; s.push(...zuDatensaetzen({ ...t, spalten: t.spalten.filter(q => ['name', 'geb', 'alter'].includes(q.feld)), zeilen: t.zeilen.slice(0, 3000) }, App.E).saetze); }
  imp.schaetzung = schaetzeSpieldatum(s); const q = imp.schaetzung;
  if (q && !imp.datumFest && (imp.datum < q.von || imp.datum >= q.bis)) imp.datum = q.von;
}
function feldAuswahl(tab, s, i) {
  const gruppen = {}; for (const f of FELDER) (gruppen[f.bereich] = gruppen[f.bereich] || []).push(f);
  return h('select', { id: 'sp' + i, 'aria-label': 'Bedeutung der Spalte ' + s.kopf, onchange: e => { const k = e.target.value; if (k) for (const q of tab.spalten) if (q !== s && q.feld === k) { q.feld = ''; q.status = 'unbekannt'; } s.feld = k; s.status = 'gelernt'; s.hinweis = ''; App.E.spalten[s.norm] = k; sichereEinst(); if (k === 'geb' || k === 'alter') schaetzeDatum(); zeichne(); } },
    h('option', { value: '', selected: !s.feld }, 'Nicht verwenden'), Object.entries(gruppen).map(([g, l]) => h('optgroup', { label: g }, l.map(f => h('option', { value: f.key, selected: s.feld === f.key }, f.name)))));
}
function importDialog() {
  const E = App.E, n = imp.tabs.reduce((a, t) => a + t.zeilen.length, 0);
  const felder = new Set(imp.tabs.flatMap(t => t.spalten.map(s => s.feld).filter(Boolean)));
  const ohneName = imp.tabs.filter(t => !t.spalten.some(s => s.feld === 'name')), q = imp.schaetzung;
  const liga = imp.typ === 'markt' && imp.tabs.some(t => !t.spalten.some(s => s.feld === 'liga'));
  const wichtig = [['wert', 'Marktwert'], ['alter', 'Alter'], ['pos', 'Position'], ['min', 'Minuten'], ['gehalt', 'Gehalt'], ['vertrag', 'Vertragsende'], ['liga', 'Liga']].filter(([k]) => !felder.has(k) && !(k === 'alter' && felder.has('geb')) && !(k === 'min' && felder.has('einsaetze')) && !(k === 'liga' && imp.typ === 'verein'));
  return h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, imp.von > 1 ? 'Import prüfen, ' + imp.nr + ' von ' + imp.von + ': ' + (imp.typ === 'verein' ? 'dein Kader' : 'der Markt') : 'Import prüfen'), h('span', { class: 'leise' }, zahl(n) + ' Zeilen aus ' + imp.tabs.length + (imp.tabs.length === 1 ? ' Tabelle' : ' Tabellen'))),
    imp.fehler.length ? h('p', { class: 'schlecht' }, 'Nicht gelesen: ' + imp.fehler.join('; ')) : null,
    h('div', { class: 'gitter2' }, h('div', { class: 'feld' }, h('span', null, 'Was importierst du?'), segment([['markt', 'Markt'], ['verein', 'Mein Verein']], imp.typ, v => { imp.typ = v; zeichne(); }, 'Art des Imports'), h('small', null, imp.typ === 'verein' ? 'Diese Spieler bilden ab jetzt deinen Kader bei ' + E.verein + '.' : 'Spieler anderer Vereine: Kaufkandidaten und Vergleichsgruppe.')),
      feldBox('Datum im Spiel', h('input', { type: 'date', id: 'impdatum', value: imp.datum, onchange: e => { if (e.target.value) { imp.datum = e.target.value; imp.datumFest = true; zeichne(); } } }), q ? (imp.datum >= q.von && imp.datum <= q.bis ? 'Passt zu Alter und Geburtsdaten im Import.' : 'Achtung: Alter und Geburtsdaten passen zu ' + datumText(q.von) + ' bis ' + datumText(q.bis) + '.') : 'Bitte prüfen: Davon hängen Alter und Restlaufzeit der Verträge ab.')),
    liga ? feldBox('Liga für Dateien ohne Ligaspalte', h('input', { type: 'text', id: 'impliga', list: 'ligen', value: imp.liga || '', placeholder: 'zum Beispiel Eredivisie', onchange: e => { imp.liga = e.target.value.trim(); } }), 'Leer lassen, wenn die Spieler aus verschiedenen Ligen kommen. Besser: die Spalte „Liga“ im FM ergänzen.') : null,
    wichtig.length ? h('p', { class: 'warn' }, zeichen('warn', 'var(--mittel)'), h('span', null, 'In diesen Dateien fehlen: ' + liste(wichtig.map(w => w[1])) + '. Die Bewertung wird dadurch unsicherer. Du kannst die Spalten später mit einem weiteren Import ergänzen.')) : null,
    imp.tabs.map((t, ti) => {
      const pruef = t.spalten.filter(s => s.status === 'vorschlag' || s.status === 'unbekannt' || s.status === 'doppelt'), zeig = t.alle ? t.spalten : pruef, ok = t.spalten.filter(s => s.feld).length;
      return h('div', null, h('div', { class: 'kopfzeile', style: 'margin:10px 0 4px' }, h('h4', null, t.datei), h('span', { class: 'klein leise' }, ok + ' von ' + t.spalten.length + ' Spalten zugeordnet'), h('button', { type: 'button', class: 'textknopf klein', onclick: () => { t.alle = !t.alle; zeichne(); } }, t.alle ? 'Nur offene Spalten zeigen' : 'Alle Spalten zeigen')),
        zeig.length ? tabelle(['Spalte in der Datei', 'Beispielwerte', 'Bedeutung', 'Erkannt'], zeig.map(s => [h('strong', null, s.kopf || '(ohne Kopf)'), h('span', { class: 'leise' }, s.proben.slice(0, 3).map(p => p.slice(0, 28)).join(' · ') || 'leer'), feldAuswahl(t, s, ti + '_' + s.nr), s.status === 'erkannt' ? h('span', { class: 'gut' }, 'automatisch') : s.status === 'gelernt' ? h('span', { class: 'gut' }, 'von dir') : s.status === 'egal' ? h('span', { class: 'leise' }, 'nicht nötig') : s.status === 'vorschlag' ? h('span', { class: 'mittel' }, 'Vorschlag, bitte prüfen') : h('span', { class: 'leise' }, s.hinweis || 'unbekannt')])) : h('p', { class: 'gut klein' }, t.spalten.some(s => s.status === 'egal') ? 'Datei von ScoutIQ erkannt. Alle nötigen Spalten sind zugeordnet. Attribute stehen in dieser Datei nicht.' : 'Alle Spalten wurden erkannt.'));
    }),
    ohneName.length ? h('p', { class: 'schlecht' }, 'In „' + ohneName.map(t => t.datei).join('“, „') + '“ fehlt die Spalte mit dem Spielernamen. Ordne sie oben zu.') : null,
    h('div', { class: 'reihe' }, h('button', { type: 'button', class: 'knopf stark', disabled: ohneName.length > 0, onclick: uebernimmImport }, 'Import übernehmen'), knopf(imp.rest && imp.rest.length ? 'Überspringen' : 'Abbrechen', () => { const a = imp; imp = null; if (a.rest && a.rest.length) return naechsterImport(a); if (a.fertig) fertigImport(a.fertig, a.bericht); else { zeichneKopf(); zeichne(); } })));
}
async function uebernimmImport() {
  const E = App.E, saetze = [], unl = {}, waehr = {}; let ohne = 0, excel = 0;
  for (const t of imp.tabs) { t.liga = imp.typ === 'verein' ? E.liga : imp.liga || ''; const r = zuDatensaetzen(t, E); for (const s of r.saetze) saetze.push(s); ohne += r.ohneName; excel += r.excel; for (const k in r.unlesbar) { unl[k] = unl[k] || { n: 0, bsp: r.unlesbar[k].bsp }; unl[k].n += r.unlesbar[k].n; } for (const w in r.waehr) waehr[w] = (waehr[w] || 0) + r.waehr[w]; }
  if (!saetze.length) { melde('Keine Spieler gefunden.'); return; }
  const neu = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), typ: imp.typ, datum: imp.datum, erstellt: new Date().toISOString(), dateien: imp.tabs.map(t => t.datei), quellen: imp.tabs.map(t => t.quelle).filter(Boolean), saetze };
  if (hatTest()) await loescheTestdaten(true);
  App.importe.push(neu); const ok = await Speicher.schreib('imp:' + neu.id, neu), a = imp, w = a.bericht || [], fertig = (a.fertig || []).concat(neu); imp = null;
  const u = Object.entries(unl); if (u.length) w.push('nicht lesbar: ' + u.slice(0, 3).map(([k, v]) => FELD[k].name + ' (' + v.n + '×, z. B. „' + v.bsp + '“)').join(', ')); if (excel) w.push(excel + ' von Excel verfälschte Spannen repariert');
  const fremd = Object.keys(waehr).filter(q => q !== '€'); if (fremd.length) w.push('Achtung: Beträge in ' + fremd.join(' und ') + '. Stelle den FM auf Euro um'); if (!ok && !Speicher.defekt) w.push('nicht dauerhaft gespeichert');
  /* Kommt noch ein Teil (erst Kader, dann Markt), wird erst am Ende gerechnet */
  if (a.rest && a.rest.length) return naechsterImport(Object.assign(a, { fertig, bericht: w }));
  await fertigImport(fertig, w);
}
function naechsterImport(a) {
  startImport(Object.assign(a.rest[0], { fehler: [], rest: a.rest.slice(1), nr: a.nr + 1, von: a.von, datum: a.datum, datumFest: a.datumFest, fertig: a.fertig, bericht: a.bericht }));
}
async function fertigImport(fertig, w) {
  App.bericht = null; await rechne(true);
  const t = [fertig.length > 1 ? fertig.map(i => (i.typ === 'verein' ? 'Kader' : 'Markt') + ': ' + zahl(i.spieler) + ' Spieler').join(', ') + ' übernommen' : zahl(fertig[0].spieler) + ' Spieler übernommen'];
  const dop = fertig.reduce((s, i) => s + (i.doppelt || 0), 0); if (dop) t.push(zahl(dop) + ' doppelte Einträge vereint'); t.push(...w);
  const mm = merkNeu(); if (mm) t.push(mm === 1 ? 'eine Meldung auf deiner Merkliste' : mm + ' Meldungen auf deiner Merkliste');
  zeichneKopf(); zeichne(); melde(t.join(' · ') + '.');
}
async function loescheImport(i) { if (!confirm('Import vom ' + datumText(i.datum) + ' löschen?')) return; App.importe = App.importe.filter(q => q !== i); await Speicher.loesche('imp:' + i.id); if (!App.importe.length) { App.K = null; App.db = { spieler: [], stichtag: null }; zeichneKopf(); zeichne(); } else rechne(true); }
function spaltenCheck() {
  const zeile = (gr, f) => { const l = App.db.spieler.filter(p => gr === 'e' ? p.eigen : !p.eigen); if (!l.length) return null; return l.filter(f).length / l.length; };
  const stat = FELDER.filter(f => f.stat && !/^(xgp90|svq|gg90|zn90)$/.test(f.key)), att = FELDER.filter(f => f.attr && f.bereich !== 'Attribute: Torwart');
  const l = [['Marktwert', p => p.wert != null], ['Gehalt', p => p.gehalt != null], ['Vertragsende', p => p.vertrag], ['Liga', p => p.liga], ['Alter', p => p.alter != null || p.geb], ['Minuten', p => p.min != null || p.starts != null], ['Verletzungen', p => p.verl != null || p.verltage != null], ['Statistik (mind. 8 Werte)', p => stat.filter(f => p[f.key] != null || (SUMMEN_ZU[f.key] && p[SUMMEN_ZU[f.key]] != null)).length >= 8], ['Attribute (mind. 20)', p => { let n = 0; for (const f of att) if (p[f.key] != null) n++; return n >= 20; }]];
  const a = h('div', { class: 'gitter2' }, [['m', 'Markt'], ['e', 'Mein Kader']].map(([g, t]) => { const w = l.map(([n, f]) => [n, zeile(g, f)]); return h('div', null, h('h4', { style: 'margin-bottom:8px' }, t), w[0][1] == null ? h('p', { class: 'leise' }, 'Noch nicht importiert.') : h('div', { class: 'abdeck' }, w.map(([n, x]) => [h('span', null, n), h('div', { class: 'balken', style: 'margin:0' }, h('i', { style: 'width:' + Math.round(x * 100) + '%' })), h('span', { class: 'rechts zahl' }, Math.round(x * 100) + ' %')]))); }));
  return h('section', { class: 'blatt' }, h('h3', null, 'Was ist bekannt?'), h('p', { class: 'leise klein' }, 'Anteil der Spieler mit dieser Angabe. Lücken senken die Datensicherheit.'), a);
}

/* ---------- Sicherung ---------- */
function ladeHerunter(name, inhalt, typ) { const u = URL.createObjectURL(new Blob([inhalt], { type: typ })); const a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
function speichereSicherung() { ladeHerunter('FM27-Transfer-Sicherung-' + heuteISO() + '.json', JSON.stringify({ programm: 'FM27-Transfer', version: 1, erstellt: new Date().toISOString(), einst: App.E, importe: App.importe, buch: App.buch, deals: App.deals, merk: App.merk }), 'application/json'); melde('Sicherung gespeichert.'); }
async function ladeSicherung(datei) {
  let d; try { d = JSON.parse(await datei.text()); } catch (e) { d = null; }
  if (!d || d.programm !== 'FM27-Transfer' || !Array.isArray(d.importe)) { melde('Das ist keine Sicherung dieses Programms.'); return; }
  if ((App.importe.length || App.buch.length) && !confirm('Die Sicherung ersetzt alle jetzigen Daten. Fortfahren?')) return;
  await Speicher.leere(); if (App.ordner) Speicher.versuch('ordner', App.ordner); App.E = mitStandard(d.einst); anzeigeEinheit = App.E.gehaltEinheit; App.importe = d.importe; App.buch = d.buch || []; App.deals = d.deals || {}; App.merk = d.merk || {}; App.lern = null; App.plan.verkauf = []; App.verh.clear(); imp = null;
  sichereEinst(); sichereBuch(); Speicher.schreib('deals', App.deals); sichereMerk(); for (const i of App.importe) await Speicher.schreib('imp:' + i.id, i);
  App.K = null; App.db = { spieler: [], stichtag: null }; await rechne(true); melde('Sicherung geladen: ' + App.importe.length + ' Importe, ' + App.buch.length + ' Geschäfte.');
}

/* ---------- Testdaten ---------- */
async function ladeTestdaten(anzahl) {
  if (App.importe.some(i => !i.test) && !confirm('Du hast schon echte Daten importiert. Testdaten würden die Preise verfälschen. Trotzdem laden?')) return;
  if (hatTest()) await loescheTestdaten(true);
  melde('Erzeuge Testdaten …'); await new Promise(r => setTimeout(r, 40));
  const T = Testdaten.alles(anzahl || 4000, 7, App.E.verein);
  const lauf = (typ, datum, sp, datei, id) => { const t = leseDatei(datei, Testdaten.alsCSV(Testdaten.tabelle(sp, datum, true)), {})[0]; return { id: 'test' + id, test: true, typ, datum, erstellt: datum + 'T0' + id, dateien: [datei], saetze: zuDatensaetzen(t, App.E).saetze }; };
  const neu = [lauf('verein', T.D1, T.kader1, 'Testdaten_Kader_2026-07.csv', 1), lauf('verein', T.D2, T.kader2, 'Testdaten_Kader_2027-01.csv', 2), lauf('verein', T.D3, T.kader3, 'Testdaten_Kader_2027-07.csv', 3), lauf('markt', T.D1, T.markt1, 'Testdaten_Markt_2026-07.csv', 5), lauf('markt', T.D3, T.markt, 'Testdaten_Markt_2027-07.csv', 4)];
  App.importe.push(...neu); for (const i of neu) await Speicher.schreib('imp:' + i.id, i);
  App.ansicht = 'kaufen'; await rechne(true);
  /* Beispielgeschäfte aus dem erfundenen Kader */
  const e = App.K.eigene.filter(p => p.$.wert && p.verlauf.length > 1 && p.verlauf[0].w), nimm = (i, f, vk) => { const p = e[i]; if (!p) return; const w0 = p.verlauf[0].w, r = x => Math.round(x / 5000) * 5000; App.buch.push({ id: 'testb' + i, test: true, spielerId: p.id, name: p.name, pos: p.$.haupt, kauf: { datum: T.D1, abloese: r(w0 * f), neben: r(w0 * .08), gehalt: mitte(p.gehalt) }, prognose: { datum: T.D1, start: w0, werte: [{ h: 1, v: w0 * .85, r: w0 * 1.25, o: w0 * 1.7 }, { h: 2, v: w0 * .85, r: w0 * 1.45, o: w0 * 2.2 }, { h: 3, v: w0 * .8, r: w0 * 1.5, o: w0 * 2.5 }] }, verkauf: null }); };
  [1, 3, 6, 9, 11].forEach((i, k) => nimm(i, [.8, .95, 1.05, .7, .9][k]));
  const vk = (n, d0, a, ne, g, d1, e1, ab, pr) => App.buch.push({ id: 'testv' + n, test: true, spielerId: null, name: n + ' (T)', pos: '', kauf: { datum: d0, abloese: a, neben: ne, gehalt: g }, prognose: { datum: d0, start: a * 1.05, werte: pr }, verkauf: { datum: d1, abloese: e1, abzug: ab } });
  vk('Emil Solheim', '2026-07-05', 180000, 22000, 90000, '2027-07-01', 540000, 27000, [{ h: 1, v: 150000, r: 430000, o: 700000 }]);
  vk('Mateo Pinto', '2026-07-12', 320000, 35000, 110000, '2027-01-20', 260000, 0, [{ h: 1, v: 260000, r: 470000, o: 690000 }]);
  vk('Kofi Mensah', '2026-08-02', 0, 48000, 120000, '2027-06-28', 410000, 0, [{ h: 1, v: 180000, r: 360000, o: 600000 }]);
  /* Beispiel für die Merkliste: zuerst der Stand vor einem Jahr, dann der heutige */
  const frueh = fuehreZusammen(App.importe.filter(i => i.datum <= T.D1).map(i => Object.assign({}, i)), App.E); frueh.spieler.forEach(p => { p.deal = null; }); const K0 = await berechne(frueh, App.E, null, null), alt = new Map(K0.markt.map(p => [p.id, p]));
  const probe = App.K.markt.filter(p => alt.has(p.id) && p.$.k.best && p.$.k.preis <= App.E.transferbudget).map(p => { const m = { id: p.id, name: p.name, test: true, seit: T.D1, ziel: null, staende: [merkStand(K0, alt.get(p.id)), merkStand(App.K, p)] }; return { m, n: merkMeldungen(m).length, k: p.$.u.urteil === 'KAUFEN' }; }).sort((a, b) => b.k - a.k || b.n - a.n);
  for (const q of probe.slice(0, 2).concat(probe.filter(x => !x.k).slice(0, 3))) App.merk[q.m.id] = q.m; sichereMerk();
  sichereBuch(); zeichneKopf(); zeichne(); melde('Testdaten geladen: ' + zahl(App.db.spieler.length) + ' erfundene Spieler.');
}
async function loescheTestdaten(still) { for (const i of App.importe.filter(q => q.test)) await Speicher.loesche('imp:' + i.id); App.importe = App.importe.filter(q => !q.test); App.buch = App.buch.filter(b => !b.test); sichereBuch(); for (const id in App.merk) if (App.merk[id].test) delete App.merk[id]; sichereMerk(); App.plan.verkauf = []; schliesse(); if (still) return; App.K = null; App.db = { spieler: [], stichtag: null }; if (App.importe.length) await rechne(true); else { App.ansicht = 'daten'; zeichneKopf(); zeichne(); } melde('Testdaten gelöscht.'); }

/* ---------- Ziehen und Ablegen ---------- */
addEventListener('dragover', e => { e.preventDefault(); const a = $id('ablage'); if (a) a.classList.add('an'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) { const a = $id('ablage'); if (a) a.classList.remove('an'); } });
addEventListener('drop', e => { e.preventDefault(); const a = $id('ablage'); if (a) a.classList.remove('an'); if (e.dataTransfer.files.length) nimmDateien([...e.dataTransfer.files]); });
