/* ===================================================================
   10 · APP: Zustand, Ablauf, Rahmen mit Menü und Suche
   =================================================================== */
const App = {
  P: null, E: null, paket: null, buch: [], deals: {}, merk: {}, lern: null, suchen: [], staende: [], kaderAlt: [], zeit: [], zeitDa: false, vergleich: [], extra: new Set(),
  db: { spieler: [], stichtag: null }, K: null, ansicht: 'start', bereit: false, laeuft: false, offen: false, blatt: null, hilfe: {}, plan: { verkauf: [] }, verh: new Map(),
  kauf: { sub: 'liste', suche: '', pos: '', liga: '', urteil: '', aMin: null, aMax: null, pMax: null, bezahlbar: true, sort: { k: 'erw', r: -1 }, platz: null, wahl: null, freiSort: 'erw', freiBezahlbar: true, ligaPos: '' },
  verkauf: { sub: 'status', status: '' }, verein: { sub: 'kader' }
};
const kopie = o => JSON.parse(JSON.stringify(o));
function zumBudget() { gehe('einst'); const f = $id('e_transferbudget'); if (f) { f.focus(); f.select(); f.scrollIntoView({ block: 'center' }); } }
function mitStandard(e) { const s = kopie(STANDARD); if (!e) return s; for (const k in s) if (e[k] !== undefined) s[k] = (typeof s[k] === 'object' && !Array.isArray(s[k])) ? Object.assign({}, s[k], e[k]) : e[k]; for (const t in s.rollen) if (s.rollen[t] === 'Ballspielender Torhüter') s.rollen[t] = 'Ballspielender Torwart'; return s; }
const sichereEinst = () => { isNeu(); return Speicher.schreib('einst', App.E); };
const sichereBuch = () => Speicher.schreib('buch', App.buch);
const sichereMerk = () => { isNeu(); return Speicher.schreib('merk', App.merk); };

async function start() {
  App.E = mitStandard(); App.P = Object.assign(kopie(PROGRAMM), await Speicher.lies('programm')); neuerLook(); rollenAnwenden(); setzeHell();
  zeichneSeite(); zeichneKopf();
  const { dateien } = await Speicher.liste().catch(() => ({ dateien: [] }));
  if (!App.P.karrieren.length) await findeKarrieren(dateien);
  if (App.P.karrieren.length) { if (!karriere()) App.P.aktiv = App.P.karrieren[0].id; await waehleKarriere(App.P.aktiv, dateien.some(d => d.name === 'spieler')); }
  App.bereit = true;
  /* Wurde das Fenster beim Laden geschlossen, liegt hier noch etwas Fertiges. Läuft das Laden noch, zeigen wir es weiter */
  const s = await dienstJson('GET', 'stand').catch(() => ({})); if (s.laedt) { zeichneKopf(); zeichne(); return ladeAusSpiel(); }
  if (dateien.some(d => d.name === 'spieler')) { const ok = await uebernimmNeues().catch(e => { console.warn(e); return false; }); if (!ok && App.P.aktiv) await waehleKarriere(App.P.aktiv); }
  zeichneKopf(); if (!App.paket) zeichne(); uhr(); if (!App.P.altFertig) altSuchen().then(d => { App.altDa = d.da; if (d.da) zeichneHinweise(); }).catch(() => {});
}

/* Fehlt die Liste der Spielstände oder ist sie beschädigt, entsteht sie aus den vorhandenen Dateien neu */
async function findeKarrieren(dateien) {
  const ids = [...new Set(dateien.map(d => (d.name.match(/^(k\d+)-/) || [])[1]).filter(Boolean))].sort((a, b) => a.slice(1) - b.slice(1)); if (!ids.length) return;
  for (const id of ids) { Speicher.waehle(id); const l = await Speicher.lies('staende') || [], s = l[l.length - 1] || {}; App.P.karrieren.push({ id, name: s.verein || 'Spielstand ' + id.slice(1), verein: s.verein || null, datum: s.datum || null }); }
  App.P.naechste = 1 + Math.max(...ids.map(i => +i.slice(1))); App.P.aktiv = App.P.karrieren.slice().sort((a, b) => (b.datum || '') < (a.datum || '') ? -1 : 1)[0].id; Speicher.gibFrei('programm'); await sichereProgramm();
}

