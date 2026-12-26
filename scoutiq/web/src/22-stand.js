/* ===================================================================
   22 · SPIELSTÄNDE: laden, zuordnen, aufheben, Verlauf
   Ein Spielstand (Karriere) hat seine eigenen Daten. Von jedem Laden bleibt ein „Stand“ mit allen Spielern.
   =================================================================== */
const PROGRAMM = { hell: 'dunkel', kurs: 1.15, umfang: 'pflicht', marktzahl: 20000, jugend: false, karrieren: [], aktiv: null, naechste: 1, seite: false, rollen: null, diagramme: [], altFertig: false, selbst: 7, imspiel: false };
const UMFANG = [['pflicht', 'Alle Pflichtspiele'], ['liga', 'Nur Liga'], ['pokal', 'Nur Pokale'], ['kontinental', 'Nur Europapokal und Ähnliches'], ['alles', 'Alle Spiele, auch Testspiele']];
const karriere = () => App.P.karrieren.find(k => k.id === App.P.aktiv) || null;
const sichereProgramm = () => Speicher.schreib('programm', App.P);
const standKey = datum => 'stand-' + datum;

/* ---------- Laden aus dem Spiel ---------- */
App.laden = { an: false, schritt: '', anteil: 0, fehler: null };
/* art 'selbst': ohne Klick, siehe 57-selbst.js. Dann bleibt die Seite, wie sie ist, und Fehler stören nicht */
async function ladeAusSpiel(art) {
  const S = App.laden, selbst = art === 'selbst'; let ok = false; if (S.an) return; if (App.laeuft) { if (!selbst) melde('Ich rechne noch, einen Moment.'); return; }
  Object.assign(S, { an: true, fehler: null, schritt: 'Verbinde mit dem Spiel', anteil: 0, selbst }); if (!selbst) schliesse(); zeichneKopf(); if (!App.paket) zeichne();
  try {
    await dienstJson('POST', 'laden', { umfang: App.P.umfang }).catch(e => { if (e.code !== 409) throw e; });
    for (;;) { await warteMs(250); const s = await dienstJson('GET', 'stand'); if (s.laedt) { S.schritt = s.schritt; S.anteil = s.anteil; zeigeLaden(); continue; } if (s.fehler) throw Object.assign(new Error(s.fehler.fehler), { hinweis: s.fehler.hinweis, details: s.fehler.details }); break; }
    S.schritt = 'Übernehme die Spieler'; S.anteil = .98; zeigeLaden(); ok = await uebernimmNeues(selbst); SB.gelesen = Date.now();
  } catch (e) { if (selbst) ok = 'fehler'; else { console.warn(e); S.fehler = { text: e.message, hinweis: e.hinweis, details: e.details || [] }; } }
  S.an = S.selbst = false; zeichneKopf(); if (selbst) return ok; if (S.fehler) { if (App.ansicht !== 'start') gehe('daten'); else zeichne(); }
}
/* Der Dienst legt frisch Gelesenes als „spieler“ ab. Hier kommt es zum richtigen Spielstand */
async function uebernimmNeues(selbst) {
  const r = await dienst('GET', 'spieler'); if (r.status === 204) return false;
  const roh = await r.arrayBuffer(), neu = new Paket(roh, App.P.kurs); if (selbst && !selbstNehmen(neu)) { await Speicher.loescheDatei('spieler'); return false; }
  const wohin = await ordneZu(neu);
  if (!wohin) { await Speicher.loescheDatei('spieler'); melde('Nichts geändert.'); return false; }
  if (wohin.id !== App.P.aktiv) { await waehleKarriere(wohin.id, true); }
  const k = karriere(), l = await Speicher.lies('staende') || []; if (wohin.ab) for (const s of l.filter(s => s.datum > neu.datum)) await loescheStand(s.datum, l);
  if (neu.klub) k.verein = neu.klub.name; k.datum = neu.datum;
  await Speicher.schreibRoh(standKey(neu.datum), roh);
  const alt = l.findIndex(s => s.datum === neu.datum); if (alt >= 0) l.splice(alt, 1);
  l.push({ datum: neu.datum, geladen: neu.kopf.geladen, anzahl: neu.n, umfang: neu.kopf.umfang, build: neu.kopf.build, verein: k.verein }); l.sort((a, b) => a.datum < b.datum ? -1 : 1);
  const saison = saisonGrenzen(App.kaderAlt.filter(k => k.datum < neu.datum).concat({ datum: neu.datum, saetze: neu.kurzKader() }));
  for (const d of zuVieleStaende(l.map(s => s.datum), saison)) await loescheStand(d, l);
  App.staende = l; await Speicher.schreib('staende', l); sichereProgramm(); await Speicher.loescheDatei('spieler');
  App.uhr = neu.datum; App.spielLaeuft = true; SB.sperre = null; await nimmPaket(neu, true); return true;
}
/* Welche alten Stände können weg? Im letzten Jahr bleibt einer je vier Wochen, davor einer je halbes Jahr. Der älteste und der letzte jeder Saison („fest“) bleiben immer */
function zuVieleStaende(daten, fest) {
  /* Vom ältesten vorwärts: Nur so sammeln sich Stände an, auch wenn jemand jede Woche lädt */
  const weg = [], l = daten.slice().sort(), jetzt = l[l.length - 1]; let halt = l[0];
  for (let i = 1; i < l.length - 1; i++) { if (fest && fest.includes(l[i])) continue; if (tage(halt, l[i]) < (tage(l[i], jetzt) <= 380 ? 26 : 170)) weg.push(l[i]); else halt = l[i]; }
  return weg;
}
async function loescheStand(datum, l) { await Speicher.loesche(standKey(datum)); const i = l.findIndex(s => s.datum === datum); if (i >= 0) l.splice(i, 1); App.zeit = App.zeit.filter(z => z.datum !== datum); }

