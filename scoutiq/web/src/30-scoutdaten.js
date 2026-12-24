/* ===================================================================
   30 · SCOUT-DATEN: Felder, Prozentränge, Rollen-Eignung, Filter
   Rechnet direkt auf den Spalten aller Spieler, nicht nur auf denen im Bewertungsmodell.
   =================================================================== */
/* Kennzahlen: [Schlüssel, Name, kurz, Gruppe, Nachkommastellen, weniger ist besser] */
const KENNZAHLEN = [
  ['note', 'Durchschnittsnote', 'Note', 'Allgemein', 2],
  ['tore90', 'Tore/90', 'Tore', 'Abschluss', 2], ['nptore90', 'Tore ohne Elfmeter/90', 'Tore o. E.', 'Abschluss', 2], ['xg90', 'xG/90', 'xG', 'Abschluss', 2], ['npxg90', 'xG ohne Elfmeter/90', 'npxG', 'Abschluss', 2], ['plus90', 'Tore über Erwartung/90', 'Tore − xG', 'Abschluss', 2],
  ['schuss90', 'Schüsse/90', 'Schüsse', 'Abschluss', 1], ['stor90', 'Schüsse aufs Tor/90', 'aufs Tor', 'Abschluss', 1], ['storq', 'Schussgenauigkeit', 'aufs Tor %', 'Abschluss', 0], ['konv', 'Chancenverwertung', 'Verwertung %', 'Abschluss', 0], ['xgschuss', 'xG je Schuss', 'xG/Schuss', 'Abschluss', 2], ['fern90', 'Fernschüsse/90', 'Fernsch.', 'Abschluss', 1], ['abseits90', 'Abseits/90', 'Abseits', 'Abschluss', 1, 1],
  ['vorl90', 'Vorlagen/90', 'Vorlagen', 'Kreativität', 2], ['xa90', 'xA/90', 'xA', 'Kreativität', 2], ['beteiligt90', 'Torbeteiligungen/90', 'Tore + Vorl.', 'Kreativität', 2], ['npxgxa90', 'xG ohne Elfmeter + xA/90', 'npxG + xA', 'Kreativität', 2], ['kp90', 'Schlüsselpässe/90', 'Schl.pässe', 'Kreativität', 1], ['kpspiel90', 'Schlüsselpässe aus dem Spiel/90', 'Schl.p. Spiel', 'Kreativität', 1], ['chc90', 'Kreierte Chancen/90', 'Chancen', 'Kreativität', 2], ['fl90', 'Angekommene Flanken/90', 'Flanken', 'Kreativität', 1], ['flv90', 'Versuchte Flanken/90', 'Fl. vers.', 'Kreativität', 1], ['flq', 'Flankenquote', 'Flanken %', 'Kreativität', 0],
  ['drb90', 'Dribblings/90', 'Dribblings', 'Ball', 1], ['prog90', 'Progressive Pässe/90', 'Prog. Pässe', 'Ball', 1], ['pass90', 'Angekommene Pässe/90', 'Pässe', 'Ball', 0], ['passq', 'Passquote', 'Pässe %', 'Ball', 0], ['verl90', 'Ballverluste/90', 'Verluste', 'Ball', 1, 1], ['gefoult90', 'Wird gefoult/90', 'gefoult', 'Ball', 1],
  ['tck90', 'Tacklings/90', 'Tacklings', 'Defensive', 1], ['tckq', 'Tacklingquote', 'Tackl. %', 'Defensive', 0], ['tckw90', 'Wichtige Tacklings/90', 'wicht. Tackl.', 'Defensive', 2], ['int90', 'Abgefangene Bälle/90', 'abgefangen', 'Defensive', 1], ['klar90', 'Klärungen/90', 'Klärungen', 'Defensive', 1], ['blk90', 'Blocks/90', 'Blocks', 'Defensive', 2], ['sblk90', 'Geblockte Schüsse/90', 'Schüsse gebl.', 'Defensive', 2], ['def90', 'Defensivaktionen/90', 'Def.aktionen', 'Defensive', 1], ['kopf90', 'Gewonnene Kopfballduelle/90', 'Kopfb.', 'Defensive', 1], ['kopfq', 'Kopfballquote', 'Kopfb. %', 'Defensive', 0], ['kopfw90', 'Wichtige Kopfbälle/90', 'wicht. Kopfb.', 'Defensive', 2], ['gew90', 'Ballgewinne/90', 'Gewinne', 'Defensive', 1], ['press90', 'Erfolgreiches Pressing/90', 'Pressing', 'Defensive', 1], ['pressv90', 'Pressingversuche/90', 'Press. vers.', 'Defensive', 1], ['foul90', 'Fouls/90', 'Fouls', 'Defensive', 1, 1], ['gelb90', 'Gelbe Karten/90', 'Gelb', 'Defensive', 2, 1], ['rot90', 'Rote Karten/90', 'Rot', 'Defensive', 2, 1],
  ['km90', 'Kilometer/90', 'km', 'Athletik', 1], ['sprint90', 'Sprints/90', 'Sprints', 'Athletik', 1],
  ['xgp90', 'Verhinderte Tore (xG)/90', 'verh. Tore', 'Torwart', 2], ['svq', 'Paradenquote', 'Paraden %', 'Torwart', 0], ['xsvq', 'Erwartete Paradenquote', 'erw. Par. %', 'Torwart', 0], ['par90', 'Paraden/90', 'Paraden', 'Torwart', 1], ['gg90', 'Gegentore/90', 'Gegentore', 'Torwart', 2, 1], ['zn90', 'Zu null/90', 'zu null', 'Torwart', 2], ['elfq', 'Gehaltene Elfmeter', 'Elfm. geh. %', 'Torwart', 0]
];
const PROZENTIG = new Set(['storq', 'konv', 'flq', 'passq', 'tckq', 'kopfq', 'svq', 'xsvq', 'elfq']);
const STAT_GRUPPEN = ['Allgemein', 'Abschluss', 'Kreativität', 'Ball', 'Defensive', 'Athletik', 'Torwart'];
const REF_MINUTEN = 450;   /* ab so vielen Minuten zählt ein Spieler als Maßstab für Statistik */

