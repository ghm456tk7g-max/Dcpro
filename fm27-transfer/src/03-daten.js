/* ===================================================================
   03 · DATEN: Importe zusammenführen, doppelte Spieler erkennen
   =================================================================== */

const mitte = v => v == null ? null : Array.isArray(v) ? (v[0] + v[1]) / 2 : v;
const oben = v => v == null ? null : Array.isArray(v) ? v[1] : v;
const unten = v => v == null ? null : Array.isArray(v) ? v[0] : v;
const geoMitte = v => v == null ? null : Array.isArray(v) ? Math.sqrt(Math.max(v[0], 1) * Math.max(v[1], 1)) : v;
const tage = (a, b) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5;
const jahre = (a, b) => tage(a, b) / 365.25;
const klemme = (x, a, b) => x < a ? a : x > b ? b : x;

function sortiereImporte(importe) { return importe.slice().sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.erstellt < b.erstellt ? -1 : 1); }

/* Passt eine Zeile ohne gemeinsame ID zu einem vorhandenen Spieler gleichen Namens? */
function passtZu(p, d, datum) {
  if (p.uid && d.uid) return p.uid === d.uid ? 9 : -1;
  if (p.geb && d.geb) return p.geb === d.geb ? 8 : -1;
  let punkte = 0;
  if (p.alter != null && d.alter != null) { const e = p.alter + jahre(p.stand, datum); if (Math.abs(e - d.alter) > 1.3) return -1; punkte += 1; }
  if (p.nation && d.nation) { if (normName(p.nation).slice(0, 3) !== normName(d.nation).slice(0, 3)) return -1; punkte += 1; }
  if (p.verein && d.verein) { if (normName(p.verein) === normName(d.verein)) punkte += 3; else if (p.stand === datum) return -1; }
  if (p.pos && d.pos) { const a = (lesePosition(p.pos) || '').split(' ').map(x => x.slice(0, 2)), b = (lesePosition(d.pos) || '').split(' ').map(x => x.slice(0, 2)); if (!a.some(x => b.includes(x))) return -1; punkte += 1; }
  return punkte;
}

/* Alle Importe zeitlich geordnet zu einem Bestand zusammenführen.
   Neuere Angaben ersetzen ältere, fehlende Angaben löschen nichts. Ausnahme: ein Strich bei Verein, Leihe,
   Klausel oder Preisforderung heißt „gibt es nicht mehr“ (Feld leer im Datensatz). */
const OHNE_VEREIN = ['verein', 'vertrag', 'wert', 'forderung', 'klausel', 'leihe', 'unverkaeuflich'];
function fuehreZusammen(importe, einst) {
  const uid = new Map(), namen = new Map(), alle = [];
  const sortiert = sortiereImporte(importe);
  const letzterVerein = sortiert.filter(i => i.typ === 'verein').map(i => i.datum).pop() || null;
  let nr = 0, frisch = new Map(), tag = null;
  for (const imp of sortiert) {
    if (imp.datum !== tag) { tag = imp.datum; frisch = new Map(); }
    let doppelt = 0; const gesehen = new Set();
    for (const d of imp.saetze) {
      const nk = normName(d.name);
      let p = d.uid ? uid.get(d.uid) : null;
      if (!p) {
        let best = -1, eindeutig = true;
        for (const q of namen.get(nk) || []) { const x = passtZu(q, d, imp.datum); if (x > best) { best = x; p = q; eindeutig = true; } else if (x === best && x >= 0) eindeutig = false; }
        if (best < 0 || !eindeutig) p = null;
      }
      if (!p) {
        p = { id: d.uid ? 'u' + d.uid : 'n' + nk + '|' + (d.geb || (d.nation || '') + '#' + ((namen.get(nk) || []).length)), verlauf: [], eigen: false };
        p.nr = nr++; alle.push(p);
        if (!namen.has(nk)) namen.set(nk, []); namen.get(nk).push(p);
      } else if (gesehen.has(p)) doppelt++;
      if (d.uid && !uid.has(d.uid)) uid.set(d.uid, p);
      const gleich = p.stand === imp.datum; let neuK = frisch.get(p); if (!neuK) frisch.set(p, neuK = new Set());
      if (d.leer) for (const f of d.leer) { if (f === 'verein' && imp.typ === 'verein') continue; if (f === 'verein' && neuK.has('verein')) continue; for (const k of f === 'verein' ? OHNE_VEREIN : [f]) if (!neuK.has(k)) delete p[k]; }
      for (const k in d) {
        if (k === 'leer') continue; neuK.add(k);
        const neu = d[k];
        if (gleich && Array.isArray(neu) && k !== 'einw' && typeof p[k] === 'number') continue;   /* genauer Wert schlägt Spanne */
        p[k] = neu;
      }
      p.stand = imp.datum; gesehen.add(p);
      if (imp.typ === 'verein') { p.eigen = imp.datum === letzterVerein; if (!p.verein) p.verein = einst.verein; if (!d.liga && !p.liga) p.liga = einst.liga; }
      const v = p.verlauf[p.verlauf.length - 1];
      const e = v && v.d === imp.datum ? v : null;
      const h = e || { d: imp.datum };
      if (d.wert != null) h.w = geoMitte(d.wert); if (d.note != null) h.n = d.note; if (d.min != null) h.m = d.min;
      if (!e) p.verlauf.push(h);
    }
    /* Stand jedes eigenen Spielers merken: so lässt sich seine Leistung über die Zeit mit demselben Maßstab messen */
    if (imp.typ === 'verein') for (const p of gesehen) { p.alt = (p.alt || []).filter(a => a.stand !== imp.datum); p.alt.push(Object.assign({}, p, { alt: null, verlauf: [], pseudo: true, original: p })); }
    imp.doppelt = doppelt; imp.spieler = gesehen.size;
  }
  for (const p of alle) if (p.eigen && p.stand !== letzterVerein && !imVereinsimport(p, sortiert, letzterVerein)) p.eigen = false;
  return { spieler: alle, stichtag: sortiert.length ? sortiert[sortiert.length - 1].datum : null, letzterVerein };
}
function imVereinsimport(p, importe, datum) { return p.verlauf.some(v => v.d === datum) && importe.some(i => i.typ === 'verein' && i.datum === datum); }

/* Ligafaktor nachschlagen: eigene Eingabe → Tabelle → unbekannt */
const LIGA_INDEX = new Map();
for (const [n, f, a] of LIGEN) for (const x of [n].concat(a ? a.split('|') : [])) { const k = normKopf(x); if (!LIGA_INDEX.has(k)) LIGA_INDEX.set(k, { name: n, f }); }
function ligaFaktor(liga, einst) {
  if (!liga) return { f: LIGA_UNBEKANNT, bekannt: false, name: 'ohne Liga' };
  const k = normKopf(liga);
  if (einst.ligen && einst.ligen[k] != null) return { f: einst.ligen[k], bekannt: true, name: liga };
  const t = LIGA_INDEX.get(k);
  return t ? { f: t.f, bekannt: true, name: liga } : { f: LIGA_UNBEKANNT, bekannt: false, name: liga };
}
