/* ===================================================================
   04b · LERNEN: alte Vorhersagen an späteren Importen messen
   Ablauf: Das Programm versetzt sich auf ein früheres Importdatum zurück,
   sagt mit dem Wissen von damals den Marktwert zum nächsten Import voraus
   und vergleicht das mit dem Wert, der dann wirklich kam.
   =================================================================== */
const LERN_MIN = 150;               /* so viele Spieler müssen in beiden Importen stehen */
const LERN_VORSICHT = 150;          /* der Startwert zählt so viel wie diese Zahl an Spielern */
const LERN_TAGE = 45;               /* Importe innerhalb dieser Spanne gelten als ein Stand */
const LERN_ALTER = ['unter 21 Jahren', 'von 21 bis 24 Jahren', 'von 25 bis 28 Jahren', 'ab 29 Jahren'];
const lernGruppe = a => a < 21 ? 0 : a < 25 ? 1 : a < 29 ? 2 : 3;
/* Jährliche Korrektur über h Jahre aufaddieren; mit dem Alter wechselt die Gruppe */
function lernKorrektur(L, alter, h) { let s = 0; for (let t = 0; t < h - 1e-9; t += .5) s += L.korrektur[lernGruppe(alter + t)] * Math.min(.5, h - t); return s; }

/* Welche Importe lassen sich vergleichen? Am liebsten mit einem Jahr Abstand */
function lernPaare(importe) {
  const d = [...new Set(importe.filter(i => i.typ === 'markt').map(i => i.datum))].sort(), paare = []; let b = d[d.length - 1];
  while (b && paare.length < 4) { const a = d.filter(x => x < b && jahre(x, b) >= .4 && jahre(x, b) <= 3.2).sort((x, y) => Math.abs(jahre(x, b) - 1) - Math.abs(jahre(y, b) - 1))[0]; if (!a) break; paare.unshift([a, b]); b = a; }
  return paare;
}
/* Ändert sich davon nichts, bleibt das Gelernte gültig */
function lernSchluessel(importe, E) { return JSON.stringify([4, importe.map(i => i.id + i.typ + i.datum).sort(), E.gewStat, E.gewAttr, E.glaettung, E.rueckfall, E.minSpielzeit, E.liga, E.verein, E.ligen]); }

async function lerne(importe, E, pause) {
  const paare = lernPaare(importe), warte = pause || (() => null), L = { schluessel: lernSchluessel(importe, E), n: 0, paare: [], aktiv: false, grund: 'import' };
  if (!paare.length) return L;
  const staende = new Map(), stand = d => { if (!staende.has(d)) staende.set(d, fuehreZusammen(importe.filter(i => i.datum <= d).map(i => Object.assign({}, i)), E)); return staende.get(d); };
  const beob = [];
  for (const [d1, d2] of paare) {
    const A = stand(d1); await warte(); const B = stand(d2), spaeter = new Map(B.spieler.map(p => [p.id, p])); await warte();
    const alt = A.spieler; grunddaten(alt, E, d1);
    const min = B.spieler.map(p => p.min).filter(m => m > 0).sort((a, b) => a - b), voll = min.length > 30 ? quantil(min, .95) : null;
    const paar = []; for (const p of alt) { const q = spaeter.get(p.id), v = q && q.verlauf[q.verlauf.length - 1]; if (!v || v.w == null || p.$.wert == null || p.$.wert < 1000 || v.w < 1000 || tage(p.stand, d1) > LERN_TAGE || tage(v.d, d2) > LERN_TAGE || v.d <= p.stand) continue; paar.push([p, q, v]); }
    if (paar.length < 40) continue;
    const k = { E, P: null, J: null, L: null }; const M = leistung(alt, E); await warte(); k.P = marktmodell(M, alt); k.J = entwicklungskurve(M); await warte();
    const schritt = Math.max(1, paar.length / 4000); let n = 0, t = performance.now();
    for (let i = 0; i < paar.length; i += schritt) {
      const [p, q, v] = paar[Math.floor(i)], x = p.$, g = x.haupt; if (x.L == null || x.alter == null || x.vereinslos || /^(vereinslos|-)?$/i.test((q.verein || '').trim())) continue;
      const Q = k.P[g], f = vergleichswert(Q, x.z, x.alter, Math.log(x.liga.f), x.rest == null ? Q.cMed : x.rest, p); if (!f) continue;
      x.fair = Math.exp(f.ln); const h = jahre(p.stand, v.d), rest = q.vertrag ? Math.max(0, jahre(v.d, q.vertrag)) : Q.cMed;
      const r = prognose(k, p, g, h, Math.log(ligaFaktor(q.liga, E).f), rest, voll && q.min != null ? klemme(q.min / voll, 0, 1) : null); if (!r) continue;
      /* e = wirklicher Wert gegen die Vorhersage ohne den Anteil der Fehlbewertung */
      const rho = Math.log(klemme(x.wert / x.fair, .2, 5));
      beob.push({ paar: L.paare.length, h, rho, alter: x.alter, e: Math.log(v.w) - r.basis, lv: r.lv, lo: r.lo, alt: Math.log(r.r), w1: Math.log(x.wert), w2: Math.log(v.w), probe: beob.length % 3 === 0 }); n++;
      if ((n & 63) === 0 && performance.now() - t > 40) { await warte(); t = performance.now(); }
    }
    L.paare.push({ von: d1, bis: d2, n });
  }
  L.n = beob.length; if (L.n < LERN_MIN) { L.grund = L.paare.length || paare.length ? 'wenige' : 'import'; return L; }
  /* Ehrliche Probe: mit zwei Dritteln lernen, am letzten Drittel messen */
  const probe = beob.filter(b => b.probe), fehl = f => Math.exp(median(probe.map(b => Math.abs(b.w2 - f(b))))) - 1;
  const test = lernPasse(beob.filter(b => !b.probe), L.paare.length);
  L.fehlerGleich = fehl(b => b.w1); L.fehlerVor = fehl(b => b.alt); L.fehlerNach = fehl(b => lernVorhersage(test, b));
  L.unterV = beob.filter(b => b.w2 < b.lv).length / L.n; L.ueberO = beob.filter(b => b.w2 > b.lo).length / L.n;
  Object.assign(L, lernPasse(beob, L.paare.length));
  L.aktiv = L.fehlerNach <= L.fehlerVor * 1.005; L.grund = L.aktiv ? 'ok' : 'schlechter';
  return L;
}
const lernVorhersage = (L, b) => b.w2 - b.e + b.rho * Math.pow(L.bleibt, b.h) + lernKorrektur(L, b.alter, b.h);

