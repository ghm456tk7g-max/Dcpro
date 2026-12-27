/* ===================================================================
   67 · IM SPIEL: Auszug für das Fenster im Football Manager
   Das Plugin „ScoutIQ im Spiel“ rechnet nicht selbst. Es liest zwei Dateien von hier:
   spieler = alle Spieler mit ihrer Bewertung, listen = Kader, Käufe, Talente und Merkliste.
   Zurück kommen nur Wünsche: merken, bewerten, neu laden. Geschrieben wird erst, wenn sich das Plugin einmal gemeldet hat.
   =================================================================== */
const IS = App.imspiel = { da: false, uhr: null, alles: false, laeuft: null, warte: 1500, takt: 2000, fertig: null, saison: 0 };
const IS_SPALTEN = ['uid', 'name', 'alter', 'pos', 'verein', 'liga', 'nation', 'wert', 'gehalt', 'vertrag', 'min', 'note', 'saison', 'rolle', 'eignung', 'talent', 'stufe', 'platz', 'mit24', 'gruppen', 'art', 'leihe', 'leistung', 'fair', 'preis', 'max', 'gewinn', 'sicher', 'urteil', 'tun', 'gruende'];
const isText = t => t == null ? '' : String(t).replace(/[\t\n\r\u001f]+/g, ' '), isZahl = (v, d) => v == null || isNaN(v) || !isFinite(v) ? '' : String(d ? Math.round(v * 10 ** d) / 10 ** d : Math.round(v));
const isGrund = l => l.map(([art, t]) => (art === 'ja' ? '+' : art === 'nein' ? '-' : '.') + isText(punkt(t))).join('\u001f');

