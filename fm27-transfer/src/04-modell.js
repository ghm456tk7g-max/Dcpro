/* ===================================================================
   04 · MODELL: Leistung → fairer Wert → Verkaufspreis → Gewinn
   Rechenwerte eines Spielers liegen in p.$ und werden nie gespeichert.
   =================================================================== */

const HORIZONTE = [1, 2, 3];
const K_VERGLEICH = 18;
const KAPPA = 8;                   /* so stark zieht die Preisformel am Mittel der Vergleichsspieler */
const MIN_REFERENZ = 450;          /* Minuten, ab denen ein Spieler als Maßstab für Statistik dient */
const AUFHOLEN = { v: .10, r: .40, o: .70 };  /* Anteil einer Fehlbewertung, der pro Jahr verschwindet */
const JAHRGANG = .3;               /* vorsichtig/optimistisch: ± 0,3 Streuungen, rund 12 Plätze von 100 im Jahrgang */

/* ---------- kleine Statistik ---------- */
function rangAnteil(sortiert, x) {   /* Anteil kleinerer Werte, Gleichstände halb */
  let a = 0, b = sortiert.length; if (!b) return .5;
  let l = 0, r = b; while (l < r) { const m = (l + r) >> 1; if (sortiert[m] < x) l = m + 1; else r = m; } a = l;
  r = b; while (l < r) { const m = (l + r) >> 1; if (sortiert[m] <= x) l = m + 1; else r = m; }
  return (a + l) / 2 / b;
}
function quantil(sortiert, q) { const n = sortiert.length; if (!n) return NaN; const i = klemme(q, 0, 1) * (n - 1), a = Math.floor(i); return sortiert[a] + (sortiert[Math.min(a + 1, n - 1)] - sortiert[a]) * (i - a); }
function schnitt(a) { let s = 0; for (const x of a) s += x; return a.length ? s / a.length : NaN; }
function streuung(a) { const m = schnitt(a); let s = 0; for (const x of a) s += (x - m) * (x - m); return a.length > 1 ? Math.sqrt(s / (a.length - 1)) : NaN; }
function median(a) { return quantil(Float64Array.from(a).sort(), .5); }
function loeseGleichung(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    if (Math.abs(A[i][i]) < 1e-12) continue;
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = Math.abs(A[i][i]) < 1e-12 ? 0 : s / A[i][i]; }
  return x;
}

/* ===== Schritt A: Grunddaten je Spieler ===== */
function grunddaten(spieler, E, stichtag) {
  for (const p of spieler) {
    const x = p.$ = { g: {} };
    const pos = lesePosition(p.pos || '');
    x.pos = {}; if (pos) for (const t of pos.split(' ')) { const [g, s] = t.split(':'); x.pos[g] = s; }
    x.gruppen = Object.keys(x.pos);
    x.alter = p.geb ? jahre(p.geb, stichtag) : p.alter != null ? p.alter + .5 + jahre(p.stand, stichtag) : null;
    x.liga = ligaFaktor(p.liga, E);
    x.vereinslos = !p.verein || /^(vereinslos|free agent|ohne verein|kein verein|-)$/i.test(p.verein.trim());
    x.rest = p.vertrag ? Math.max(0, jahre(stichtag, p.vertrag)) : null;
    x.wert = p.wert == null ? null : geoMitte(p.wert);
    x.min = p.min; x.minGeschaetzt = false;
    if (x.min == null && p.starts != null) { x.min = p.starts * 82 + (p.einw || 0) * 22; x.minGeschaetzt = true; }
    x.n90 = x.min == null ? null : x.min / 90;
  }
}
function statistikWert(p, key) {
  if (p[key] != null) return p[key];
  const s = SUMMEN_ZU[key]; if (!s || !p.$.n90 || p.$.n90 < 1) return null;
  return p[s] != null ? p[s] / p.$.n90 : null;
}
const SUMMEN_ZU = {}; for (const f of FELDER) if (f.ziel) SUMMEN_ZU[f.ziel] = f.key;

/* ===== Schritt B: Leistung als Prozentrang je Position und Rolle ===== */
function leistung(spieler, E) {
  const M = {};
  const k = Math.max(0, E.glaettung);
  for (const g of GRUPPEN) {
    const mit = spieler.filter(p => p.$.pos[g]);
    const n = mit.length; const G = M[g] = { mit, n, stat: {}, attr: {}, idx: new Map() };
    mit.forEach((p, i) => G.idx.set(p, i));
    if (!n) continue;
    const statKeys = new Set(), attrKeys = new Set();
    for (const r of ROLLEN[g]) { Object.keys(r.s).forEach(x => statKeys.add(x)); Object.keys(r.a).forEach(x => attrKeys.add(x)); }
    /* Statistik: glätten → Ligafaktor → Prozentrang */
    for (const key of statKeys) {
      const f = FELD[key];
      const roh = new Float64Array(n).fill(NaN); let da = 0;
      for (let i = 0; i < n; i++) { const w = statistikWert(mit[i], key); if (w != null) { roh[i] = w; da++; } }
      if (!da) continue;
      let ref = []; for (let i = 0; i < n; i++) if (!isNaN(roh[i]) && mit[i].$.min >= MIN_REFERENZ) ref.push(i);
      if (ref.length < 20) { ref = []; for (let i = 0; i < n; i++) if (!isNaN(roh[i])) ref.push(i); }
      const alleM = schnitt(ref.map(i => roh[i]));
      const proLiga = new Map(); for (const i of ref) { const l = mit[i].$.liga.name; if (!proLiga.has(l)) proLiga.set(l, []); proLiga.get(l).push(roh[i]); }
      const mLiga = new Map(); for (const [l, a] of proLiga) if (a.length >= 12) mLiga.set(l, schnitt(a));
      const adj = new Float64Array(n).fill(NaN), glatt = new Float64Array(n).fill(NaN);
      for (let i = 0; i < n; i++) {
        if (isNaN(roh[i])) continue;
        const x = mit[i].$, m = mLiga.has(x.liga.name) ? mLiga.get(x.liga.name) : alleM;
        const n90 = x.n90 == null ? k : x.n90;
        glatt[i] = n90 + k > 0 ? (n90 * roh[i] + k * m) / (n90 + k) : roh[i];
        const lf = 1 - f.lig * (1 - x.liga.f);
        /* schwächere Liga: gute Werte zählen weniger, schlechte mehr */
        adj[i] = (f.neg ? glatt[i] > 0 : glatt[i] >= 0) ? (f.neg ? glatt[i] / lf : glatt[i] * lf) : glatt[i] / lf;
      }
      const sort = Float64Array.from(ref.map(i => adj[i])).sort();
      const pct = new Float32Array(n).fill(NaN);
      for (let i = 0; i < n; i++) if (!isNaN(adj[i])) { const q = rangAnteil(sort, adj[i]); pct[i] = 100 * (f.neg ? 1 - q : q); }
      G.stat[key] = { roh, glatt, adj, pct, ref: ref.length, mLiga, alleM };
    }
    for (const key of attrKeys) {
      const w = new Float64Array(n).fill(NaN); const s = [];
      for (let i = 0; i < n; i++) { const v = mit[i][key]; if (v != null) { w[i] = mitte(v); s.push(w[i]); } }
      if (!s.length) continue;
      const sort = Float64Array.from(s).sort(); const pct = new Float32Array(n).fill(NaN);
      for (let i = 0; i < n; i++) if (!isNaN(w[i])) pct[i] = 100 * rangAnteil(sort, w[i]);
      G.attr[key] = { w, pct };
    }
    /* Rollenwerte */
    const rollen = ROLLEN[g].map(r => {
      const S = new Float32Array(n).fill(NaN), A = new Float32Array(n).fill(NaN), C = new Float32Array(n).fill(NaN);
      const sG = Object.entries(r.s), aG = Object.entries(r.a);
      const sSum = sG.reduce((a, b) => a + b[1], 0), aSum = aG.reduce((a, b) => a + b[1], 0);
      const covS = new Float32Array(n), covA = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let z = 0, w = 0;
        for (const [key, gew] of sG) { const q = G.stat[key]; if (q && !isNaN(q.pct[i])) { z += gew * q.pct[i]; w += gew; } }
        covS[i] = w / sSum; if (covS[i] >= .35) S[i] = z / w;
        z = 0; w = 0;
        for (const [key, gew] of aG) { const q = G.attr[key]; if (q && !isNaN(q.pct[i])) { z += gew * q.pct[i]; w += gew; } }
        covA[i] = w / aSum; if (covA[i] >= .5) A[i] = z / w;
        const x = mit[i].$, n90 = x.n90 == null ? k : x.n90;
        const r90 = n90 + k > 0 ? n90 / (n90 + k) : 1;
        const gS = isNaN(S[i]) ? 0 : E.gewStat * r90 * covS[i], gA = isNaN(A[i]) ? 0 : E.gewAttr * covA[i];
        if (gS + gA > 0 && (gA > 0 || n90 >= 3)) C[i] = ((gS ? gS * S[i] : 0) + (gA ? gA * A[i] : 0)) / (gS + gA);
      }
      const gute = []; for (let i = 0; i < n; i++) if (!isNaN(C[i])) gute.push(C[i]);
      const sort = Float64Array.from(gute).sort();
      return { r, S, A, C, covS, covA, sort, m: schnitt(gute), sd: Math.max(streuung(gute) || 1, 1e-6) };
    });
    G.rollen = rollen;
    const Zr = new Float64Array(n).fill(NaN); const beste = new Int8Array(n).fill(-1);
    for (let i = 0; i < n; i++) rollen.forEach((q, j) => { if (isNaN(q.C[i])) return; const z = (q.C[i] - q.m) / q.sd; if (isNaN(Zr[i]) || z > Zr[i]) { Zr[i] = z; beste[i] = j; } });
    const gueltig = Array.from(Zr).filter(z => !isNaN(z)), sort = Float64Array.from(gueltig).sort();
    const m = schnitt(gueltig), sd = streuung(gueltig) || 1;
    G.bewertet = gueltig.length;
    for (let i = 0; i < n; i++) {
      if (isNaN(Zr[i])) continue;
      const q = rollen[beste[i]];
      mit[i].$.g[g] = { L: 100 * rangAnteil(sort, Zr[i]), z: klemme((Zr[i] - m) / sd, -3, 3), rolle: q.r.n, covS: q.covS[i], covA: q.covA[i], S: q.S[i], A: q.A[i], i };
    }
  }
  for (const p of spieler) {
    const x = p.$; let b = null;
    for (const g of x.gruppen) if (x.g[g] && (!b || x.g[g].L > x.g[b].L + 1e-9)) b = g;
    x.haupt = b || x.gruppen[0] || null;
    x.L = b ? x.g[b].L : null; x.z = b ? x.g[b].z : null; x.rolle = b ? x.g[b].rolle : null;
  }
  return M;
}
/* Prozentrang eines Spielers in einer bestimmten Rolle */
function rollenRang(M, p, g, rollenName) {
  const G = M[g]; if (!G || !G.rollen) return null;
  const i = G.idx.get(p); if (i == null) return null;
  const q = G.rollen.find(r => r.r.n === rollenName); if (!q || isNaN(q.C[i])) return null;
  return 100 * rangAnteil(q.sort, q.C[i]);
}

