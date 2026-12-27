/* ===================================================================
   69 · TAKTIK: die beste 4-2-3-1 aus dem eigenen Kader
   Die Statistik entscheidet, wer spielt. Die Attribute entscheiden, in welcher Rolle. Beides lässt sich umstellen.
   Jede Zahl ist ein Rang von 0 bis 100 auf der Position: 80 heißt besser als 80 % aller Spieler dort.
   =================================================================== */
/* j Position im Spiel, auch: ersatzweise, g Gruppe, z Linie ohne Ball: dort soll er sich ebenfalls auskennen, s Seite */
const TK_PLAETZE = [
  { k: 'TW', n: 'Torwart', kurz: 'TW', g: 'TW', j: 0, s: '' },
  { k: 'LV', n: 'Linker Verteidiger', kurz: 'LV', g: 'AV', j: 2, auch: 13, s: 'L' }, { k: 'IVL', n: 'Innenverteidiger links', kurz: 'IV', g: 'IV', j: 3, s: 'L' }, { k: 'IVR', n: 'Innenverteidiger rechts', kurz: 'IV', g: 'IV', j: 3, s: 'R' }, { k: 'RV', n: 'Rechter Verteidiger', kurz: 'RV', g: 'AV', j: 4, auch: 14, s: 'R' },
  { k: 'DML', n: 'Defensives Mittelfeld links', kurz: 'DM', g: 'DM', j: 5, s: 'L' }, { k: 'DMR', n: 'Defensives Mittelfeld rechts', kurz: 'DM', g: 'DM', j: 5, s: 'R' },
  { k: 'OML', n: 'Offensives Mittelfeld links', kurz: 'OML', g: 'FL', j: 9, z: 6, s: 'L' }, { k: 'OMZ', n: 'Offensives Mittelfeld Mitte', kurz: 'OMZ', g: 'OM', j: 10, s: '' }, { k: 'OMR', n: 'Offensives Mittelfeld rechts', kurz: 'OMR', g: 'FL', j: 11, z: 8, s: 'R' },
  { k: 'ST', n: 'Stürmer', kurz: 'ST', g: 'ST', j: 12, s: '' }
];
const TK_PLATZ = Object.fromEntries(TK_PLAETZE.map(s => [s.k, s]));
/* Zwei Muster je Seite. Innen: Der Flügel zieht nach innen, der Verteidiger macht die Breite. Außen: Der Flügel bleibt außen, der Verteidiger sichert */
const TK_AV = { innen: ['Flügelverteidiger', 'Spielmachender Flügelverteidiger'], aussen: ['Inverser Außenverteidiger', 'Außenverteidiger'] }, TK_FL = { innen: ['Halbraumflügel', 'Inverser Außenstürmer', 'Äußerer Spielmacher'], aussen: ['Flügelspieler'] };
const TK_MIT = {
  TW: ['Ballspielender Torwart', 'Torwart'], IVL: ['Ballspielender Innenverteidiger', 'Innenverteidiger'], IVR: ['Ballspielender Innenverteidiger', 'Innenverteidiger'],
  DML: ['Tiefer Spielmacher'], DMR: ['Defensiver Mittelfeldspieler', 'Abschirmender Sechser'], OMZ: ['Vorgezogener Spielmacher', 'Offensiver Mittelfeldspieler', 'Zweiter Stürmer'],
  ST: ['Mittelstürmer', 'Halbraumstürmer', 'Zielspieler', 'Hängende Spitze']
};
const TK_OHNE = {
  TW: ['Torwart'], AV: ['Pressender Außenverteidiger', 'Abwartender Außenverteidiger'], IVL: ['Absichernder Innenverteidiger'], IVR: ['Stoppender Innenverteidiger'], DML: ['Halbverteidiger', 'Abschirmender Sechser'], DMR: ['Pressender Sechser'],
  FL: ['Äußerer Mittelfeldspieler', 'Umschaltflügelspieler'], OMZ: ['Mitarbeitender Zehner', 'Zentraler Umschaltzehner'], ST: ['Zentraler Umschaltstürmer', 'Ausweichender Umschaltstürmer']
};
const TK_FALLEN = new Set(['Hängende Spitze', 'Falsche Neun']), TK_TIEFE = new Set(['Inverser Außenstürmer', 'Außenstürmer', 'Zweiter Stürmer']), TK_BREIT = new Set(['Flügelverteidiger', 'Spielmachender Flügelverteidiger', 'Vorgezogener Flügelverteidiger', 'Flügelspieler', 'Äußerer Mittelfeldspieler', 'Weiter Achter']);
const TK_AUFBAU = new Set(['Tiefer Spielmacher', 'Box-to-Box-Spielmacher', 'Abkippender Sechser']), TK_HALTEN = new Set(['Tiefer Spielmacher', 'Defensiver Mittelfeldspieler', 'Abschirmender Sechser', 'Abkippender Sechser']);
const TK_SPIELE = REF_MINUTEN / 90, TK_FUSS = { AV: [15, .5], IV: [12, .3], FL: [15, .6] };   /* Fuß, 1 bis 20: ab wann gut genug, Abzug je fehlendem Punkt. TK_SPIELE: Wer weniger ganze Spiele hat, dessen Statistik zählt nicht */
const TK_BASIS = { statistik: 'Statistik', beides: 'Beides', attribute: 'Attribute' }, TK_FREI = () => ({ basis: 'statistik', zweite: false, aus: [], fest: {}, mit: {}, ohne: {}, stil: 'kader', spiel: {}, ist: {} });
const taktik = () => App.taktik || (App.taktik = TK_FREI()), sichereTaktik = () => Speicher.schreib('taktik', App.taktik), tkBasis = () => experte() ? 'statistik' : taktik().basis;
const tkRolle = (g, n) => SROLLEN[g].find(r => r.n === n) || null, tkRollen = (g, l) => l.map(n => tkRolle(g, n)).filter(Boolean);
/* Aus einer Sicherung nur nehmen, was stimmen kann */
function tkPruefe(d) {
  const T = TK_FREI(), o = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}; d = o(d); if (typeof d.basis === 'string' && Object.hasOwn(TK_BASIS, d.basis)) T.basis = d.basis; T.zweite = d.zweite === true; if (typeof d.stil === 'string' && Object.hasOwn(SW_STILE, d.stil)) T.stil = d.stil; for (const f of ['spiel', 'ist']) for (const [k, v] of Object.entries(o(d[f]))) if (Object.hasOwn(SW_ANW, k) && typeof v === 'string' && Object.hasOwn(SW_ANW[k].o, v)) T[f][k] = v; T.aus = (Array.isArray(d.aus) ? d.aus : []).filter(x => typeof x === 'string' && x).slice(0, 200);
  for (const [k, v] of Object.entries(o(d.fest))) if (TK_PLATZ[k] && typeof v === 'string' && v && !Object.values(T.fest).includes(v)) T.fest[k] = v; for (const w of ['mit', 'ohne']) for (const [k, v] of Object.entries(o(d[w]))) if (TK_PLATZ[k] && typeof v === 'string' && SROLLEN[TK_PLATZ[k].g].some(r => r.k === v)) T[w][k] = v; return T;
}