/* Gehört der geladene Stand zum aktiven Spielstand? Im Zweifel fragen. Ergebnis: { id, ab } oder null */
async function ordneZu(neu) {
  const P = App.P, a = karriere(), klub = neu.klub && neu.klub.name, neuerPlatz = () => { const k = { id: 'k' + P.naechste++, name: klub || 'Spielstand', verein: klub, datum: neu.datum, seit: neu.datum }; P.karrieren.push(k); return { id: k.id }; };
  if (!a) return neuerPlatz();
  if (!a.datum) return { id: a.id };
  if (neu.datum >= a.datum && (!klub || !a.verein || klub === a.verein)) return { id: a.id };
  const andere = P.karrieren.filter(k => k !== a).sort((x, y) => (y.verein === klub) - (x.verein === klub)), frueher = neu.datum < a.datum, w = [];
  if (frueher) w.push(['ab', 'Ja, ich habe einen älteren Stand geladen', 'Alles nach dem ' + datumText(neu.datum) + ' wird bei „' + a.name + '“ verworfen.']);
  else w.push(['selbe', 'Ja, ich habe den Verein gewechselt', '„' + a.name + '“ geht mit ' + klub + ' weiter.']);
  for (const k of andere) w.push([k.id, 'Nein, es ist „' + k.name + '“', 'Zuletzt ' + datumText(k.datum) + (k.verein ? ' bei ' + k.verein : '') + '.']);
  w.push(['neu', 'Nein, das ist ein neuer Spielstand', 'Er bekommt eigene Daten, alles andere bleibt erhalten.']);
  const passt = andere.find(k => k.verein === klub && k.datum <= neu.datum);
  const x = await frage('Ist das noch „' + a.name + '“?', frueher ? 'Im Spiel ist der ' + datumText(neu.datum) + (klub ? ' bei ' + klub : '') + '. Dein letzter Stand hier war der ' + datumText(a.datum) + '.' : 'Im Spiel bist du bei ' + klub + ', zuletzt warst du hier bei ' + a.verein + '.', w, passt ? passt.id : null);
  if (!x) return null; if (x === 'ab') return { id: a.id, ab: true }; if (x === 'selbe') return { id: a.id }; if (x === 'neu') return neuerPlatz();
  const k = P.karrieren.find(q => q.id === x); return { id: x, ab: neu.datum < k.datum };
}

