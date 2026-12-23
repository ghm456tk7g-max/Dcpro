/* ===================================================================
   43 · TALENT: wie gut ist jemand für sein Alter, und wo führt das hin?
   Das verborgene Potenzial (PA) liest ScoutIQ nicht. Gerechnet wird nur mit dem, was zu sehen ist:
   1. Platz unter allen Gleichaltrigen auf seiner Position, nach der Eignung in seiner besten Rolle
   2. Prognose: Was können heute die Spieler, die mit 24 auf einem ähnlichen Platz stehen?
   3. Fortschritt, Spielpraxis und Entschlossenheit
   =================================================================== */
const TALENT_BIS = 23, WUNDER_BIS = 21, REIF = 24, PROFI_BIS = 31;
const TALENT_GEW = { p: 60, f: 15, s: 15, e: 10 };
/* [Name, höchstens Platz, höchstens dieser Anteil am Jahrgang] */
const TALENT_STUFEN = [['Wunderkind', 5, .05], ['Großes Talent', 25, .15], ['Talent', 100, .4]];
Object.assign(URTEIL_ART, { 'Wunderkind': ['w', 'stern'], 'Großes Talent': ['w2', 'stern'], 'Talent': ['n', 'pfeil'] });
/* So oft verdoppelt sich sein Platz pro Jahr, weil andere ihn überholen (Annahme, bis der Spielstand es selbst zeigt) */
const TALENT_TEMPO = { v: 1, r: 1 / 3, o: 0 };