/* ---------- Rang nach Statistik: die beste Rolle zählt, wie bei der Leistung im Modell, nur ohne Attribute ---------- */
const TK_RANG = { K: null, s: {}, a: {}, p: null };
function tkStatFeld(g) {
  const K = App.K; if (TK_RANG.K !== K) { TK_RANG.K = K; TK_RANG.s = {}; } if (TK_RANG.s[g]) return TK_RANG.s[g]; const G = K.M[g], n = G ? G.n : 0, z = new Float64Array(n).fill(NaN), rolle = new Int8Array(n).fill(-1);
  if (G && G.rollen) G.rollen.forEach((q, nr) => { const l = []; for (let i = 0; i < n; i++) if (!isNaN(q.S[i]) && G.mit[i].$.n90 >= TK_SPIELE) l.push(q.S[i]); if (l.length < 8) return; const m = schnitt(l), sd = streuung(l) || 1; for (let i = 0; i < n; i++) if (!isNaN(q.S[i])) { const v = (q.S[i] - m) / sd; if (isNaN(z[i]) || v > z[i]) { z[i] = v; rolle[i] = nr; } } });
  const maß = []; for (let i = 0; i < n; i++) if (!isNaN(z[i]) && G.mit[i].$.n90 >= TK_SPIELE) maß.push(z[i]); return TK_RANG.s[g] = { G, z, rolle, mass: Float64Array.from(maß).sort() };
}
/* { rang, rolle, S, n90, wenig } oder null, wenn es keine Statistik gibt */
function tkStatistik(i, g) {
  const q = Scout.modellZu(i), F = q && tkStatFeld(g), n = F && F.G && F.G.idx.get(q); if (n == null || isNaN(F.z[n]) || !F.mass.length) return null; const r = F.G.rollen[F.rolle[n]], n90 = q.$.n90 || 0;
  return { rang: 100 * rangAnteil(F.mass, F.z[n]), rolle: r.r.n, S: r.S[n], n90, wenig: n90 < TK_SPIELE, von: F.mass.length, cov: r.covS[n], p: q };
}
/* ---------- Rang nach Attributen: Eignung für beide Rollen im Schnitt, verglichen mit allen auf der Position ---------- */
const tkEignung = (i, mit, ohne) => (Scout.eignung(i, mit) + Scout.eignung(i, ohne)) / 2;
function tkAttribute(i, g, mit, ohne) {
  const P = App.paket, e = tkEignung(i, mit, ohne); if (isNaN(e)) return null; if (TK_RANG.p !== P) { TK_RANG.p = P; TK_RANG.a = {}; } const k = g + mit.k + ohne.k + JSON.stringify([mit.a, ohne.a]), nr = GRUPPEN.indexOf(g); let m = TK_RANG.a[k];
  if (!m) { const l = []; for (let x = 0; x < P.n; x++) if (P.gruppen[x] >> nr & 1) { const v = tkEignung(x, mit, ohne); if (!isNaN(v)) l.push(v); } m = TK_RANG.a[k] = Float64Array.from(l).sort(); }
  return { rang: 100 * rangAnteil(m, e), e, von: m.length };
}