/* ===== Schritt C: Eigener Kader und Spielzeit ===== */
function stammelf(eigene, E) {
  const pl = plaetze(E.formation); const paare = [];
  for (const p of eigene) for (const s of pl) { const q = p.$.g[s.g]; if (q && p.$.pos[s.g].includes(s.s)) paare.push([q.L, p, s]); }
  paare.sort((a, b) => b[0] - a[0]);
  const besetzt = new Map(), weg = new Set();
  for (const [, p, s] of paare) if (!besetzt.has(s.nr) && !weg.has(p)) { besetzt.set(s.nr, p); weg.add(p); }
  /* offene Plätze: Seite außer Acht lassen */
  for (const s of pl) if (!besetzt.has(s.nr)) { const p = eigene.filter(q => !weg.has(q) && q.$.g[s.g]).sort((a, b) => b.$.g[s.g].L - a.$.g[s.g].L)[0]; if (p) { besetzt.set(s.nr, p); weg.add(p); } }
  const typen = {};
  for (const s of pl) { const t = typen[s.typ] = typen[s.typ] || { typ: s.typ, g: s.g, s: s.s, stamm: [], n: 0 }; t.n++; const p = besetzt.get(s.nr); if (p) t.stamm.push(p); }
  for (const t of Object.values(typen)) {
    t.stamm.sort((a, b) => b.$.g[t.g].L - a.$.g[t.g].L);
    t.bank = eigene.filter(p => !weg.has(p) && p.$.g[t.g] && p.$.pos[t.g].includes(t.s)).sort((a, b) => b.$.g[t.g].L - a.$.g[t.g].L);
  }
  return { plaetze: pl, besetzt, typen, stamm: weg };
}
const logistisch = x => 1 / (1 + Math.exp(-x));
function spielzeitCheck(p, elf, eigene) {
  if (!eigene.length) return null;
  const x = p.$; let best = null;
  for (const t of Object.values(elf.typen)) {
    const q = x.g[t.g]; if (!q || !x.pos[t.g].includes(t.s)) continue;
    let anteil, gegner = null, art;
    if (t.stamm.length < t.n) { anteil = .9; art = 'frei'; }
    else if (elf.stamm.has(p) && t.stamm.includes(p)) { gegner = t.bank[0] || null; anteil = gegner ? Math.max(.6, .05 + .87 * logistisch((q.L - gegner.$.g[t.g].L) / 8)) : .92; art = 'stamm'; }
    else { gegner = t.stamm[t.stamm.length - 1]; anteil = .05 + .87 * logistisch((q.L - gegner.$.g[t.g].L) / 8); art = 'duell'; }
    if (!best || anteil > best.anteil) best = { anteil, typ: t.typ, g: t.g, gegner, art, eigen: q.L, gegnerL: gegner ? gegner.$.g[t.g].L : null };
  }
  return best || { anteil: .05, typ: null, g: null, gegner: null, art: 'keinPlatz' };
}

/* ===== Schritt D: Marktpreise lernen =====
   Regression je Position: ln(Marktwert) aus Leistung, Alter, Liga, Vertrag.
   Sie liefert die Umrechnung, mit der Vergleichsspieler angeglichen werden. */
const KNOTEN = [19, 21, 24, 27, 30, 33];
function alterBasis(a, aus) { aus.push(a - 24); for (const k of KNOTEN) aus.push(Math.max(0, a - k)); }
function merkmale(z, a, lnF, rest) { const v = [1, z, Math.max(0, z - 1), lnF, Math.min(rest, 1.5), klemme(rest - 1.5, 0, 3)]; alterBasis(a, v); return v; }
const IX_POSITIV = [1, 3, 4, 5];

function marktmodell(M, spieler) {
  const P = {};
  for (const g of GRUPPEN) {
    const eintraege = [];
    for (const p of M[g].mit) {
      const x = p.$, q = x.g[g];
      if (!q || p.pseudo || x.haupt !== g || x.wert == null || x.wert < 1000 || x.alter == null || x.vereinslos) continue;
      eintraege.push({ p, g, z: q.z, a: x.alter, f: Math.log(x.liga.f), c: x.rest, w: Math.log(x.wert) });
    }
    P[g] = { g, liste: eintraege, eigene: eintraege.length };
  }
  for (const g of GRUPPEN) {
    const Q = P[g]; let l = Q.liste, geliehen = false;
    if (l.length < 40) { for (const h of NACHBARN[g]) if (l.length < 60) { l = l.concat(P[h].liste.filter(e => e.g === h)); geliehen = true; } }
    const mitC = l.filter(e => e.c != null).map(e => e.c); const cMed = mitC.length ? median(mitC) : 2;
    Q.pool = l.map(e => ({ p: e.p, g: e.g, z: e.z, a: e.a, f: e.f, c: e.c == null ? cMed : e.c, cFehlt: e.c == null, w: e.w, fremd: e.g !== g })).sort((a, b) => a.a - b.a);
    Q.geliehen = geliehen && Q.pool.some(e => e.fremd); Q.cMed = cMed;
    const n = Q.pool.length; Q.n = n; Q.ok = n >= 8;
    Q.alterMin = n ? Q.pool[0].a : 0; Q.alterMax = n ? Q.pool[n - 1].a : 0;
    let b = null;
    if (n >= 30) {
      const X = Q.pool.map(e => merkmale(e.z, e.a, e.f, e.c)), y = Q.pool.map(e => e.w), d = X[0].length;
      let gew = new Array(n).fill(1); const fest = new Set();
      /* Liga oder Vertrag ohne Unterschiede im Datensatz: nicht schätzbar */
      for (let j = 1; j < d; j++) { const s = streuung(X.map(r => r[j])); if (!(s > 1e-6)) fest.add(j); }
      for (let runde = 0; runde < 5; runde++) {
        const A = Array.from({ length: d }, () => new Array(d).fill(0)), r = new Array(d).fill(0);
        for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) { const v = X[i][j] * gew[i]; if (!v) continue; r[j] += v * y[i]; for (let c = 0; c < d; c++) A[j][c] += v * X[i][c]; }
        for (let j = 1; j < d; j++) A[j][j] += j >= 6 ? 2 : .5;
        for (const j of fest) { for (let c = 0; c < d; c++) A[j][c] = A[c][j] = 0; A[j][j] = 1; r[j] = 0; }
        b = loeseGleichung(A, r);
        let neu = false; for (const j of IX_POSITIV) if (b[j] < 0) { fest.add(j); b[j] = 0; neu = true; }
        if (b[1] + b[2] < 0) { fest.add(2); neu = true; }
        const res = X.map((v, i) => y[i] - v.reduce((s, q, j) => s + q * b[j], 0));
        const s = 1.4826 * median(res.map(Math.abs)) || 1;
        gew = res.map(e => { const t = Math.abs(e) / (1.8 * s); return t <= 1 ? 1 : 1 / t; });
        Q.sigma = s; Q.res = res;
        const my = schnitt(y); let sr = 0, st = 0; for (let i = 0; i < n; i++) { sr += res[i] * res[i]; st += (y[i] - my) * (y[i] - my); } Q.r2 = 1 - sr / st;
        if (!neu && runde >= 2) break;
      }
      Q.b = b;
    } else Q.b = null;
    /* Alterskurve als Tabelle in Zehntel-Jahren */
    Q.kurve = new Float64Array(400);
    if (b) for (let i = 0; i < 400; i++) { const v = []; alterBasis(klemme(i / 10, 15, 38), v); Q.kurve[i] = v.reduce((s, q, j) => s + q * b[6 + j], 0); }
    /* schnelle Felder für die Nachbarsuche */
    Q.pa = Float64Array.from(Q.pool.map(e => e.a)); Q.pz = Float64Array.from(Q.pool.map(e => e.z)); Q.pf = Float64Array.from(Q.pool.map(e => e.f)); Q.pc = Float64Array.from(Q.pool.map(e => e.c));
    /* Preis jedes Vergleichsspielers auf Bezugspunkt z=0, F=1, ohne Vertrag, ohne Alter umgerechnet */
    Q.pb = Float64Array.from(Q.pool.map(e => b ? e.w - teilwert(Q, e.z, e.a, e.f, e.c) : e.w));
    Q.start = new Int32Array(60); for (let a = 0, i = 0; a < 60; a++) { while (i < n && Q.pa[i] < a) i++; Q.start[a] = i; }
  }
  return P;
}
function teilwert(Q, z, a, f, c) {
  const b = Q.b; if (!b) return 0;
  return b[1] * z + b[2] * Math.max(0, z - 1) + b[3] * f + b[4] * Math.min(c, 1.5) + b[5] * klemme(c - 1.5, 0, 3) + Q.kurve[klemme(Math.round(a * 10), 0, 399)];
}