/* ---------- Spielstand wechseln ---------- */
async function waehleKarriere(id, ohneStand) {
  App.P.aktiv = id; sichereProgramm(); Speicher.waehle(id);
  const l = async (k, sonst) => await Speicher.lies(k) || sonst;
  App.E = mitStandard(await l('einst', null)); anzeigeEinheit = App.E.gehaltEinheit; setzeFarben(); expertenSuche();
  [App.buch, App.deals, App.merk, App.lern, App.suchen, App.staende, App.kaderAlt, App.wechselWeg, App.ordner, App.training, App.planspiel, App.blind, App.erfolge, App.saison, App.fahrplan, App.tipps, App.taktik] = await Promise.all([l('buch', []), l('deals', {}), l('merk', {}), l('lern', null), l('suchen', []), l('staende', []), l('kader', []), l('wechsel', {}), l('ordner', []), l('training', {}), l('planspiel', null), l('blind', null), l('erfolge', {}), l('saison', {}), l('fahrplan', null), l('tipps', null), l('taktik', null)]);
  App.taktik = App.taktik ? tkPruefe(App.taktik) : null;
  Object.assign(App, { paket: null, K: null, db: { spieler: [], stichtag: null }, zeit: [], zeitDa: false, planErg: null, buchForm: null, vergleich: [], extra: new Set() }); App.plan.verkauf = []; App.verh.clear(); Scout.neu();
  if (ohneStand) return;
  const s = App.staende[App.staende.length - 1]; if (!s) { zeichneKopf(); zeichne(); return; }
  let p = null; for (let j = App.staende.length - 1; j >= 0 && !p; j--) try { const roh = await Speicher.liesRoh(standKey(App.staende[j].datum)); if (roh) p = new Paket(roh, App.P.kurs); } catch (e) { console.warn(e); }
  if (p) await nimmPaket(p); else { App.laden.fehler = { text: 'Die geladenen Spieler sind nicht mehr lesbar.', hinweis: 'Lade neu aus dem Spiel. Merkliste, Handelsbuch und Einstellungen sind noch da.', details: [] }; zeichneKopf(); zeichne(); }
}
async function loescheKarriere(id) {
  const { dateien } = await Speicher.liste(); for (const d of dateien) if (d.name.startsWith(id + '-')) await Speicher.loescheDatei(d.name);
  App.P.karrieren = App.P.karrieren.filter(k => k.id !== id); if (App.P.aktiv === id) App.P.aktiv = (App.P.karrieren[0] || {}).id || null; await sichereProgramm();
  if (App.P.aktiv) await waehleKarriere(App.P.aktiv); else { await waehleKarriere(null, true); zeichneKopf(); zeichne(); }
}