/* Rechnen läuft nie doppelt: kommt eine Änderung dazwischen, wird danach neu gerechnet */
async function rechne(zusammen) {
  App.zusammen = App.zusammen || zusammen; if (!App.paket) return; if (App.laeuft) { App.offen = true; return App.warten; }
  App.laeuft = true; App.rechenAnteil = 0; document.body.classList.add('rechnet');
  App.warten = (async () => {
    const lade = h('div', { class: 'lade', role: 'progressbar', 'aria-label': 'Bewertet die Spieler' }, h('i')); document.body.append(lade); zeichneKopf(); if (BRAUCHT_MODELL.has(App.ansicht)) zeichne();
    try {
      do {
        App.offen = false; await warteMs(0);
        if (App.zusammen) { App.zusammen = false; App.importe = modellImporte(); await warteMs(0); App.db = fuehreZusammen(App.importe, App.E); App.importe = null; }
        for (const p of App.db.spieler) p.deal = App.deals[p.id] || null;
        App.K = await berechne(App.db, App.E, a => { App.rechenAnteil = a; lade.firstChild.style.width = Math.round(a * 100) + '%'; const z = $id('rechenstand'); if (z) z.textContent = Math.round(a * 100) + ' %'; }, App.lern);
        App.planErg = null; if (!App.K.leer && Object.keys(App.merk).length) { merkPflege(App.merk, App.K); sichereMerk(); }
      } while (App.offen);
    } catch (e) { console.error(e); melde('Beim Rechnen ist ein Fehler aufgetreten: ' + e.message); }
    App.laeuft = false; lade.remove(); document.body.classList.remove('rechnet'); Scout.modellNeu(); IS.saison = 0; isNeu(true);
    zeichneKopf(); const f = document.activeElement; if (!($id('haupt').contains(f) && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName) && (App.ansicht === 'einst' || App.ansicht === 'scout'))) zeichne();
    if (App.blatt) { const p = spielerZu(App.blatt); if (p) oeffneSpieler(p, true, App.blattFrei); }
  })();
  return App.warten;
}
let einstUhr;
function budgetFertig() { const k = karriere(); if (k && !k.budget) { k.budget = true; sichereProgramm(); zeichneHinweise(); } }
function aendere(k, w) { App.E[k] = w; sichereEinst(); if (k === 'transferbudget' || k === 'gehaltsbudget') budgetFertig(); clearTimeout(einstUhr); einstUhr = setTimeout(() => rechne(k === 'liga' || k === 'verein'), 350); zeichneKopf(); }