/* Vergleichswert: die 18 ähnlichsten Spieler suchen, ihre Preise angleichen, gewichteten Mittelwert bilden */
const nI = new Int32Array(K_VERGLEICH), nD = new Float64Array(K_VERGLEICH);
function vergleichswert(Q, z, a, f, c, ohne, mitListe) {
  if (!Q.ok) return null;
  const { pa, pz, pf, pc } = Q, n = pa.length;
  let k = 0, fenster = 2.5;
  for (;;) {
    k = 0;
    for (let i = Q.start[klemme(Math.floor(a - fenster), 0, 59)]; i < n; i++) {
      const da = pa[i] - a; if (da > fenster) break; if (da < -fenster) continue;
      const dz = (pz[i] - z) / .4, df = (pf[i] - f) / .25, dc = (pc[i] - c) / 1.1;
      let d = dz * dz + da * da / 1.7 + df * df + dc * dc + (Q.pool[i].fremd ? 1.5 : 0);
      if (k === K_VERGLEICH && d >= nD[k - 1]) continue;
      if (Q.pool[i].p === ohne) continue;
      let j = k < K_VERGLEICH ? k++ : k - 1;
      while (j > 0 && nD[j - 1] > d) { nD[j] = nD[j - 1]; nI[j] = nI[j - 1]; j--; }
      nD[j] = d; nI[j] = i;
    }
    if (k >= 8 || fenster > 12) break; fenster *= 1.8;
  }
  if (k < 8) return null;
  const ziel = teilwert(Q, z, a, f, c);
  let s = 0, sw = 0; const w = [], v = [];
  const breite = Math.max(1, nD[k - 1] * .6);
  for (let j = 0; j < k; j++) { w[j] = Math.exp(-nD[j] / (2 * breite)); v[j] = Q.pb[nI[j]] + ziel; }
  /* robustes gewichtetes Mittel: Ausreißer auf ±1,5 Streuungen begrenzen */
  const med = gewMedian(v, w); let ab = 0; for (let j = 0; j < k; j++) { ab += w[j] * Math.abs(v[j] - med); sw += w[j]; }
  const str = 1.25 * ab / sw;
  for (let j = 0; j < k; j++) s += w[j] * klemme(v[j], med - 1.5 * str, med + 1.5 * str);
  const roh = s / sw; let w2 = 0; for (let j = 0; j < k; j++) w2 += w[j] * w[j];
  const nEff = sw * sw / w2, ant = Q.b ? nEff / (nEff + KAPPA) : 1, formel = Q.b ? Q.b[0] + ziel : roh;
  const erg = { ln: ant * roh + (1 - ant) * formel, roh, formel, ant, str, n: k, nah: 0, fenster };
  for (let j = 0; j < k; j++) if (nD[j] < 6) erg.nah++;
  if (mitListe) erg.liste = Array.from({ length: k }, (_, j) => ({ p: Q.pool[nI[j]].p, wert: Math.exp(Q.pool[nI[j]].w), angepasst: Math.exp(v[j]), gewicht: w[j] / sw, z: pz[nI[j]], alter: pa[nI[j]] }));
  return erg;
}
function gewMedian(v, w) { const o = v.map((_, i) => i).sort((a, b) => v[a] - v[b]); let g = 0; for (const x of w) g += x; let s = 0; for (const i of o) { s += w[i]; if (s >= g / 2) return v[i]; } return v[o[o.length - 1]]; }

/* ===== Schritt E: Entwicklungskurve =====
   Wie gut sind Spieler im Schnitt mit 17, 18, 19 … Jahren? Aus allen Spielern im Datensatz gelernt.
   Torhüter bekommen eine eigene Kurve, weil sie später reifen. */
const EK = [19, 21, 23, 25, 28, 31];
function entwicklungskurve(M) {
  const punkte = f => { const l = []; for (const g of GRUPPEN) if (f(g)) for (const p of M[g].mit) if (!p.pseudo && p.$.haupt === g && p.$.g[g] && p.$.alter != null) l.push([p.$.alter, p.$.g[g].z]); return l; };
  const passe = l => {
    if (l.length < 60) return null;
    const basis = a => { const v = [1, a - 24]; for (const k of EK) v.push(Math.max(0, a - k)); return v; }, d = 2 + EK.length;
    const A = Array.from({ length: d }, () => new Array(d).fill(0)), r = new Array(d).fill(0);
    for (const [a, z] of l) { const v = basis(klemme(a, 16, 36)); for (let i = 0; i < d; i++) { r[i] += v[i] * z; for (let c = 0; c < d; c++) A[i][c] += v[i] * v[c]; } }
    for (let i = 2; i < d; i++) A[i][i] += l.length * .02;
    const b = loeseGleichung(A, r), m = a => basis(klemme(a, 16, 36)).reduce((q, x, i) => q + x * b[i], 0);
    const sd = streuung(l.map(([a, z]) => z - m(a))) || 1, alter = l.map(e => e[0]);
    return { m, sd, n: l.length, min: quantil(Float64Array.from(alter).sort(), .01), max: quantil(Float64Array.from(alter).sort(), .99) };
  };
  const feld = passe(punkte(g => g !== 'TW')), tw = passe(punkte(g => g === 'TW')) || feld;
  const J = {}; for (const g of GRUPPEN) J[g] = g === 'TW' && tw && tw.n >= 150 ? tw : feld || tw;
  return J;
}
/* Verteilungsfunktion der Normalverteilung (Näherung nach Abramowitz/Stegun) */
function phi(x) { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }

/* Teuerstes Alter: Preiskurve entlang der typischen Entwicklung eines guten Spielers (Rang 70 seines Jahrgangs) */
function teuerstesAlter(P, J) {
  for (const g of GRUPPEN) {
    const Q = P[g]; if (!Q.b) continue; let m = -Infinity; Q.spitze = null;
    if (!J[g]) continue;
    for (let a = 17.5; a <= 33; a += .5) { const v = teilwert(Q, J[g].m(a) + .5 * J[g].sd, a, 0, 2); if (v > m) { m = v; Q.spitze = a; } }
  }
}
/* Prognose: Wert in h Jahren in drei Fällen */
function prognose(K, p, g, h, lnF, restDann, anteil) {
  const { P, J, E } = K, x = p.$, Q = P[g], z = x.g[g].z, lnAlt = Math.log(x.liga.f), dF = lnF - lnAlt;
  const kv = J[g], u = kv ? (z - kv.m(x.alter)) / kv.sd : 0;            /* Stellung im Jahrgang */
  const uR = u * Math.pow(1 - E.rueckfall / 100, h);                       /* Rückfall zur Mitte */
  const ziel = d => kv ? klemme(kv.m(x.alter + h) + kv.sd * (uR + d), -3, 3) : z;
  const s = klemme(anteil == null ? .5 : anteil / Math.max(.01, E.minSpielzeit / 100), 0, 1);
  const lauf = (zz, st) => zz > z ? z + st * (zz - z) : zz;
  let zv = lauf(ziel(-JAHRGANG), s * .5), zr = lauf(ziel(0), s), zo = lauf(ziel(JAHRGANG), Math.min(1, s + .25));
  zr = Math.max(zr, zv); zo = Math.max(zo, zr);
  const a = x.alter + h, bleibt = f => Math.pow(1 - f, h);
  /* Der Markt gewöhnt sich erst nach und nach an die neue Liga; ein Aufstieg zählt nur mit Spielzeit */
  const liga = f => lnAlt + dF * (1 - bleibt(f)) * (dF > 0 ? s : 1);
  const fv = liga(dF > 0 ? AUFHOLEN.v : AUFHOLEN.o), fr = liga(AUFHOLEN.r), fo = liga(dF > 0 ? AUFHOLEN.o : AUFHOLEN.v);
  const vv = vergleichswert(Q, zv, a, fv, restDann, p), vr = vergleichswert(Q, zr, a, fr, restDann, p), vo = vergleichswert(Q, zo, a, fo, restDann, p);
  if (!vv || !vr || !vo) return null;
  const rho = x.wert != null && x.fair ? Math.log(klemme(x.wert / x.fair, .2, 5)) : 0;
  /* L = aus früheren Importen gelernt: Tempo der Angleichung, Korrektur nach Alter, Breite der Fälle */
  const L = K.L, A = L ? L.aufholen : AUFHOLEN, plus = L ? lernKorrektur(L, x.alter, h) : 0;
  const lr = vr.ln + rho * bleibt(A.r) + plus; let lv = Math.min(lr, vv.ln + rho * bleibt(rho < 0 ? A.v : A.o) + plus), lo = Math.max(lr, vo.ln + rho * bleibt(rho < 0 ? A.o : A.v) + plus);
  if (L) { lv = lr - (lr - lv) * L.breiteV; lo = lr + (lo - lr) * L.breiteO; }
  return { h, v: Math.exp(lv), r: Math.exp(lr), o: Math.exp(lo), lv, lo, basis: vr.ln, plus, zv, zr, zo, q0: phi(u), qR: phi(uR), fr: Math.exp(fr), rest: restDann, fern: vr.fenster > 5 || a > Q.alterMax || !kv || a > kv.max + .5 };
}