/* ---------- Ein Spieler auf einem Platz ---------- */
/* Abzüge in Rangpunkten: Position nicht perfekt, falscher Fuß, ohne Ball fremde Linie. Der Fuß steht im Paket von 0 bis 100, die Position von 0 bis 20 */
function tkAbzug(i, s, innen) {
  const P = App.paket, stufe = j => P.S.pos[15 * i + j], l = [], a = Math.max(stufe(s.j), s.auch ? stufe(s.auch) - 2 : 0); if (a < 20) l.push(['Diese Position beherrscht er zu ' + a + ' von 20', 20 - a]);
  const f = TK_FUSS[s.g]; if (f && s.s) { const links = s.s === 'L' !== (s.g === 'FL' && innen), v = P.S.fuss[2 * i + (links ? 0 : 1)], w = Math.max(1, v / 5); if (v > 0 && w < f[0]) l.push([(links ? 'Linker' : 'Rechter') + ' Fuß zu schwach für diese Seite', (f[0] - w) * f[1]]); }
  if (s.z && stufe(s.z) < KANN) l.push(['Ohne Ball rückt er auf eine Linie zurück, die er nicht gelernt hat', 3]); return l;
}
const tkKannPlatz = (i, s) => { const P = App.paket; return P.S.pos[15 * i + s.j] >= KANN || !!s.auch && P.S.pos[15 * i + s.auch] >= KANN; };
/* Rollenpaare, die auf einem Platz in Frage kommen. Was der Trainer selbst gewählt hat, gilt */
function tkRollenpaare(s, muster) {
  const T = taktik(), g = s.g, w = (art, l) => { const f = T[art][s.k] && SROLLEN[g].find(r => r.k === T[art][s.k]); return f ? [f] : tkRollen(g, l); }; return { mit: w('mit', g === 'AV' ? TK_AV[muster] : g === 'FL' ? TK_FL[muster] : TK_MIT[s.k]), ohne: w('ohne', TK_OHNE[s.k] || TK_OHNE[g]) };
}
/* Alles zu einem Spieler auf einem Platz: Rollen nach Eignung, Rang nach Statistik und Attributen, Abzüge, Endwert */
function tkSpieler(i, s, muster, basis) {
  const R = tkRollenpaare(s, muster), ex = experte(), beste = l => { let b = null, w = -1; for (const r of l) { const e = Scout.eignung(i, r); if (e > w) { w = e; b = r; } } return b || l[0]; }, st = tkStatistik(i, s.g);
  const mit = ex && R.mit.length > 1 ? st && R.mit.find(r => r.n === st.rolle) || R.mit[0] : beste(R.mit), ohne = ex ? R.ohne[0] : beste(R.ohne), innen = s.g === 'FL' ? !TK_BREIT.has(mit.n) : false, at = ex ? null : tkAttribute(i, s.g, mit, ohne), ab = tkAbzug(i, s, innen), minus = ab.reduce((a, x) => a + x[1], 0), E = App.E;
  let roh = null, gS = 0, gA = 0; const gut = st && !st.wenig;
  if (basis === 'statistik') { if (gut) { roh = st.rang; gS = 1; } } else if (basis === 'attribute') { if (at) { roh = at.rang; gA = 1; } }
  else { gS = gut ? E.gewStat * st.n90 / (st.n90 + Math.max(0, E.glaettung)) * st.cov : 0; gA = at ? Math.max(E.gewAttr, 1e-6) : 0; if (gS + gA > 0) { roh = ((gS ? gS * st.rang : 0) + (gA ? gA * at.rang : 0)) / (gS + gA); const t = gS + gA; gS /= t; gA /= t; } }
  return { i, s, muster, mit, ohne, innen, st, at, ab, minus, roh, gS, gA, w: roh == null ? null : Math.max(0, roh - minus) };
}

/* ---------- Die Elf: für jedes Muster die beste Verteilung aller Spieler auf alle Plätze ---------- */
/* Ungarische Methode: höchste Summe, jeder Spieler nur einmal. W[platz][spieler], fehlende Paare sind -1e6 */
function tkVerteile(W) {
  const n = W.length, m = W[0].length, u = new Float64Array(n + 1), v = new Float64Array(m + 1), p = new Int32Array(m + 1), weg = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) { p[0] = i; let j0 = 0; const min = new Float64Array(m + 1).fill(Infinity), da = new Uint8Array(m + 1); do { da[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0; for (let j = 1; j <= m; j++) if (!da[j]) { const c = -W[i0 - 1][j - 1] - u[i0] - v[j]; if (c < min[j]) { min[j] = c; weg[j] = j0; } if (min[j] < d) { d = min[j]; j1 = j; } } for (let j = 0; j <= m; j++) if (da[j]) { u[p[j]] += d; v[j] -= d; } else min[j] -= d; j0 = j1; } while (p[j0] !== 0); do { const j1 = weg[j0]; p[j0] = p[j1]; j0 = j1; } while (j0); }
  const a = new Array(n).fill(-1); for (let j = 1; j <= m; j++) if (p[j]) a[p[j] - 1] = j - 1; return a;
}
/* Zweite Mannschaft und Jugend spielen in anderen Ligen. Das Spiel nennt dafür nur die Liga des Vereins */
const tkUnten = i => inZweiter(i) || JUGEND.test(App.paket.team(i)) && !App.paket.verliehen(i), tkKader = () => { const P = App.paket, T = taktik(); return meineZeilen().filter(i => !P.verliehen(i) && (T.zweite || !tkUnten(i))); };
const TK_NOT = -400, TK_LEER = -1e6, TK_KNAPP = .02;   /* TK_KNAPP: Liegen zwei fast gleichauf, entscheiden die Attribute, höchstens zwei Punkte. TK_NOT: Wer den Platz beherrscht, aber keine Zahlen hat, spielt nur, wenn sonst niemand da ist */
function tkRechne() {
  const P = App.paket, T = taktik(), basis = tkBasis(), alle = tkKader(), da = alle.filter(i => !T.aus.includes(P.id(i))), fest = {}; for (const [k, id] of Object.entries(T.fest)) { const i = P.platz(id); if (i >= 0 && da.includes(i)) fest[k] = i; }
  const festSpieler = new Set(Object.values(fest)), N = da.length + TK_PLAETZE.length; let best = null;
  for (const L of ['innen', 'aussen']) for (const R of ['innen', 'aussen']) {
    const Z = TK_PLAETZE.map(s => da.map(i => fest[s.k] === i || fest[s.k] == null && !festSpieler.has(i) && tkKannPlatz(i, s) ? tkSpieler(i, s, s.s === 'L' ? L : R, basis) : null));
    const W = Z.map((r, k) => { const z = new Float64Array(N).fill(TK_LEER); r.forEach((q, j) => { if (q) z[j] = q.w == null ? TK_NOT + (q.at ? q.at.rang : 0) - q.minus : q.w + (q.at ? q.at.rang * TK_KNAPP : 0); }); z[da.length + k] = -500; return z; }), a = tkVerteile(W);
    let summe = 0; a.forEach((j, k) => { summe += W[k][j]; }); if (best && summe <= best.summe + 1e-9) continue;
    best = { summe, L, R, Z, elf: a.map((j, k) => ({ s: TK_PLAETZE[k], q: j < da.length ? Z[k][j] : null, fest: fest[TK_PLAETZE[k].k] != null })) };
  }
  const drin = new Set(best.elf.filter(x => x.q).map(x => x.q.i));
  best.elf.forEach((x, k) => { x.ersatz = da.filter(i => !drin.has(i) && tkKannPlatz(i, x.s)).map(i => best.Z[k][da.indexOf(i)] || tkSpieler(i, x.s, x.s.s === 'L' ? best.L : best.R, basis)).sort((a, b) => (b.w == null ? -1 : b.w) - (a.w == null ? -1 : a.w)); });
  const zahlen = best.elf.filter(x => x.q && x.q.w != null).map(x => x.q.w); return Object.assign(best, { basis, alle, da, drin, mittel: zahlen.length ? schnitt(zahlen) : null, aus: alle.filter(i => T.aus.includes(P.id(i))) });
}
/* Nur neu rechnen, wenn sich etwas geändert hat */
function tkElf() { const k = JSON.stringify([App.taktik, App.E.gewStat, App.E.gewAttr, App.E.glaettung, experte(), App.P.jugend, App.P.rollen]), M = tkElf.m; if (M && M.k === k && M.K === App.K && M.P === App.paket) return M.e; const e = tkRechne(); tkElf.m = { k, K: App.K, P: App.paket, e }; return e; }