/* ---------- Neues Paket: Kader merken, rechnen, Verlauf holen ---------- */
async function nimmPaket(p, frisch) {
  App.paket = p; Scout.neu(); App.zeitDa = false; const E = App.E, liga = p.meineLiga();
  if (p.klub && E.verein !== p.klub.name) E.verein = p.klub.name; if (liga && E.liga !== liga) E.liga = liga; Speicher.schreib('einst', E);
  if (frisch) { const t = p.teile({ jugend: App.P.jugend, anzahl: 0 }); App.kaderAlt = App.kaderAlt.filter(k => k.datum < p.datum).concat(t.kader.length ? [{ datum: p.datum, saetze: t.kader.map(i => p.satz(i)), jugend: t.jugend.map(i => p.uid(i)) }] : []); App.kaderAlt = duenneKader(App.kaderAlt, App.staende.map(s => s.datum), 40); Speicher.schreib('kader', App.kaderAlt); }
  App.bereit = true; const selbst = App.laden.selbst; if (App.ansicht === 'daten' && frisch && !selbst) App.ansicht = 'start'; zeichneKopf(); zeichne();
  await rechne(true); const s = App.suchen.length ? Scout.pruefeSuchen(frisch) : 0, tp = frisch ? tippAufloesen() : 0;
  if (frisch) { const m = merkNeu(), t = [(selbst ? 'Von selbst geladen: ' + zahl(p.n) + ' Spieler, Stand ' : zahl(p.n) + ' Spieler geladen, Stand ') + datumText(p.datum)]; if (m) t.push(m === 1 ? 'eine Meldung auf deiner Merkliste' : m + ' Meldungen auf deiner Merkliste'); if (s) t.push(s === 1 ? 'ein neuer Treffer in deinen Suchen' : s + ' neue Treffer in deinen Suchen'); if (tp) t.push(tp === 1 ? 'ein Tipp aufgelöst' : tp + ' Tipps aufgelöst'); melde(t.join(' · ') + '.'); zeichneKopf(); if (App.ansicht === 'start') zeichne(); }
  hintergrund();
}
/* Was das Modell bekommt: alle bisherigen Kader und der heutige Markt */
function modellImporte() {
  const p = App.paket, t = p.teile({ jugend: App.P.jugend, anzahl: App.P.marktzahl, dabei: immerDabei() }), da = 'T00';
  const l = App.kaderAlt.filter(k => k.datum < p.datum).map(k => ({ id: 'k' + k.datum, typ: 'verein', datum: k.datum, erstellt: k.datum + da, saetze: k.saetze }));
  if (t.kader.length) l.push({ id: 'k' + p.datum, typ: 'verein', datum: p.datum, erstellt: p.datum + da, saetze: t.kader.map(i => p.satz(i)) });
  l.push({ id: 'm' + p.datum, typ: 'markt', datum: p.datum, erstellt: p.datum + 'T01', saetze: t.markt.map(i => p.satz(i)) }); App.jugend = t.jugend.length; return l;
}
function immerDabei() {
  const s = new Set(App.extra), u = id => { if (id && id[0] === 'u') s.add(+id.slice(1)); };
  for (const id in App.merk) u(id); for (const b of App.buch) u(b.spielerId); for (const k of App.kaderAlt) for (const d of k.saetze) s.add(+d.uid); for (const q of App.vergleich) u(q); if (App.planspiel) for (const q of App.planspiel.zu) u(q.id); return s;
}

