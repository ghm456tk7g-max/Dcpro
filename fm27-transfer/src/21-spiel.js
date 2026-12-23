/* ===================================================================
   21 · AUS DEM SPIEL LADEN: über Transferbuero.exe und ScoutIQ
   Transferbuero.exe trägt beim Ausliefern der Seite einen Schlüssel ein. Als einfache Datei geöffnet, fehlt er
   und das Programm arbeitet nur mit Dateien.
   =================================================================== */
const BRUECKE = (document.querySelector('meta[name=bruecke]') || {}).content || '';
App.spiel = { laeuft: false, fehler: null };

async function bruecke(art, was) {
  let r; try { r = await fetch('/bruecke/' + was, { method: art, headers: { 'X-Bruecke': BRUECKE } }); } catch (e) { throw Object.assign(new Error('Das Programm Transferbüro läuft nicht mehr.'), { hinweis: 'Starte Transferbuero.exe noch einmal. Deine Daten bleiben erhalten.' }); }
  const j = await r.json(); if (!r.ok) throw new Error(j.fehler || 'Fehler ' + r.status); return j;
}
if (BRUECKE) setInterval(() => bruecke('POST', 'leben').catch(() => {}), 3e4);

/* ---------- Ablauf ---------- */
function spielFortschritt(text, anteil) {
  let b = $id('spiellade'); if (text == null) { if (b) b.remove(); return; }
  if (!b) document.body.append(b = h('div', { id: 'spiellade', role: 'status' }, h('span'), h('div', { class: 'spielbalken' }, h('i'))));
  b.firstChild.textContent = text + (anteil >= 0 ? ' · ' + Math.round(anteil * 100) + ' %' : ' …'); b.lastChild.classList.toggle('offen', !(anteil >= 0)); b.querySelector('i').style.width = anteil >= 0 ? Math.round(anteil * 100) + '%' : '';
}
async function ladeAusSpiel() {
  const S = App.spiel; if (S.laeuft) return; if (App.laeuft) { melde('Ich rechne noch, einen Moment.'); return; }
  S.laeuft = true; S.fehler = null; schliesse(); zeichneKopf(); if (App.ansicht === 'daten') zeichne(); spielFortschritt('Verbinde', -1);
  try {
    await bruecke('POST', 'laden').catch(e => { if (!/schon geladen/.test(e.message)) throw e; });
    for (;;) { await new Promise(r => setTimeout(r, 350)); const s = await bruecke('GET', 'stand'); if (s.laeuft) { spielFortschritt(s.text, s.anteil); continue; } if (s.fehler) throw Object.assign(new Error(s.fehler), { hinweis: s.hinweis, details: s.details }); break; }
    spielFortschritt('Übernehme die Spieler', -1); await uebernimmSpiel(ausScoutIQ(await bruecke('GET', 'spieler'), { umfang: App.E.spielUmfang, jugend: App.E.spielJugend }));
  } catch (e) { console.warn(e); S.fehler = { text: e.message, hinweis: e.hinweis, details: (e.details || []).filter(d => !/^Status /.test(d)) }; }
  S.laeuft = false; spielFortschritt(null); zeichneKopf(); if (S.fehler) gehe('daten'); else if (App.ansicht === 'daten') zeichne();
}
async function uebernimmSpiel(d) {
  const spaeter = App.importe.filter(i => !i.test && i.datum > d.datum);
  if (spaeter.length) { if (!confirm('Im Spiel ist der ' + datumText(d.datum) + '. Du hast aber schon ' + (spaeter.length === 1 ? 'einen Import' : spaeter.length + ' Importe') + ' mit späterem Datum, wohl aus einem anderen Spielstand. ' + (spaeter.length === 1 ? 'Diesen' : 'Diese') + ' löschen und den jetzigen Stand laden?')) { melde('Nichts geändert.'); return; } }
  if (hatTest()) await loescheTestdaten(true);
  const E = App.E, w = [], jetzt = new Date().toISOString(), neu = (typ, saetze, k) => ({ id: Date.now().toString(36) + k, spiel: true, typ, datum: d.datum, erstellt: jetzt, dateien: ['Aus dem Spiel'], quellen: [], saetze });
  if (d.verein && d.verein !== E.verein) { E.verein = d.verein; w.push('Verein: ' + d.verein); } if (d.liga && d.liga !== E.liga) { E.liga = d.liga; w.push('Liga: ' + d.liga); } sichereEinst();
  if (!d.kader.length) w.push('dein Verein wurde nicht erkannt, lade den Kader als Datei'); if (d.jugend) w.push(d.jugend === 1 ? 'ein Jugendspieler weggelassen' : zahl(d.jugend) + ' Jugendspieler weggelassen');
  if (!d.attribute) w.push('ohne Attribute, weil ScoutIQ sie bei dieser Spielversion nicht liest');
  const fertig = [d.kader.length ? neu('verein', d.kader, 'k') : null, d.markt.length ? neu('markt', d.markt, 'm') : null].filter(Boolean), weg = new Set(spaeter.concat(App.importe.filter(i => i.spiel && i.datum === d.datum)));
  App.importe = App.importe.filter(i => !weg.has(i)).concat(fertig); for (const i of ueberzaehlig(App.importe)) weg.add(i); App.importe = App.importe.filter(i => !weg.has(i));
  let ok = true; for (const i of fertig) if (!await Speicher.schreib('imp:' + i.id, i)) ok = false; for (const i of weg) await Speicher.loesche('imp:' + i.id); if (!ok) w.push('nicht dauerhaft gespeichert');
  App.spiel.zuletzt = { datum: d.datum, gesamt: d.gesamt, warnungen: d.warnungen }; if (App.ansicht === 'daten') App.ansicht = 'kaufen'; await fertigImport(fertig, w);
}