/* ---------- Balance und Schwachstellen ---------- */
function tkBalance(e) {
  const r = k => { const x = e.elf.find(x => x.s.k === k); return x.q ? x.q.mit.n : ''; }, l = [], A = (gut, titel, text) => l.push({ gut, titel, text });
  for (const [name, av, fl] of [['links', 'LV', 'OML'], ['rechts', 'RV', 'OMR']]) { const a = TK_BREIT.has(r(av)), b = TK_BREIT.has(r(fl)); A(a !== b, 'Breite ' + name, a && b ? 'Verteidiger und Flügel wollen beide außen spielen und stehen sich im Weg.' : a ? 'Der Verteidiger rückt außen auf, der Flügel zieht nach innen.' : b ? 'Der Flügel bleibt außen, der Verteidiger sichert dahinter ab.' : 'Niemand spielt außen. Dort fehlt eine Anspielstation.'); }
  const vorne = ['LV', 'RV'].filter(k => TK_BREIT.has(r(k))).length, hinten = 2 + ['DML', 'DMR'].filter(k => TK_HALTEN.has(r(k))).length + 2 - vorne; A(hinten >= 4, 'Absicherung', hinten >= 4 ? 'Bei eigenem Ballbesitz bleiben ' + hinten + ' Spieler hinter dem Ball.' : 'Bei eigenem Ballbesitz bleiben nur ' + hinten + ' Spieler hinten. Das ist anfällig für Konter.');
  const auf = ['DML', 'DMR'].filter(k => TK_AUFBAU.has(r(k))).length; A(auf >= 1, 'Spielaufbau', auf ? 'Im defensiven Mittelfeld ' + (auf > 1 ? 'verteilen zwei' : 'verteilt einer') + ' die Bälle.' : 'Im defensiven Mittelfeld fehlt ein Spielmacher.');
  const faellt = TK_FALLEN.has(r('ST')), tief = ['OML', 'OMZ', 'OMR'].filter(k => TK_TIEFE.has(r(k))).length; A(!faellt || tief > 0, 'Torgefahr', !faellt ? 'Der Stürmer bleibt vorne und besetzt den Strafraum' + (tief ? ', dazu geht einer aus dem Mittelfeld in die Spitze.' : '.') : tief ? 'Der Stürmer lässt sich fallen, ein anderer geht in den freien Raum.' : 'Der Stürmer lässt sich fallen, aber niemand geht in den freien Raum.'); return l;
}
/* Was auf einem Platz fehlt: g Gründe, w wie dringend, art: neuer Stammspieler oder nur Ersatz */
function tkMangel(e, x) {
  const P = App.paket, g = [], q = x.q, b = x.ersatz.find(z => z.w != null); let w = 0, art = 'stamm'; if (!q) { g.push('Dafür hast du niemanden.'); w = 100; } else if (q.w == null) { g.push(q.st && q.st.wenig ? 'Er hat zu wenig gespielt, um ihn zu beurteilen.' : 'Über ihn gibt es keine Zahlen.'); w = 60; } else if (e.mittel != null && q.w <= e.mittel - 12) { g.push('Rang ' + zahl(q.w) + ', deine Elf hat im Schnitt ' + zahl(e.mittel) + '.'); w = e.mittel - q.w; } else art = 'ersatz';
  if (q && !x.ersatz.length) { g.push('Fällt er aus, hast du keinen Ersatz.'); w += 15; } else if (q && q.w != null && (!b || q.w - b.w >= 25)) { g.push(b ? 'Der Ersatz ist deutlich schwächer (Rang ' + zahl(b.w) + ').' : 'Der Ersatz hat zu wenig gespielt.'); w += 6; }
  if (q && P.alter(q.i) >= 32) { g.push('Er ist schon ' + P.alter(q.i) + '.'); w += 6; } return { x, g, w, art };
}
const tkSchwach = e => e.elf.map(x => tkMangel(e, x)).filter(z => z.g.length && z.w >= 12).sort((a, b) => b.w - a.w).slice(0, 4);
/* Wo Statistik und Attribute auseinandergehen: genau dort findet Moneyball Spieler, die andere übersehen */
function tkStreit(e) {
  if (experte()) return null; const P = App.paket, l = []; for (const i of e.alle) { const s = TK_PLAETZE.filter(s => tkKannPlatz(i, s)).map(s => tkSpieler(i, s, s.s === 'L' ? e.L : e.R, 'beides')).filter(q => q.st && !q.st.wenig && q.at).sort((a, b) => b.w - a.w)[0]; if (s) l.push({ i, q: s, d: s.st.rang - s.at.rang }); }
  return { mehr: l.filter(x => x.d >= 20).sort((a, b) => b.d - a.d).slice(0, 3), weniger: l.filter(x => x.d <= -20).sort((a, b) => a.d - b.d).slice(0, 3) };
}