const Talent = (() => {
  let D = null;
  const jahrgang = a => Math.max(16, a), schluessel = (g, a) => g * 100 + a;
  /* Ein Wert an einer Stelle zwischen zwei Plätzen, Liste absteigend sortiert */
  const stelle = (l, x) => { const j = klemme(x, 0, l.length - 1), a = Math.floor(j); return l[a] + (l[Math.min(l.length - 1, a + 1)] - l[a]) * (j - a); };
  const besserAls = (l, x) => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m] > x) a = m + 1; else b = m; } return a; };   /* wie viele sind besser? */

  function daten() {
    const P = App.paket; if (D && D.P === P) return D; if (!P) return null;
    const n = P.n, e = new Float64Array(n).fill(NaN), nach = new Map();
    for (let i = 0; i < n; i++) { const a = P.S.alter[i], g = P.haupt[i]; if (a < 0 || a > PROFI_BIS || g > 7) continue; const x = Scout.besteRolle(i, 1 << g).e; if (isNaN(x)) continue; e[i] = x; const k = schluessel(g, jahrgang(a)); let l = nach.get(k); if (!l) nach.set(k, l = []); l.push(x); }
    for (const [k, l] of nach) nach.set(k, Float64Array.from(l).sort().reverse());
    D = { P, e, nach, pool: new Map(), profis: new Map(), platz: new Map() }; return D;
  }
  /* Drei Jahrgänge zusammen glätten Zufälle. Deshalb zählt jeder Platz dreifach */
  function pool(g, a) { const k = schluessel(g, a); let l = D.pool.get(k); if (!l) { l = Float64Array.from([a - 1, a, a + 1].flatMap(x => Array.from(D.nach.get(schluessel(g, x)) || []))).sort().reverse(); D.pool.set(k, l); } return l; }
  const niveau = (g, a, rang) => { const l = pool(g, a); return l.length < 10 ? NaN : stelle(l, 3 * rang - 2); };
  function rang(i) { const d = daten(), a = d.P.S.alter[i]; if (isNaN(d.e[i])) return null; const l = d.nach.get(schluessel(d.P.haupt[i], jahrgang(a))); return { platz: besserAls(l, d.e[i]) + 1, von: l.length }; }

  /* Wie stark verschieben sich die Plätze wirklich? Gemessen an einem Stand, der rund ein Jahr alt ist */
  function tempo() {
    const d = daten(); if (d.tempo) return d.tempo; const P = d.P, sonst = Object.assign({ gemessen: 0 }, TALENT_TEMPO); if (!App.zeitDa) return sonst;
    const z = App.zeit.filter(q => { const t = tage(q.datum, P.datum); return t >= 200 && t <= 800; }).sort((a, b) => Math.abs(tage(a.datum, P.datum) - 365) - Math.abs(tage(b.datum, P.datum) - 365))[0]; if (!z) return d.tempo = sonst;
    const j = tage(z.datum, P.datum) / 365.25, G = new Map(), plan = GRUPPEN.map(g => HROLLEN[g].map(r => { const w = Object.entries(r.a).filter(([a]) => z.attrNr.has(a)); return { nr: w.map(([a]) => z.attrNr.get(a)), w: w.map(x => x[1]), sum: w.reduce((s, x) => s + x[1], 0) }; }));
    for (let i = 0; i < P.n; i++) {
      if (isNaN(d.e[i]) || P.S.alter[i] > 24) continue; const geb = datumAusZahl(P.S.geb[i]), dann = geb ? Math.floor(jahre(geb, z.datum)) : Math.round(P.S.alter[i] - j); if (dann > WUNDER_BIS || dann < 14) continue; const q = zeitPlatz(z, P.uid(i)); if (q < 0) continue; let e = NaN;
      for (const r of plan[P.haupt[i]]) { let s = 0, ok = true; for (let m = 0; m < r.nr.length; m++) { const v = z.attr[q * z.nAttr + r.nr[m]]; if (!v) { ok = false; break; } s += r.w[m] * v; } if (ok) { const x = s / r.sum / 5; if (!(x <= e)) e = x; } }
      if (isNaN(e)) continue; const k = schluessel(P.haupt[i], jahrgang(dann)); if (!G.has(k)) G.set(k, []); G.get(k).push([e, d.e[i]]);
    }
    const f = []; for (const l of G.values()) { if (l.length < 60) continue; const jetzt = Float64Array.from(l, x => x[1]).sort().reverse(); l.sort((a, b) => b[0] - a[0]).slice(0, 30).forEach((x, m) => f.push(Math.log2((besserAls(jetzt, x[1]) + 1) / (m + 1)) / j)); }
    if (f.length < 90) return d.tempo = sonst; const s = Float64Array.from(f).sort(), r = klemme(quantil(s, .5), 0, 1.5); return d.tempo = { r, v: klemme(quantil(s, .8), r + .2, 3), o: 0, gemessen: f.length, seit: z.datum };
  }
  /* Eignung in jedem Jahr bis 24, in drei Fällen. Wer jung ist, wird dabei nie schlechter als heute */
  function prognose(i) {
    const d = daten(), a = d.P.S.alter[i], r = rang(i); if (!r || a < 0 || a >= REIF) return null; const T = tempo(), g = d.P.haupt[i], l = [{ a, v: d.e[i], r: d.e[i], o: d.e[i] }];
    for (let t = Math.max(a + 1, 17); t <= REIF; t++) { const v = l[l.length - 1], q = { a: t }; for (const s of ['v', 'r', 'o']) { const x = niveau(g, t, r.platz * Math.pow(2, T[s] * (t - a))); if (isNaN(x)) return null; q[s] = Math.max(v[s], x); } l.push(q); } return l;
  }
  /* Anteil der Profis von 23 bis 31 auf seiner Position, die weniger können */
  function gegenProfis(g, e) { const d = daten(); let l = d.profis.get(g); if (!l) { const x = []; for (let i = 0; i < d.P.n; i++) if (d.P.haupt[i] === g && d.P.S.alter[i] >= 23 && !isNaN(d.e[i])) x.push(d.e[i]); d.profis.set(g, l = Float64Array.from(x).sort()); } return l.length < 20 ? null : rangAnteil(l, e); }
  /* Wer ist heute 23 bis 25 und kann ungefähr so viel? */
  function vorbilder(i, e, n) { const d = daten(), P = d.P, g = P.haupt[i], l = []; for (let k = 0; k < P.n; k++) if (k !== i && P.haupt[k] === g && P.S.alter[k] >= 23 && P.S.alter[k] <= 25 && !isNaN(d.e[k])) l.push([Math.abs(d.e[k] - e), k]); return l.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n || 4).map(x => x[1]).sort((a, b) => d.e[b] - d.e[a]); }

  /* ---------- Talentwert 0 bis 100 für alle bis 23 ---------- */
  function werte() {
    const d = daten(); if (!d) return null; if (d.w) return d; const P = d.P, S = P.S, n = P.n, w = d.w = new Float64Array(n).fill(NaN), stufe = d.stufe = new Int8Array(n).fill(-1), teil = d.teil = { p: new Float64Array(n).fill(NaN), f: new Float64Array(n).fill(NaN), s: new Float64Array(n).fill(NaN), e: new Float64Array(n).fill(NaN) };
    const G = talentGewichte(), seit = Scout.damals, lang = seit && tage(seit, P.datum) >= 60, dA = lang ? Scout.werte('dAttr') : null, lf = P.L.liga.map(x => ligaFaktor(x, App.E).f), jung = []; d.seit = lang ? seit : null;
    for (let i = 0; i < n; i++) if (!isNaN(d.e[i]) && S.alter[i] <= TALENT_BIS) jung.push(i);
    /* Rang unter Gleichaltrigen, alle Positionen zusammen */
    const imJahrgang = (f, aus, pruef) => { const J = new Map(); for (const i of jung) { const v = f(i); if (isNaN(v)) continue; const a = jahrgang(S.alter[i]); if (!J.has(a)) J.set(a, []); J.get(a).push(v); } for (const [a, l] of J) J.set(a, l.length < 20 || pruef && !pruef(l) ? null : Float64Array.from(l).sort()); for (const i of jung) { const v = f(i), l = J.get(jahrgang(S.alter[i])); if (!isNaN(v) && l) aus[i] = 100 * rangAnteil(l, v); } };
    if (dA) imJahrgang(i => dA[i], teil.f); imJahrgang(i => S.min[i] * lf[S.liga[i]], teil.s, l => l.filter(v => v > 0).length >= l.length * .15);
    const ent = P.attrNr.get('entschlossenheit');
    for (const i of jung) {
      const r = rang(i); teil.p[i] = Math.max(0, 100 - 20 * Math.log10(r.platz)); if (ent != null && S.attr[i * P.nAttr + ent]) teil.e[i] = S.attr[i * P.nAttr + ent];
      let s = 0, m = 0; for (const k in G) if (!isNaN(teil[k][i])) { s += G[k] * teil[k][i]; m += G[k]; } if (m) w[i] = s / m;
      stufe[i] = TALENT_STUFEN.findIndex(([, p, a]) => r.platz <= Math.min(p, Math.max(1, Math.ceil(a * r.von))));
    }
    return d;
  }
  const wert = i => { const d = werte(); return d ? d.w[i] : NaN; }, mit24 = i => { const d = werte(); if (!d || isNaN(d.w[i])) return NaN; if (!d.m24) d.m24 = new Map(); let x = d.m24.get(i); if (x === undefined) { const p = prognose(i); x = p ? p[p.length - 1].r : NaN; d.m24.set(i, x); } return x; };
  const stufe = i => { const d = werte(), s = d ? d.stufe[i] : -1; return s < 0 ? null : TALENT_STUFEN[s][0]; }, eignung = i => { const d = daten(); return d ? d.e[i] : NaN; };
  /* Alle Teile einer Bewertung, für die Erklärung */
  function info(i) {
    const d = werte(); if (!d || isNaN(d.w[i])) return null; const G = talentGewichte(), r = rang(i), t = {}; for (const k in G) t[k] = isNaN(d.teil[k][i]) ? null : d.teil[k][i]; const summe = Object.keys(G).reduce((s, k) => s + (t[k] == null ? 0 : G[k]), 0), min = d.P.S.min[i];
    return { wert: d.w[i], stufe: stufe(i), rang: r, teile: t, anteil: k => t[k] == null ? 0 : G[k] / summe, e: d.e[i], seit: d.seit, prognose: prognose(i), sicher: t.f != null && t.s != null && min >= 900 ? 'hoch' : t.s != null && min >= 270 || t.f != null ? 'mittel' : 'niedrig' };
  }
  function liste(bis) { const d = werte(), l = []; if (d) for (let i = 0; i < d.P.n; i++) if (!isNaN(d.w[i]) && d.P.S.alter[i] <= (bis || WUNDER_BIS)) l.push(i); return l; }
  return { neu() { D = null; }, wert, mit24, stufe, eignung, info, liste, rang, prognose, gegenProfis, vorbilder, tempo };
})();
/* Gewichte des Talentwerts, änderbar unter Talente → „So rechnet ScoutIQ“ */
function talentGewichte() { const g = Object.assign({}, TALENT_GEW, App.P && App.P.talentGew); return Object.values(g).some(x => x > 0) ? g : TALENT_GEW; }