/* Vorschlag und Gründe für die eigenen Spieler: dieselben wie im Saisonabschluss. Fehlt dessen Stand, zählt der Verkaufsstatus */
function isKader() {
  const K = App.K, d = K && !K.leer && K.eigene.length ? saisonStandard() : null, r = d ? saisonPlan(d) : null, M = new Map(); if (!K || K.leer) return M;
  if (r) { for (const x of r.L) { const u = saisonFest(x, d); M.set(x.p.id, { u, tun: saisonSchritt(x, u), kurz: saisonKurz(x, u), l: saisonGruende(x, r.start).slice(0, 4).map(q => [q[0], q[2]]) }); } return M; }
  if (d && r === null && IS.saison++ < 20) setTimeout(() => isNeu(true), 1500);
  for (const p of K.eigene) { const v = p.$.verkauf, u = p.leihe ? 'LEIHE' : { 'JETZT VERKAUFEN': 'VERKAUFEN' }[v.status] || 'HALTEN'; M.set(p.id, { u, tun: v.status === 'ERST VERLÄNGERN' ? 'Verlängere seinen Vertrag.' : '', kurz: '', l: v.gruende.map(t => ['info', t]) }); } return M;
}
function isZeile(i, kader, ex) {
  const P = App.paket, S = P.S, q = Scout.modellZu(i), x = q && q.$, mein = P.mein(i), k = mein && kader.get(P.id(i)), r = ex ? {} : Scout.besteRolle(i), jung = !ex && S.alter[i] >= 0 && S.alter[i] <= TALENT_BIS && !isNaN(Talent.wert(i)), tr = jung ? Talent.rang(i) : null;
  const l = [P.uid(i), isText(P.name[i]), isZahl(P.alter(i)), P.posText(i), isText(P.verein(i)), isText(P.liga(i)), isText(P.nation(i)), isZahl(P.wert(i)), isZahl(P.gehalt(i)), S.vertrag[i] || '', S.min[i], S.min[i] > 0 ? isZahl(P.stat(i, 'note'), 2) : '', isZahl(saisonWert(i)), r.n || '', isZahl(r.e, 1), jung ? isZahl(Talent.wert(i)) : '', jung ? Talent.stufe(i) || '' : '', tr ? tr.platz + '/' + tr.von : '', jung ? isZahl(Talent.mit24(i), 1) : '', P.gruppen[i], mein ? k ? 'mein' : 'jugend' : '', P.geliehen(i) ? isText(P.besitzer(i)) : ''];
  if (!x) return l.join('\t');
  l.push(isZahl(x.L), isZahl(x.fair));
  if (k) { const v = x.verkauf || {}; l.push(isZahl(v.mindest), isZahl(v.wunsch), '', x.ds ? x.ds.stufe : '', k.u, isText(punkt(k.tun)), isGrund(k.l)); }
  else if (x.k && x.u) l.push(isZahl(x.k.preis), x.k.frei ? '' : isZahl(x.k.maxGebot), isZahl(x.k.erwartet), x.ds.stufe, x.u.urteil, x.u.nurPreis ? 'Mit einem niedrigeren Gebot lohnt er sich.' : '', isGrund(gruende(App.K, q, x.k, x.u).map(g => [g.gut ? 'ja' : 'nein', g.text])));
  return l.join('\t');
}
/* In Häppchen, damit die Seite dabei flüssig bleibt. Kommt ein neuer Stand oder eine neue Rechnung dazwischen, hört es auf */
async function isSpieler(ich) {
  const P = App.paket, K = App.K, kader = isKader(), ex = experte(), t = ['ScoutIQ-Spieler 1\t' + P.datum, IS_SPALTEN.join('\t')]; let ab = performance.now();
  for (let i = 0; i < P.n; i++) { if (P.name[i]) t.push(isZeile(i, kader, ex)); if ((i & 127) === 0 && performance.now() - ab > 24) { await warteMs(0); if (IS.laeuft !== ich || App.laeuft || App.paket !== P || App.K !== K) return null; ab = performance.now(); } }
  return t.join('\n') + '\n';
}
const isPreis = k => k.preis === 0 ? 'frei' : geld(k.preis);
/* Listen für die Reiter im Fenster: [Kennung, Schild, rechts oben, rechts unten, Bemerkung] */
function isListen() {
  const F = farbenAus(vereinsfarbe(), true), P = App.paket, K = App.K, E = App.E, t = ['ScoutIQ-Listen 1\t' + P.datum], l = (k, name, zeilen) => { t.push('liste\t' + k + '\t' + name); for (const z of zeilen) t.push('z\t' + z.map(isText).join('\t')); };
  for (const [k, v] of [['verein', P.klub ? P.klub.name : ''], ['farbe', F['--akzent']], ['auf', F['--aufAkzent']], ['link', F['--link']], ['einheit', anzeigeEinheit], ['experte', experte() ? 1 : 0], ['gruppen', GRUPPEN.join(',')], ['gemerkt', Object.keys(App.merk).map(id => id.slice(1)).join(',')]]) t.push(k + '\t' + isText(v));
  if (!K || K.leer) return t.join('\n') + '\n';
  const M = isKader(), ORD = ['NEU BESETZEN', 'VERKAUFEN', 'LEIHE ENDET', 'LEIHE', 'HALTEN'], eig = K.eigene.filter(p => M.has(p.id) && p.uid);
  l('kader', 'Mein Kader', eig.sort((a, b) => ORD.indexOf(M.get(a.id).u) - ORD.indexOf(M.get(b.id).u) || nz(b.$.wert) - nz(a.$.wert)).map(p => [p.uid, M.get(p.id).u, p.$.wert == null ? '–' : geld(p.$.wert), p.$.L == null ? '' : 'Leistung ' + Math.round(p.$.L), M.get(p.id).kurz]));
  const g3 = E.transferbudget * E.budgetanteil / 100, rang = { KAUFEN: 2, BEOBACHTEN: 1 }, gut = K.markt.filter(p => p.uid && !p.pseudo && p.stand === K.stichtag && p.$.k.preis != null && p.$.k.preis <= g3 && rang[p.$.u.urteil]).sort((a, b) => rang[b.$.u.urteil] - rang[a.$.u.urteil] || nz(b.$.k.erwartet) - nz(a.$.k.erwartet)), z = {}, kauf = gut.filter((p, i) => { let neu = i < 100; for (const g of p.$.gruppen) if ((z[g] = (z[g] || 0) + 1) <= 25) neu = true; return neu; });
  const zk = (p, note) => [p.uid, p.$.u.urteil, isPreis(p.$.k), p.$.k.erwartet == null ? '' : 'Gewinn ' + geldV(p.$.k.erwartet), note || '']; l('kaufen', 'Kaufen', kauf.map(p => zk(p)));
  l('schnaeppchen', 'Schnäppchen', schnaeppchen().filter(q => machbar(q.i) && q.p.$.k.erwartet > 0).slice(0, 60).map(q => zk(q.p, q.g.map(x => x.kurz).join(', '))));
  if (!experte()) l('talente', 'Talente', Talent.liste().filter(i => !P.mein(i) && Talent.stufe(i) && machbar(i)).sort((a, b) => Talent.wert(b) - Talent.wert(a)).slice(0, 120).map(i => [P.uid(i), Talent.stufe(i), P.wert(i) == null ? '–' : P.S.verein[i] ? geld(P.wert(i)) : 'frei', isNaN(Talent.mit24(i)) ? '' : 'mit 24: ' + komma(Talent.mit24(i), 1), '']));
  l('merk', 'Merkliste', Object.values(App.merk).filter(m => /^u\d+$/.test(m.id)).map(m => ({ m, s: m.staende[m.staende.length - 1] || {}, n: merkMeldungen(m) })).sort((a, b) => (b.n.length > 0) - (a.n.length > 0) || a.m.name.localeCompare(b.m.name, 'de')).map(q => [q.m.id.slice(1), q.s.urteil || '', q.s.preis == null ? '' : q.s.preis ? geld(q.s.preis) : 'frei', q.s.erw == null ? '' : 'Gewinn ' + geldV(q.s.erw), (P.platz(q.m.id) < 0 ? q.m.name + ' ' : '') + (q.n.length ? q.n[0].text : q.m.notiz || q.m.status || '')]));
  return t.join('\n') + '\n';
}