/* ---------- Oberfläche ---------- */
function spielKnopf() { return h('button', { type: 'button', class: 'impknopf', id: 'spielknopf', disabled: App.spiel.laeuft, onclick: ladeAusSpiel }, importZeichen(), App.spiel.laeuft ? 'Lädt …' : 'Aus dem Spiel laden'); }
function spielBlatt() {
  if (!BRUECKE) return h('p', { class: 'klein leise', id: 'spiel' }, 'Direkt aus dem laufenden Spiel laden geht am Windows-PC mit Transferbuero.exe und ScoutIQ. In dieser Datei hier importierst du Tabellen.');
  const S = App.spiel, E = App.E, f = S.fehler, z = S.zuletzt;
  return h('section', { class: 'blatt', id: 'spiel' }, h('h2', null, 'Direkt aus dem Spiel'), h('p', { class: 'leise' }, 'Starte den Football Manager, lade deinen Spielstand und klicke auf den Knopf. ScoutIQ liest die Spieler aus, verändert im Spiel aber nichts.'),
    f ? h('div', { class: 'warn', id: 'spielfehler' }, zeichen('warn', 'var(--schlecht)'), h('div', null, h('strong', null, f.text), f.hinweis ? h('p', null, f.hinweis) : null, f.details && f.details.length ? h('p', { class: 'klein leise' }, f.details.join(' · ')) : null)) : null,
    h('div', { class: 'reihe' }, h('button', { type: 'button', class: 'knopf stark', disabled: S.laeuft, onclick: ladeAusSpiel }, S.laeuft ? 'Lädt …' : 'Aus dem Spiel laden')),
    h('div', { class: 'gitter2' }, feldBox('Wie viele Spieler vom Markt?', auswahl('spielumfang', [[10000, '10.000 (schnell)'], [20000, '20.000'], [40000, '40.000'], [0, 'Alle (langsam)']], E.spielUmfang, v => { E.spielUmfang = +v; sichereEinst(); }), 'Gewählt werden die besten Spieler jedes Jahrgangs. Mehr Spieler machen das Rechnen langsamer.'),
      h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'spieljugend', checked: E.spielJugend, onchange: e => { E.spielJugend = e.target.checked; sichereEinst(); } }), 'Meine Jugendmannschaften zum Kader zählen')),
    z ? h('p', { class: 'klein leise' }, 'Zuletzt geladen: Stand ' + datumText(z.datum) + ', ' + zahl(z.gesamt) + ' Spieler im Spiel.' + (z.warnungen.length ? ' ScoutIQ meldet: ' + z.warnungen.join(' · ') : '')) : null);
}