/* ===== Schritt F: Preis, Kosten, Gewinn ===== */
function kaufpreis(p, E, frei) {
  const x = p.$;
  if (x.vereinslos) return { preis: 0, quelle: 'vereinslos', frei: true };
  if (frei) return { preis: 0, quelle: 'ablösefrei nach Vertragsende', frei: true };
  const schaetz = p.wert == null ? null : Array.isArray(p.wert) ? p.wert[1] : p.wert * (1 + E.kaufaufschlag / 100);
  if (p.forderung != null) { const f = oben(p.forderung); if (p.klausel != null && oben(p.klausel) < f) return { preis: oben(p.klausel), quelle: 'Ausstiegsklausel' }; return { preis: f, quelle: 'Preisforderung des Vereins' }; }
  if (p.klausel != null && (schaetz == null || oben(p.klausel) < schaetz)) return { preis: oben(p.klausel), quelle: 'Ausstiegsklausel' };
  if (schaetz == null) return { preis: null, quelle: 'Marktwert fehlt' };
  return { preis: schaetz, quelle: Array.isArray(p.wert) ? 'obere Grenze der Marktwertspanne' : 'Marktwert + ' + E.kaufaufschlag + ' % Aufschlag' };
}
/* Eine Rechnung für einen Kauf. ov = eigene Eingaben aus dem Kaufcheck */
function rechneKauf(K, p, ov, frei) {
  const E = K.E, x = p.$; ov = ov || {};
  const kp = kaufpreis(p, E, frei);
  const preis = ov.preis != null ? ov.preis : kp.preis;
  const istFrei = kp.frei && !(ov.preis > 0);
  const basis = p.gehaltswunsch != null ? oben(p.gehaltswunsch) : p.gehalt != null ? oben(p.gehalt) * (1 + E.gehaltsaufschlag / 100) : null;
  const gehalt = ov.gehalt != null ? ov.gehalt : basis;
  const handgeld = ov.handgeld != null ? ov.handgeld : gehalt == null ? null : gehalt * (istFrei ? E.handgeldFrei : E.handgeld) / 100;
  const berater = ov.berater != null ? ov.berater : preis == null ? null : preis * E.berater / 100;
  const wv = (ov.weiterverkauf != null ? ov.weiterverkauf : istFrei ? 0 : E.weiterverkauf) / 100;
  const k = { preis, preisQuelle: ov.preis != null ? 'deine Eingabe' : kp.quelle, frei: istFrei, gehalt, gehaltQuelle: ov.gehalt != null ? 'deine Eingabe' : p.gehaltswunsch != null ? 'Gehaltsforderung' : p.gehalt != null ? 'aktuelles Gehalt + ' + E.gehaltsaufschlag + ' %' : 'fehlt', handgeld, berater, wv, faelle: null };
  if (preis == null || !x.proj) return k;
  /* Ablösefrei nach Vertragsende: Er kommt erst dann, Gehalt und neuer Vertrag laufen ab diesem Tag */
  const warte = frei && !x.vereinslos && x.rest > .04 ? x.rest : 0; let proj = x.proj;
  if (warte) { proj = HORIZONTE.filter(h => h >= warte + .45).map(h => prognose(K, p, x.haupt, h, K.lnLiga, Math.max(.1, E.vertragsjahre - (h - warte)), x.sz ? x.sz.anteil : null)).filter(Boolean); if (!proj.length) return k; }
  k.warte = warte; k.proj = proj;
  const neben = (handgeld || 0) + berater, vk = 1 - E.verkaufsabschlag / 100;
  k.neben = neben; k.invest = preis + neben;
  k.faelle = proj.map(pr => {
    const f = { h: pr.h, j: pr.h - warte };
    for (const s of ['v', 'r', 'o']) {
      const erloes = pr[s] * vk, netto = erloes * (1 - wv);
      const ohne = netto - k.invest, mit = gehalt == null ? null : ohne - gehalt * f.j;
      const eins = k.invest + (gehalt || 0) * f.j;
      f[s] = { erloes, netto, beteiligung: erloes * wv, ohne, mit, rOhne: k.invest > 5000 ? Math.pow(Math.max(netto, 0) / k.invest, 1 / f.j) - 1 : null, rMit: gehalt != null && eins > 5000 ? Math.pow(Math.max(netto, 0) / eins, 1 / f.j) - 1 : null };
    }
    const w = E.gewV + E.gewR + E.gewO || 1; const e = art => (E.gewV * f.v[art] + E.gewR * f.r[art] + E.gewO * f.o[art]) / w;
    f.eOhne = e('ohne'); f.eMit = gehalt == null ? null : e('mit');
    f.barwert = f.r.netto / Math.pow(1 + E.zins / 100, pr.h) - (gehalt || 0) * f.j;
    return f;
  });
  k.best = k.faelle.reduce((a, b) => b.barwert > a.barwert ? b : a);
  k.mitGehalt = gehalt != null;
  k.erwartet = k.best.eMit != null ? k.best.eMit : k.best.eOhne;
  /* Maximalgebot: höchste Ablöse, bei der alle Geldregeln noch gelten */
  const b = E.berater / 100, lohn = (gehalt || 0) * k.best.j, fix = handgeld || 0;
  const verlust = E.maxVerlust / 100;
  const bFaktor = ov.berater != null ? 0 : b, bFix = ov.berater != null ? ov.berater : 0;
  const g1 = (k.best.r.netto - fix - bFix - (E.regelMitGehalt ? lohn : 0) - E.mindestgewinn) / (1 + bFaktor);
  const g2 = verlust >= 1 ? Infinity : (k.best.v.netto / (1 - verlust) - fix - bFix - (E.verlustMitGehalt ? lohn : 0)) / (1 + bFaktor);
  const g3 = E.transferbudget * E.budgetanteil / 100;
  k.grenzen = { gewinn: g1, verlust: g2, budget: g3 };
  const grenze = Math.min(g1, g2, g3); k.maxGebot = rundeAb(grenze); if (grenze >= preis && k.maxGebot < preis) k.maxGebot = preis;
  /* Bei Ablösefreien wird über das Gehalt verhandelt: höchstes Gehalt, bei dem der Mindestgewinn noch bleibt */
  if (istFrei) { const satz = ov.handgeld != null ? 0 : E.handgeldFrei / 100; k.maxGehalt = Math.max(0, (k.best.r.netto - E.mindestgewinn - berater - (ov.handgeld != null ? ov.handgeld : 0)) / (k.best.j + satz)); }
  k.maxGrund = k.maxGebot <= 0 ? 'keins' : g3 <= g1 && g3 <= g2 ? 'budget' : g1 <= g2 ? 'gewinn' : 'verlust';
  return k;
}
function rundeAb(x) { if (!(x > 0)) return 0; const s = Math.pow(10, Math.floor(Math.log10(x)) - 1); const t = x < 1e4 ? 500 : s * (x / s < 20 ? .5 : 1); return Math.floor(x / Math.max(t, 500)) * Math.max(t, 500); }
function rundeAuf(x) { if (!(x > 0)) return 0; const s = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.ceil(x / s) * s; }