const Scout = (() => {
  let p = null, namen = null, speicher = new Map(), ref = new Map(), reihenfolge = new Map(), modell = null;
  const FELDER_S = new Map(), dazu = f => { FELDER_S.set(f.k, f); return f; };
  const zahlen = (n, d) => v => komma(v, d == null ? 0 : d);
  /* ---------- Felder ---------- */
  dazu({ k: 'name', name: 'Name', kurz: 'Spieler', gr: 'Person', text: 1, b: 220 });
  dazu({ k: 'pos', name: 'Position', kurz: 'Position', gr: 'Person', text: 1, b: 128 });
  dazu({ k: 'alter', name: 'Alter', kurz: 'Alter', gr: 'Person', f: i => p.S.alter[i] < 0 ? NaN : p.S.alter[i], fmt: zahlen(), b: 58, jung: 1 });
  dazu({ k: 'nation', name: 'Nation', kurz: 'Nation', gr: 'Person', text: 1, liste: 'nation', b: 104 });
  dazu({ k: 'verein', name: 'Verein', kurz: 'Verein', gr: 'Person', text: 1, liste: 'verein', b: 150 });
  dazu({ k: 'liga', name: 'Liga', kurz: 'Liga', gr: 'Person', text: 1, liste: 'liga', b: 150 });
  dazu({ k: 'groesse', name: 'Größe', kurz: 'Größe', gr: 'Person', f: i => p.S.groesse[i] || NaN, fmt: v => zahl(v) + ' cm', b: 74, einheit: 'cm' });
  dazu({ k: 'fuss', name: 'Starker Fuß', kurz: 'Fuß', gr: 'Person', text: 1, b: 84 });
  dazu({ k: 'wert', name: 'Marktwert', kurz: 'Marktwert', gr: 'Geld und Vertrag', f: i => { const w = p.wert(i); return w == null ? NaN : w; }, fmt: geld, b: 104, geld: 1 });
  dazu({ k: 'gehalt', name: 'Gehalt', kurz: 'Gehalt', gr: 'Geld und Vertrag', f: i => { const w = p.gehalt(i); return w == null ? NaN : w; }, fmt: v => gehaltText(v), b: 96, geld: 2 });
  dazu({ k: 'rest', name: 'Restvertrag in Jahren', kurz: 'Vertrag bis', gr: 'Geld und Vertrag', f: i => { const v = p.S.vertrag[i]; return v ? Math.max(0, jahre(p.datum, datumAusZahl(v))) : NaN; }, fmt: v => komma(v, 1) + ' J.', zeig: i => p.S.vertrag[i] ? datumText(datumAusZahl(p.S.vertrag[i])) : '–', b: 96, einheit: 'Jahre', d: 1 });
  dazu({ k: 'min', name: 'Minuten', kurz: 'Minuten', gr: 'Einsätze', f: i => p.S.min[i], fmt: zahl, b: 76 });
  dazu({ k: 'starts', name: 'Startelf', kurz: 'Startelf', gr: 'Einsätze', f: i => p.S.starts[i], fmt: zahl, b: 72 });
  dazu({ k: 'einw', name: 'Einwechslungen', kurz: 'Einw.', gr: 'Einsätze', f: i => p.S.einw[i], fmt: zahl, b: 60 });
  dazu({ k: 'xgpsum', name: 'Verhinderte Tore (xG), ganze Saison', kurz: 'verh. Tore ges.', gr: 'Einsätze', f: i => p.S.xgp90 && p.S.min[i] ? p.S.xgp90[i] * p.S.min[i] / 90 : NaN, fmt: zahlen(0, 1), b: 116, d: 1 });
  for (const [k, n, s] of [['tore', 'Tore', 'Tore'], ['vorlagen', 'Vorlagen', 'Vorl.'], ['motm', 'Spieler des Spiels', 'Sp. d. Sp.'], ['gelb', 'Gelbe Karten', 'Gelb'], ['rot', 'Rote Karten', 'Rot']]) dazu({ k, name: n + ' (Saison)', kurz: s, gr: 'Einsätze', f: i => p.S.min[i] ? p.S[k][i] : NaN, fmt: zahl, b: 64 });
  const m = (k, name, kurz, f, fmt, b, o) => dazu(Object.assign({ k, name, kurz, gr: 'Bewertung', f: i => { const q = modellZu(i); const v = q && f(q); return v == null ? NaN : v; }, fmt, b, modell: 1 }, o));
  m('L', 'Leistung (Rang im Modell)', 'Leistung', q => q.$.L, zahl, 78); m('fair', 'Fairer Wert', 'Fairer Wert', q => q.$.fair, geld, 104, { geld: 1 });
  m('unter', 'Marktwert gegen fairen Wert', 'gegen fair', q => q.$.fair && q.$.wert ? q.$.wert / q.$.fair - 1 : null, v => prozentV(v), 88, { neg: 1 });
  m('preis', 'Voraussichtlicher Preis', 'Preis', q => q.$.k && q.$.k.preis, v => v === 0 ? 'frei' : geld(v), 100, { geld: 1 }); m('erw', 'Erwarteter Gewinn', 'Erw. Gewinn', q => q.$.k && q.$.k.erwartet, geldV, 112, { geld: 1 });
  dazu({ k: 'swert', name: 'Saisonwertung (Rang 0 bis 100, alle Ligen)', kurz: 'Saisonwertung', gr: 'Bewertung', f: i => saisonWert(i), fmt: zahlen(), b: 112 });
  dazu({ k: 'mittel', name: 'Schnitt aller Attribute', kurz: 'Attr.-Schnitt', gr: 'Bewertung', f: i => p.mittel(i), fmt: zahlen(0, 1), b: 88, d: 1 });
  dazu({ k: 'beste', name: 'Eignung in seiner besten Rolle', kurz: 'Beste Rolle', gr: 'Bewertung', f: i => besteRolle(i).e, fmt: zahlen(0, 1), b: 176, d: 1, zeig: i => { const r = besteRolle(i); return isNaN(r.e) ? '–' : [h('b', null, komma(r.e, 1)), h('span', { class: 'u' }, r.n)]; } });
  dazu({ k: 'talent', name: 'Talentwert (0 bis 100, bis 23 Jahre)', kurz: 'Talent', gr: 'Talent', talent: 1, f: i => Talent.wert(i), fmt: zahlen(), b: 78 });
  dazu({ k: 'tplatz', name: 'Platz im Jahrgang (bis 23 Jahre)', kurz: 'Platz', gr: 'Talent', talent: 1, f: i => { const r = isNaN(Talent.wert(i)) ? null : Talent.rang(i); return r ? r.platz : NaN; }, fmt: zahlen(), b: 70 });
  dazu({ k: 'mit24', name: 'Eignung mit 24 (Prognose)', kurz: 'Mit 24', gr: 'Talent', talent: 1, f: i => Talent.mit24(i), fmt: zahlen(0, 1), b: 78, d: 1 });
  let einst = null; const damals = i => { if (einst === null) { const z = vergleichsStand(365); einst = z ? { z, w: new Float64Array(p.n).fill(NaN), g: new Float64Array(p.n).fill(NaN) } : 0; if (einst) for (let i = 0; i < p.n; i++) { const j = zeitPlatz(z, p.uid(i)); if (j >= 0) { einst.g[i] = z.mittel[j]; if (z.wert[j] > 0) einst.w[i] = z.wert[j]; } } } return einst; };
  dazu({ k: 'dAttr', name: 'Attribute besser geworden um', kurz: 'Attribute ±', gr: 'Entwicklung', zeit: 1, f: i => damals() ? p.mittel(i) - einst.g[i] : NaN, fmt: v => (v > .004 ? '+' : v < -.004 ? '−' : '') + komma(Math.abs(v), 2), b: 94, d: 2 });
  dazu({ k: 'dWert', name: 'Marktwert gestiegen um (%)', kurz: 'Marktwert ±', gr: 'Entwicklung', zeit: 1, f: i => damals() && p.S.wert[i] > 0 ? 100 * (p.S.wert[i] / einst.w[i] - 1) : NaN, fmt: v => prozentV(v / 100), b: 98, einheit: '%' });
  for (const [k, name, kurz, gr, d, neg] of KENNZAHLEN) dazu({ k, name, kurz, gr, stat: 1, d, neg, f: i => p.S[k] ? p.S[k][i] : NaN, fmt: v => komma(v, d) + (PROZENTIG.has(k) ? ' %' : ''), b: Math.max(74, kurz.length * 7.4 + 26) });
  for (const f of FELDER) if (f.attr) dazu({ k: f.key, name: f.name, kurz: f.name.length > 13 ? f.name.slice(0, 12) + '.' : f.name, gr: f.bereich.replace('Attribute: ', 'Attribute '), attr: 1, f: i => { const v = p.attr(i, f.key); return v == null ? NaN : v; }, fmt: zahl, b: Math.max(66, Math.min(f.name.length, 13) * 7.2 + 24) });
  function rollenFelder() {
    for (const [k, f] of FELDER_S) if (f.rolle) FELDER_S.delete(k);
    for (const g of GRUPPEN) for (const r of SROLLEN[g]) dazu({ k: r.k, name: 'Eignung ' + r.n + (r.n === GRUPPE_NAME[g] ? '' : ' (' + g + ')'), kurz: r.n, gr: (r.mehr ? 'Weitere Rollen ' : 'Rollen ') + GRUPPE_NAME[g], rolle: r, f: i => p.gruppen[i] >> GRUPPEN.indexOf(g) & 1 ? eignung(i, r) : NaN, fmt: zahlen(0, 1), b: Math.max(96, Math.min(190, r.n.length * 7.4 + 24)), d: 1 });
  }
  rollenFelder();

  const feld = k => FELDER_S.get(k);
  function werte(k) { let w = speicher.get(k); if (!w) { const f = feld(k).f; w = new Float64Array(p.n); for (let i = 0; i < p.n; i++) w[i] = f(i); speicher.set(k, w); } return w; }
  function talentNeu() { Talent.neu(); for (const f of FELDER_S.values()) if (f.talent) { speicher.delete(f.k); for (const k of [...ref.keys()]) if (k.startsWith(f.k + '|')) ref.delete(k); } }
  /* Spieler im Bewertungsmodell zu einer Zeile */
  function modellZu(i) { if (!modell) { modell = new Map(); if (App.K && !App.K.leer) for (const q of App.K.spieler) if (q.stand === App.K.stichtag) modell.set(q.id, q); } return modell.get(p.id(i)); }

  /* ---------- Eignung für eine Rolle: gewichtetes Mittel der Attribute, 1 bis 20 ---------- */
  const rollenPlan = new Map();
  function plan(r) { let q = rollenPlan.get(r.k); if (!q || q.p !== p) { const e = Object.entries(r.a).filter(([a]) => p.attrNr.has(a)); q = { p, nr: e.map(([a]) => p.attrNr.get(a)), w: e.map(x => x[1]), sum: e.reduce((s, x) => s + x[1], 0) }; rollenPlan.set(r.k, q); } return q; }
  function eignung(i, r) { const q = plan(r), A = p.S.attr, o = i * p.nAttr; let s = 0; for (let n = 0; n < q.nr.length; n++) { const v = A[o + q.nr[n]]; if (!v) return NaN; s += q.w[n] * v; } return s / q.sum / 5; }
  /* „bits“: nur diese Gruppen, sonst die, die er beherrscht */
  function besteRolle(i, bits) { let e = NaN, w = null; const b = bits == null ? p.gruppen[i] : bits; for (let g = 0; g < 8; g++) if (b >> g & 1) for (const r of HROLLEN[GRUPPEN[g]]) { const x = eignung(i, r); if (!isNaN(x) && !(x <= e)) { e = x; w = r; } } return { e, r: w, n: w ? w.n : '', g: w ? w.g : null }; }

  /* ---------- Prozentrang: gegen Spieler mit derselben stärksten Position ---------- */
  function vergleich(k, g, liga) {
    const key = k + '|' + g + '|' + (liga || ''); let s = ref.get(key); if (s) return s;
    const w = werte(k), stat = feld(k).stat, mi = p.S.min, H = p.haupt, L = p.S.liga, sammle = ab => { const l = []; for (let i = 0; i < p.n; i++) if (H[i] === g && (!liga || L[i] === liga) && (!stat || mi[i] >= ab) && !isNaN(w[i])) l.push(w[i]); return l; };
    let l = sammle(REF_MINUTEN); if (stat && l.length < 20) l = sammle(1); s = Float64Array.from(l).sort(); ref.set(key, s); return s;
  }
  function rang(k, i, liga) { const g = p.haupt[i]; if (g > 7) return null; const v = werte(k)[i]; if (isNaN(v)) return null; const s = vergleich(k, g, liga ? p.S.liga[i] : 0); if (s.length < 8) return null; const q = rangAnteil(s, v); return 100 * (feld(k).neg ? 1 - q : q); }

  /* ---------- Namen ---------- */
  function normNamen() { if (!namen) { namen = new Array(p.n); for (let i = 0; i < p.n; i++) namen[i] = normName(p.name[i]); } return namen; }
  function nachName(t, anzahl) {
    const N = normNamen(), w = t.split(' ').filter(Boolean), l = []; for (let i = 0; i < p.n; i++) { const n = N[i]; let ok = true, a = 0; for (const x of w) { const j = n.indexOf(x); if (j < 0) { ok = false; break; } a += j === 0 || n[j - 1] === ' ' ? 2 : 0; } if (ok) l.push([a, p.S.wert[i], i]); }
    return l.sort((x, y) => y[0] - x[0] || y[1] - x[1]).slice(0, anzahl).map(x => x[2]);
  }

  /* ---------- Filter ---------- */
  const LEER = { text: '', pos: [], nurHaupt: false, rolle: '', aMin: null, aMax: null, wMin: null, wMax: null, gMax: null, vertrag: '', minMin: null, ligen: [], nationen: [], fuss: '', grMin: null, grMax: null, vereinslos: false, eigene: false, leihe: false, merk: '', regeln: [] };
  function filtere(F) {
    const n = p.n, S = p.S, ja = new Uint8Array(n).fill(1), nimm = f => { for (let i = 0; i < n; i++) if (ja[i] && !f(i)) ja[i] = 0; };
    if (!F.eigene && p.klub) nimm(i => !p.mein(i));
    if (F.pos.length) { let b = 0; for (const j of F.pos) b |= 1 << j | (j === 3 ? 2 : 0); if (F.nurHaupt) nimm(i => p.hauptPos[i] < 15 && b >> p.hauptPos[i] & 1); else nimm(i => p.posBits[i] & b); }
    if (F.merk) nimm(i => { const m = App.merk[p.id(i)]; return !!m && (F.merk === '*' || (m.ordner || '') === F.merk.slice(2)); });
    if (F.rolle && feld(F.rolle)) { const w = werte(F.rolle); nimm(i => !isNaN(w[i])); }
    if (F.aMin != null) nimm(i => S.alter[i] >= F.aMin); if (F.aMax != null) nimm(i => S.alter[i] >= 0 && S.alter[i] <= F.aMax);
    if (F.wMin != null) { const w = werte('wert'); nimm(i => w[i] >= F.wMin); } if (F.wMax != null) { const w = werte('wert'); nimm(i => w[i] <= F.wMax || S.verein[i] === 0); }
    if (F.gMax != null) { const w = werte('gehalt'); nimm(i => !(w[i] > F.gMax)); }
    if (F.vertrag) { const bis = zahlAusDatum(plusJahre(p.datum, +F.vertrag / 12)); nimm(i => S.verein[i] === 0 || S.vertrag[i] > 0 && S.vertrag[i] <= bis); }
    if (F.minMin) nimm(i => S.min[i] >= F.minMin);
    for (const [k, l] of [['liga', F.ligen], ['nation', F.nationen]]) if (l.length) { const s = new Set(l.map(x => p.L[k].indexOf(x)).filter(x => x > 0)); nimm(i => s.has(S[k][i])); }
    if (F.fuss) nimm(i => { const f = p.fuss(i); return f === F.fuss || f === 'Beidfüßig'; });
    if (F.grMin != null) nimm(i => S.groesse[i] >= F.grMin); if (F.grMax != null) nimm(i => S.groesse[i] > 0 && S.groesse[i] <= F.grMax);
    if (F.vereinslos) nimm(i => S.verein[i] === 0); if (F.leihe) nimm(i => !p.geliehen(i));
    for (const r of F.regeln) { if (!feld(r.k) || r.w == null) continue; if (r.art === 'rang') nimm(i => { const q = rang(r.k, i); return q != null && (r.op === '<' ? q <= r.w : q >= r.w); }); else { const w = werte(r.k), x = feld(r.k).k === 'unter' ? r.w / 100 : r.w; nimm(r.op === '<' ? i => w[i] <= x : i => w[i] >= x); } }
    if (F.text) { const N = normNamen(), t = normName(F.text).split(' ').filter(Boolean), vn = p.L.verein.map(normName); nimm(i => t.every(x => N[i].includes(x) || vn[S.verein[i]].includes(x))); }
    let z = 0; for (let i = 0; i < n; i++) z += ja[i]; const l = new Uint32Array(z); z = 0; for (let i = 0; i < n; i++) if (ja[i]) l[z++] = i; return l;
  }
  /* Fehlende Werte stehen beim Sortieren immer unten */
  function sortiere(l, k, r) {
    const f = feld(k), w = f && f.text ? ordnung(k) : werte(k); return l.sort((a, b) => { const x = w[a], y = w[b], nx = isNaN(x) || x === Infinity, ny = isNaN(y) || y === Infinity; return nx || ny ? nx - ny || a - b : x === y ? a - b : r * (x - y); });
  }
  function ordnung(k) {
    let o = reihenfolge.get(k); if (o) return o; const c = new Intl.Collator('de'), n = p.n; o = new Float64Array(n);
    const t = feld(k).liste ? p.L[feld(k).liste] : k === 'name' ? p.name : null;
    if (feld(k).liste) { const r = new Float64Array(t.length); t.map((x, i) => i).sort((a, b) => c.compare(t[a], t[b])).forEach((i, j) => { r[i] = t[i] ? j : Infinity; }); for (let i = 0; i < n; i++) o[i] = r[p.S[k][i]]; }
    else if (k === 'name') Array.from({ length: n }, (_, i) => i).sort((a, b) => c.compare(t[a], t[b])).forEach((i, j) => { o[i] = j; });
    else if (k === 'pos') for (let i = 0; i < n; i++) o[i] = p.haupt[i] > 7 ? Infinity : p.haupt[i];
    else for (let i = 0; i < n; i++) o[i] = ['Links', 'Rechts', 'Beidfüßig'].indexOf(p.fuss(i)) + 1 || Infinity;
    reihenfolge.set(k, o); return o;
  }

  /* ---------- Gespeicherte Suchen ---------- */
  function pruefeSuchen(frisch) {
    let neu = 0; for (const s of App.suchen) { const l = Array.from(filtere(Object.assign({}, LEER, s.F)), i => p.uid(i)); if (s.stand !== p.datum && frisch) { const alt = new Set(s.bekannt || []); s.treffer = l.length; const n = s.stand ? l.filter(u => !alt.has(u)) : []; s.neuListe = n.slice(0, 400); s.neu = n.length; s.bekannt = l.slice(0, 20000); s.stand = p.datum; } else s.treffer = l.length; neu += s.neu || 0; }
    Speicher.schreib('suchen', App.suchen); return neu;
  }
  return {
    LEER, feld, get felder() { const l = [...FELDER_S.values()]; return experte() ? l.filter(f => !attrFeld(f)) : l; }, werte, rang, vergleich, eignung, besteRolle, nachName, filtere, sortiere, modellZu, pruefeSuchen,
    neu() { p = App.paket; Talent.neu(); namen = null; einst = null; modell = null; speicher = new Map(); ref = new Map(); reihenfolge = new Map(); this.alles = true; },
    rollenNeu() { talentNeu(); rollenFelder(); rollenPlan.clear(); for (const k of [...speicher.keys()]) if (k === 'beste' || k.startsWith('r_')) speicher.delete(k); for (const k of [...ref.keys()]) if (k.startsWith('beste|') || k.startsWith('r_')) ref.delete(k); this.alles = true; },
    modellNeu() { modell = null; talentNeu(); for (const f of FELDER_S.values()) if (f.modell) speicher.delete(f.k); this.alles = false; }, alles: true,
    zeitNeu() { einst = null; talentNeu(); for (const f of FELDER_S.values()) if (f.zeit) speicher.delete(f.k); }, get damals() { return damals(0) ? einst.z.datum : null; },
    auffrischen() { if (this.zeig) this.zeig(); }
  };
})();