function lernPasse(beob, nPaare) {
  /* 1. Wie viel einer Fehlbewertung ist nach einem Jahr noch da? Robuste Gerade je Importpaar */
  let s = 0, n = 0;
  for (let k = 0; k < nPaare; k++) {
    const l = beob.filter(b => b.paar === k); if (l.length < 40) continue; const h = median(l.map(b => b.h)); let w = l.map(() => 1), c = null;
    for (let runde = 0; runde < 6; runde++) {
      const A = Array.from({ length: 5 }, () => new Array(5).fill(0)), r = new Array(5).fill(0);
      l.forEach((b, i) => { const v = [b.rho, 0, 0, 0, 0]; v[1 + lernGruppe(b.alter)] = 1; for (let a = 0; a < 5; a++) if (v[a]) { r[a] += w[i] * v[a] * b.e; for (let d = 0; d < 5; d++) A[a][d] += w[i] * v[a] * v[d]; } });
      for (let a = 0; a < 5; a++) A[a][a] += a ? 1 : .01; c = loeseGleichung(A, r);
      const res = l.map(b => b.e - c[0] * b.rho - c[1 + lernGruppe(b.alter)]), st = 1.4826 * median(res.map(Math.abs)) || 1; w = res.map(e => Math.min(1, 1.5 * st / (Math.abs(e) || 1e-9)));
    }
    s += l.length * Math.pow(klemme(c[0], .05, .98), 1 / h); n += l.length;
  }
  const start = 1 - AUFHOLEN.r, bleibt = (s + LERN_VORSICHT * start) / (n + LERN_VORSICHT), a = 1 - bleibt;
  /* 2. Bleibende Abweichung je Altersgruppe: Preisanstieg im Spiel und Fehler der Entwicklungskurve */
  const roh = [[], [], [], []]; for (const b of beob) roh[lernGruppe(b.alter)].push((b.e - b.rho * Math.pow(bleibt, b.h)) / b.h);
  const korrektur = roh.map(l => l.length < 10 ? 0 : klemme(median(l) * l.length / (l.length + LERN_VORSICHT), -.15, .15)), je = roh.map(l => l.length);
  const L = { bleibt, aufholen: { v: a * .25, r: a, o: a + .5 * (1 - a) }, korrektur, je };
  /* 3. Breite der Fälle: In einem von fünf Fällen soll es schlechter kommen als vorsichtig, in einem von fünf besser als optimistisch */
  const breite = (abst, rest) => { let u = .4, o = 4; for (let i = 0; i < 24; i++) { const m = (u + o) / 2; let z = 0; for (let j = 0; j < beob.length; j++) if (rest[j] > m * abst[j]) z++; if (z / beob.length > .2) u = m; else o = m; } return klemme(1 + ((u + o) / 2 - 1) * beob.length / (beob.length + LERN_VORSICHT), .85, 3); };   /* nie viel schmaler als der Startwert: lieber zu vorsichtig */
  const mitte = beob.map(b => lernVorhersage(L, b));
  L.breiteV = breite(beob.map(b => b.alt - b.lv), beob.map((b, i) => mitte[i] - b.w2)); L.breiteO = breite(beob.map(b => b.lo - b.alt), beob.map((b, i) => b.w2 - mitte[i]));
  return L;
}