/* ---------- Verlauf: frühere Stände, klein gemacht ---------- */
async function hintergrund() {
  const p = App.paket, ich = App.hinter = {}; await warteMs(400);
  const l = App.staende.filter(s => s.datum < p.datum).reverse();
  for (const s of l) {
    if (App.hinter !== ich) return; if (App.zeit.some(z => z.datum === s.datum)) continue;
    let roh; try { roh = await Speicher.liesRoh(standKey(s.datum)); } catch (e) { continue; } if (!roh || App.hinter !== ich) continue;
    App.zeit.push(verdichte(new Paket(roh, App.P.kurs))); App.zeit.sort((a, b) => a.datum < b.datum ? -1 : 1); await warteMs(30);
  }
  if (App.hinter !== ich) return; App.zeitDa = true; zeitFertig(); await lerneNebenbei(ich);
}
const ZEIT_SPALTEN = ['verein', 'vereinId', 'besitzer', 'besitzerId', 'liga', 'vertrag', 'gehalt'];   /* für die Nachrichten: wo war er, bis wann lief sein Vertrag? */
function verdichte(p) {
  p.mittel(0); const n = p.n, ord = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => p.uid(a) - p.uid(b)), z = { datum: p.datum, n, nAttr: p.nAttr, attrNr: p.attrNr, uid: new Uint32Array(n), wert: new Int32Array(n), min: new Int32Array(n), note: new Float32Array(n), mittel: new Float32Array(n), attr: new Uint8Array(n * p.nAttr), umfang: p.kopf.umfang, vereine: p.L.verein, ligen: p.L.liga };
  for (const k of ZEIT_SPALTEN) z[k] = new Int32Array(n);
  ord.forEach((i, j) => { z.uid[j] = p.uid(i); for (const k of ZEIT_SPALTEN) z[k][j] = p.S[k][i]; z.wert[j] = p.S.wert[i]; z.min[j] = p.S.min[i]; z.note[j] = p.S.note[i]; z.mittel[j] = p.guete[i]; z.attr.set(p.S.attr.subarray(i * p.nAttr, (i + 1) * p.nAttr), j * p.nAttr); });
  return z;
}
function zeitPlatz(z, uid) { let a = 0, b = z.n - 1; while (a <= b) { const m = (a + b) >> 1; if (z.uid[m] === uid) return m; if (z.uid[m] < uid) a = m + 1; else b = m - 1; } return -1; }
const zeitAttr = (z, j, k) => { const v = z.attr[j * z.nAttr + z.attrNr.get(k)]; return v > 0 ? klemme(Math.round(v / 5), 1, 20) : null; };
/* Alles, was über einen Spieler aus früheren Ständen bekannt ist, dazu der heutige Stand */
function zeitreihe(uid) {
  const p = App.paket, l = []; for (const z of App.zeit) { const j = zeitPlatz(z, uid); if (j < 0) continue; l.push({ d: z.datum, w: z.wert[j] < 0 ? null : Math.round(z.wert[j] * p.kurs), n: isNaN(z.note[j]) ? null : z.note[j], m: z.min[j], g: isNaN(z.mittel[j]) ? null : z.mittel[j], z, j }); }
  const i = p.platz(uid); if (i >= 0) l.push({ d: p.datum, w: p.wert(i), n: p.stat(i, 'note'), m: p.S.min[i], g: isNaN(p.mittel(i)) ? null : p.mittel(i), heute: true }); return l;
}
/* Vergleichsstand rund um ein Jahr zuvor, sonst der älteste ab drei Wochen Abstand */
function vergleichsStand(tageZurueck) { const p = App.paket, l = App.zeit.filter(z => tage(z.datum, p.datum) >= 21); if (!l.length) return null; return l.slice().sort((a, b) => Math.abs(tage(a.datum, p.datum) - tageZurueck) - Math.abs(tage(b.datum, p.datum) - tageZurueck))[0]; }
/* Verlauf des Marktwerts für die Kurve im Spielerblatt */
function ergaenzeVerlauf(p) {
  if (!p.uid || p.verlaufAus === App.zeit.length) return; const da = new Set(p.verlauf.map(v => v.d));
  for (const e of zeitreihe(+p.uid)) if (!da.has(e.d)) { const v = { d: e.d }; if (e.w != null) v.w = e.w; if (e.n != null) v.n = Math.round(e.n * 100) / 100; v.m = e.m; p.verlauf.push(v); }
  p.verlauf.sort((a, b) => a.d < b.d ? -1 : 1); p.verlaufAus = App.zeit.length;
}

/* ---------- Lernen: im Hintergrund, wenn genug Abstand zwischen zwei Ständen liegt ---------- */
async function lerneNebenbei(ich) {
  const p = App.paket; if (!App.E.lernen || !p) return;
  const stummel = App.staende.map(s => ({ id: 'm' + s.datum, typ: 'markt', datum: s.datum })), paare = lernPaare(stummel).slice(-2), daten = [...new Set(paare.flat())].sort(), key = lernSchluessel(daten.map(d => ({ id: 'm' + d, typ: 'markt', datum: d })), App.E) + rollenKennung();
  if (App.lern && App.lern.schluessel === key) return;
  if (!paare.length) { App.lern = { schluessel: key, n: 0, paare: [], aktiv: false, grund: 'import' }; Speicher.schreib('lern', App.lern); return; }
  App.lernt = true; zeichneKopf(); const importe = []; let dabei = new Set();
  try {
    for (const d of daten) { const q = d === p.datum ? p : new Paket(await Speicher.liesRoh(standKey(d)), App.P.kurs), t = q.teile({ jugend: true, anzahl: 9000, dabei }); dabei = new Set([...dabei, ...t.markt.map(i => q.uid(i))]); importe.push({ id: 'm' + d, typ: 'markt', datum: d, erstellt: d, saetze: t.markt.map(i => q.satz(i)) }); await warteMs(20); if (App.hinter !== ich) return; }
    const L = await lerne(importe, App.E, () => warteMs(5)); if (App.hinter !== ich) return;
    const vorher = App.lern && App.lern.aktiv; L.schluessel = key; App.lern = L; Speicher.schreib('lern', L); if (L.aktiv || vorher) await rechne(false);
  } catch (e) { console.warn(e); } finally { App.lernt = false; zeichneKopf(); if (App.ansicht === 'modell') zeichne(); }
}
