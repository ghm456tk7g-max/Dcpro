/* ===================================================================
   04c · PLÄNE: Einkaufsplaner, Scouting, Verhandlung, Leihe, Kaderplan,
   Merkliste und Lehren aus dem Handelsbuch (nur Rechnen, keine Oberfläche)
   =================================================================== */

/* ---------- Einkaufsplaner ---------- */
/* So sieht es aus, nachdem die geplanten Verkäufe erledigt sind */
function planKader(K, verkauft, o) {
  const weg = new Set(verkauft), eigene = K.eigene.filter(p => !weg.has(p));
  const erloes = verkauft.reduce((a, p) => a + (p.$.verkauf && p.$.verkauf.mindest || p.$.wert || 0), 0), frei = verkauft.reduce((a, p) => a + (mitte(p.gehalt) || 0), 0);
  const budget = K.E.transferbudget * (1 - (o && o.reserve || 0) / 100) + erloes, E = Object.assign({}, K.E, { transferbudget: budget });
  return Object.assign({}, K, { E, eigene, elf: stammelf(eigene, E), gehaltFrei: K.gehaltFrei + frei, erloes, budget, topWert: undefined, topGehalt: undefined });
}
/* Kandidaten neu bewerten, wenn sich ihre Spielzeit durch die Verkäufe ändert */
async function planKandidaten(K, K2, o, pause) {
  const l = [], grenze = K2.budget * K2.E.budgetanteil / 100; let t = performance.now(), i = 0;
  for (const p of K.markt) {
    const x = p.$, k0 = x.k; if (!k0 || k0.preis == null || !x.proj || x.alter >= K.E.altersgrenze + 1 || x.ds.stufe === 'niedrig' || p.unverkaeuflich) continue;
    if (k0.preis > grenze && !(o.druecken && k0.preis <= grenze * 2)) continue;
    const alt = [x.sz, x.proj, x.k, x.u], sz = spielzeitCheck(p, K2.elf, K2.eigene); if (!sz || sz.anteil * 100 < K.E.minSpielzeit) continue;
    x.sz = sz; if (Math.abs(sz.anteil - (alt[0] ? alt[0].anteil : -1)) > .01) { const pr = HORIZONTE.map(h => prognose(K2, p, x.haupt, h, K.lnLiga, Math.max(.1, K.E.vertragsjahre - h), sz.anteil)); if (pr.every(Boolean)) x.proj = pr; }
    let k = rechneKauf(K2, p, p.deal), u = urteile(K2, p, k), gedrueckt = null;
    if (u.urteil !== 'KAUFEN' && o.druecken && u.nurPreis) { const k3 = rechneKauf(K2, p, Object.assign({}, p.deal, { preis: k.maxGebot })), u3 = urteile(K2, p, k3); if (u3.urteil === 'KAUFEN') { gedrueckt = k.preis; k = k3; u = u3; } }
    [x.sz, x.proj, x.k, x.u] = alt;
    if (u.urteil === 'KAUFEN' && k.erwartet > 0) l.push({ p, k, sz, typ: sz.typ, kosten: k.invest, gehalt: k.gehalt || 0, wert: k.erwartet, gedrueckt });
    if ((++i & 31) === 0 && pause && performance.now() - t > 40) { await pause(); t = performance.now(); }
  }
  return l;
}
/* Beste Kombination: Suchbaum mit oberer Schranke. Findet für die üblichen Größen das echte Optimum. */
function planLoese(kand, g) {
  const n0 = g.anzahl, passt = kand.filter(q => q.wert > 0 && q.kosten <= g.geld && q.gehalt <= g.gehalt).sort((a, b) => b.wert - a.wert), je = {}, K = [];
  /* Wer auf seinem Platz von genug anderen in Preis, Gehalt und Gewinn geschlagen wird, kommt nie in die beste Lösung */
  for (const q of passt) { const l = je[q.typ] = je[q.typ] || []; if (l.filter(w => w.kosten <= q.kosten && w.gehalt <= q.gehalt).length < (g.platz[q.typ] || 1) + (g.streit ? 1 : 0)) { l.push(q); K.push(q); } }
  const l = K.slice(0, 70).sort((a, b) => b.wert / (b.kosten + 1) - a.wert / (a.kosten + 1)), m = l.length, spitze = l.map((_, i) => { let s = 0; return [0].concat(l.slice(i).map(q => q.wert).sort((a, b) => b - a).slice(0, n0).map(w => s += w)); });
  let best = { wert: 0, wahl: [] }, knoten = 0, abbruch = false; const wahl = [], voll = {}, streit = g.streit || new Set();
  const schranke = (i, geld, frei) => { let s = 0, r = geld; const c = spitze[i][Math.min(frei, spitze[i].length - 1)]; for (let j = i; j < m; j++) { if (l[j].kosten <= r) { s += l[j].wert; r -= l[j].kosten; } else { s += l[j].wert * r / l[j].kosten; break; } } return Math.min(s, c); };
  const geh = (i, geld, lohn, wert) => {
    if (wert > best.wert + .5) best = { wert, wahl: wahl.slice() };
    if (i >= m || wahl.length >= n0) return; if (++knoten > 150000) { abbruch = true; return; }
    if (wert + schranke(i, geld, n0 - wahl.length) <= best.wert + .5) return;
    const q = l[i]; if (q.kosten <= geld && q.gehalt <= lohn && (voll[q.typ] || 0) < (g.platz[q.typ] || 1) && !wahl.some(w => streit.has(w.p.nr + '|' + q.p.nr) || streit.has(q.p.nr + '|' + w.p.nr))) { wahl.push(q); voll[q.typ] = (voll[q.typ] || 0) + 1; geh(i + 1, geld - q.kosten, lohn - q.gehalt, wert + q.wert); wahl.pop(); voll[q.typ]--; }
    geh(i + 1, geld, lohn, wert);
  };
  geh(0, g.geld, g.gehalt, 0); return { wahl: best.wahl, wert: best.wert, genau: !abbruch && K.length <= m, geprueft: passt.length };
}
async function einkaufsplan(K, o, pause) {
  const verkauft = K.eigene.filter(p => o.verkauf.includes(p.id) && !p.leihe), K2 = planKader(K, verkauft, o); let kand = await planKandidaten(K, K2, o, pause);
  const platz = {}; for (const t of Object.values(K2.elf.typen)) platz[t.typ] = t.n;
  const streit = new Set(), alle = kand.length; let L = null, elf = K2.elf;
  /* Zusammen prüfen: Kommen alle Zugänge auch gemeinsam auf genug Einsätze? */
  for (let runde = 0; runde < 25; runde++) {
    L = planLoese(kand, { geld: K2.budget, gehalt: K2.gehaltFrei, anzahl: o.anzahl, platz, streit }); const neu = L.wahl.map(q => q.p), team = K2.eigene.concat(neu); elf = stammelf(team, K2.E); let ok = true;
    for (const q of L.wahl) { const s = spielzeitCheck(q.p, elf, team); q.szPlan = s; if (s.anteil * 100 >= K.E.minSpielzeit) continue; ok = false; const n = L.wahl.filter(w => w !== q && w.p.$.gruppen.some(g => q.p.$.gruppen.includes(g))); if (n.length) n.forEach(w => streit.add(w.p.nr + '|' + q.p.nr)); else kand = kand.filter(w => w !== q); }
    if (ok) break; if (runde === 24) L.wahl = L.wahl.filter(q => q.szPlan.anteil * 100 >= K.E.minSpielzeit);
    if (pause) await pause();
  }
  L.wahl.sort((a, b) => b.wert - a.wert); const S = f => L.wahl.reduce((a, q) => a + f(q), 0), art = (q, s) => q.k.best[s].mit != null ? q.k.best[s].mit : q.k.best[s].ohne;
  const einzeln = kand.filter(q => q.kosten <= K2.budget && q.gehalt <= K2.gehaltFrei).sort((a, b) => b.wert - a.wert)[0] || null;
  /* Plätze, die nach den Verkäufen und Käufen leer sind oder fachfremd besetzt werden */
  const luecken = [...new Set(elf.plaetze.filter(s => { const p = elf.besetzt.get(s.nr); return !p || !(p.$.pos[s.g] || '').includes(s.s); }).map(s => s.typ))];
  return { wahl: L.wahl, genau: L.genau, kandidaten: alle, verkauft, erloes: K2.erloes, budget: K2.budget, gehaltFrei: K2.gehaltFrei, kosten: S(q => q.kosten), gehalt: S(q => q.gehalt), wert: S(q => q.wert), v: S(q => art(q, 'v')), r: S(q => art(q, 'r')), o: S(q => art(q, 'o')), einzeln, luecken };
}