/* ===== Ansicht ===== */
const TK = App.taktiksicht = { wahl: null, ball: 'mit', teil: 'elf' };
/* Wo die elf auf dem Feld stehen, in Prozent. Mit Ball verschieben die Rollen die Plätze */
const TK_ORT = {
  mit: { TW: [50, 92], LV: [12, 68], IVL: [36, 77], IVR: [64, 77], RV: [88, 68], DML: [36, 58], DMR: [64, 58], OML: [13, 30], OMZ: [50, 38], OMR: [87, 30], ST: [50, 11] },
  ohne: { TW: [50, 92], LV: [12, 74], IVL: [36, 77], IVR: [64, 77], RV: [88, 74], DML: [36, 58], DMR: [64, 58], OML: [12, 49], OMZ: [50, 36], OMR: [88, 49], ST: [50, 13] }
};
function tkOrt(x) {
  const o = TK_ORT[TK.ball][x.s.k].slice(); if (TK.ball === 'ohne' || !x.q) return o; const n = x.q.mit.n, r = x.s.s === 'R' ? -1 : 1;
  if (x.s.g === 'AV') { if (TK_BREIT.has(n)) o[1] = 50; else o[0] += 4 * r; } if (x.s.g === 'FL' && !TK_BREIT.has(n)) { o[0] += 11 * r; o[1] = 26; } if (x.s.k === 'ST' && TK_FALLEN.has(n)) o[1] = 16; return o;
}
const tkRolleVon = q => TK.ball === 'mit' ? q.mit : q.ohne, tkZahl = q => q.w == null ? '–' : zahl(q.w);
const tkAendern = f => { f(taktik()); sichereTaktik(); zeichne(); };
/* Nur einer kann auf einem Platz fest sein, und jeder nur auf einem */
function tkSetze(k, id) { tkAendern(T => { for (const x in T.fest) if (T.fest[x] === id) delete T.fest[x]; if (id) { T.fest[k] = id; T.aus = T.aus.filter(a => a !== id); } else delete T.fest[k]; }); }
function tkFaelltAus(id) { tkAendern(T => { for (const x in T.fest) if (T.fest[x] === id) delete T.fest[x]; if (!T.aus.includes(id)) T.aus.push(id); }); }
function tkWaehle(k) { TK.wahl = k; zeichne(); requestAnimationFrame(() => { const e = $id('tkplatz'); if (e) e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }); }
/* Suche im Scout: gleiche Position, gleiche Rolle, was das Budget hergibt */
function tkSuche(x) {
  const ex = experte(), T = tkBasis(), geld_ = App.E.transferbudget; SU.F = Object.assign(kopie(Scout.LEER), { pos: [x.s.j], rolle: ex || !x.q ? '' : x.q.mit.k, wMax: geld_ > 0 ? geld_ : null, minMin: T === 'attribute' ? null : REF_MINUTEN });
  SU.sort = { k: T === 'attribute' && SU.F.rolle ? SU.F.rolle : 'swert', r: -1 }; SU.satz = 'ueberblick'; SU.view = null; SU.sicht = 'tabelle'; SU.auf = false; Scout.alles = true; gehe('scout');
}
const TK_WAS = { statistik: 'Wer spielt, entscheidet nur die Statistik dieser Saison.', beides: 'Statistik und Attribute zählen zusammen. Je mehr einer gespielt hat, desto mehr zählt seine Statistik.', attribute: 'Wer spielt, entscheiden nur die Attribute.' };

