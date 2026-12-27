/* ===================================================================
   72 · MONEYBALL: Wer spielt stark und kostet wenig?
   Nur die Statistik dieser Saison, keine Attribute. Verglichen werden alle Spieler mit genug Minuten auf derselben
   Position, auch die, die das Bewertungsmodell wegen schwacher Attribute weglässt. Gerade die werden übersehen.
   =================================================================== */
/* MO_ABSTAND: so weit muss die Leistung über dem Preis liegen. MO_NACHBARN: so viele ähnlich gute Spieler bestimmen den üblichen Preis. MO_ZUFALL: darunter kann alles noch Zufall sein */
const MO_ABSTAND = 10, MO_NACHBARN = 40, MO_ZUFALL = 900, MO_ABDECKUNG = .35;
const MO_STARK = [['50', 'Besser als 50 %'], ['70', 'Besser als 70 %'], ['85', 'Besser als 85 %'], ['95', 'Besser als 95 %']];
const MO_NEU = () => ({ pos: '', aMin: null, aMax: undefined, wMax: null, ligen: [], stark: '70', machbar: true, merk: false, n: 25, auf: null }), MO = App.moneyball = MO_NEU();
const moAlter = () => MO.aMax === undefined ? App.E.altersgrenze : MO.aMax;

/* ---------- Alle auf einer Position: Leistung und Preis als Rang von 0 bis 100 ---------- */
/* Zweite Mannschaften und Jugend bleiben draußen: Für sie nennt das Spiel nur die Liga des Vereins, ihre Zahlen wären zu gut */
function moGruppe(g) {
  const P = App.paket, E = App.E, M = moGruppe, k = JSON.stringify([E.glaettung, E.ligen]); if (M.P !== P || M.k !== k) { M.P = P; M.k = k; M.g = {}; M.f = new Map(); } if (M.g[g]) return M.g[g];
  const nr = GRUPPEN.indexOf(g), S = P.S, idx = []; for (let i = 0; i < P.n; i++) if (P.haupt[i] === nr && S.min[i] >= REF_MINUTEN && !tkUnten(i)) idx.push(i);
  const n = idx.length, faktor = i => { const l = S.liga[i]; let f = M.f.get(l); if (f === undefined) M.f.set(l, f = ligaFaktor(P.liga(i), E)); return f; }, stat = {}, glatt = Math.max(0, E.glaettung);
  for (const key of new Set(ROLLEN[g].flatMap(r => Object.keys(r.s)))) {
    if (!Scout.feld(key)) continue; const V = Scout.werte(key), f = FELD[key], roh = Float64Array.from(idx, i => V[i]), l = roh.filter(v => !isNaN(v)); if (l.length < 8) continue; const alle = schnitt(l), z = new Map();
    idx.forEach((i, j) => { if (!isNaN(roh[j])) { const q = z.get(S.liga[i]); if (q) { q[0] += roh[j]; q[1]++; } else z.set(S.liga[i], [roh[j], 1]); } });
    /* wenige Spiele mit dem Schnitt der Liga auffüllen, dann die Stärke der Liga einrechnen */
    const wert = Float64Array.from(idx, (i, j) => { if (isNaN(roh[j])) return NaN; const q = z.get(S.liga[i]), n90 = S.min[i] / 90, v = (n90 * roh[j] + glatt * (q[1] >= 12 ? q[0] / q[1] : alle)) / (n90 + glatt), lf = 1 - f.lig * (1 - faktor(i).f); return (f.neg ? v > 0 : v < 0) ? v / lf : v * lf; });
    const ord = wert.filter(v => !isNaN(v)).sort(); stat[key] = { roh, pct: Float64Array.from(wert, v => isNaN(v) ? NaN : 100 * (f.neg ? 1 - rangAnteil(ord, v) : rangAnteil(ord, v))) };
  }
  /* Es zählt die Rolle, in der seine Zahlen am besten sind */
  const best = new Float64Array(n).fill(NaN), rolle = new Int8Array(n).fill(-1), deckung = new Float64Array(n);
  ROLLEN[g].forEach((r, ri) => { const G = Object.entries(r.s), summe = G.reduce((a, x) => a + x[1], 0), cov = new Float64Array(n), w = Float64Array.from(idx, (_, j) => { let a = 0, b = 0; for (const [key, gew] of G) { const q = stat[key]; if (q && !isNaN(q.pct[j])) { a += gew * q.pct[j]; b += gew; } } cov[j] = b / summe; return cov[j] >= MO_ABDECKUNG ? a / b : NaN; }), da = w.filter(v => !isNaN(v)); if (da.length < 8) return; const m = schnitt(da), sd = streuung(da) || 1; for (let j = 0; j < n; j++) if (!isNaN(w[j]) && !(best[j] >= (w[j] - m) / sd)) { best[j] = (w[j] - m) / sd; rolle[j] = ri; deckung[j] = cov[j]; } });
  const lOrd = best.filter(v => !isNaN(v)).sort(), preis = Float64Array.from(idx, i => { if (!S.verein[i]) return 0; const w = P.wert(i); return w == null ? NaN : w; }), pOrd = preis.filter(v => !isNaN(v)).sort();
  const leistung = Float64Array.from(best, v => isNaN(v) ? NaN : 100 * rangAnteil(lOrd, v)), preisRang = Float64Array.from(preis, v => isNaN(v) ? NaN : 100 * rangAnteil(pOrd, v)), nachbarn = [...idx.keys()].filter(j => !isNaN(best[j]) && !isNaN(preis[j])).sort((a, b) => best[a] - best[b] || a - b), ort = new Int32Array(n).fill(-1); nachbarn.forEach((j, o) => { ort[j] = o; });
  return M.g[g] = { g, idx, n, stat, rolle, deckung, leistung, preis, preisRang, nachbarn, ort, von: lOrd.length, faktor, ueblich: new Map() };
}
/* Was Spieler mit fast gleich guten Zahlen auf dieser Position kosten: die Mitte der 40 nächsten, er selbst zählt nicht mit */
function moUeblich(G, j) {
  let u = G.ueblich.get(j); if (u !== undefined) return u; const N = G.nachbarn, o = G.ort[j], b = Math.min(MO_NACHBARN, N.length - 1), a = klemme(o - (b >> 1), 0, Math.max(0, N.length - 1 - b)), l = N.slice(a, a + b + 1).filter(x => x !== j).map(x => G.preis[x]).sort((x, y) => x - y); G.ueblich.set(j, u = o < 0 || l.length < 8 ? null : { preis: (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2, n: l.length }); return u;
}
const moLeistbar = i => { const K = App.K, g = App.paket.gehalt(i); return machbar(i) && (!K || K.leer || !K.eigene.length || (g == null ? K.gehaltFrei > 0 : g * (1 + App.E.gehaltsaufschlag / 100) <= K.gehaltFrei)); };
/* Die Liste, dazu wie viele woran scheitern */
function moListe() {
  const P = App.paket, S = P.S, l = [], z = { alle: 0, ohneWert: 0, ohneZahl: 0, geld: 0 }, ab = +MO.stark, aMax = moAlter(), nr = new Set(MO.ligen.map(x => P.L.liga.indexOf(x)));
  for (const g of MO.pos ? [MO.pos] : GRUPPEN) { const G = moGruppe(g); z.alle += G.n;
    for (let j = 0; j < G.n; j++) { const i = G.idx[j], a = P.alter(i); if (P.mein(i) || nr.size && !nr.has(S.liga[i]) || MO.aMin != null && !(a >= MO.aMin) || aMax != null && !(a != null && a <= aMax) || MO.merk && !App.merk[P.id(i)]) continue;
      if (isNaN(G.leistung[j])) { z.ohneZahl++; continue; } if (G.leistung[j] < ab) continue; if (isNaN(G.preis[j])) { z.ohneWert++; continue; } if (MO.wMax != null && G.preis[j] > MO.wMax) continue;
      const plus = G.leistung[j] - G.preisRang[j]; if (plus < MO_ABSTAND) continue; const u = moUeblich(G, j); if (!u || G.preis[j] >= u.preis) continue; if (MO.machbar && !moLeistbar(i)) { z.geld++; continue; } l.push({ i, j, G, plus, u }); } }
  return { l: l.sort((a, b) => b.plus - a.plus || b.G.leistung[b.j] - a.G.leistung[a.j] || a.i - b.i), z };
}

/* ---------- Ansicht ---------- */
const moGeld = v => v === 0 ? 'frei' : geld(v), moProzent = v => zahl(Math.min(99, Math.round(v))) + ' %';
function moneyballAnsicht() {
  const P = App.paket, K = App.K, E = App.E, neu = k => v => { MO[k] = v; MO.n = 25; zeichne(); }, haken = (k, t) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'mo_' + k, checked: MO[k], onchange: e => neu(k)(e.target.checked) }), h('span', null, t)), jahr = (k, w, platz) => h('input', { type: 'number', id: 'mo_' + k, min: 14, max: 60, value: w == null ? '' : w, placeholder: platz, 'aria-label': 'Alter ' + platz, onchange: e => { const v = parseInt(e.target.value, 10); neu(k)(isNaN(v) ? null : v); } });
  MO.ligen = MO.ligen.filter(x => P.L.liga.includes(x)); const { l, z } = moListe(), keinGeld = MO.machbar && (K.gehaltFrei <= 0 && K.eigene.length || !(E.transferbudget > 0));
  return [h('section', { class: 'blatt', id: 'mokopf' }, h('h2', null, l.length ? mehrzahl(l.length, 'Spieler spielt', 'Spieler spielen') + ' besser, als ' + (l.length === 1 ? 'er kostet' : 'sie kosten') : 'Zurzeit finde ich niemanden'), h('p', { class: 'leise' }, 'Moneyball heißt: starke Zahlen für wenig Geld. Hier zählt nur die Statistik dieser Saison, keine Attribute. Oben steht, wessen Leistung am weitesten über seinem Preis liegt.'),
    h('div', { class: 'filter breiter' }, feldBox('Position', auswahl('mo_pos', [['', 'Alle']].concat(GRUPPEN.map(g => [g, GRUPPE_NAME[g]])), MO.pos, neu('pos'))), feldBox('Leistung', auswahl('mo_stark', MO_STARK, MO.stark, neu('stark'))), h('div', { class: 'feld' }, h('span', null, 'Alter'), h('div', { class: 'mm' }, jahr('aMin', MO.aMin, 'von'), jahr('aMax', moAlter(), 'bis'))), feldBox('Marktwert höchstens', geldEingabe('mo_wMax', MO.wMax, neu('wMax'), { platz: 'egal' })), mehrfach('Liga', 'mo_liga', P.L.liga, MO.ligen, neu('n'))),
    h('div', { class: 'schalterliste' }, haken('machbar', 'Nur Spieler, die ich mir leisten kann und die wohl zu mir kämen'), Object.keys(App.merk).length || MO.merk ? haken('merk', 'Nur gemerkte Spieler') : null), keinGeld ? psGeldHinweis() : null),
  l.length ? h('section', { class: 'blatt', id: 'moliste' }, h('div', { class: 'psliste' }, l.slice(0, MO.n).map(moZeile)), l.length > MO.n ? knopf('Weitere zeigen (' + zahl(l.length - MO.n) + ')', () => { MO.n += 25; zeichne(); }) : null)
    : h('section', { class: 'blatt leer' }, h('p', null, z.alle < 80 ? 'Noch hat kaum jemand ' + REF_MINUTEN + ' Minuten gespielt. Schau nach ein paar Spieltagen wieder rein.' : z.geld ? 'Gut genug und günstig ' + (z.geld === 1 ? 'wäre 1 Spieler' : 'wären ' + zahl(z.geld) + ' Spieler') + ', aber du kannst sie dir nicht leisten oder sie kommen wohl nicht zu dir.' : 'Lockere einen Filter, um mehr zu sehen.')),
  moErklaerung(z)];
}
function moZeile(q) {
  const P = App.paket, { i, j, G } = q, id = P.id(i), feld = (n, w, u) => h('span', { class: 'psw' }, h('small', null, n), h('b', null, w), u ? h('em', null, u) : null), hin = [G.deckung[j] < .5 ? 'Nur wenig Statistik bekannt' : null, P.S.min[i] < MO_ZUFALL ? 'Erst ' + zahl(P.S.min[i]) + ' Minuten' : null].filter(Boolean);
  const d = klappe('', '', () => moDetail(q), MO.auf === id), s = leere(d.querySelector('summary'));
  fuege(s, [h('span', { class: 'psn' }, h('b', null, P.name[i]), h('small', null, [P.posText(i), P.alter(i) == null ? null : P.alter(i) + ' J.', P.verein(i) || 'vereinslos', P.liga(i)].filter(Boolean).join(' · ')), hin.length ? h('small', { class: 'pshin' }, hin.join(' · ')) : null),
    feld('Leistung', zahl(G.leistung[j]), 'von 100'), feld('Marktwert', moGeld(G.preis[j]), 'Rang ' + zahl(G.preisRang[j])), feld('Üblich', geld(q.u.preis), 'bei der Leistung'), feld('Vorsprung', '+' + zahl(q.plus), 'Punkte')]);
  d.classList.add('psz'); d.dataset.id = id; d.addEventListener('toggle', () => { if (d.open) MO.auf = id; else if (MO.auf === id) MO.auf = null; }); return d;
}
function moDetail(q) {
  const P = App.paket, { i, j, G } = q, g = G.g, r = ROLLEN[g][G.rolle[j]], viele = GRUPPE_PLURAL[g], p = spielerZu(P.id(i)), y = p && !p.ohneModell && p.$, pr = preisZu(i), geh = P.gehalt(i), f = G.faktor(i), min = P.S.min[i], bis = P.S.vertrag[i] && P.S.verein[i] ? datumText(datumAusZahl(P.S.vertrag[i])) : null;
  const werte = Object.entries(r.s).map(([k, w]) => ({ k, w, q: G.stat[k] })).map(x => Object.assign(x, { roh: x.q ? x.q.roh[j] : NaN, pct: x.q ? x.q.pct[j] : NaN })).sort((a, b) => b.w - a.w), gut = werte.filter(x => x.pct >= 70).sort((a, b) => b.w * (b.pct - 50) - a.w * (a.pct - 50)).slice(0, 3), arm = werte.filter(x => x.pct < 35).sort((a, b) => a.pct - b.pct).slice(0, 2);
  const saetze = ['Seine Zahlen sind besser als die von ' + moProzent(G.leistung[j]) + ' der ' + zahl(G.von) + ' ' + viele + ' ab ' + REF_MINUTEN + ' Minuten.', G.preis[j] ? 'Beim Marktwert liegt er nur vor ' + moProzent(G.preisRang[j]) + '.' : 'Er hat keinen Verein und kostet keine Ablöse.', gut.length ? 'Stark ist er hier: ' + liste(gut.map(x => FELD[x.k].name)) + '.' : null, arm.length ? 'Schwach ist er hier: ' + liste(arm.map(x => FELD[x.k].name)) + '.' : null].filter(Boolean);
  const warn = [min < MO_ZUFALL ? 'Er hat erst ' + zahl(min) + ' Minuten gespielt. Das kann noch Zufall sein, warte lieber ein paar Spiele ab.' : null, G.deckung[j] < .5 ? 'Von den wichtigen Werten für seine Position fehlt mehr als die Hälfte. Seine Leistung ist deshalb unsicher.' : null, f.bekannt ? null : 'Wie stark seine Liga ist, weiß ScoutIQ nicht genau.', P.geliehen(i) ? 'Er ist nur ausgeliehen und gehört ' + P.besitzer(i) + '.' : null].filter(Boolean);
  return [h('p', null, saetze.join(' ')), warn.length ? h('ul', { class: 'gruende' }, warn.map(t => h('li', null, zeichen('warn', 'var(--mittel)', 17), h('span', null, t)))) : null,
    schritte([['Leistung nach Statistik', zahl(G.leistung[j])], ['− Preis im Vergleich', '−' + zahl(G.preisRang[j])], ['Vorsprung', '+' + zahl(q.plus), 'erg']]),
    klappe('Seine Zahlen', r.n, () => h('div', null, tabelle(['Wert', { t: 'Gemessen', z: 1 }, { t: 'Rang', z: 1 }, { t: 'Gewicht', z: 1 }], werte.map(x => { const n = FELD[x.k].typ === 'prozent' ? 0 : 2; return [FELD[x.k].name + (FELD[x.k].neg ? ' (weniger ist besser)' : ''), isNaN(x.roh) ? 'fehlt' : komma(x.roh, n) + (n ? '' : ' %'), isNaN(x.pct) ? '' : zahl(x.pct), x.w]; })), h('p', { class: 'klein leise' }, 'Am besten sind seine Zahlen für die Rolle „' + r.n + '“. Wenige Spiele sind mit dem Schnitt seiner Liga aufgefüllt, Zahlen aus schwächeren Ligen zählen weniger.'))),
    klappe('Geld', moGeld(G.preis[j]), () => h('div', null, schritte([['Marktwert', P.wert(i) == null ? 'fehlt' : geld(P.wert(i))], ['Üblicher Marktwert bei dieser Leistung', geld(q.u.preis)], ['Voraussichtliche Ablöse', pr == null ? 'fehlt' : moGeld(pr)], ['Gehalt jetzt', geh == null ? 'fehlt' : gehaltText(geh)], ['Vertrag bis', bis || 'kein Vertrag']]), h('p', { class: 'klein leise' }, '„Üblich“ ist die Mitte der ' + q.u.n + ' ' + viele + ', deren Zahlen seinen am nächsten sind.'))),
    h('div', { class: 'reihe psende' }, y && y.u && y.u.urteil ? [stempel(y.u.urteil), h('span', { class: 'klein leise' }, App.E.gewAttr > 0 && !experte() ? 'Urteil aus dem Kaufcheck. Dort zählen auch Attribute, Alter und der erwartete Gewinn.' : 'Urteil aus dem Kaufcheck. Dort zählen auch Alter und der erwartete Gewinn.')] : h('span', { class: 'klein leise' }, 'Einen Kaufcheck gibt es für ihn noch nicht' + (experte() ? '' : ', weil seine Attribute schwach sind') + '. Danach kannst du ihn auch merken.')),
    h('div', { class: 'reihe' }, knopf('Spieler öffnen', () => oeffneSpieler(p), 'klein'), y && y.k ? merkKnopf(p) : knopf('Kaufcheck machen', async () => { App.extra.add(+P.uid(i)); await rechne(true); }, 'klein'))];
}
function moErklaerung(z) {
  return h('section', { class: 'blatt' }, klappe('So rechnet Moneyball', '', () => h('ul', { class: 'faust' }, [
    'Verglichen werden alle Spieler im Spielstand mit mindestens ' + REF_MINUTEN + ' Minuten, jeder auf seiner stärksten Position. Auch die, die in der Rangliste fehlen, weil ihre Attribute schwach sind.',
    'Leistung: die Statistik dieser Saison, gewichtet für die Rolle, in der seine Zahlen am besten sind. 90 heißt: besser als 90 % auf seiner Position.', 'Preis: der Marktwert, auf dieselbe Weise verglichen. Der Vorsprung ist Leistung minus Preis.',
    'Auf der Liste steht nur, wer mindestens ' + MO_ABSTAND + ' Punkte Vorsprung hat und weniger kostet als Spieler mit ähnlichen Zahlen.', 'Das Alter ist auf ' + App.E.altersgrenze + ' voreingestellt, das ist die Altersgrenze aus deinen Kaufregeln. Ältere sind oft billig, bringen beim Verkauf aber wenig.',
    'Zweite Mannschaften und Jugend sind nicht dabei, weil das Spiel für sie nur die Liga des Vereins nennt.', z.ohneWert || z.ohneZahl ? 'Bei deinen Filtern fehlen ' + liste([z.ohneZahl ? 'bei ' + mehrzahl(z.ohneZahl, 'Spieler', 'Spielern') + ' die Zahlen' : null, z.ohneWert ? 'bei ' + mehrzahl(z.ohneWert, 'starken Spieler', 'starken Spielern') + ' der Marktwert' : null].filter(Boolean)) + '. Sie stehen nicht auf der Liste.' : null,
    'Die Gewichte und die Stärke der Ligen sind Annahmen von ScoutIQ, keine Werte aus dem Spiel. Ob er verletzt ist oder zu dir will, weiß ScoutIQ nicht.'
  ].filter(Boolean).map(t => h('li', null, t)))));
}