/* ---------- Scouting-Liste: hohe Chance, aber Lücken in den Daten ---------- */
const SCOUT_TEILE = { 'Attribute': 'Attribute', 'Marktwert': 'genauer Marktwert', 'Gehalt': 'Gehalt', 'Vertragsende': 'Vertragsende', 'Verletzungen': 'Verletzungen' };
function scoutListe(K) {
  const l = [], grenze = K.E.transferbudget * K.E.budgetanteil / 100; let ohne = 0;
  for (const p of K.markt) {
    const x = p.$, k = x.k; if (!k || x.alter == null || x.alter >= K.E.altersgrenze + 1 || p.unverkaeuflich) continue;
    if (!k.best) { if (k.preis == null || k.preis <= grenze) ohne++; continue; }
    if (k.preis > grenze || (k.gehalt != null && k.gehalt > K.gehaltFrei)) continue; const er = erreichbar(K, p, k); if (er && !er.ok) continue; if (x.sz && x.sz.anteil < .35) continue;
    const luecke = x.ds.teile.filter(t => SCOUT_TEILE[t.name] && t.max - t.punkte >= 2.5), fehl = luecke.reduce((a, t) => a + t.max - t.punkte, 0); if (fehl < 5) continue;
    const g = s => k.best[s].mit != null ? k.best[s].mit : k.best[s].ohne, o = g('o'), r = g('r'); if (o < K.E.mindestgewinn || !(k.erwartet > 0)) continue;
    const aus = x.u.regeln.filter(q => !q.ok);
    l.push({ p, o, r, fehl, luecke: luecke.sort((a, b) => (b.max - b.punkte) - (a.max - a.punkte)).map(t => SCOUT_TEILE[t.name]), aus, nurDaten: aus.length === 1 && aus[0].id === 'daten', kauf: x.u.urteil === 'KAUFEN', note: (Math.max(0, r) + o) / 2 * Math.min(1, .3 + fehl / 30) * (aus.every(q => q.id === 'daten') ? 1.5 : 1) });
  }
  l.sort((a, b) => b.note - a.note); return { liste: l, ohne };
}