/* ===== Schritt G: Risiko und Datensicherheit ===== */
const RISIKO_NAME = { verletzung: 'Verletzungen', minuten: 'Wenig Spielzeit', attribute: 'Ungenaue Attribute', ligasprung: 'Ligasprung', alter: 'Alter beim Verkauf', streuung: 'Unsicherer Marktpreis' };
function verletzungsRisiko(p) {
  let r = null;
  if (p.verl) { const s = p.verl.toLowerCase(); if (/(sehr hoch|extrem|very high|extreme)/.test(s)) r = 95; else if (/(hoch|high|increased|erh[öo]ht|anf[äa]llig|prone)/.test(s)) r = 80; else if (/(mittel|medium|moderate|mäßig|durchschn|average|fair)/.test(s)) r = 45; else if (/(niedrig|gering|low|minimal|robust|selten)/.test(s)) r = 12; else { const z = leseZahl(s); if (isFinite(z)) r = klemme(z <= 20 && !/%/.test(s) ? z * 5 : z, 0, 100); } }
  if (p.verltage != null) r = Math.max(r || 0, klemme(p.verltage / 1.5, 0, 100));
  return r;
}
function attributBreite(p, g, rolle) {
  const r = ROLLEN[g].find(q => q.n === rolle) || ROLLEN[g][0]; let b = 0, w = 0;
  for (const k in r.a) { const v = p[k]; if (v == null) continue; b += r.a[k] * (Array.isArray(v) ? v[1] - v[0] : 0); w += r.a[k]; }
  return w ? b / w : null;
}
function risiko(K, p, g, h) {
  const E = K.E, x = p.$, q = x.g[g], t = {};
  const v = verletzungsRisiko(p);
  t.verletzung = { w: v == null ? 40 : v, fehlt: v == null, text: v == null ? 'Keine Verletzungsdaten vorhanden, daher mittlerer Ansatz' : 'Verletzungsrisiko laut Import: ' + (p.verl || Math.round(p.verltage) + ' Tage verletzt') };
  t.minuten = { w: x.min == null ? 70 : 100 * (1 - Math.min(1, x.min / 1800)), fehlt: x.min == null, text: x.min == null ? 'Minuten fehlen' : 'Erst ' + zahl(x.min) + ' Minuten gespielt, die Statistik ist wenig belastbar' };
  const br = attributBreite(p, g, q.rolle);
  t.attribute = { w: klemme(100 * (1 - q.covA) + (br || 0) * 16, 0, 100), fehlt: q.covA < .5, text: q.covA < .5 ? 'Attribute kaum bekannt: erst scouten' : br > .3 ? 'Attribute nur als Spannen bekannt (im Schnitt ' + komma(br, 1) + ' Punkte breit)' : 'Attribute sind bekannt' };
  const sp = Math.log(K.ligaF / x.liga.f);
  t.ligasprung = { w: klemme(sp / Math.log(2) * 100, 0, 100), text: sp > .05 ? 'Kommt aus einer schwächeren Liga (Faktor ' + komma(x.liga.f, 2) + ' statt ' + komma(K.ligaF, 2) + ')' : 'Kein Sprung in eine stärkere Liga' };
  const a = x.alter + h; t.alter = { w: a <= 24 ? 8 : a <= 25 ? 14 : a <= 26 ? 22 : a <= 27 ? 34 : a <= 28 ? 50 : a <= 29 ? 66 : a <= 30 ? 82 : 100, text: 'Beim Verkauf ' + Math.floor(a) + ' Jahre alt' };
  t.streuung = { w: x.fairStr == null ? 80 : klemme(x.fairStr / .9 * 100, 0, 100), text: x.fairStr == null ? 'Kaum Vergleichsspieler' : 'Die Preise ähnlicher Spieler gehen weit auseinander, typisch von ' + geld(x.fair / Math.exp(x.fairStr)) + ' bis ' + geld(x.fair * Math.exp(x.fairStr)) };
  let s = 0, gw = 0, max = null;
  for (const k in t) { const w = E.risiko[k] || 0; s += w * t[k].w; gw += w; const b = t[k].w * (w || 1); if (!max || b > max.b) max = { k, b }; }
  const wert = gw ? s / gw : 0;
  return { wert, stufe: wert < 33 ? 'niedrig' : wert < 55 ? 'mittel' : 'hoch', teile: t, groesstes: max.k };
}
function datensicherheit(K, p, g) {
  const x = p.$, q = g && x.g[g], pos = [], fehlt = [];
  const plus = (name, punkte, max, text) => pos.push({ name, punkte: Math.round(punkte * 10) / 10, max, text });
  plus('Spielminuten', x.min == null ? 0 : 24 * Math.min(1, x.min / 1800) * (x.minGeschaetzt ? .8 : 1), 24, x.min == null ? 'fehlen' : zahl(x.min) + ' Minuten' + (x.minGeschaetzt ? ', aus Einsätzen geschätzt' : '')); if (x.min == null) fehlt.push('Minuten');
  const cs = q ? q.covS : 0, ca = q ? q.covA : 0;
  plus('Statistik', 14 * Math.min(1, cs / .85), 14, Math.round(cs * 100) + ' % der Werte für seine Rolle'); if (cs < .35) fehlt.push('Statistik je 90 Minuten'); else if (cs < .8) fehlt.push('Teile der Statistik');
  const br = q ? attributBreite(p, g, q.rolle) : null;
  plus('Attribute', 18 * Math.min(1, ca) * (1 - klemme((br || 0) / 8, 0, .8)), 18, ca ? Math.round(ca * 100) + ' % bekannt' + (br > .3 ? ', Spanne im Schnitt ' + komma(br, 1) : '') : 'fehlen'); if (ca < .5) fehlt.push('Attribute'); else if (br > 2) fehlt.push('genaue Attribute');
  let wp = 0, wt = 'fehlt';
  if (p.wert != null) { const v = Array.isArray(p.wert) ? p.wert[1] / Math.max(1, p.wert[0]) : 1; wp = 14 * (v <= 1 ? 1 : klemme(1 - Math.log(v) / 2.2, .25, .95)); wt = v <= 1 ? 'genauer Wert' : 'Spanne bis zum ' + komma(v, 1) + '-Fachen'; } else if (!x.vereinslos) fehlt.push('Marktwert');
  if (x.vereinslos && p.wert == null) { wp = 10; wt = 'vereinslos, keine Ablöse nötig'; }
  plus('Marktwert', wp, 14, wt);
  plus('Gehalt', p.gehalt != null || p.gehaltswunsch != null ? 8 : 0, 8, p.gehalt != null || p.gehaltswunsch != null ? 'bekannt' : 'fehlt'); if (p.gehalt == null && p.gehaltswunsch == null) fehlt.push('Gehalt');
  plus('Vertragsende', p.vertrag || x.vereinslos ? 7 : 0, 7, p.vertrag || x.vereinslos ? 'bekannt' : 'fehlt'); if (!p.vertrag && !x.vereinslos) fehlt.push('Vertragsende');
  plus('Ligafaktor', x.liga.bekannt ? 5 : 0, 5, x.liga.bekannt ? x.liga.name + ': ' + komma(x.liga.f, 2) : (p.liga ? 'Liga „' + p.liga + '“ ohne Faktor' : 'Liga fehlt')); if (!x.liga.bekannt && !x.vereinslos) fehlt.push(p.liga ? 'Ligafaktor' : 'Liga');
  plus('Vergleichsspieler', 6 * Math.min(1, (x.fairNah || 0) / 10), 6, (x.fairNah || 0) + ' sehr ähnliche');
  const v = verletzungsRisiko(p); plus('Verletzungen', v == null ? 0 : 4, 4, v == null ? 'fehlen' : 'bekannt'); if (v == null) fehlt.push('Verletzungen');
  let s = pos.reduce((a, b) => a + b.punkte, 0); const grenzen = [];
  const mon = p.stand ? jahre(p.stand, K.stichtag) * 12 : 0; if (mon > 4) { const m = Math.min(25, (mon - 4) * 3); s -= m; plus('Alter der Daten', -m, 0, 'Stand vor ' + Math.round(mon) + ' Monaten'); fehlt.push('aktuelle Daten'); }
  if (!q) { s = Math.min(s, 30); grenzen.push('Ohne Leistungsdaten höchstens niedrig'); }
  if (p.wert == null && !x.vereinslos) { s = Math.min(s, 44); grenzen.push('Ohne Marktwert höchstens niedrig'); }
  if ((x.min == null || x.min < 450) && ca < .5) { s = Math.min(s, 44); grenzen.push('Kaum Spielzeit und keine Attribute: höchstens niedrig'); }
  if (x.min == null || x.min < 450) { s = Math.min(s, 69); grenzen.push('Unter 450 Minuten Spielzeit höchstens mittel'); }
  if (x.fair == null) { s = Math.min(s, 44); grenzen.push('Zu wenige Vergleichsspieler: höchstens niedrig'); }
  s = Math.max(0, Math.round(s));
  return { wert: s, stufe: s >= 70 ? 'hoch' : s >= 45 ? 'mittel' : 'niedrig', teile: pos, fehlt, grenzen };
}

/* Käme er überhaupt? Maßstab sind dein wertvollster Spieler und dein höchstes Gehalt */
function erreichbar(K, p, k) {
  const n = K.E.niveau; if (!K.eigene.length || !(n > 0)) return null;
  if (K.topWert === undefined) { K.topWert = Math.max(0, ...K.eigene.map(q => q.$.wert || 0)); K.topGehalt = Math.max(0, ...K.eigene.map(q => q.gehalt == null ? 0 : oben(q.gehalt))); }
  const w = p.$.wert != null ? p.$.wert : p.$.fair, zuW = K.topWert > 0 && w > n * K.topWert, zuG = K.topGehalt > 0 && k.gehalt != null && k.gehalt > n * K.topGehalt;
  return { ok: !zuW && !zuG, text: zuW ? 'unwahrscheinlich: ' + geld(w) + ' wert, dein teuerster Spieler ' + geld(K.topWert) : zuG ? 'unwahrscheinlich: ' + gehaltText(k.gehalt) + ', dein Topverdiener ' + gehaltText(K.topGehalt) : 'passt zu Marktwert und Gehältern in deinem Kader' };
}