/* Fasst mehrere Anlässe zusammen und schreibt dann. „alles“ heißt: auch die große Datei mit allen Spielern */
function isNeu(alles) { if (!App.P || !App.P.imspiel) return; IS.alles = IS.alles || !!alles; clearTimeout(IS.uhr); IS.uhr = setTimeout(isSchreib, IS.warte); }
async function isSchreib() {
  if (!App.paket || App.laeuft || App.laden.an || !App.K) { if (App.paket) IS.uhr = setTimeout(isSchreib, 1000); return; } if (IS.laeuft) { IS.offen = true; if (IS.alles) IS.laeuft = null; IS.uhr = setTimeout(isSchreib, 300); return; }
  const ich = IS.laeuft = {}, alles = IS.alles; IS.alles = false; let ok = false;
  try { if (alles) { const s = await isSpieler(ich); if (s) { await dienst('PUT', 'imspiel/spieler', s); ok = true; } } else ok = true; if (App.laeuft) ok = false;   /* rechnet gerade neu: die Werte sind halb fertig, danach noch einmal */
    if (ok && App.paket && App.K) await dienst('PUT', 'imspiel/listen', isListen()); IS.fertig = App.paket ? App.paket.datum : null; }
  catch (e) { console.warn('Auszug für das Spiel:', e.message); ok = true; }
  if (IS.laeuft === ich) IS.laeuft = null; if (!ok) isNeu(true); else if (App.ansicht === 'daten') isBlattNeu();
}