/* ---------- Verhandlung: verschiedene Angebote auf einen heutigen Betrag umrechnen ---------- */
/* a = { sofort, raten, jahre, bonus, bonusP (0–1), wv (0–1), wvP (0–1) }, preis = erwarteter späterer Verkaufspreis in h Jahren */
function angebotsWert(a, zins, preis, h) {
  const d = t => Math.pow(1 + zins / 100, -t), n = Math.max(1, Math.round(a.jahre || 1));
  let raten = 0; for (let i = 1; i <= n; i++) raten += (a.raten || 0) / n * d(i);
  const bonus = (a.bonus || 0) * (a.bonusP == null ? 1 : a.bonusP) * d(1), wv = (a.wv || 0) * (preis || 0) * (a.wvP == null ? 1 : a.wvP) * d(h || 1);
  return { sofort: a.sofort || 0, raten, bonus, wv, summe: (a.sofort || 0) + raten + bonus + wv };
}
/* Drei gleich teure Angebote zum selben heutigen Betrag. extraWv: Beteiligung über das ohnehin eingerechnete Maß hinaus */
function gleichwertig(betrag, zins, preis, h) {
  const halb = betrag / 2, f = angebotsWert({ raten: 1, jahre: 3 }, zins).raten, wv = angebotsWert({ wv: .1 }, zins, preis, h).wv;
  return [{ name: 'Alles sofort', sofort: betrag }, { name: 'Halb sofort, Rest in drei Jahresraten', sofort: halb, raten: halb / f, jahre: 3 }].concat(wv < betrag * .8 ? [{ name: '10 % mehr Weiterverkaufsbeteiligung', sofort: betrag - wv, wv: .1 }] : []);
}