/* ===== Schritt H: Kaufurteil ===== */
function urteile(K, p, k) {
  const E = K.E, x = p.$, b = k.best, r = [];
  const regel = (id, name, ok, text) => r.push({ id, name, ok, text });
  const art = E.regelMitGehalt ? 'mit' : 'ohne';
  if (!b) {
    const warum = !x.L && x.L !== 0 ? 'keine Leistungsdaten' : k.preis == null ? 'Marktwert fehlt' : 'zu wenige Vergleichsspieler';
    regel('daten', 'Bewertung möglich', false, 'Nicht berechenbar: ' + warum);
    return { urteil: x.alter != null && x.alter >= E.altersgrenze + 1 ? 'FINGER WEG' : 'BEOBACHTEN', regeln: r, unbewertet: true };
  }
  const gR = b.r[art];
  regel('gewinn', 'Mindestgewinn realistisch', gR != null && gR >= E.mindestgewinn, gR == null ? 'Gehalt fehlt, Gewinn mit Gehalt nicht berechenbar' : geldV(gR) + ' (nötig ' + geld(E.mindestgewinn) + ')');
  const mitG = E.verlustMitGehalt && b.v.mit != null, ein = k.invest + (mitG ? k.gehalt * b.j : 0), vl = ein > 0 ? -(mitG ? b.v.mit : b.v.ohne) / ein : -1;
  regel('verlust', 'Verlust im vorsichtigen Fall', vl <= E.maxVerlust / 100 + 1e-9, (vl <= 0 ? 'kein Verlust' : Math.round(vl * 100) + ' % (erlaubt ' + E.maxVerlust + ' %)') + (mitG ? ', mit Gehalt gerechnet' : ', ohne Gehalt gerechnet'));
  regel('spielzeit', 'Genug Spielzeit bei dir', !!x.sz && x.sz.anteil * 100 >= E.minSpielzeit, x.sz ? 'etwa ' + Math.round(x.sz.anteil * 100) + ' % der Minuten (nötig ' + E.minSpielzeit + ' %)' : 'Eigener Kader fehlt: nicht prüfbar');
  regel('daten', 'Datensicherheit', x.ds.stufe !== 'niedrig', x.ds.stufe + ' (' + x.ds.wert + ' von 100)');
  const gr = E.transferbudget * E.budgetanteil / 100;
  regel('budget', 'Ablöse im Budget', k.preis <= gr, geld(k.preis) + ' (höchstens ' + geld(gr) + ')');
  if (k.gehalt != null) regel('gehalt', 'Gehalt im Budget', k.gehalt <= K.gehaltFrei, gehaltText(k.gehalt) + ' (frei ' + gehaltText(Math.max(0, K.gehaltFrei)) + ')');
  const er = erreichbar(K, p, k); if (er) regel('niveau', 'Für dich erreichbar', er.ok, er.text);
  regel('alter', 'Altersgrenze', x.alter < E.altersgrenze + 1, Math.floor(x.alter) + ' Jahre (höchstens ' + E.altersgrenze + ')');
  if (p.unverkaeuflich) regel('verkaeuflich', 'Verein verkauft', false, 'Laut Import nicht zu verkaufen');
  const alle = r.every(q => q.ok), aus = id => r.some(q => q.id === id && !q.ok);
  const real = gR == null ? b.r.ohne : gR, hoff = art === 'mit' && b.o.mit != null ? b.o.mit : b.o.ohne;
  const urteil = alle ? 'KAUFEN' : aus('alter') || (real < 0 && (hoff < E.mindestgewinn || vl > .5)) || vl > .75 ? 'FINGER WEG' : 'BEOBACHTEN';
  /* Nur der Preis passt nicht: mit einem niedrigeren Gebot wäre es ein KAUFEN */
  const nurPreis = !alle && !k.frei && k.maxGebot >= k.preis / 2 && k.maxGebot > 0 && r.every(q => q.ok || ['gewinn', 'verlust', 'budget'].includes(q.id));
  return { urteil, regeln: r, verlustAnteil: vl, nurPreis };
}

/* Gründe: stärkste Argumente zuerst, passend zum Urteil */
function gruende(K, p, k, u) {
  const E = K.E, x = p.$, g = x.haupt, plus = [], minus = []; const b = k.best;
  const art = E.regelMitGehalt && b && b.r.mit != null ? 'mit' : 'ohne';
  if (x.L == null) minus.push([90, 'Für ihn liegen zu wenige Leistungsdaten vor. Ohne Statistik oder Attribute ist keine faire Bewertung möglich.']);
  if (x.L != null) { const t = 'Leistung: besser als ' + Math.round(x.L) + ' % der ' + GRUPPE_PLURAL[g] + ' im Datensatz (beste Rolle: ' + x.rolle + ').'; if (x.L >= 60) plus.push([x.L - 20, t]); else if (x.L < 45) minus.push([75 - x.L, t]); }
  if (x.fair && x.wert) { const d = x.wert / x.fair - 1; if (d < -.08) plus.push([Math.min(95, -d * 160), 'Unterbewertet: Marktwert ' + geld(x.wert) + ', ähnliche Spieler kosten ' + geld(x.fair) + ' (' + Math.round(-d * 100) + ' % weniger).']); else if (d > .1) minus.push([Math.min(95, d * 90), 'Überbewertet: Marktwert ' + geld(x.wert) + ', ähnliche Spieler kosten nur ' + geld(x.fair) + '.']); }
  if (b) {
    const z = b.r.erloes, a = Math.floor(x.alter + b.h);
    if (x.wert && z > x.wert * 1.15) plus.push([Math.min(90, (z / x.wert - 1) * 60 + 20), 'Wertzuwachs: Mit ' + a + ' ist er realistisch ' + geld(z) + ' wert, heute ' + geld(x.wert) + '.']);
    if (x.wert && z < x.wert) minus.push([60, 'Sein Wert sinkt: realistisch ' + geld(z) + ' mit ' + a + ' Jahren, heute ' + geld(x.wert) + '.']);
    if (b.r[art] < 0) minus.push([80, 'Verlustgeschäft: realistisch ' + geldV(b.r[art]) + (art === 'mit' ? ' einschließlich Gehalt.' : '.')]);
    else if (b.r[art] >= E.mindestgewinn) plus.push([50, 'Realistischer Gewinn von ' + geld(b.r[art]) + (art === 'mit' ? ' nach Gehalt' : ' vor Gehalt') + ' beim Verkauf in ' + jahrText(b.h) + '.']);
    else minus.push([55, 'Der realistische Gewinn von ' + geldV(b.r[art]) + ' liegt unter deinem Mindestgewinn von ' + geld(E.mindestgewinn) + '.']);
    if (b.r[art] >= 0 && u.verlustAnteil > E.maxVerlust / 100) minus.push([58, 'Entwickelt er sich nicht wie erhofft, verlierst du im vorsichtigen Fall ' + Math.round(u.verlustAnteil * 100) + ' % deines Einsatzes.']);
  }
  if (x.sz) { if (x.sz.anteil * 100 >= E.minSpielzeit) plus.push([32 + x.sz.anteil * 15, x.sz.art === 'frei' ? 'Du hast auf ' + platzName(x.sz.typ) + ' keinen passenden Stammspieler: Er spielt sofort.' : x.sz.gegner ? 'Er kommt bei dir auf etwa ' + Math.round(x.sz.anteil * 100) + ' % der Minuten, weil er ' + x.sz.gegner.name + ' verdrängen kann.' : 'Er kommt bei dir auf genug Einsätze.']); else minus.push([66, x.sz.gegner ? 'Zu wenig Spielzeit: An ' + x.sz.gegner.name + ' kommt er nicht vorbei (Leistung ' + Math.round(x.sz.eigen) + ' gegen ' + Math.round(x.sz.gegnerL) + ').' : 'Deine Formation hat keinen Platz für seine Position.']); }
  else minus.push([45, 'Dein Kader ist noch nicht importiert, die Spielzeit lässt sich nicht prüfen.']);
  if (k.frei) plus.push([70, 'Ablösefrei: Du zahlst nur Handgeld und Gehalt.']);
  else if (x.rest != null && x.rest <= 1) plus.push([44, 'Sein Vertrag endet in ' + monatText(x.rest) + '. Das drückt den Preis.']);
  if (x.alter != null && x.alter >= E.altersgrenze + 1) minus.push([88, 'Mit ' + Math.floor(x.alter) + ' Jahren liegt er über deiner Altersgrenze von ' + E.altersgrenze + '.']);
  if (k.preis != null && k.preis > E.transferbudget * E.budgetanteil / 100) minus.push([62, 'Zu teuer: ' + geld(k.preis) + ' sprengen deinen Höchstanteil von ' + E.budgetanteil + ' % des Transferbudgets.']);
  if (k.gehalt != null && k.gehalt > K.gehaltFrei) minus.push([57, 'Sein Gehalt von ' + gehaltText(k.gehalt) + ' passt nicht in dein Gehaltsbudget.']);
  if (x.ds.stufe === 'niedrig') minus.push([68, 'Zu wenig sichere Daten: Es fehlen ' + liste(x.ds.fehlt.slice(0, 3)) + '.']);
  if (p.unverkaeuflich) minus.push([61, 'Sein Verein will ihn nicht verkaufen.']);
  plus.sort((a, b) => b[0] - a[0]); minus.sort((a, b) => b[0] - a[0]);
  const l = u.urteil === 'KAUFEN' ? plus.concat(minus) : u.urteil === 'FINGER WEG' ? minus.concat(plus) : [minus[0], plus[0], minus[1], plus[1], minus[2], plus[2]].filter(Boolean);
  return l.slice(0, 3).map(q => ({ text: punkt(q[1]), gut: plus.includes(q) }));
}

