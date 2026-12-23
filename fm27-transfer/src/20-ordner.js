/* ===================================================================
   20 · IMPORT-KNOPF: neue Exporte aus einem verbundenen Ordner holen
   Der Browser darf nur diesen einen Ordner lesen, und nur nach Zustimmung.
   =================================================================== */
const KANN_ORDNER = typeof window.showDirectoryPicker === 'function';
const TABELLE = /\.(csv|html?|txt)$/i, SITZUNG = 2 * 36e5;
App.ordner = null; App.ordnerListe = null;

async function ordnerStart() { const o = await Speicher.lies('ordner'); if (o && o.griff && typeof o.griff.queryPermission === 'function') { App.ordner = o; await ordnerBlick(); } }
/* Ohne Nachfrage nachsehen, ob Neues da ist: nur wenn die Erlaubnis schon besteht */
let blickLaeuft = false;
async function ordnerBlick() {
  const o = App.ordner; if (!o || blickLaeuft) return; blickLaeuft = true;
  try { if (await o.griff.queryPermission({ mode: 'read' }) === 'granted') { const vorher = JSON.stringify(App.ordnerListe); App.ordnerListe = await ordnerLies(o.griff); if (JSON.stringify(App.ordnerListe) !== vorher) zeichneKopf(); } } catch (e) { App.ordnerListe = null; }
  blickLaeuft = false;
}
/* Alle Tabellen im Ordner und eine Ebene darunter. Gibt es dieselbe Tabelle als CSV und HTML, zählt nur die CSV */
async function ordnerLies(griff) {
  const l = []; const geh = async (g, tiefe) => { for await (const [name, e] of g.entries()) { if (e.kind === 'directory') { if (tiefe < 1) await geh(e, tiefe + 1); } else if (TABELLE.test(name) && l.length < 3000) { const f = await e.getFile(); l.push({ name, zeit: f.lastModified, gr: f.size, griff: e }); } } };
  await geh(griff, 0); const je = new Map();
  for (const f of l.filter(f => f.gr > 0)) { const k = f.name.replace(TABELLE, '').toLowerCase(), a = je.get(k); if (!a || (/\.csv$/i.test(f.name) && !/\.csv$/i.test(a.name))) je.set(k, f); }
  return [...je.values()].sort((a, b) => b.zeit - a.zeit);
}
/* Schon importiert? Verglichen werden Dateiname und Änderungszeit, damit überschriebene Dateien wieder als neu gelten */
function schonImportiert(f) {
  return App.importe.some(i => i.quellen ? i.quellen.some(q => q.name === f.name && q.zeit >= f.zeit) : i.dateien.includes(f.name) && f.zeit <= Date.parse(i.erstellt));
}
/* Neu sind nur die Dateien der letzten Export-Runde. Ältere lassen sich einzeln laden */
function ordnerNeu() { const l = (App.ordnerListe || []).filter(f => !schonImportiert(f)), j = (App.ordnerListe || [])[0]; return j ? l.filter(f => j.zeit - f.zeit <= SITZUNG) : []; }