/* ---------- Leih-Check ---------- */
const LEIH_ANTEIL = .8;
function ligaNiveau(K) {
  if (K.niveaus) return K.niveaus; const N = {};
  for (const p of K.spieler) { const x = p.$, g = x.haupt; if (p.pseudo || !g || x.L == null || x.vereinslos || !p.liga || !(x.min >= 900)) continue; const k = g + '|' + p.liga; (N[k] = N[k] || { g, liga: p.liga, f: x.liga.f, L: [] }).L.push(x.L); }
  return K.niveaus = Object.values(N).filter(n => n.L.length >= 5).map(n => ({ g: n.g, liga: n.liga, f: n.f, n: n.L.length, L: median(n.L) }));
}
function leihCheck(K) {
  const E = K.E, l = [];
  for (const p of K.eigene) {
    const x = p.$, g = x.haupt, s = x.verkauf; if (p.leihe || x.L == null || x.fair == null || x.wert == null || x.alter == null || x.alter >= 25 || !x.sz || x.sz.anteil * 100 >= E.minSpielzeit) continue;
    const neu = x.rest == null || x.rest < 1.5, rest = neu ? Math.max(E.vertragsjahre, x.rest || 0) : x.rest;
    const heim = prognose(K, p, g, 1, K.lnLiga, rest - 1, x.sz.anteil), weg = prognose(K, p, g, 1, K.lnLiga, rest - 1, Math.max(LEIH_ANTEIL, x.sz.anteil)); if (!heim || !weg) continue;
    const plus = weg.r - heim.r, klein = Math.max(10000, E.mindestgewinn * .1), spaeter = weg.r / (1 + E.zins / 100);
    const ligen = ligaNiveau(K).filter(n => n.g === g && x.g[g].L >= n.L + 3).sort((a, b) => b.f - a.f).slice(0, 3);
    const rat = plus < klein ? 'LOHNT KAUM' : spaeter < x.wert * (s.status === 'JETZT VERKAUFEN' ? 1 : .97) ? 'LIEBER VERKAUFEN' : neu ? 'ERST VERLÄNGERN' : 'VERLEIHEN';
    l.push({ p, heim, weg, plus, neu, ligen, rat, anteil: x.sz.anteil });
  }
  return l.sort((a, b) => b.plus - a.plus);
}