/* ---------- Kann ich ihn mir leisten, und käme er? ---------- */
/* Dieselben Regeln wie im Kaufcheck: Anteil am Budget, Niveau im Verein. Für jeden Spieler im Spiel, auch außerhalb des Modells */
function preisZu(i) { const P = App.paket, q = Scout.modellZu(i); if (q && q.$.k && q.$.k.preis != null) return q.$.k.preis; if (P.S.verein[i] === 0) return 0; const w = P.wert(i); return w == null ? null : w * (1 + App.E.kaufaufschlag / 100); }
function machbar(i) {
  const K = App.K, P = App.paket, p = preisZu(i); if (p == null || p > App.E.transferbudget * App.E.budgetanteil / 100) return false; if (!K || K.leer || !K.eigene.length) return true;
  const g = P.gehalt(i), e = erreichbar(K, { $: { wert: P.wert(i), fair: null } }, { gehalt: g == null ? null : g * (1 + App.E.gehaltsaufschlag / 100) }); return !e || e.ok;
}
/* Der schwächste Stammspieler einer Positionsgruppe. „frei“: in der Formation ist ein Platz unbesetzt */
function stammNiveau(g) {
  const K = App.K, P = App.paket; if (!K || K.leer || !K.eigene.length) return null; const pl = K.elf.plaetze.filter(s => s.g === GRUPPEN[g]); if (!pl.length) return { keinPlatz: true };
  const l = pl.map(s => K.elf.besetzt.get(s.nr)).map(p => p ? P.platz(p.id) : -1), da = l.filter(i => i >= 0).map(i => ({ i, e: Scout.besteRolle(i, 1 << g).e })).filter(q => !isNaN(q.e)).sort((a, b) => a.e - b.e);
  return Object.assign({ frei: da.length < pl.length, stamm: new Set(da.map(q => q.i)) }, da[0]);
}
const STAMM_LUFT = .3;   /* so knapp darunter gilt noch als gleich gut */
/* Wann erreicht ein junger Spieler meinen schwächsten Stammspieler? */
function wannSoWeit(i) {
  const g = App.paket.haupt[i], s = stammNiveau(g), pr = Talent.prognose(i), e = Talent.eignung(i); if (!s || !pr || isNaN(e)) return null; if (s.keinPlatz) return { s, art: 'KEIN PLATZ' }; if (s.stamm.has(i)) return { s, art: 'STAMMSPIELER' }; if (s.frei || e >= s.e - STAMM_LUFT) return { s, art: 'BEREIT', jahre: 0 };
  const r = pr.find(q => q.r >= s.e - STAMM_LUFT), o = pr.find(q => q.o >= s.e - STAMM_LUFT), a = pr[0].a; return r ? { s, art: r.a - a <= 2 ? 'BALD SO WEIT' : 'BRAUCHT ZEIT', jahre: r.a - a } : o ? { s, art: 'FRAGLICH', jahre: o.a - a } : { s, art: 'REICHT NICHT' };
}
Object.assign(URTEIL_ART, { 'STAMMSPIELER': ['g', 'ja'], 'BEREIT': ['g', 'ja'], 'BALD SO WEIT': ['m', 'pfeil'], 'BRAUCHT ZEIT': ['m', 'halt'], 'FRAGLICH': ['n', 'auge'], 'REICHT NICHT': ['r', 'nein'], 'KEIN PLATZ': ['n', 'halt'] });