/* ===== Schritt I: Verkaufsstatus ===== */
function verkaufsCheck(K, p) {
  const E = K.E, x = p.$, g = x.haupt, s = { status: 'HALTEN', gruende: [], warnungen: [], halten: null, neu: null };
  const zins = h => Math.pow(1 + E.zins / 100, h);
  const V = x.wert;
  s.jetzt = V;
  if (p.leihe) { s.status = 'HALTEN'; s.leihe = true; s.gruende.push('Er gehört ' + p.leihe + ' und ist nur ausgeliehen. Du kannst ihn nicht verkaufen.'); return s; }
  const anteil = x.sz ? x.sz.anteil : null;
  const geht = x.L != null && x.fair != null && x.alter != null && (V != null);
  if (geht) {
    const rest = x.rest == null ? K.P[g].cMed : x.rest;
    s.halten = HORIZONTE.map(h => { if (rest - h <= 0.02) return { h, v: 0, r: 0, o: 0, frei: true, heute: 0 }; const q = prognose(K, p, g, h, K.lnLiga, rest - h, anteil); return q && Object.assign(q, { heute: q.r / zins(h) }); });
    s.neu = HORIZONTE.map(h => { const q = prognose(K, p, g, h, K.lnLiga, Math.max(E.vertragsjahre, rest) - h, anteil); return q && Object.assign(q, { heute: q.r / zins(h) }); });
    if (s.halten.some(q => !q) || s.neu.some(q => !q)) s.halten = s.neu = null;
  }
  if (!s.halten) {
    s.unbewertet = true;
    const f = []; if (V == null) f.push('Marktwert'); if (x.L == null) f.push('Leistungsdaten'); if (x.alter == null) f.push('Alter'); if (!f.length) f.push('genug Vergleichsspieler');
    s.gruende.push('Nicht bewertbar: Es fehlen ' + liste(f) + '. Bis dahin gilt vorsichtshalber HALTEN.');
  } else {
    const bH = s.halten.reduce((a, b) => b.heute > a.heute ? b : a), bN = s.neu.reduce((a, b) => b.heute > a.heute ? b : a);
    s.bestHalten = bH; s.bestNeu = bN;
    const kostenNeu = p.gehalt == null ? 0 : mitte(p.gehalt) * E.handgeld / 100;
    const wertNeu = bN.heute - kostenNeu, wertHalten = bH.heute;
    const kurz = x.rest != null && x.rest * 12 <= E.verlaengernAb;
    const ueber = V / x.fair;
    const a = Math.floor(x.alter);
    /* Schwelle: Ein Stammspieler muss ersetzt werden. Das kostet Aufschlag und Berater, also muss Warten mehr kosten als das. */
    const stamm = elfStamm(K, p), schwelle = stamm ? klemme((E.kaufaufschlag + E.berater) / 100, .08, .4) : .08, beste = Math.max(wertHalten, wertNeu);
    const klein = Math.max(10000, E.mindestgewinn * .1);                    /* darunter lohnt der Aufwand nicht */
    const faellt = wertHalten < V * (1 - schwelle), neuHilft = wertNeu > wertHalten * 1.05;
    const ohneNutzen = !stamm && faellt && wertNeu <= V * 1.05;              /* Ersatzspieler, den auch ein neuer Vertrag nicht teurer macht */
    s.stamm = stamm; s.wartenKostet = Math.max(0, V - wertHalten);
    if (V - Math.min(beste, ohneNutzen ? wertHalten : beste) >= klein && (beste < V * (1 - schwelle) || ohneNutzen || (ueber > 1.25 && beste < V * .95))) {
      s.status = 'JETZT VERKAUFEN'; s.haltewert = Math.min(V, beste / (1 - schwelle));
      if (ueber > 1.15) s.gruende.push('Der Markt zahlt zu viel: Marktwert ' + geld(V) + ', fairer Wert ' + geld(x.fair) + '.');
      const n = s.neu[0]; if (n.r < V) s.gruende.push('Sein Wert fällt: in einem Jahr realistisch ' + geld(n.r) + ' statt heute ' + geld(V) + ', selbst mit neuem Vertrag.');
      else s.gruende.push('Behalten lohnt sich nicht: Nach Zins und Handgeld bringt auch ein neuer Vertrag ' + (wertNeu > V * 1.01 ? 'nur ' + Math.round((wertNeu / V - 1) * 100) + ' % mehr als' : 'nicht mehr als') + ' ein Verkauf heute.');
      if (kurz) s.gruende.push('Sein Vertrag endet in ' + monatText(x.rest) + ', und eine Verlängerung lohnt sich rechnerisch nicht.');
      if (K.P[g].spitze && x.alter > K.P[g].spitze) s.gruende.push('Mit ' + a + ' Jahren ist er über dem Alter, in dem ' + GRUPPE_PLURAL[g] + ' am teuersten sind (etwa ' + Math.round(K.P[g].spitze) + ').');
      if (anteil != null && anteil < .35) s.gruende.push('Er spielt bei dir zu wenig, um seinen Wert zu steigern.');
      if (!stamm && s.gruende.length < 3) s.gruende.push('Er gehört nicht zu deiner Stammelf. Ein Verkauf schwächt dich kaum.');
      if (stamm && s.gruende.length < 3) s.gruende.push('Er ist Stammspieler. Verkaufe ihn erst, wenn ein Nachfolger bereitsteht.');
    } else if (neuHilft && V - wertHalten >= klein && (kurz || (faellt && x.rest <= 2.6))) {
      s.status = 'ERST VERLÄNGERN'; s.haltewert = Math.max(V, wertNeu / (1 - schwelle));
      s.gruende.push('Sein Vertrag endet in ' + monatText(x.rest) + '. Ohne neuen Vertrag sinkt sein Preis, am Ende geht er ablösefrei.');
      s.gruende.push('Mit neuem Vertrag über ' + E.vertragsjahre + ' Jahre ist er in ' + jahrText(bN.h) + ' realistisch ' + geld(bN.r) + ' wert, ohne Verlängerung nur ' + (s.halten[bN.h - 1].frei ? 'noch €0' : geld(s.halten[bN.h - 1].r)) + '.');
      if (stamm) s.gruende.push('Er gehört zu deiner Stammelf (Leistung ' + Math.round(x.L) + ').');
      else if (x.alter + bN.h < 26) s.gruende.push('Mit ' + a + ' Jahren kann er seinen Wert noch steigern.');
    } else {
      s.status = 'HALTEN'; const weg = neuHilft ? bN : bH; s.haltewert = Math.max(V, beste / (1 - schwelle)); s.halteWeg = weg;
      if (beste < V * (1 - schwelle)) s.gruende.push('Es geht um wenig Geld: Warten kostet nur etwa ' + geld(V - beste) + '.');
      else s.gruende.push(weg.r > V * 1.05 ? 'Sein Wert steigt: in ' + jahrText(weg.h) + ' realistisch ' + geld(weg.r) + ', heute ' + geld(V) + '.' : 'Sein Wert hält sich ungefähr: in ' + jahrText(weg.h) + ' realistisch ' + geld(weg.r) + ', heute ' + geld(V) + '.');
      if (stamm) s.gruende.push('Er gehört zu deiner Stammelf (Leistung ' + Math.round(x.L) + '). Ein Ersatz würde dich etwa ' + Math.round(schwelle * 100) + ' % Aufschlag und Nebenkosten kosten.');
      if (weg === bN && x.rest != null && x.rest < E.vertragsjahre) s.gruende.push('Dafür musst du rechtzeitig verlängern, spätestens wenn nur noch ' + E.verlaengernAb + ' Monate übrig sind.');
      if (ueber < .9) s.gruende.push('Der Markt unterschätzt ihn noch: fairer Wert ' + geld(x.fair) + '.');
    }
    s.zeitpunkt = s.status === 'JETZT VERKAUFEN' ? 0 : s.status === 'ERST VERLÄNGERN' ? bN.h : s.halteWeg.h;
    s.gruende = s.gruende.slice(0, 3);
    s.mindest = rundeAuf(Math.max(s.haltewert, V * .5));
    const oberkante = Math.max(oben(p.wert), x.fair, s.mindest);
    s.wunsch = rundeAuf(oberkante * 1.2);
  }
  /* Warnungen */
  const w = (stufe, titel, text) => s.warnungen.push({ stufe, titel, text });
  if (x.rest != null && x.rest <= 1) w(2, 'Vertrag', 'Endet in ' + monatText(x.rest) + '. Ab sechs Monaten vor Ende darf er frei verhandeln.');
  else if (x.rest != null && x.rest * 12 <= E.verlaengernAb) w(1, 'Vertrag', 'Endet in ' + monatText(x.rest) + '. Ab jetzt sinkt der Preis.');
  if (p.vertrag == null) w(0, 'Vertrag', 'Vertragsende fehlt im Import.');
  const spitze = K.P[g] && K.P[g].spitze;
  if (x.alter >= 30) w(2, 'Alter', Math.floor(x.alter) + ' Jahre: Der Wert fällt ab jetzt jedes Jahr deutlich.');
  else if (spitze && x.alter >= spitze - .5 && x.alter >= 24) w(1, 'Alter', 'Auf dieser Position fallen die Preise ab etwa ' + Math.round(spitze) + ' Jahren.');
  if (K.maxMin && x.min != null && x.min / K.maxMin < .35) w(x.min / K.maxMin < .15 ? 2 : 1, 'Einsätze', 'Nur ' + zahl(x.min) + ' Minuten, das sind ' + Math.round(x.min / K.maxMin * 100) + ' % des Vielspielers im Kader.');
  const tr = leistungsTrend(p, K);
  if (tr && tr.faellt) w(tr.dL <= -15 ? 2 : 1, 'Leistung', tr.text);
  if (s.halten && s.status !== 'JETZT VERKAUFEN' && s.halten[0].r < V * .9) w(1, 'Prognose', 'Ohne Änderung sinkt der Wert in einem Jahr auf ' + geld(s.halten[0].r) + '.');
  s.warnungen.sort((a, b) => b.stufe - a.stufe);
  s.gruende = s.gruende.map(punkt); for (const q of s.warnungen) q.text = punkt(q.text);
  return s;
}
function elfStamm(K, p) { return K.elf.stamm.has(p); }
/* Leistung heute gegen den letzten Import, der mindestens 60 Tage älter ist */
function leistungsTrend(p, K) {
  const v = p.verlauf.filter(e => e.L != null || e.n != null); if (v.length < 2) return null;
  const jetzt = v[v.length - 1]; let alt = null; for (const e of v) if (tage(e.d, jetzt.d) >= 60) alt = e; if (!alt) return null;
  const dL = jetzt.L != null && alt.L != null ? jetzt.L - alt.L : 0, dN = jetzt.n != null && alt.n != null ? jetzt.n - alt.n : 0;
  const faellt = dL <= -8 || (dN <= -.2 && dL <= 0);
  return { dL, dN, faellt, text: 'Seit ' + datumText(alt.d) + ' gesunken: ' + (dL <= -8 ? 'Leistung von ' + Math.round(alt.L) + ' auf ' + Math.round(jetzt.L) : 'Note von ' + komma(alt.n, 2) + ' auf ' + komma(jetzt.n, 2)) + '.' };
}