const taktikAnsicht = () => [segment([['elf', 'Aufstellung'], ['spiel', 'Spielweise'], ['neu', 'Passende Spieler']], TK.teil, v => { TK.teil = v; zeichne(); }, 'Taktik')].concat(TK.teil === 'spiel' ? spielweiseAnsicht() : TK.teil === 'neu' ? passendeAnsicht() : aufstellungAnsicht());
function aufstellungAnsicht() {
  const P = App.paket, T = taktik(), e = tkElf(), ex = experte(), da = e.elf.filter(x => x.q), schwach = tkSchwach(e); if (!TK_PLATZ[TK.wahl]) TK.wahl = schwach.length ? schwach[0].x.s.k : 'ST'; const wahl = e.elf.find(x => x.s.k === TK.wahl), geaendert = Object.keys(T.fest).length + Object.keys(T.mit).length + Object.keys(T.ohne).length + T.aus.length;
  const schalter = (id, an, text, tun) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id, checked: an, onchange: x => tun(x.target.checked) }), h('span', null, text)), zweite = meineZeilen().filter(tkUnten).length, ohneZahl = da.filter(x => x.q.w == null).length;
  const kopf = h('section', { class: 'blatt', id: 'tkkopf' }, h('div', { class: 'kopfzeile' }, h('h2', null, da.length < 11 ? 'Für die 4-2-3-1 fehlen dir ' + (11 - da.length === 1 ? 'ein Spieler' : 11 - da.length + ' Spieler') : 'Deine beste 4-2-3-1'), geaendert ? h('button', { type: 'button', class: 'textknopf', id: 'tkneu', onclick: () => tkAendern(T => { T.aus = []; T.fest = {}; T.mit = {}; T.ohne = {}; }) }, 'Meine Änderungen verwerfen') : null),
    h('p', { class: 'leise' }, TK_WAS[e.basis] + (ex ? '' : ' In welcher Rolle, entscheiden die Attribute.') + ' Die Zahl ist sein Rang: 80 heißt besser als 80 % aller Spieler auf dieser Position.'), ex ? null : segment(Object.entries(TK_BASIS), T.basis, v => tkAendern(T => { T.basis = v; }), 'Wonach aufgestellt wird'),
    zweite ? schalter('tkzweite', T.zweite, 'Zweite Mannschaft' + (App.P.jugend ? ' und Jugend' : '') + ' mitzählen. Vorsicht: Ihre Zahlen stammen aus schwächeren Ligen und wirken dadurch zu gut.', v => tkAendern(T => { T.zweite = v; })) : null,
    ohneZahl ? h('p', { id: 'tkohne' }, (ohneZahl === 1 ? 'Einer aus der Elf hat' : ohneZahl + ' aus der Elf haben') + (e.basis === 'statistik' ? ' noch keine ' + REF_MINUTEN + ' Minuten gespielt und deshalb keine Zahl.' : ' keine Daten.') + (ex || e.basis !== 'statistik' ? '' : ' Mit „Beides“ zählen dort die Attribute.')) : null,
    e.aus.length ? h('div', { class: 'tkaus' }, h('span', { class: 'klein leise' }, 'Fällt aus:'), e.aus.map(i => marke(P.name[i], () => tkAendern(T => { T.aus = T.aus.filter(a => a !== P.id(i)); })))) : h('p', { class: 'klein leise' }, 'Wer verletzt ist, weiß ScoutIQ noch nicht. Klick unten auf „Fällt aus“, dann rückt der Nächste nach.'));
  const feld = grafik({ titel: 'Aufstellung', unter: 'Ein Klick auf einen Spieler zeigt, warum er dort spielt.', hoehe: b => Math.round(klemme(b * .8, 500, 660)), tabelle: () => tkTabelle(e), fazit: e.mittel == null ? '' : 'Im Schnitt hat die Elf Rang ' + zahl(e.mittel) + '.', male: (svg, b, ho) => elfPlatz(svg, b, ho, e.elf.map(x => ({ x, t: { typ: x.s.g + ':' + (x.s.s || 'Z') }, q: x.q ? { i: x.q.i, w: x.q.w, p: { name: P.name[x.q.i] } } : null })), e.elf.map(tkOrt), w => w == null ? '–' : zahl(w), s => s.x.s.kurz, { klick: s => tkWaehle(s.x.s.k), name: s => s.x.s.n, unter: s => tkRolleVon(s.x.q).n, wahl: s => s.x.s.k === TK.wahl }) });
  return [kopf, h('section', { class: 'blatt elfblatt', id: 'tkfeld' }, segment([['mit', 'Mit Ball'], ['ohne', 'Ohne Ball']], TK.ball, v => { TK.ball = v; zeichne(); }, 'Mit oder ohne Ball'), feld), tkPlatzTeil(e, wahl), tkSchwachTeil(e, schwach), tkBalanceTeil(e), tkStreitTeil(e), h('section', { class: 'blatt' }, h('h3', null, 'Alle elf im Überblick'), tkTabelle(e)), tkErklaerung(e)];
}
function tkTabelle(e) {
  const P = App.paket, name = i => [h('strong', null, P.name[i]), h('div', { class: 'klein leise' }, P.alter(i) + ' J. · ' + (P.fuss(i) || '–'))];
  return tabelle(['Platz', 'Spieler', { t: 'Rang', z: 1 }, 'Mit Ball', 'Ohne Ball', 'Ersatz'], e.elf.map(x => ({ klick: () => tkWaehle(x.s.k), z: [x.s.n, x.q ? name(x.q.i) : h('span', { class: 'luecke' }, 'niemand'), x.q ? tkZahl(x.q) : '', x.q ? x.q.mit.n : '', x.q ? x.q.ohne.n : '', x.ersatz.length ? P.name[x.ersatz[0].i] + (x.ersatz[0].w == null ? '' : ' (' + tkZahl(x.ersatz[0]) + ')') : h('span', { class: 'luecke' }, 'niemand')] })));
}
/* Der gewählte Platz: wer, in welcher Rolle, warum, und wer sonst */
function tkPlatzTeil(e, x) {
  const P = App.paket, T = taktik(), k = x.s.k, q = x.q, ex = experte(), g = x.s.g, moeglich = e.da.filter(i => tkKannPlatz(i, x.s)).map(i => e.Z[e.elf.indexOf(x)][e.da.indexOf(i)] || tkSpieler(i, x.s, x.s.s === 'L' ? e.L : e.R, e.basis)).sort((a, b) => (b.w == null ? -1 : b.w) - (a.w == null ? -1 : a.w));
  const wer = auswahl('tk_wer', [['', 'ScoutIQ wählt']].concat(moeglich.map(z => [P.id(z.i), P.name[z.i] + ' (' + tkZahl(z) + ')'])), T.fest[k] || '', v => tkSetze(k, v)), rolle = (art, id) => auswahl(id, [['', 'ScoutIQ wählt']].concat(SROLLEN[g].filter(r => !r.ball || r.ball === art).map(r => [r.k, r.n])), T[art][k] || '', v => tkAendern(T => { if (v) T[art][k] = v; else delete T[art][k]; }));
  return h('section', { class: 'blatt', id: 'tkplatz' }, h('div', { class: 'kopfzeile' }, h('div', null, h('p', { class: 'klein leise' }, x.s.n), h('h3', null, q ? P.name[q.i] : 'Hier hast du niemanden')), q ? h('div', { class: 'reihe' }, knopf('Fällt aus', () => tkFaelltAus(P.id(q.i)), 'klein'), knopf('Spieler öffnen', () => oeffneSpieler(spielerZu(P.id(q.i))), 'klein')) : null),
    h('div', { class: 'filter breiter' }, feldBox('Spieler', wer), feldBox('Rolle mit Ball', rolle('mit', 'tk_mit'), !T.mit[k] && q ? q.mit.n : null), feldBox('Rolle ohne Ball', rolle('ohne', 'tk_ohne'), !T.ohne[k] && q ? q.ohne.n : null)),
    q ? h('h4', null, q.w == null ? 'Warum er keine Zahl hat' : 'So kommt Rang ' + zahl(q.w) + ' zustande') : null, q ? tkRechnung(q) : null, q && q.st ? klappe('Seine Statistik im Einzelnen', q.st.wenig ? 'zu wenig gespielt' : 'Rang ' + zahl(q.st.rang), () => tkStatTabelle(q)) : null, q && q.at ? klappe('Seine Attribute für diese Rollen', 'Rang ' + zahl(q.at.rang), () => tkAttrTabelle(q)) : null,
    x.ersatz.length ? [h('h4', null, 'Wer sonst dort spielen kann'), tabelle(['Spieler', { t: 'Alter', z: 1 }, { t: 'Rang', z: 1 }, { t: 'Statistik', z: 1 }].concat(ex ? [] : [{ t: 'Attribute', z: 1 }], ['']), x.ersatz.slice(0, 5).map(z => [P.name[z.i], P.alter(z.i), tkZahl(z), z.st ? z.st.wenig ? 'zu wenig gespielt' : zahl(z.st.rang) : '–'].concat(ex ? [] : [z.at ? zahl(z.at.rang) : '–'], [h('button', { type: 'button', class: 'textknopf', onclick: () => tkSetze(k, P.id(z.i)) }, 'Einsetzen')])))] : h('p', { class: 'leise' }, 'Sonst kann bei dir niemand auf diesem Platz spielen.'));
}
function tkRechnung(q) {
  const p = v => ' × ' + zahl(v * 100) + ' %', st = q.st, z = []; if (tkBasis() !== 'attribute') z.push(['Rang nach Statistik', !st ? 'keine Daten' : st.wenig ? 'zählt nicht, erst ' + zahl(Math.round(st.n90 * 90)) + ' von ' + REF_MINUTEN + ' Minuten' : zahl(st.rang) + p(q.gS)]); if (tkBasis() !== 'statistik') z.push(['Rang nach Attributen', q.at ? zahl(q.at.rang) + p(q.gA) : 'keine Daten']);
  for (const [t, w] of q.ab) z.push(['− ' + t, '−' + komma(w, w % 1 ? 1 : 0)]); if (q.w != null) z.push(['Ergebnis', zahl(q.w), 'erg']); return schritte(z);
}
function tkStatTabelle(q) {
  const F = tkStatFeld(q.s.g), G = F.G, i = G.idx.get(q.st.p), r = ROLLEN[q.s.g].find(r => r.n === q.st.rolle), l = Object.entries(r.s).sort((a, b) => b[1] - a[1]);
  return h('div', null, h('p', { class: 'klein leise' }, 'Verglichen mit ' + zahl(q.st.von) + ' Spielern auf dieser Position ab ' + REF_MINUTEN + ' Minuten. Am stärksten sind seine Zahlen als ' + q.st.rolle + '. Wenige Spiele werden mit dem Schnitt der Position aufgefüllt, schwächere Ligen zählen weniger.'),
    tabelle(['Wert', { t: 'Gemessen', z: 1 }, { t: 'Rang', z: 1 }, { t: 'Gewicht', z: 1 }], l.map(([k, w]) => { const z = G.stat[k], n = FELD[k].typ === 'prozent' ? 0 : 2; return z && !isNaN(z.roh[i]) ? [FELD[k].name + (FELD[k].neg ? ' (weniger ist besser)' : ''), komma(z.roh[i], n) + (n ? '' : ' %'), zahl(z.pct[i]), w] : [FELD[k].name, 'fehlt', '', w]; })));
}
function tkAttrTabelle(q) {
  const P = App.paket, l = [...new Set(Object.keys(q.mit.a).concat(Object.keys(q.ohne.a)))].map(k => [k, q.mit.a[k] || 0, q.ohne.a[k] || 0]).sort((a, b) => b[1] + b[2] - a[1] - a[2]);
  return h('div', null, h('p', { class: 'klein leise' }, q.mit.n + ' ' + komma(Scout.eignung(q.i, q.mit), 1) + ' von 20, ' + q.ohne.n + ' ' + komma(Scout.eignung(q.i, q.ohne), 1) + ' von 20. Der Schnitt daraus wird mit ' + zahl(q.at.von) + ' Spielern verglichen, die auf dieser Position spielen.'), tabelle(['Attribut', { t: 'Wert', z: 1 }, { t: 'Gewicht mit Ball', z: 1 }, { t: 'Gewicht ohne Ball', z: 1 }], l.map(([k, a, b]) => [FELD[k].name, P.attr(q.i, k) == null ? 'fehlt' : P.attr(q.i, k), a || '–', b || '–'])));
}
function tkSchwachTeil(e, l) {
  return h('section', { class: 'blatt', id: 'tkschwach' }, h('h3', null, l.length ? 'Hier solltest du dich verstärken' : 'Keine klare Schwachstelle'), l.length ? h('ul', { class: 'tkliste' }, l.map(({ x, g }) => h('li', null, h('div', null, h('strong', null, x.s.n + (x.q ? ': ' + App.paket.name[x.q.i] : '')), h('p', { class: 'leise' }, g.join(' '))), knopf('Passende Spieler', () => psZeige(x.s.k), 'klein')))) : h('p', { class: 'leise' }, 'Kein Platz fällt deutlich ab, und überall gibt es brauchbaren Ersatz.'));
}
function tkBalanceTeil(e) {
  const l = tkBalance(e), schlecht = l.filter(b => !b.gut).length; return h('section', { class: 'blatt', id: 'tkbalance' }, h('h3', null, schlecht ? 'Deine Rollen passen noch nicht ganz zusammen' : 'So ergänzen sich die Rollen'), h('ul', { class: 'tkliste' }, l.map(b => h('li', null, zeichen(b.gut ? 'ja' : 'warn', b.gut ? 'var(--gut)' : 'var(--mittel)'), h('div', null, h('strong', null, b.titel), h('p', { class: 'leise' }, b.text))))));
}
function tkStreitTeil(e) {
  const S = tkStreit(e), P = App.paket; if (!S || !S.mehr.length && !S.weniger.length) return null; const t = (titel, l) => l.length ? h('div', null, h('h4', null, titel), tabelle(['Spieler', { t: 'Statistik', z: 1 }, { t: 'Attribute', z: 1 }], l.map(x => ({ klick: () => oeffneSpieler(spielerZu(P.id(x.i))), z: [[h('strong', null, P.name[x.i]), h('div', { class: 'klein leise' }, x.q.s.n)], zahl(x.q.st.rang), zahl(x.q.at.rang)] })))) : null;
  return h('section', { class: 'blatt', id: 'tkstreit' }, h('h3', null, 'Wo Zahlen und Attribute nicht zusammenpassen'), h('p', { class: 'leise' }, S.mehr.length ? 'Moneyball sucht Spieler, die mehr leisten, als man ihnen ansieht. Die ersten hier gehören dazu.' : 'Moneyball meidet Spieler, die besser aussehen, als sie spielen.'), h('div', { class: 'tkzwei' }, t('Besser, als die Attribute vermuten lassen', S.mehr), t('Schwächer, als die Attribute versprechen', S.weniger)));
}
function tkErklaerung(e) {
  const f = TK_FUSS, ex = experte(); return h('section', { class: 'blatt' }, klappe('So stellt ScoutIQ auf', '', () => h('ul', { class: 'faust' }, [
    'Auf jeden Platz dürfen nur Spieler, die diese Position beherrschen. ScoutIQ prüft alle Verteilungen und nimmt die mit der höchsten Summe.', 'Rang nach Statistik: die Werte dieser Saison, gewichtet für die Rolle, in der seine Zahlen am besten sind. Unter ' + REF_MINUTEN + ' Minuten zählt sie nicht.',
    ex ? null : 'Rang nach Attributen: Eignung für die Rolle mit Ball und die Rolle ohne Ball, je zur Hälfte.', ex ? null : 'Bei „Beides“ gelten die Gewichte aus den Einstellungen: Statistik ' + App.E.gewStat + ', Attribute ' + App.E.gewAttr + '.', ex ? null : 'Liegen zwei Spieler fast gleichauf, entscheiden die Attribute.',
    'Abzüge: ein Punkt für jeden Punkt, der ihm auf dieser Position zu 20 fehlt. Bis ' + zahl(14 * f.FL[1]) + ' auf dem Flügel, bis ' + zahl(14 * f.AV[1]) + ' beim Außenverteidiger und bis ' + zahl(11 * f.IV[1]) + ' beim Innenverteidiger, wenn der Fuß nicht zur Seite passt. 3 für Flügel, die ohne Ball auf eine fremde Linie müssen.',
    'Auf jeder Seite spielt genau einer außen: der Verteidiger oder der Flügel. Im defensiven Mittelfeld spielt ein Spielmacher neben einem Abräumer.', 'Fitness, Verletzungen, Sperren und eingespielte Paare kennt ScoutIQ nicht. Diese Abzüge und Regeln sind Annahmen von ScoutIQ, keine Werte aus dem Spiel.'
  ].filter(Boolean).map(t => h('li', null, t)))));
}