/* ---------- Wünsche aus dem Spiel ---------- */
function isLage() {
  const d = document.querySelector('dialog[open]'), S = App.laden; if (d) return { zustand: 'frage', anteil: 0, text: (d.querySelector('h2') || d).textContent.slice(0, 120) };
  if (S.an) return { zustand: 'laedt', anteil: S.anteil, text: S.schritt }; if (App.laeuft) return { zustand: 'rechnet', anteil: App.rechenAnteil || 0, text: 'Bewertet die Spieler' }; if (S.fehler) return { zustand: 'fehler', anteil: 0, text: S.fehler.text + (S.fehler.hinweis ? ' ' + S.fehler.hinweis : '') };
  return { zustand: App.paket ? 'ruhig' : 'leer', anteil: 0, text: '' };
}
async function isWunsch(w) {
  const [was, uid] = w.split(' '), id = 'u' + uid; if (was === 'laden') { ladeAusSpiel(); return; } if (!App.paket || App.paket.platz(id) < 0) return;
  if (was === 'entmerk') { if (App.merk[id]) { delete App.merk[id]; sichereMerk(); } }
  else { let p = spielerZu(id); if (p.ohneModell && !p.eigen) { App.extra.add(+uid); await rechne(true); p = spielerZu(id); } if (was === 'merk' && p && !p.eigen && p.$ && p.$.k && !App.merk[id]) merke(p); }
  zeichneSeite(); if (App.ansicht === 'kaufen' && !$id('blatt')) zeichne();
}
async function isFragen() {
  if (App.bereit) try {
    const a = await dienstJson('POST', 'imspiel', isLage()), neu = a.verbunden !== IS.da; IS.da = a.verbunden; if (a.verbunden && !App.P.imspiel) { App.P.imspiel = true; sichereProgramm(); isNeu(true); } if (neu && App.ansicht === 'daten') isBlattNeu();
    for (const w of a.wuensche) await isWunsch(w);
  } catch (e) { /* steht schon im Hinweis */ }
  setTimeout(isFragen, IS.takt);
}
isFragen();

/* ---------- Einbau: auf der Seite „Daten“ ---------- */
function isBlatt() { const b = h('section', { class: 'blatt', id: 'imspielblatt' }, h('h2', null, 'ScoutIQ im Spiel'), h('p', { class: 'leise' }, 'Ein Fenster direkt im Football Manager: Zeig mit der Maus auf einen Spieler, und du siehst seine Bewertung. Es braucht BepInEx, das kommt zum Beispiel mit dem WTS Skin.'), h('div', { id: 'imspiellage' })); isBlattNeu(b); return b; }
async function isBlattNeu(b) {
  b = b || $id('imspielblatt'); if (!b) return; let s; try { s = await dienstJson('GET', 'einbau'); } catch (e) { return; } const z = b.querySelector('#imspiellage');
  const tun = (was, gut) => async () => { try { await dienstJson('POST', 'einbau', { was }); melde(gut); } catch (e) { melde(e.message); } isBlattNeu(); }, datei = h('button', { type: 'button', class: 'textknopf', id: 'is_datei', onclick: tun('datei', 'Kopiere den Ordner „ScoutIQ“ nach BepInEx\\plugins im Ordner des Spiels.') }, 'Als Datei öffnen');
  const da = s.stand !== 'fehlt', text = IS.da ? 'Verbunden. Im Spiel öffnest du das Fenster mit F7.' : s.stand === 'da' ? 'Eingebaut. ' + (s.laeuft ? 'Starte das Spiel neu, dann öffnest du das Fenster mit F7.' : 'Im Spiel öffnest du das Fenster mit F7.') : s.stand === 'anders' ? 'Im Spiel steckt eine andere Fassung. Aktualisiere sie, damit alles zusammenpasst.' : !s.ordner ? 'Ich finde den Ordner des Spiels noch nicht. Starte den Football Manager und komm dann hierher zurück.' : !s.bepinex ? 'Im Ordner des Spiels fehlt BepInEx. Installiere zuerst den WTS Skin oder BepInEx 6.' : 'Noch nicht eingebaut.';
  fuege(leere(z), [h('p', { id: 'is_text' }, text), s.ordner ? h('p', { class: 'klein leise' }, 'Ordner: ' + s.ordner) : null, h('div', { class: 'reihe' }, s.bepinex && s.stand !== 'da' ? knopf(da ? 'Aktualisieren' : 'Ins Spiel einbauen', tun('rein', 'Eingebaut. Starte das Spiel neu.'), 'stark') : null, da ? knopf('Wieder ausbauen', tun('raus', 'Ausgebaut. Das gilt ab dem nächsten Start des Spiels.')) : null, datei)]);
}