/* ===== Gesamtablauf (in Häppchen, damit die Oberfläche flüssig bleibt) ===== */
async function berechne(db, E, melde, lern) {
  const pause = () => new Promise(r => setTimeout(r));
  const spieler = db.spieler, stichtag = db.stichtag;
  const K = { E, stichtag, spieler, L: lern && lern.aktiv && E.lernen !== false ? lern : null, t0: performance.now() };
  if (!spieler.length) return Object.assign(K, { leer: true, M: null, eigene: [], markt: [], P: {}, elf: stammelf([], E) });
  grunddaten(spieler, E, stichtag);
  if (melde) { melde(.05, 'Leistung vergleichen'); await pause(); }
  const frueher = []; for (const p of spieler) if (p.eigen && p.alt) for (const a of p.alt) if (a.stand < p.stand) { grunddaten([a], E, a.stand); frueher.push(a); }
  K.M = leistung(spieler.concat(frueher), E);
  for (const a of frueher) { const v = a.original.verlauf.find(e => e.d === a.stand); if (v) v.L = a.$.L; }
  for (const p of spieler) if (p.eigen && p.verlauf.length) p.verlauf[p.verlauf.length - 1].L = p.$.L;
  if (melde) { melde(.3, 'Marktpreise lernen'); await pause(); }
  K.eigene = spieler.filter(p => p.eigen);
  const meinClub = normName(E.verein);
  K.markt = spieler.filter(p => !p.eigen && !(p.verein && normName(p.verein) === meinClub));
  K.elf = stammelf(K.eigene, E);
  K.maxMin = Math.max(0, ...K.eigene.map(p => p.$.min || 0));
  const lf = ligaFaktor(E.liga, E); K.ligaF = lf.f; K.ligaBekannt = lf.bekannt; K.lnLiga = Math.log(lf.f);
  const gehaelter = K.eigene.filter(p => p.gehalt != null);
  K.gehaltSumme = gehaelter.reduce((a, p) => a + mitte(p.gehalt), 0); K.gehaltFehlt = K.eigene.length - gehaelter.length;
  K.gehaltFrei = E.gehaltsbudget - K.gehaltSumme;
  K.P = marktmodell(K.M, spieler); K.J = entwicklungskurve(K.M); teuerstesAlter(K.P, K.J);
  if (melde) { melde(.4, 'Spieler bewerten'); await pause(); }
  const eigene = new Set(K.eigene); let t = performance.now();
  for (let i = 0; i < spieler.length; i++) {
    const p = spieler[i]; bewerte(K, p, eigene.has(p));
    if (melde && (i & 63) === 0 && performance.now() - t > 40) { melde(.4 + .6 * i / spieler.length, 'Spieler bewerten'); await pause(); t = performance.now(); }
  }
  K.dauer = performance.now() - K.t0;
  return K;
}
function bewerte(K, p, istEigen) {
  const E = K.E, x = p.$, g = x.haupt;
  x.fair = x.fairStr = null; x.fairNah = 0; x.proj = null;
  if (x.L != null && x.alter != null) {
    const Q = K.P[g], c = x.vereinslos || x.rest == null ? Q.cMed : x.rest;
    const v = vergleichswert(Q, x.z, x.alter, Math.log(x.liga.f), c, p);
    if (v) { x.fair = Math.exp(v.ln); x.fairStr = v.str; x.fairNah = v.nah; }
  }
  x.sz = x.L != null ? spielzeitCheck(p, K.elf, K.eigene) : null;
  if (istEigen) { x.ds = datensicherheit(K, p, g); x.verkauf = verkaufsCheck(K, p); return; }
  if (x.fair != null) {
    const pr = []; for (const h of HORIZONTE) { const q = prognose(K, p, g, h, K.lnLiga, Math.max(.1, E.vertragsjahre - h), x.sz ? x.sz.anteil : null); if (!q) break; pr.push(q); }
    if (pr.length === 3) x.proj = pr;
  }
  x.ds = datensicherheit(K, p, g);
  x.k = rechneKauf(K, p, p.deal);
  x.u = urteile(K, p, x.k);
}

/* ---------- Abfragen für die Oberfläche ---------- */
/* Ähnlichkeit zweier Spieler: mittlerer Abstand der Prozentränge ihrer Rollenmerkmale */
function aehnlichkeit(M, g, a, b, rolle) {
  const G = M[g], i = G.idx.get(a), j = G.idx.get(b); if (i == null || j == null) return 0;
  const r = ROLLEN[g].find(q => q.n === rolle) || ROLLEN[g][0]; let s = 0, w = 0;
  for (const [quelle, gew] of [[G.stat, r.s], [G.attr, r.a]]) for (const k in gew) { const q = quelle[k]; if (!q || isNaN(q.pct[i]) || isNaN(q.pct[j])) continue; s += gew[k] * Math.abs(q.pct[i] - q.pct[j]); w += gew[k]; }
  return w ? 100 - s / w : 0;
}
function nachfolger(K, p, anzahl, erloes) {
  const g = K.elf.typen && p.$.sz && p.$.sz.g || p.$.haupt; if (!g || !p.$.g[g]) return [];
  const seite = p.$.pos[g] || 'Z', geldDa = K.E.transferbudget + (erloes || 0), gehaltDa = K.gehaltFrei + (mitte(p.gehalt) || 0), L = p.$.g[g].L;
  const kand = K.markt.filter(q => { const x = q.$; return x.g[g] && x.k && x.k.preis != null && x.k.preis <= geldDa && (x.k.gehalt == null || x.k.gehalt <= gehaltDa) && x.alter < Math.max(K.E.altersgrenze + 1, 24) && x.pos[g].split('').some(s => seite.includes(s)) && x.ds.stufe !== 'niedrig' && !q.unverkaeuflich; });
  const wert = q => { const x = q.$, d = x.g[g].L - L; return (d >= 0 ? 20 + Math.min(d, 15) * .6 : 20 + d * 1.6) + .25 * aehnlichkeit(K.M, g, p, q, p.$.g[g].rolle) + 14 * Math.tanh((x.k.erwartet || 0) / Math.max(1, K.E.mindestgewinn * 3)) + (x.u.urteil === 'KAUFEN' ? 6 : 0); };
  return kand.map(q => ({ p: q, wert: wert(q), g, aehnlich: aehnlichkeit(K.M, g, p, q, p.$.g[g].rolle) })).sort((a, b) => b.wert - a.wert).slice(0, anzahl || 3);
}
function guenstigerAehnlich(K, p, g, rolle, anzahl) {
  const grenze = p.$.k && p.$.k.preis || p.$.wert || Infinity, L = p.$.g[g] ? p.$.g[g].L : 0;
  return K.markt.filter(q => q !== p && q.$.g[g] && q.$.k && q.$.k.preis != null && q.$.k.preis < grenze * .9 && q.$.g[g].L >= L - 12)
    .map(q => ({ p: q, aehnlich: aehnlichkeit(K.M, g, p, q, rolle) })).sort((a, b) => b.aehnlich - a.aehnlich).slice(0, anzahl || 5);
}
/* Ablösefrei-Radar */
function abloesefrei(K, monate) {
  if (K.radar && K.radar.monate === monate) return K.radar.slice();
  const l = [];
  for (const p of K.markt) {
    const x = p.$; if (!(x.vereinslos || (x.rest != null && x.rest * 12 <= monate)) || x.L == null) continue;
    const kf = x.vereinslos ? x.k : rechneKauf(K, p, null, true);
    l.push({ p, frei: kf, rest: x.vereinslos ? 0 : x.rest, u: urteile(K, p, kf), art: x.vereinslos ? 'vereinslos' : x.rest <= .5 ? 'vorvertrag' : 'spaeter' });
  }
  l.sort((a, b) => ((b.frei.erwartet == null ? -Infinity : b.frei.erwartet) - (a.frei.erwartet == null ? -Infinity : a.frei.erwartet)));
  K.radar = l; l.monate = monate; return l.slice();
}
/* Ligen-Vergleich: Wie viel kostet gleiche Leistung bei gleichem Alter und Vertrag? */
function ligenVergleich(K, gruppe) {
  const l = new Map();
  for (const g of GRUPPEN) {
    if (gruppe && g !== gruppe) continue;
    const Q = K.P[g]; if (!Q || !Q.b) continue;
    const ohneLiga = Q.pool.filter(e => !e.fremd).map(e => ({ e, r: e.w - Q.b[0] - teilwert(Q, e.z, e.a, 0, e.c) }));
    const m = median(ohneLiga.map(o => o.r));
    for (const { e, r } of ohneLiga) { const n = e.p.$.liga.name; if (!l.has(n)) l.set(n, { name: n, f: e.p.$.liga.f, bekannt: e.p.$.liga.bekannt, r: [], L: [], w: [], kauf: 0 }); const t = l.get(n); t.r.push(r - m); t.L.push(e.p.$.L); t.w.push(e.p.$.wert); if (!e.p.eigen && e.p.$.u && e.p.$.u.urteil === 'KAUFEN') t.kauf++; }
  }
  return [...l.values()].filter(t => t.r.length >= 8).map(t => ({ name: t.name, f: t.f, bekannt: t.bekannt, n: t.r.length, index: Math.exp(median(t.r)), L: median(t.L), wert: median(t.w), kauf: t.kauf, punkte: schnitt(t.L) / (schnitt(t.w) / 1e5) })).sort((a, b) => a.index - b.index);
}
/* Güte des Modells: Wie weit liegt der faire Wert vom Marktwert weg? (jeder Spieler ohne sich selbst geschätzt) */
function modellguete(K) {
  const a = []; for (const p of K.spieler) if (p.$.fair && p.$.wert >= 1000 && !p.$.vereinslos) a.push(Math.abs(Math.log(p.$.wert / p.$.fair)));
  return a.length ? { n: a.length, median: Math.exp(median(a)) - 1 } : null;
}