async function verbinde(griff) {
  if (!griff) { try { griff = await window.showDirectoryPicker({ id: 'fm-export', mode: 'read' }); } catch (e) { if (e.name !== 'AbortError') melde('Der Ordner lässt sich nicht öffnen: ' + e.message); return; } }
  App.ordner = { griff, name: griff.name }; App.ordnerListe = null; App.ordnerFest = await Speicher.versuch('ordner', App.ordner); await holeNeue();
}
async function trenne() { App.ordner = null; App.ordnerListe = null; await Speicher.loesche('ordner'); zeichneKopf(); zeichne(); melde('Ordner getrennt. Deine Importe bleiben erhalten.'); }
async function holeNeue() {
  const o = App.ordner; if (!o) return;
  try {
    if (await o.griff.queryPermission({ mode: 'read' }) !== 'granted' && await o.griff.requestPermission({ mode: 'read' }) !== 'granted') { melde('Ohne deine Erlaubnis kann ich den Ordner nicht lesen.'); return; }
    App.ordnerListe = await ordnerLies(o.griff);
  } catch (e) { App.ordnerListe = null; gehe('daten'); melde('Der Ordner „' + o.name + '“ ist nicht mehr erreichbar. Verbinde ihn neu.'); return; }
  const neu = ordnerNeu(); if (neu.length) return ladeAusOrdner(neu);
  gehe('daten'); melde(App.ordnerListe.length ? 'Keine neuen Exporte in „' + o.name + '“.' : 'In „' + o.name + '“ liegen noch keine CSV- oder HTML-Dateien.');
}
async function ladeAusOrdner(l) {
  const d = []; for (const f of l) try { d.push(await f.griff.getFile()); } catch (e) { console.warn(e); }
  if (d.length) await nimmDateien(d); else melde('Die Dateien sind nicht mehr da.');
}
/* Der Knopf oben: verbundener Ordner zuerst, sonst Dateien auswählen */
const importZeichen = () => sv('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, sv('path', { d: 'M8 2v8M4.6 6.8L8 10.2l3.4-3.4M2.5 13.5h11', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
function importKnopf() {
  if (BRUECKE) return spielKnopf();
  const n = App.ordner ? ordnerNeu().length : 0;
  return h('button', { type: 'button', class: 'impknopf', id: 'importknopf', title: App.ordner ? 'Neue Exporte aus „' + App.ordner.name + '“ laden' : 'CSV- oder HTML-Dateien auswählen', onclick: () => {
    if (App.laeuft) { melde('Ich rechne noch, einen Moment.'); return; }
    if (imp) { gehe('daten'); return; } if (App.ordner) return holeNeue(); gehe('daten'); const f = $id('dateien'); if (f) f.click();
  } }, importZeichen(), 'Import', n ? h('span', { class: 'neuzahl' }, n + ' neu') : null);
}
function ordnerBlatt() {
  if (!KANN_ORDNER && !App.ordner) return h('p', { class: 'klein leise', id: 'ordner' }, 'Tipp: In Chrome oder Edge am PC kannst du den Export-Ordner verbinden. Dann holt der Knopf „Import“ neue Dateien selbst.');
  const o = App.ordner, l = App.ordnerListe || [], neu = ordnerNeu();
  if (!o) return h('section', { class: 'blatt', id: 'ordner' }, h('h3', null, 'Import mit einem Klick'), h('p', { class: 'leise' }, 'Verbinde einmal den Ordner, in dem deine FM-Exporte landen. Danach holt der Knopf „Import“ oben alle neuen Dateien selbst. Das Programm liest nur diesen Ordner und verändert darin nichts.'), h('div', { class: 'reihe' }, knopf('Export-Ordner verbinden', () => verbinde())));
  const zeit = z => { const d = new Date(z); return d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear() + ', ' + zwei(d.getHours()) + ':' + zwei(d.getMinutes()); };
  return h('section', { class: 'blatt', id: 'ordner' }, h('h3', null, 'Verbundener Ordner: ' + o.name), h('p', { class: 'leise' }, !App.ordnerListe ? 'Klicke oben auf „Import“, um nach neuen Exporten zu sehen.' : neu.length ? neu.length === 1 ? 'Eine neue Datei wartet.' : neu.length + ' neue Dateien warten.' : 'Alles Neue ist schon importiert.', App.ordnerFest === false ? ' Dieser Browser merkt sich den Ordner nicht. Nach dem Schließen musst du ihn neu verbinden.' : ''),
    h('div', { class: 'reihe' }, knopf('Neue Exporte laden', holeNeue, neu.length ? 'stark' : ''), KANN_ORDNER ? knopf('Anderen Ordner verbinden', () => verbinde()) : null, knopf('Trennen', trenne)),
    l.length ? klappe('Dateien im Ordner', String(l.length), () => tabelle(['Datei', 'Gespeichert', ''], l.slice(0, 40).map(f => [f.name, zeit(f.zeit), h('span', null, schonImportiert(f) ? h('span', { class: 'gut' }, 'importiert · ') : null, h('button', { type: 'button', class: 'textknopf', onclick: () => ladeAusOrdner([f]) }, schonImportiert(f) ? 'Noch einmal laden' : 'Laden'))]))) : null);
}
for (const e of ['focus', 'visibilitychange']) addEventListener(e, () => { if (!document.hidden && !App.laeuft) ordnerBlick(); });

/* ---------- Kader und Markt auseinanderhalten, wenn mehrere Dateien zusammen kommen ---------- */
/* Die CSV-Datei von ScoutIQ enthält alle Spieler auf einmal: eigenen Kader herauslösen */
function teileScoutIQ(tabs) {
  const mein = normName(App.E.verein);
  return tabs.flatMap(t => { const s = istScoutIQ(t.spalten) && t.spalten.find(q => q.feld === 'verein'); if (!s) return [t]; const a = [], b = []; for (const z of t.zeilen) (normName(z[s.nr] || '') === mein ? a : b).push(z); return a.length && b.length ? [{ ...t, zeilen: a, spalten: t.spalten.map(q => ({ ...q })) }, { ...t, zeilen: b }] : [t]; });
}
const datumScoutIQ = tabs => tabs.map(t => (istScoutIQ(t.spalten) && /^scoutiq_(\d{4}-\d\d-\d\d)_/i.exec(t.datei) || [])[1]).filter(Boolean).sort().pop();
function teileNachArt(tabs) {
  const mein = normName(App.E.verein), art = tabs.map(t => { const s = t.spalten.find(q => q.feld === 'verein'); if (!s) return null; let m = 0, n = 0; for (const z of t.zeilen) { const v = normName(z[s.nr] || ''); if (v) n++; if (v === mein) m++; } return !n ? null : m > t.zeilen.length * .6 ? 'verein' : 'markt'; });
  if (!art.includes('verein') || !art.includes('markt')) return null;
  /* Tabelle ohne Vereinsspalte: gehört dahin, wo ihre Spieler stehen */
  const namen = t => { const s = t.spalten.find(q => q.feld === 'name'); return s ? t.zeilen.map(z => normName(z[s.nr] || '')) : []; }, kader = new Set(tabs.flatMap((t, i) => art[i] === 'verein' ? namen(t) : []));
  tabs.forEach((t, i) => { if (!art[i]) { const l = namen(t); art[i] = l.length && l.filter(n => kader.has(n)).length > l.length * .6 ? 'verein' : 'markt'; } });
  return ['verein', 'markt'].map(a => ({ typ: a, tabs: tabs.filter((t, i) => art[i] === a) }));
}