/* ---------- Kaderplan über drei Jahre ---------- */
const PLAN_ALTER = 31, PLAN_ABFALL = 20;
function planL(K, p, g, h) { const x = p.$, q = x.g[g]; if (!h) return q.L; const r = x.fair != null && x.alter != null ? prognose(K, p, g, h, K.lnLiga, 2, x.sz ? x.sz.anteil : null) : null; if (!r) return q.L; if (g === x.haupt) return klemme(q.L + 100 * (phi(r.zr) - phi(q.z)), 0, 100); return q.L; }
function kaderplan(K, o) {
  const E = K.E, pl = plaetze(E.formation), jahre4 = [0, 1, 2, 3];
  const da = (p, h) => { const x = p.$; if (o && o.ohneVerkauf && x.verkauf.status === 'JETZT VERKAUFEN') return 'verkauf'; if (!h) return null; if (p.leihe) return 'leihe'; if (x.rest != null && x.rest < h + .1) return 'vertrag'; if (x.alter != null && x.alter + h >= PLAN_ALTER) return 'alter'; return null; };
  const stand = jahre4.map(h => {
    const paare = []; for (const p of K.eigene) if (!da(p, h)) for (const g of p.$.gruppen) if (p.$.g[g]) { const L = planL(K, p, g, h); for (const s of pl) if (s.g === g && p.$.pos[g].includes(s.s)) paare.push([L, p, s]); }
    paare.sort((a, b) => b[0] - a[0]); const m = new Map(), weg = new Set(); for (const [L, p, s] of paare) if (!m.has(s.nr) && !weg.has(p)) { m.set(s.nr, { p, L }); weg.add(p); }
    /* Wer nur noch auf einem besetzten Platz spielen kann, macht vielleicht einen anderen frei: einfache Tauschkette */
    for (const s of pl) if (!m.has(s.nr)) for (const t of pl) { const e = m.get(t.nr); if (!e || !(e.p.$.pos[s.g] || '').includes(s.s) || !e.p.$.g[s.g]) continue; const ers = paare.find(q => q[2] === t && !weg.has(q[1])); if (!ers) continue; m.set(s.nr, { p: e.p, L: planL(K, e.p, s.g, h) }); m.set(t.nr, { p: ers[1], L: ers[0] }); weg.add(ers[1]); break; }
    return m;
  });
  const zeilen = pl.map(s => ({ s, name: platzName(s.typ), felder: jahre4.map(h => stand[h].get(s.nr) || null) }));
  const gruende = { vertrag: 'Vertrag endet', alter: 'wird ' + PLAN_ALTER, leihe: 'Leihe endet', verkauf: 'Verkauf geplant' }, luecken = [];
  for (const typ of [...new Set(pl.map(s => s.typ))]) {
    const z = zeilen.filter(q => q.s.typ === typ), hL = jahre4.find(i => z.some(q => !q.felder[i])), Ls = i => z.map(q => q.felder[i].L).sort((a, b) => b - a);
    /* Vor der Lücke schon deutlich schwächer besetzt als heute? */
    let faellt = null, hS = null; if (hL !== 0) for (const i of [1, 2, 3]) { if (hL != null && i >= hL) break; const a = Ls(0), b = Ls(i), k = a.map((x, j) => x - b[j]), j = k.indexOf(Math.max(...k)); if (k[j] >= PLAN_ABFALL) { hS = i; faellt = [a[j], b[j]]; break; } }
    const weg = h => K.eigene.filter(p => p.$.g[z[0].s.g] && p.$.pos[z[0].s.g].includes(z[0].s.s) && da(p, h)).sort((a, b) => b.$.g[z[0].s.g].L - a.$.g[z[0].s.g].L).slice(0, 2).map(p => p.name + ' (' + gruende[da(p, h)] + ')');
    if (hS != null) luecken.push({ typ, name: platzName(typ), h: hS, n: 0, wer: weg(hS), faellt });
    if (hL != null) luecken.push({ typ, name: platzName(typ), h: hL, n: z.filter(q => !q.felder[hL]).length, wer: weg(hL), faellt: null });
  }
  luecken.sort((a, b) => a.h - b.h || b.n - a.n);
  const enden = K.eigene.filter(p => !p.leihe && p.$.rest != null).map(p => ({ p, rest: p.$.rest })).sort((a, b) => a.rest - b.rest);
  return { zeilen, luecken, enden };
}

