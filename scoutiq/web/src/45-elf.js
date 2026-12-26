/* ===================================================================
   45 · TRAUMELF: die beste Elf für eine Summe, ohne Ablöse, nur Talente oder weltweit
   Das ist ein Einkaufszettel, keine Taktik: Die Formation sagt nur, welche Plätze besetzt werden.
   =================================================================== */
const ELF_ARTEN = { budget: ['Für mein Budget', 'Die beste Elf, die du für diese Summe zusammenkaufen könntest.'], jung: ['Talente fürs Budget', 'Spieler bis 21 mit der besten Prognose für diese Summe.'], frei: ['Ohne Ablöse', 'Vereinslose und Spieler, deren Vertrag in höchstens sechs Monaten endet.'], welt: ['Weltelf', 'Die beste Elf der Welt, egal was sie kostet.'], jungwelt: ['Talente der Welt', 'Spieler bis 21 mit der besten Prognose, egal was sie kosten.'] };
const ELF = App.elfwahl = { art: 'budget', geld: null, formation: '', nurKommt: true };

/* Alle, die für einen Platz in Frage kommen: { i, p, w: Zählwert, preis } je Platztyp */
function elfKandidaten(o) {
  const K = App.K, P = App.paket, jung = o.art.startsWith('jung'), frei = o.art === 'frei', egal = o.art.endsWith('welt'), T = {}; for (const s of plaetze(o.formation)) (T[s.typ] = T[s.typ] || { typ: s.typ, g: s.g, s: s.s, n: 0, l: [] }).n++;
  for (const p of K.markt) {
    const x = p.$; if (p.pseudo || !x.k || x.L == null || p.stand !== K.stichtag) continue; const i = P.platz(p.id); if (i < 0) continue; if (jung && !(P.S.alter[i] >= 0 && P.S.alter[i] <= WUNDER_BIS)) continue;
    const ohne = x.vereinslos || x.rest != null && x.rest <= .5; if (frei && !ohne) continue; const preis = frei ? 0 : x.k.preis; if (preis == null && !egal) continue; if (o.nurKommt && !egal) { const e = erreichbar(K, p, x.k); if (e && !e.ok) continue; }
    for (const t of Object.values(T)) { const q = x.g[t.g]; if (!q || !x.pos[t.g] || !x.pos[t.g].includes(t.s)) continue; let w = q.L; if (jung) { if (GRUPPEN[P.haupt[i]] !== t.g) continue; w = Talent.mit24(i); } if (w == null || isNaN(w)) continue; t.l.push({ i, p, w, preis: egal ? 0 : preis, echt: x.k.preis }); }
  }
  /* Wer schlechter und nicht billiger ist als genug andere, kommt nie in die Elf */
  for (const t of Object.values(T)) { t.l.sort((a, b) => b.w - a.w || a.preis - b.preis); const halt = [], tief = []; for (const q of t.l) { if (tief.filter(v => v <= q.preis).length >= t.n + 6) continue; halt.push(q); tief.push(q.preis); if (halt.length >= 400) break; } t.l = halt; }
  return Object.values(T);
}
/* Rucksackproblem: λ ist der Preis, den ein Punkt Leistung kosten darf. Danach wird mit dem Rest nachgebessert */
function elfLoese(T, geld_) {
  const e = elfVersuch(T, geld_); if (!e || geld_ === Infinity || e.a.some(x => !x.q)) return e;
  /* Danach zufälliges Tauschen mit Abkühlen: So kommt die Suche auch aus Sackgassen heraus. Die Zufallszahlen sind fest, das Ergebnis bleibt gleich */
  let f = 271828, best = null, hoch = e.a.reduce((s, x) => s + x.q.w, 0); const start = hoch, z = () => (f = f * 16807 % 2147483647) / 2147483647, L = e.a.map(x => x.t.l), N = 25e4;
  for (let r = 0; r < 4; r++) { const A = e.a.map(x => x.q), weg = new Set(e.weg); let summe = e.summe, w = start; for (let k = 0; k < N; k++) { const j = z() * A.length | 0, q = L[j][z() * L[j].length | 0], neu = summe + q.preis - A[j].preis; if (neu > geld_ || weg.has(q.i)) continue; const d = q.w - A[j].w; if (d < 0 && z() > Math.exp(d / (12 * Math.pow(.002, k / N)))) continue; weg.delete(A[j].i); weg.add(q.i); A[j] = q; summe = neu; w += d; if (w > hoch + 1e-9) { hoch = w; best = A.slice(); } } }
  if (best) { best.forEach((q, j) => { e.a[j].q = q; }); e.weg = new Set(best.map(q => q.i)); e.summe = best.reduce((s, q) => s + q.preis, 0); } return e;
}
function elfVersuch(T, geld_) {
  const nimm = lam => { const weg = new Set(), a = []; let summe = 0; for (const t of T.slice().sort((a, b) => a.l.length - b.l.length)) { const l = t.l.map(q => [q.w - lam * q.preis, q]).sort((x, y) => y[0] - x[0]); let n = 0; for (const [, q] of l) { if (n >= t.n) break; if (weg.has(q.i)) continue; weg.add(q.i); a.push({ t, q }); summe += q.preis; n++; } for (; n < t.n; n++) a.push({ t, q: null }); } return { a, weg, summe }; };
  let e = nimm(0); if (e.summe > geld_) { let u = 0, o = 1e-9; while (nimm(o).summe > geld_ && o < 1e3) o *= 4; for (let j = 0; j < 40; j++) { const m = (u + o) / 2; if (nimm(m).summe > geld_) u = m; else o = m; } e = nimm(o); if (e.summe > geld_) return null; }
  for (let runde = 0; runde < 60; runde++) { let best = null; for (const s of e.a) for (const q of s.t.l) { if (e.weg.has(q.i)) continue; const d = q.w - (s.q ? s.q.w : 0), c = q.preis - (s.q ? s.q.preis : 0); if (d <= 1e-9 || e.summe + c > geld_) continue; if (!best || d > best.d || d === best.d && c < best.c) best = { s, q, d, c }; } if (!best) break; if (best.s.q) e.weg.delete(best.s.q.i); best.s.q = best.q; e.weg.add(best.q.i); e.summe += best.c; }
  /* Zum Schluss Tausch zu zweit: einer wird billiger, mit dem Geld wird ein anderer besser */
  const rand = new Map(T.map(t => { let w = -1; return [t, t.l.slice().sort((a, b) => a.preis - b.preis || b.w - a.w).filter(q => q.w > w && (w = q.w, true))]; }));
  for (let runde = 0; runde < 40; runde++) {
    let best = null; const frei_ = geld_ - e.summe;
    for (const s of e.a) { if (!s.q) continue; for (const q of s.t.l) { if (q.preis >= s.q.preis || e.weg.has(q.i)) continue; const weniger = s.q.w - q.w, platz = frei_ + s.q.preis - q.preis;
      for (const z of e.a) { if (z === s || !z.q) continue; const l = rand.get(z.t), bis = z.q.preis + platz; let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m].preis <= bis) a = m + 1; else b = m; } while (a > 0 && (e.weg.has(l[a - 1].i) || l[a - 1].i === q.i)) a--; if (!a) continue; const d = l[a - 1].w - z.q.w - weniger; if (d > 1e-9 && (!best || d > best.d)) best = { d, s, q, z, r: l[a - 1] }; } } }
    if (!best) break; for (const [s, q] of [[best.s, best.q], [best.z, best.r]]) { e.weg.delete(s.q.i); e.summe += q.preis - s.q.preis; s.q = q; e.weg.add(q.i); }
  }
  return e;
}
const ELF_Y = { TW: 92, IV: 76, AV: 71, DM: 58, ZM: 45, OM: 31, FL: 25, ST: 11 };
function elfOrte(a) {
  const n = {}; for (const s of a) if (s.t.s === 'Z') n[s.t.g] = (n[s.t.g] || 0) + 1; const z = {}, X = { 1: [50], 2: [36, 64], 3: [24, 50, 76], 4: [16, 39, 61, 84] };
  return a.map(s => { const g = s.t.g; if (s.t.s !== 'Z') return [s.t.s === 'L' ? 12 : 88, g === 'AV' && n.IV === 3 ? 60.5 : ELF_Y[g]]; const j = z[g] = (z[g] || 0) + 1; return [(X[n[g]] || X[4])[j - 1], ELF_Y[g]]; });
}
function elfAnsicht() {
  const K = App.K, P = App.paket, art = ELF.art, jung = art.startsWith('jung'), egal = art.endsWith('welt'), mitGeld = art === 'budget' || art === 'jung', form = ELF.formation || App.E.formation, geld_ = mitGeld ? ELF.geld == null ? App.E.transferbudget : ELF.geld : 0;
  const T = elfKandidaten({ art, formation: form, nurKommt: ELF.nurKommt }), e = elfLoese(T, mitGeld ? geld_ : Infinity), zf = w => jung ? komma(w, 1) : zahl(w);
  const kopf = titel => h('section', { class: 'blatt' }, h('h2', null, titel), h('p', { class: 'leise' }, ELF_ARTEN[art][1] + (jung ? ' Die Zahl ist die Eignung mit 24, von 1 bis 20.' : ' Die Zahl ist die Leistung: 80 heißt besser als 80 % auf seiner Position.')), segment(Object.entries(ELF_ARTEN).map(([k, v]) => [k, v[0]]), art, v => { ELF.art = v; zeichne(); }, 'Art der Elf'),
    h('div', { class: 'filter' }, mitGeld ? feldBox('Geld für alle elf', geldEingabe('elf_geld', geld_, v => { ELF.geld = v; nachEingabe(zeichne); }, { platz: 'Betrag' })) : null, feldBox('Formation', auswahl('elf_form', Object.keys(FORMATIONEN), form, v => { ELF.formation = v; zeichne(); }))),
    egal ? null : h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'elf_kommt', checked: ELF.nurKommt, onchange: x => { ELF.nurKommt = x.target.checked; zeichne(); } }), h('span', null, 'Nur Spieler, die mit Marktwert und Gehalt zu meinem Kader passen')));
  const da = e ? e.a.filter(s => s.q) : []; if (!da.length) return [kopf('Dafür finde ich keine Elf'), h('section', { class: 'blatt leer' }, h('p', null, mitGeld ? 'Für ' + geld(geld_) + ' bekomme ich keine elf Spieler zusammen. Nimm mehr Geld oder schau bei „Ohne Ablöse“.' : 'Es gibt zu wenige passende Spieler.'))];
  const a = e.a.slice().sort((x, y) => ELF_Y[y.t.g] - ELF_Y[x.t.g] || 'LZR'.indexOf(x.t.s) - 'LZR'.indexOf(y.t.s)), orte = elfOrte(a), kosten = da.reduce((s, x) => s + (art === 'frei' ? 0 : x.q.echt || 0), 0), lohn = da.reduce((s, x) => s + (x.q.p.$.k.gehalt || 0), 0), alter = schnitt(da.map(x => P.S.alter[x.q.i])), mittel_ = schnitt(da.map(x => x.q.w)), leer = a.length - da.length;
  const text = s => s.q.echt == null ? '?' : art === 'frei' || s.q.echt === 0 ? 'frei' : geld(s.q.echt);
  const eigen = !jung && K.eigene.length ? schnitt([...K.elf.besetzt].map(([nr, p]) => { const s = K.elf.plaetze.find(x => x.nr === nr); return s && p.$.g[s.g] ? p.$.g[s.g].L : NaN; }).filter(x => !isNaN(x))) : null;
  const bild_ = grafik({ titel: ELF_ARTEN[art][0] + (mitGeld ? ': ' + geld(geld_) : ''), unter: 'Formation ' + form + '. Ein Klick öffnet den Spieler.', hoehe: b => Math.round(klemme(b * .82, 470, 640)), tabelle: () => elfTabelle(a, zf, text, jung), male: (svg, b, ho) => elfPlatz(svg, b, ho, a, orte, zf, text),
    fazit: (jung ? 'Mit 24 hätte diese Elf im Schnitt eine Eignung von ' + komma(mittel_, 1) + '.' : 'Im Schnitt hat diese Elf eine Leistung von ' + zahl(mittel_) + '.' + (eigen != null && !isNaN(eigen) ? ' Deine Stammelf kommt auf ' + zahl(eigen) + '.' : '')) + (lohn > 0 && !egal ? ' Zusammen kostet sie ' + gehaltText(lohn) + ' Gehalt, frei sind bei dir ' + gehaltText(Math.max(0, K.gehaltFrei)) + '.' : '') });
  return [kopf(leer ? 'Nur ' + da.length + ' von 11 Plätzen lassen sich besetzen' : art === 'frei' ? 'Diese Elf kostet keine Ablöse' : 'Diese Elf kostet ' + geld(kosten)), h('div', { class: 'gitter3' }, kachel(jung ? 'Eignung mit 24' : 'Leistung im Schnitt', jung ? komma(mittel_, 1) : zahl(mittel_), eigen != null && !isNaN(eigen) ? 'deine Stammelf: ' + zahl(eigen) : jung ? 'realistische Prognose' : null), kachel('Alter im Schnitt', komma(alter, 1), 'Jahre'), kachel('Ablöse zusammen', kosten ? geld(kosten) : 'keine', mitGeld ? 'übrig: ' + geld(Math.max(0, geld_ - kosten)) : null), kachel('Gehalt zusammen', gehaltText(lohn), 'mit ' + App.E.gehaltsaufschlag + ' % Aufschlag')),
    h('section', { class: 'blatt elfblatt' }, bild_), h('section', { class: 'blatt' }, h('h3', null, 'Die Elf im Einzelnen'), elfTabelle(a, zf, text, jung))];
}
function elfTabelle(a, zf, text, jung) {
  const P = App.paket; return tabelle(['Platz', 'Spieler', { t: 'Alter', z: 1 }, { t: jung ? 'Mit 24' : 'Leistung', z: 1 }, { t: 'Ablöse', z: 1 }, { t: 'Gehalt', z: 1 }, 'Vertrag bis', 'Kaufcheck'], a.map(s => !s.q ? [platzName(s.t.typ), h('span', { class: 'luecke' }, 'niemand gefunden'), '', '', '', '', '', ''] : { klick: () => oeffneSpieler(s.q.p), z: [platzName(s.t.typ), [h('strong', null, s.q.p.name), h('div', { class: 'klein leise' }, P.verein(s.q.i) || 'vereinslos')], P.alter(s.q.i), zf(s.q.w), text(s), s.q.p.$.k.gehalt == null ? '–' : gehaltText(s.q.p.$.k.gehalt), P.S.vertrag[s.q.i] ? datumText(datumAusZahl(P.S.vertrag[s.q.i])) : '–', stempel(s.q.p.$.u.urteil)] }));
}
/* Der Rasen als SVG: so lässt er sich auch als Bild speichern */
/* o (für die Taktik): klick(s), name(s) des Platzes, unter(s) zweite Zeile, wahl(s) hervorheben */
function elfPlatz(svg, b, ho, a, orte, zf, text, o) {
  const pn = s => o ? o.name(s) : platzName(s.t.typ);
  const eng = b < 560, L = (d, x) => svg.append(sv('path', Object.assign({ d, fill: 'none', stroke: '#fff', 'stroke-opacity': .3, 'stroke-width': 1.5 }, x))), m = 10, w = b - 2 * m, hh = ho - 2 * m;
  svg.append(sv('rect', { x: 0, y: 0, width: b, height: ho, rx: 12, fill: 'var(--rasen)' })); for (let j = 0; j < 8; j += 2) svg.append(sv('rect', { x: 0, y: j * ho / 8, width: b, height: ho / 8, rx: j ? 0 : 12, fill: 'var(--rasen2)', 'fill-opacity': .5 }));
  L(`M${m} ${m}h${w}v${hh}h${-w}z`); L(`M${m} ${ho / 2}h${w}`); L(`M${b * .3} ${m}v${ho * .1}h${b * .4}v${-ho * .1}`); L(`M${b * .3} ${ho - m}v${-ho * .1}h${b * .4}v${ho * .1}`); svg.append(sv('ellipse', { cx: b / 2, cy: ho / 2, rx: Math.min(70, b * .13), ry: Math.min(56, ho * .11), fill: 'none', stroke: '#fff', 'stroke-opacity': .3, 'stroke-width': 1.5 }));
  const kurz = (n, max) => n.length > max ? n.slice(0, max - 1) + '…' : n, S = 'font-family:"Segoe UI",system-ui,sans-serif;fill:#fff;';
  a.forEach((s, j) => { const x = m + orte[j][0] / 100 * w, y = m + orte[j][1] / 100 * hh, r = eng ? 15 : 20, an = !!(o || s.q), auf = () => o ? o.klick(s) : s.q && oeffneSpieler(s.q.p), g = sv('g', { class: 'elfs', role: an ? 'button' : 'img', tabindex: an ? 0 : null, 'aria-pressed': o ? String(o.wahl(s)) : null, 'aria-label': pn(s) + ': ' + (s.q ? s.q.p.name + ', ' + zf(s.q.w) + ', ' + (o ? o.unter(s) : text(s)) : 'niemand'), style: an ? 'cursor:pointer' : '', onclick: auf, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); auf(); } } });
    const n = s.q ? kurz(eng ? kurzName(s.q.p.name) : s.q.p.name.replace(/ \(T\)$/, ''), eng ? Math.floor((.24 * w - 12) / 6) : 22) : eng && o ? text(s) : pn(s), f = eng ? 11 : 13, n2 = !s.q ? 'niemand' : eng ? text(s) : o ? o.unter(s) : App.paket.alter(s.q.i) + ' J. · ' + text(s), bw = eng ? Math.max(n.length * 6, n2.length * 5.3) + 10 : Math.max(n.length * f * .58, n2.length * 6.5) + 16, nx = klemme(x, bw / 2 + 2, b - bw / 2 - 2);
    g.append(sv('circle', { cx: x, cy: y - r * .55, r, fill: s.q ? '#fff' : 'rgba(255,255,255,.25)', stroke: o && o.wahl(s) ? 'var(--mittelF)' : null, 'stroke-width': 4 }), sv('text', { x, y: y - r * .55 + (eng ? 5 : 6), 'text-anchor': 'middle', style: 'font-family:Bahnschrift,"Segoe UI",sans-serif;fill:#17694a;font-weight:700;font-size:' + (eng ? 14 : 17) + 'px' }, s.q ? zf(s.q.w) : '?'),
      sv('rect', { x: nx - bw / 2, y: y + r * .6, width: bw, height: eng ? 30 : 35, rx: 6, fill: '#0c2c20', 'fill-opacity': .72 }), sv('text', { x: nx, y: y + r * .6 + (eng ? 13 : 15), 'text-anchor': 'middle', style: S + 'font-weight:600;font-size:' + f + 'px' }, n), sv('text', { x: nx, y: y + r * .6 + (eng ? 25 : 29), 'text-anchor': 'middle', style: S + 'fill-opacity:.85;font-size:' + (eng ? 10 : 12) + 'px' }, n2));
    svg.append(g); });
}