/* ---------- Bereiche ---------- */
const BEREICHE = [
  ['start', 'Start', 'M3 11.5L12 4l9 7.5M5.5 9.7V20h13V9.7M10 20v-5.5h4V20'],
  ['nachrichten', 'Nachrichten', 'M4 5h13v14H6.500A2.500 2.500 0 014 16.500zM17 9h3v7.500a2.500 2.500 0 01-2.500 2.500M7.500 9h6M7.500 12.500h6M7.500 16h3.500'],
  ['scout', 'Scout', 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.4 15.4L21 21'],
  ['talente', 'Talente', 'M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1.100 5.900L12 16.900l-5.300 2.800 1.100-5.900L3.500 9.700l5.900-.800z'],
  ['kaufen', 'Kaufen', 'M4 12h13M12 6.5l5.5 5.5-5.5 5.5M21 4v16'],
  ['verkaufen', 'Verkaufen', 'M20 12H7M12 6.5L6.500 12l5.500 5.500M3 4v16'],
  ['verein', 'Mein Verein', 'M12 3l7.500 2.600v5.900c0 4.600-3.100 7.900-7.500 9.500-4.400-1.600-7.500-4.900-7.500-9.500V5.600z'],
  ['vergleich', 'Vergleich', 'M8 4v16M16 4v16M3.500 8.500H8M16 8.500h4.500M3.500 14H8M16 14h4.500'],
  ['buch', 'Handelsbuch', 'M5 4.500h11.500A2.500 2.500 0 0119 7v13H7.500A2.500 2.500 0 015 17.500zM9 9h6M9 13h6'],
  ['modell', 'Modell', 'M4 20V9M10 20V4M16 20v-8M21 20H3'],
  ['einst', 'Einstellungen', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z'],
  ['daten', 'Daten', 'M12 9.500c4.400 0 8-1.300 8-3s-3.600-3-8-3-8 1.300-8 3 3.600 3 8 3zM4 6.500V12c0 1.700 3.600 3 8 3s8-1.300 8-3V6.500M4 12v5.500c0 1.700 3.600 3 8 3s8-1.300 8-3V12']
];
const BRAUCHT_MODELL = new Set(['talente', 'kaufen', 'verkaufen', 'verein', 'modell', 'buch', 'start']);
const bild = (d, gr) => sv('svg', { width: gr || 20, height: gr || 20, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, sv('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
function zeichneSeite() {
  const s = leere($id('seite')), k = karriere(), neu = { kaufen: App.K && !App.K.leer ? merkNeu() : 0, scout: App.suchen.reduce((a, q) => a + (q.neu || 0), 0), talente: App.K && !App.laeuft && App.zeitDa ? neueTalente() : 0, nachrichten: neueNachrichten() };
  const eintrag = ([v, t, d]) => h('button', { type: 'button', 'data-b': v, 'aria-current': App.ansicht === v ? 'page' : null, onclick: () => gehe(v) }, bild(d), h('span', null, t), neu[v] ? h('em', { title: v === 'scout' ? 'Neue Treffer in deinen Suchen' : v === 'talente' ? 'Neue Wunderkinder und große Talente' : v === 'nachrichten' ? 'Wechsel und neue Verträge deiner Spieler' : 'Meldungen auf deiner Merkliste' }, neu[v]) : null);
  fuege(s, [h('div', { class: 'marke' }, h('strong', null, 'Scout', h('span', null, 'IQ')), h('small', null, '2.13')),
    k ? h('button', { type: 'button', class: 'karriere', id: 'karriereknopf', title: 'Spielstand wechseln', onclick: karrierenDialog }, h('b', null, k.verein || k.name), h('small', null, k.datum ? datumText(k.datum) : 'noch nichts geladen'), sv('svg', { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': 'true' }, sv('path', { d: 'M3 4.500L6 7.500l3-3', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8 }))) : null,
    h('nav', { 'aria-label': 'Bereiche' }, BEREICHE.slice(0, 10).filter(b => b[0] !== 'talente' || !experte()).map(eintrag)), h('nav', { class: 'unten', 'aria-label': 'Programm' }, BEREICHE.slice(10).map(eintrag))]);
}
function zeichneKopf() {
  zeichneSeite(); zeichneHinweise(); const k = $id('kopf'), S = App.laden, K = App.K, E = App.E; if (!k.firstChild) k.append(h('div', { class: 'suchbox' }), h('div', { class: 'geldlage' }), h('div', { class: 'ladebox' }));
  const [s, g, l] = k.children; if (!s.firstChild) fuege(s, sucheFeld());
  leere(g); if (App.paket) fuege(g, [[['Transferbudget', geld(E.transferbudget)], ['Gehalt frei', K && !K.leer ? gehaltText(K.gehaltFrei) : '–']].map(([n, w]) => h('button', { type: 'button', title: 'In den Einstellungen ändern', onclick: () => gehe('einst') }, h('span', null, n), h('b', null, w)))]);
  leere(l); fuege(l, [App.laeuft ? h('span', { class: 'status' }, 'Bewertet ', h('b', { id: 'rechenstand' }, Math.round((App.rechenAnteil || 0) * 100) + ' %')) : App.lernt ? h('span', { class: 'status' }, 'Lernt aus früheren Ständen') : SB.sperre && App.paket ? h('span', { class: 'status neu' }, 'Im Spiel ist wohl ein anderer Spielstand offen') : App.uhr && App.paket && App.uhr > App.paket.datum ? h('span', { class: 'status neu' }, 'Im Spiel ist schon der ' + datumText(App.uhr)) : null,
    h('button', { type: 'button', class: 'laden', id: 'ladeknopf', disabled: S.an, onclick: ladeAusSpiel }, h('i', { style: 'width:' + (S.an ? Math.round(S.anteil * 100) : 0) + '%' }), h('span', null, S.an ? S.schritt + ' …' : App.paket ? 'Neu laden' : 'Aus dem Spiel laden'))]);
}
function zeigeLaden() { const b = $id('ladeknopf'), S = App.laden; if (!b) return; b.firstChild.style.width = Math.round(S.anteil * 100) + '%'; b.lastChild.textContent = S.schritt + ' …'; const g = $id('ladegross'); if (g) { g.querySelector('i').style.width = Math.round(S.anteil * 100) + '%'; g.querySelector('p').textContent = S.schritt + ' …'; } }
function zeichneHinweise() {
  const l = leere($id('hinweise')), K = App.K, E = App.E, p = App.paket;
  if (dienstWeg) l.append(h('div', { class: 'hinweis rot', role: 'alert' }, h('strong', null, 'ScoutIQ läuft nicht mehr.'), ' Änderungen werden nicht gespeichert. Schließe dieses Fenster und starte ScoutIQ neu.'));
  else if (Speicher.defekt) l.append(h('div', { class: 'hinweis rot', role: 'alert' }, h('strong', null, 'Speichern klappt gerade nicht.'), ' Prüfe, ob die Festplatte voll ist.'));
  if (Speicher.gesperrt.length) l.append(h('div', { class: 'hinweis rot', role: 'alert' }, h('strong', null, 'Diese Daten sind beschädigt: ' + Speicher.gesperrt.join(', ') + '.'), ' Ich überschreibe sie nicht. Im Datenordner unter „Sicherungen“ liegen Kopien der letzten Tage.'));
  if (Speicher.kopien.length && !App.hilfe.kopien) l.append(h('div', { class: 'hinweis' }, h('span', null, 'Eine Datei war beschädigt. Ich habe die letzte Kopie genommen: ' + Speicher.kopien.join(', ') + '.'), h('button', { type: 'button', class: 'textknopf', onclick: () => { App.hilfe.kopien = 1; zeichneHinweise(); } }, 'Verstanden')));
  if (p) for (const w of p.kopf.warnungen) if (!App.hilfe['weg' + w]) l.append(h('div', { class: 'hinweis' }, h('span', null, w), h('button', { type: 'button', class: 'textknopf', onclick: () => { App.hilfe['weg' + w] = 1; zeichneHinweise(); } }, 'Verstanden')));
  if (p && !p.klub) l.append(h('div', { class: 'hinweis' }, 'Dein Verein wurde im Spiel nicht erkannt. Kaufcheck und Kader brauchen ihn. Bist du gerade vereinslos?'));
  if (p && App.altDa && !App.P.altFertig) l.append(h('div', { class: 'hinweis', id: 'althinweis' }, h('span', null, h('strong', null, 'Daten aus dem alten ScoutIQ gefunden. '), 'Soll ich Shortlist, Suchen und Diagramme übernehmen?'), h('button', { type: 'button', class: 'textknopf', onclick: () => { gehe('daten'); $id('umzugblatt').scrollIntoView({ block: 'center' }); $id('umzugstart').click(); } }, 'Übernehmen'), h('button', { type: 'button', class: 'textknopf', onclick: () => { App.P.altFertig = true; sichereProgramm(); zeichneHinweise(); } }, 'Nein danke')));
  const kr = karriere();
  if (p && p.klub && kr && !kr.budget) l.append(h('div', { class: 'hinweis', id: 'budgethinweis' }, h('span', null, h('strong', null, 'Trage dein Budget ein. '), 'Gerechnet wird mit ' + geld(E.transferbudget) + ' für Transfers und ' + gehaltText(E.gehaltsbudget) + ' für Gehälter. Diese Zahlen liest ScoutIQ nicht aus dem Spiel.'), h('button', { type: 'button', class: 'textknopf', onclick: zumBudget }, 'Eintragen'), h('button', { type: 'button', class: 'textknopf', onclick: budgetFertig }, 'Passt so')));
  else if (K && !K.leer && K.eigene.length && K.gehaltFrei <= 0 && !App.laeuft) l.append(h('div', { class: 'hinweis', id: 'gehaltvoll' }, h('span', null, h('strong', null, 'Dein Gehaltsbudget ist aufgebraucht, deshalb gibt es kein KAUFEN. '), 'Der Kader kostet ' + gehaltText(K.gehaltSumme) + ', eingestellt sind ' + gehaltText(E.gehaltsbudget) + '. '), h('button', { type: 'button', class: 'textknopf', onclick: () => { gehe('einst'); const f = $id('e_gehaltsbudget'); if (f) { f.focus(); f.select(); } } }, 'Budget anpassen')));
}
function gehe(v) { if (v === 'talente' && experte()) v = 'scout'; const anders = App.ansicht !== v; App.ansicht = v; schliesse(); zeichneKopf(); zeichne(); if (anders) scrollTo(0, 0); const a = document.querySelector('#seite [aria-current]'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
function zeichne() {
  const m = $id('haupt'); Tip.weg(); if (!App.bereit) return;
  if (App.ansicht === 'scout' && m.firstChild && m.firstChild.id === 'scoutflaeche' && App.paket && !Scout.alles) { Scout.auffrischen(); return; }
  leere(m); m.className = 'b-' + App.ansicht; document.body.dataset.seite = App.paket ? App.ansicht : 'leer'; zeichneVergleichsleiste(); const name = BEREICHE.find(b => b[0] === App.ansicht)[1]; document.title = name + ' · ScoutIQ';
  if (!App.paket && !['start', 'einst', 'daten', 'buch'].includes(App.ansicht)) { fuege(m, [ohneDaten()]); return; }
  if (BRAUCHT_MODELL.has(App.ansicht) && App.paket && (App.laeuft || !App.K) && App.ansicht !== 'start') { fuege(m, [h('section', { class: 'blatt leer' }, h('h2', null, 'Ich bewerte gerade alle Spieler'), h('p', null, 'Das dauert ein paar Sekunden. Den Scout kannst du schon benutzen.'), knopf('Zum Scout', () => gehe('scout'), 'stark'))]); return; }
  try { fuege(m, [{ start: startSeite, nachrichten: bereichNachrichten, scout: bereichScout, talente: bereichTalente, kaufen: bereichKaufen, verkaufen: bereichVerkaufen, verein: bereichVerein, vergleich: bereichVergleich, buch: bereichBuch, modell: bereichModell, einst: bereichEinst, daten: bereichDaten }[App.ansicht]()]); const r = m.querySelector('.reiter'), a = r && r.querySelector('[aria-selected=true]'); if (a) r.scrollLeft = a.offsetLeft - r.offsetLeft - 40; }
  catch (e) { console.error(e); leere(m); fuege(m, [h('section', { class: 'blatt leer' }, h('h2', null, 'Diese Seite lässt sich nicht zeigen'), h('p', null, String(e && e.message || e)))]); }
}
function ohneDaten() { return h('section', { class: 'blatt leer' }, h('h2', null, 'Noch keine Spieler geladen'), h('p', null, 'Starte den Football Manager, lade deinen Spielstand und klicke hier.'), knopf('Aus dem Spiel laden', ladeAusSpiel, 'stark')); }
/* Fragt ab und zu, welches Datum im Spiel ist. Gelesen wird dabei nur das Datum */
async function uhr() { try { if ((!document.hidden || App.P.selbst > 0) && !App.laden.an) { const u = await dienstJson('GET', 'uhr'), v = App.uhr + App.spielLaeuft; App.uhr = u.datum || null; App.spielLaeuft = u.laeuft; if (App.uhr + App.spielLaeuft !== v) { zeichneKopf(); if (App.ansicht === 'daten') zeichne(); } await selbstPruefen(u); } } catch (e) { /* steht schon im Hinweis */ } setTimeout(uhr, SB.takt); }

/* ---------- Kaufen, Verkaufen: Unterseiten ---------- */
function reiter(liste, wert, tun, name) { return h('div', { class: 'reiter', role: 'tablist', 'aria-label': name }, liste.map(([v, t, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(v === wert), onclick: () => tun(v) }, t, n ? h('em', null, n) : null))); }
function bereichKaufen() {
  const U = App.kauf; if (App.K.leer || !App.K.markt.length) return ohneDaten();
  return [reiter([['liste', 'Rangliste'], ['moneyball', 'Moneyball'], ['schnaeppchen', 'Schnäppchen'], ['plan', 'Einkaufsplaner'], ['position', 'Bester für die Position'], ['frei', 'Ablösefrei'], ['ligen', 'Ligen-Vergleich'], ['preise', 'Marktpreise'], ['merk', 'Merkliste', merkNeu()]], U.sub, v => { U.sub = v; zeichne(); }, 'Kaufen'),
    { liste: rangliste, moneyball: moneyballAnsicht, schnaeppchen: schnaeppchenAnsicht, plan: planerAnsicht, merk: merkListe, position: besterPosition, frei: freiRadar, ligen: ligenAnsicht, preise: marktpreisAnsicht }[U.sub]()];
}
function bereichVerkaufen() {
  const V = App.verkauf; if (!App.K.eigene.length) return ohneKader(); if (V.sub === 'plan') V.sub = 'status';
  return [reiter([['status', 'Verkaufsstatus'], ['kaeufer', 'Käufer finden'], ['leihe', 'Leih-Check']], V.sub, v => { V.sub = v; zeichne(); }, 'Verkaufen'), { status: statusAnsicht, kaeufer: kaeuferAnsicht, leihe: leihAnsicht }[V.sub]()];
}
function bereichVerein() {
  const V = App.verein; if (!App.K.eigene.length) return ohneKader();
  return [reiter([['kader', 'Kader'], ['taktik', 'Taktik'], ['info', 'Kader-Info'], ['saison', 'Saisonabschluss'], ['mb', 'MB Kader'], ['entwicklung', 'Entwicklung'], ['gehalt', 'Gehalts-Check'], ['training', 'Training'], ['umschulung', 'Umschulung'], ['plan', 'Kaderplan'], ['planspiel', 'Planspiel']].filter(t => !experte() || t[0] !== 'training' && t[0] !== 'umschulung'), V.sub, v => { V.sub = v; zeichne(); }, 'Mein Verein'), { kader: () => [exportBlatt(), ansichtKader()], taktik: taktikAnsicht, info: kaderInfoAnsicht, saison: saisonAnsicht, mb: mbKader, entwicklung: entwicklungAnsicht, gehalt: gehaltsAnsicht, training: trainingAnsicht, umschulung: umschulAnsicht, plan: kaderplanAnsicht, planspiel: planspielAnsicht }[V.sub]()];
}
const ohneKader = () => h('section', { class: 'blatt leer' }, h('h2', null, 'Dein Verein wurde nicht erkannt'), h('p', null, 'ScoutIQ hat im Spiel keinen Verein gefunden, den du trainierst. Lade neu, sobald du einen Verein hast.'));

/* ---------- Dialoge ---------- */
/* Fragt mit mehreren Antworten. Ergebnis: Schlüssel der Antwort oder null */
function frage(titel, text, antworten, vorschlag) {
  return new Promise(ok => {
    const d = h('dialog', { class: 'frage', 'aria-label': titel }), zu = w => { d.close(); d.remove(); ok(w); };
    d.addEventListener('cancel', e => { e.preventDefault(); zu(null); });
    fuege(d, [h('h2', null, titel), text ? h('p', null, text) : null, h('div', { class: 'antworten' }, antworten.map(([k, t, u]) => h('button', { type: 'button', class: k === vorschlag ? 'vor' : '', onclick: () => zu(k) }, h('strong', null, t), u ? h('small', null, u) : null))), h('div', { class: 'reihe' }, knopf('Abbrechen', () => zu(null)))]);
    document.body.append(d); d.showModal(); const v = d.querySelector('.vor') || d.querySelector('.antworten button'); if (v) v.focus();
  });
}
async function karrierenDialog() {
  const a = karriere(), x = await frage('Welcher Spielstand?', 'Jeder Spielstand hat eigene Daten, Merkliste und Handelsbuch.', App.P.karrieren.map(k => [k.id, k.name + (k === a ? ' (gerade offen)' : ''), (k.verein && k.verein !== k.name ? k.verein + ', ' : '') + (k.datum ? 'Stand ' + datumText(k.datum) : 'noch leer')]).concat([['+', 'Neuer Spielstand', 'Für einen anderen Spielstand im Football Manager.'], ['daten', 'Spielstände verwalten', 'Umbenennen oder löschen.']]), a && a.id);
  if (!x || a && x === a.id) return; if (x === 'daten') return gehe('daten'); if (App.laeuft || App.laden.an) { melde('Ich rechne noch, einen Moment.'); return; }
  if (x === '+') { const k = { id: 'k' + App.P.naechste++, name: 'Neuer Spielstand', verein: null, datum: null }; App.P.karrieren.push(k); await waehleKarriere(k.id); gehe('start'); return; }
  gehe('start'); await waehleKarriere(x);
}

/* ---------- Suche oben: jeder Spieler im Spiel ---------- */
function sucheFeld() {
  const liste = h('div', { class: 'treffer', id: 'treffer', role: 'listbox', hidden: true }); let akt = -1, l = [];
  const feld = h('input', { type: 'search', id: 'suche', placeholder: 'Name oder Beschreibung', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'treffer', 'aria-label': 'Spieler suchen', oninput: () => such(), onfocus: () => such(), onblur: () => setTimeout(zu, 150), onkeydown: e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); akt = l.length ? (akt + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length : -1; mal(); } else if (e.key === 'Enter' && l.length) { nimm(l[Math.max(0, akt)]); } else if (e.key === 'Escape') { feld.value = ''; feld.blur(); zu(); } } });
  const zu = () => { liste.hidden = true; feld.setAttribute('aria-expanded', 'false'); }, nimm = i => { zu(); feld.value = ''; feld.blur(); if (typeof i === 'object') { sucheWorte(i); return; } oeffneSpieler(spielerZu(App.paket.id(i))); };
  const mal = () => { [...liste.children].forEach((e, j) => e.setAttribute('aria-selected', String(j === akt))); };
  function such() { const p = App.paket, t = normName(feld.value); akt = -1; if (!p || t.length < 2) { zu(); return; } l = Scout.nachName(t, 9); leere(liste); const d = deuteWorte(feld.value); if (d) { if (!l.length || t.includes(' ')) l.unshift(d); else l.push(d); } for (const i of l) liste.append(i === d ? h('button', { type: 'button', role: 'option', class: 'wsuche', tabindex: -1, onpointerdown: e => { e.preventDefault(); nimm(d); } }, h('b', null, 'Im Scout suchen: ' + d.was.join(' · ')), d.rest.length ? h('span', null, 'Nicht verstanden: ' + d.rest.join(', ')) : h('span', null, 'Zeigt alle passenden Spieler')) : h('button', { type: 'button', role: 'option', tabindex: -1, onpointerdown: e => { e.preventDefault(); nimm(i); } }, h('b', null, p.name[i]), h('span', null, [p.posText(i), p.alter(i) == null ? null : p.alter(i) + ' J.', p.verein(i) || 'vereinslos', p.wert(i) == null ? null : geld(p.wert(i))].filter(Boolean).join(' · ')))); if (!l.length) liste.append(h('p', null, 'Niemand gefunden. Du kannst auch beschreiben, wen du suchst, zum Beispiel „schneller Linksaußen unter 21 bis 2 Mio.“')); liste.hidden = false; feld.setAttribute('aria-expanded', 'true'); }
  return [bild('M10.500 17a6.500 6.500 0 100-13 6.500 6.500 0 000 13zM15.400 15.400L21 21', 17), feld, h('kbd', null, 'Strg K'), liste];
}
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const s = $id('suche'); if (s) { s.focus(); s.select(); } } });

/* ---------- Hell und dunkel ---------- */
const DUNKEL = matchMedia('(prefers-color-scheme:dark)');
function setzeHell() { const h = App.P ? App.P.hell : 'auto'; document.documentElement.dataset.farbe = h === 'auto' ? (DUNKEL.matches ? 'dunkel' : 'hell') : h; setzeFarben(); }
DUNKEL.addEventListener('change', () => { setzeHell(); if (App.ansicht === 'scout') zeichne(); });