/* ---------- Merkliste ---------- */
function merkStand(K, p) {
  const d = K.stichtag; if (!p) return { d, weg: true }; if (p.eigen) return { d, eigen: true, wert: p.$.wert, L: p.$.L }; if (!p.$ || !p.$.k) return { d, weg: true };
  const x = p.$, r = v => v == null ? null : Math.round(v); return { d, da: p.stand === d, stand: p.stand, preis: r(x.k.preis), wert: r(x.wert), fair: r(x.fair), L: x.L == null ? null : Math.round(x.L), urteil: x.u.urteil, max: r(x.k.maxGebot), erw: r(x.k.erwartet), vertrag: p.vertrag || null, verein: x.vereinslos ? null : p.verein };
}
/* Alle gemerkten Spieler auf den neuen Stand bringen; je Datenstand ein Eintrag */
function merkPflege(merk, K) {
  const da = new Map(K.spieler.map(p => [p.id, p]));
  for (const id in merk) { const m = merk[id]; m.staende = m.staende.filter(s => s.d < K.stichtag); m.staende.push(merkStand(K, da.get(id))); if (m.staende.length > 12) m.staende.splice(0, m.staende.length - 12); }
}
function merkMeldungen(m) {
  const n = m.staende[m.staende.length - 1], l = [], sag = (art, text) => l.push({ art, text }); if (!n) return l;
  if (n.eigen) return [{ art: 'gut', text: 'Er spielt jetzt bei dir.' }]; if (n.weg) return [{ art: 'info', text: 'Im Datensatz nicht mehr gefunden.' }];
  const v = m.staende.slice(0, -1).filter(s => !s.weg && !s.eigen).pop();
  if (m.ziel != null && n.preis != null && n.preis <= m.ziel && !(v && v.preis != null && v.preis <= m.ziel)) sag('gut', 'Dein Zielpreis von ' + geld(m.ziel) + ' ist erreicht: Er kostet jetzt ' + (n.preis ? geld(n.preis) : 'keine Ablöse') + '.');
  if (!v) return l; const seit = ' (Stand ' + datumText(v.d) + ')';
  if (v.urteil !== n.urteil) sag(n.urteil === 'KAUFEN' ? 'gut' : v.urteil === 'KAUFEN' || n.urteil === 'FINGER WEG' ? 'schlecht' : 'info', (n.urteil === 'KAUFEN' ? 'Jetzt KAUFEN, vorher ' : 'Urteil jetzt ' + n.urteil + ', vorher ') + v.urteil + '.');
  if (n.verein !== v.verein) sag(n.verein ? 'info' : 'gut', n.verein ? 'Neuer Verein: ' + n.verein + '.' : 'Er ist jetzt vereinslos und kostet keine Ablöse.');
  if (n.preis != null && v.preis > 0 && n.verein) { const d = n.preis / v.preis - 1; if (Math.abs(d) >= .1) sag(d < 0 ? 'gut' : 'schlecht', 'Preis um ' + prozent(Math.abs(d)) + (d < 0 ? ' gefallen' : ' gestiegen') + ', von ' + geld(v.preis) + ' auf ' + geld(n.preis) + '.'); }
  if (n.vertrag && n.verein) { const a = v.vertrag ? jahre(v.d, v.vertrag) : null, b = jahre(n.d, n.vertrag); if (v.vertrag && n.vertrag > v.vertrag) sag('schlecht', 'Vertrag verlängert bis ' + datumText(n.vertrag) + '.'); else if (b <= 0) sag('info', 'Sein Vertrag ist am ' + datumText(n.vertrag) + ' abgelaufen. Prüfe im Spiel, ob er schon ablösefrei ist.'); else if (b <= .5 && !(a <= .5)) sag('gut', 'Sein Vertrag endet am ' + datumText(n.vertrag) + '. Ein Vorvertrag ist oft schon möglich.'); else if (b <= 1 && !(a <= 1)) sag('gut', 'Sein Vertrag läuft in weniger als zwölf Monaten aus, am ' + datumText(n.vertrag) + '.'); }
  if (n.L != null && v.L != null && Math.abs(n.L - v.L) >= 8) sag(n.L > v.L ? 'gut' : 'schlecht', 'Leistung ' + (n.L > v.L ? 'gestiegen' : 'gesunken') + ' von ' + v.L + ' auf ' + n.L + '.');
  if (!n.da) sag('info', 'Im letzten Import nicht dabei. Die Daten sind vom ' + datumText(n.stand) + '.');
  if (l.length) l[0].seit = seit; return l;
}

/* ---------- Lehren aus dem Handelsbuch: Was zahlst und bekommst du wirklich? ---------- */
function buchLehren(buch, spieler, E) {
  const nach = new Map(spieler.map(p => [p.id, p])), k = [], v = [];
  for (const b of buch) {
    if (b.prognose && b.prognose.start > 0 && b.kauf.abloese > 0 && b.kauf.datum && Math.abs(tage(b.kauf.datum, b.prognose.datum)) <= 60) k.push(b.kauf.abloese / b.prognose.start - 1);
    if (b.verkauf && b.verkauf.abloese > 0) { let w = b.verkauf.wert; if (w == null && b.spielerId && nach.has(b.spielerId)) { const e = nach.get(b.spielerId).verlauf.filter(q => q.w && q.d <= b.verkauf.datum && tage(q.d, b.verkauf.datum) <= 200).pop(); w = e && e.w; } if (w > 0) v.push(1 - b.verkauf.abloese / w); }
  }
  const l = []; if (k.length >= 3) l.push({ k: 'kaufaufschlag', name: 'Aufschlag beim Kauf', n: k.length, ist: Math.round(klemme(median(k) * 100, 0, 200)), soll: E.kaufaufschlag }); if (v.length >= 3) l.push({ k: 'verkaufsabschlag', name: 'Abschlag beim Verkauf', n: v.length, ist: Math.round(klemme(median(v) * 100, 0, 90)), soll: E.verkaufsabschlag });
  return l;
}
