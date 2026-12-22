/* ===================================================================
   09 · GRAPHEN: selbst gezeichnet als SVG
   =================================================================== */
/* Rahmen: zeichnet neu, sobald sich die Breite ändert; Umschalter zur Tabelle */
function grafik(o) {
  const svg = sv('svg', { role: 'img', 'aria-label': o.titel }), bild = h('div', null, svg); let alsTab = false;
  const inhalt = h('div'); const schalter = o.tabelle ? h('button', { type: 'button', class: 'textknopf klein', onclick: () => { alsTab = !alsTab; schalter.textContent = alsTab ? 'Als Grafik' : 'Als Tabelle'; zeig(); } }, 'Als Tabelle') : null;
  const zeig = () => { leere(inhalt); if (alsTab) inhalt.append(o.tabelle()); else { if (o.legende) inhalt.append(o.legende()); inhalt.append(bild); } };
  let b0 = 0; const mal = () => { const b = bild.clientWidth; if (!b || b === b0) return; b0 = b; leere(svg); const ho = o.hoehe(b); svg.setAttribute('viewBox', '0 0 ' + b + ' ' + ho); svg.setAttribute('height', ho); o.male(svg, b, ho); };
  new ResizeObserver(mal).observe(bild); zeig();
  return h('figure', null, h('div', { class: 'kopfzeile' }, h('div', null, h(o.h || 'h3', null, o.titel), o.unter ? h('p', { class: 'klein leise' }, o.unter) : null), schalter), h('div', { style: 'margin-top:10px' }, inhalt), o.fazit ? h('figcaption', { class: 'fazit', style: 'margin-top:12px' }, punkt(o.fazit)) : null);
}
function legende(l) { return h('div', { class: 'legende' }, l.map(([f, t, art]) => h('span', null, h('i', { class: art || '', style: 'background:' + f + (art === 'f' ? ';opacity:.25;border-radius:2px' : '') }), t))); }
function schoeneTeilung(min, max, n) { const sp = max - min || 1, roh = sp / n, p = Math.pow(10, Math.floor(Math.log10(roh))), q = roh / p, s = (q < 1.5 ? 1 : q < 3 ? 2 : q < 7 ? 5 : 10) * p; const a = []; for (let v = Math.ceil(min / s - 1e-9) * s; v <= max + s * 1e-6; v += s) a.push(Math.abs(v) < s * 1e-6 ? 0 : v); return a; }
function logTeilung(min, max) { const a = []; for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) for (const m of [1, 3]) { const v = m * Math.pow(10, e); if (v >= min * .999 && v <= max * 1.001) a.push(v); } return a.length > 7 ? a.filter((_, i) => i % 2 === 0) : a; }
/* Nächstgelegener Punkt: funktioniert mit Maus, Finger und Tastatur */
function naheSchicht(svg, b, ho, punkte, klick) {
  const ring = sv('circle', { r: 9, fill: 'none', stroke: 'var(--tinte)', 'stroke-width': 2, visibility: 'hidden' }); let akt = -1;
  const setze = (i, x, y) => { akt = i; if (i < 0) { ring.setAttribute('visibility', 'hidden'); Tip.weg(); return; } const p = punkte[i]; ring.setAttribute('cx', p.px); ring.setAttribute('cy', p.py); ring.setAttribute('visibility', 'visible'); if (x == null) { const r = svg.getBoundingClientRect(); x = r.left + p.px * r.width / b; y = r.top + p.py * r.height / ho; } Tip.zeig(x, y, p.titel, p.tip); };
  const such = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * b / r.width, y = (e.clientY - r.top) * ho / r.height; let best = -1, d = 40 * 40; punkte.forEach((p, i) => { const q = (p.px - x) ** 2 + (p.py - y) ** 2; if (q < d) { d = q; best = i; } }); return best; };
  svg.append(ring);
  const fl = sv('rect', { x: 0, y: 0, width: b, height: ho, fill: 'transparent', tabindex: 0, 'aria-label': 'Punkte mit den Pfeiltasten durchgehen',
    onpointermove: e => setze(such(e), e.clientX, e.clientY), onpointerdown: e => setze(such(e), e.clientX, e.clientY), onpointerleave: e => { if (e.pointerType === 'mouse') setze(-1); }, onblur: () => setze(-1),
    onkeydown: e => { const n = punkte.length; if (!n) return; if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setze((akt + 1) % n); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setze((akt - 1 + n) % n); } else if (e.key === 'Enter' && akt >= 0 && klick) klick(punkte[akt]); },
    ondblclick: e => { const i = such(e); if (i >= 0 && klick) klick(punkte[i]); } });
  svg.append(fl); if (klick) fl.style.cursor = 'pointer';
}

/* ---------- Streudiagramm ---------- */
function streudiagramm(o) {
  const pk = o.punkte.filter(p => p.x != null && p.y != null && isFinite(p.x) && isFinite(p.y) && (!o.logX || p.x > 0) && (!o.logY || p.y > 0));
  if (pk.length < 2) return h('figure', null, h('h3', null, o.titel), h('div', { class: 'leer' }, h('p', null, o.leer || 'Zu wenige Daten für diese Grafik.')));
  return grafik({
    titel: o.titel, unter: o.unter, fazit: o.fazit, hoehe: b => b < 480 ? 300 : 340,
    legende: o.linie ? () => legende([['var(--s1)', 'Spieler'], ['var(--tinte2)', o.linie.name, 'l']]) : null,
    tabelle: () => tabelle(['Spieler', { t: o.xName, z: 1 }, { t: o.yName, z: 1 }], pk.slice().sort((a, b) => b.y - a.y).map(p => [p.titel, o.xf(p.x), o.yf(p.y)])),
    male(svg, b, ho) {
      const l = 88, r = 14, t = 10, u = 44;
      const ber = (v, log, rand) => { let a = Math.min(...v), z = Math.max(...v); if (log) { a /= 1.3; z *= 1.3; return [a, z]; } const q = (z - a || 1) * .06; return [rand === 0 ? 0 : a - q, z + q]; };
      const [x0, x1] = ber(pk.map(p => p.x), o.logX), [y0, y1] = ber(pk.map(p => p.y), o.logY, o.yNull ? 0 : null);
      const fx = o.logX ? v => l + (Math.log(v / x0) / Math.log(x1 / x0)) * (b - l - r) : v => l + (v - x0) / (x1 - x0) * (b - l - r), fy = o.logY ? v => ho - u - (Math.log(v / y0) / Math.log(y1 / y0)) * (ho - t - u) : v => ho - u - (v - y0) / (y1 - y0) * (ho - t - u);
      for (const v of o.logY ? logTeilung(y0, y1) : schoeneTeilung(y0, y1, 5)) svg.append(sv('line', { x1: l, x2: b - r, y1: fy(v), y2: fy(v), stroke: 'var(--gitter)' }), sv('text', { x: l - 8, y: fy(v) + 4, 'text-anchor': 'end' }, o.yf(v)));
      let lx = -99; for (const v of o.logX ? logTeilung(x0, x1) : schoeneTeilung(x0, x1, b < 480 ? 4 : 7)) { const x = fx(v); if (x - lx < 56) continue; lx = x; svg.append(sv('text', { x, y: ho - u + 18, 'text-anchor': 'middle' }, o.xf(v))); }
      svg.append(sv('line', { x1: l, x2: b - r, y1: ho - u, y2: ho - u, stroke: 'var(--achse)' }), sv('text', { x: (l + b - r) / 2, y: ho - 6, 'text-anchor': 'middle' }, o.xName), sv('text', { x: 12, y: (ho - u) / 2, transform: 'rotate(-90 12 ' + (ho - u) / 2 + ')', 'text-anchor': 'middle' }, o.yName));
      if (o.linie) { const n = []; for (let i = 0; i <= 40; i++) { const x = o.logX ? x0 * Math.pow(x1 / x0, i / 40) : x0 + (x1 - x0) * i / 40, y = o.linie.f(x); if (y >= y0 && y <= y1) n.push(fx(x) + ',' + fy(y)); } if (n.length > 1) svg.append(sv('polyline', { points: n.join(' '), fill: 'none', stroke: 'var(--tinte2)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' })); }
      for (const p of pk) { p.px = fx(p.x); p.py = fy(p.y); svg.append(sv('circle', { cx: p.px, cy: p.py, r: p.stark ? 6 : 5, fill: 'var(--s1)', 'fill-opacity': p.stark || !o.hatStark ? 1 : .55, stroke: 'var(--chart)', 'stroke-width': 2 })); }
      const belegt = pk.map(p => [p.px - 6, p.py - 6, p.px + 6, p.py + 6]);
      for (const p of pk.filter(q => q.stark)) { const w = p.kurz.length * 6.9; for (const [dx, dy, an] of [[10, 4, 'start'], [-10, 4, 'end'], [0, -11, 'middle'], [0, 20, 'middle']]) { const x = p.px + dx, a = an === 'start' ? x : an === 'end' ? x - w : x - w / 2, k = [a, p.py + dy - 11, a + w, p.py + dy + 3]; if (k[0] < l || k[2] > b || k[1] < 0 || k[3] > ho - u) continue; if (belegt.some(q => q[0] < k[2] && q[2] > k[0] && q[1] < k[3] && q[3] > k[1])) continue; belegt.push(k); svg.append(sv('text', { x, y: p.py + dy, 'text-anchor': an, class: 't' }, p.kurz)); break; } }
      naheSchicht(svg, b, ho, pk, o.klick);
    }
  });
}

/* ---------- Wertkurve: Verlauf, Prognose, Verkaufszeitpunkt ---------- */
function wertkurve(o) {
  /* o: verlauf [{d,w}], heute, wertHeute, prognose [{h,v,r,o}], zweite {name, werte:[{h,r}]}, verkauf h|null, fazit */
  const jetzt = Date.parse(o.heute), jahrMs = 365.25 * 864e5, T = h => jetzt + h * jahrMs;
  const verl = o.verlauf.filter(v => v.w != null).map(v => ({ t: Date.parse(v.d), w: v.w })), pr = o.prognose || [];
  if (!verl.length && !pr.length) return h('div', { class: 'leer' }, h('p', null, 'Für die Wertkurve fehlen Marktwert und Vergleichsspieler.'));
  const start = o.wertHeute != null ? o.wertHeute : null;
  const leg = [['var(--s1)', 'Marktwert bisher und realistisch', 'l'], ['var(--s1)', 'vorsichtig bis optimistisch', 'f']]; if (o.zweite) leg.push(['var(--s2)', o.zweite.name, 'l']);
  return grafik({
    titel: 'Wertkurve', unter: o.unter, fazit: o.fazit, hoehe: b => b < 480 ? 280 : 320, legende: () => legende(leg),
    tabelle: () => tabelle(['Zeitpunkt', { t: 'vorsichtig', z: 1 }, { t: 'realistisch', z: 1 }, { t: 'optimistisch', z: 1 }], verl.map(v => [datumText(new Date(v.t).toISOString().slice(0, 10)) + ' (Import)', '', geld(v.w), '']).concat(pr.map(q => ['in ' + jahrText(q.h), geld(q.v), geld(q.r), geld(q.o)]))),
    male(svg, b, ho) {
      const l = 74, r = b < 480 ? 16 : 118, t = 26, u = 30;
      const t0 = Math.min(verl.length ? verl[0].t : jetzt, jetzt - .25 * jahrMs), t1 = T(pr.length ? pr[pr.length - 1].h : .5) + .06 * jahrMs;
      const alle = verl.map(v => v.w).concat(start == null ? [] : [start], pr.flatMap(q => [q.v, q.o]), o.zweite ? o.zweite.werte.map(q => q.r) : []); const max = Math.max(...alle) * 1.08 || 1;
      const fx = v => l + (v - t0) / (t1 - t0) * (b - l - r), fy = v => ho - u - v / max * (ho - t - u);
      for (const v of schoeneTeilung(0, max, 4)) svg.append(sv('line', { x1: l, x2: b - r, y1: fy(v), y2: fy(v), stroke: v ? 'var(--gitter)' : 'var(--achse)' }), sv('text', { x: l - 8, y: fy(v) + 4, 'text-anchor': 'end' }, geld(v)));
      const j0 = new Date(t0).getUTCFullYear(), j1 = new Date(t1).getUTCFullYear(); let lx = -99; for (let j = j0; j <= j1; j++) { const x = fx(Date.parse(j + '-07-01')); if (x >= l - 2 && x <= b - r + 2 && x - lx > 56) { lx = x; svg.append(sv('text', { x, y: ho - 8, 'text-anchor': 'middle' }, 'Juli ' + j)); } }
      const basis = start != null ? [{ t: jetzt, v: start, r: start, o: start }] : [], P = basis.concat(pr.map(q => ({ t: T(q.h), v: q.v, r: q.r, o: q.o, h: q.h })));
      if (P.length > 1) {
        svg.append(sv('polygon', { points: P.map(q => fx(q.t) + ',' + fy(q.o)).concat(P.slice().reverse().map(q => fx(q.t) + ',' + fy(q.v))).join(' '), fill: 'var(--s1)', 'fill-opacity': .14 }));
        svg.append(sv('polyline', { points: P.map(q => fx(q.t) + ',' + fy(q.r)).join(' '), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-dasharray': '7 4' }));
      }
      if (o.zweite) svg.append(sv('polyline', { points: (start != null ? [{ t: jetzt, r: start }] : []).concat(o.zweite.werte.map(q => ({ t: T(q.h), r: q.r }))).map(q => fx(q.t) + ',' + fy(q.r)).join(' '), fill: 'none', stroke: 'var(--s2)', 'stroke-width': 2, 'stroke-dasharray': '7 4' }));
      const V = verl.filter(v => v.t < jetzt).concat(start != null ? [{ t: jetzt, w: start }] : []);
      if (V.length > 1) svg.append(sv('polyline', { points: V.map(v => fx(v.t) + ',' + fy(v.w)).join(' '), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      svg.append(sv('line', { x1: fx(jetzt), x2: fx(jetzt), y1: t, y2: ho - u, stroke: 'var(--achse)' }), sv('text', { x: klemme(fx(jetzt), l + 24, b - 50), y: t - 8, 'text-anchor': 'middle', class: o.verkauf === 0 ? 't' : '' }, o.verkauf === 0 ? 'Verkauf jetzt' : 'heute'));
      if (o.verkauf === 0 && start != null) svg.append(sv('line', { x1: fx(jetzt), x2: fx(jetzt), y1: t, y2: ho - u, stroke: 'var(--tinte)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
      if (o.verkauf != null && o.verkauf > 0) { const q = pr.find(z => z.h === o.verkauf), x = fx(T(o.verkauf)); if (q) { svg.append(sv('line', { x1: x, x2: x, y1: t, y2: ho - u, stroke: 'var(--tinte)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }), sv('text', { x: klemme(x, l + 60, b - 62), y: t - 8, 'text-anchor': 'middle', class: 't' }, 'Verkauf ' + fensterText(o.heute, o.verkauf)), sv('circle', { cx: x, cy: fy(q.r), r: 8, fill: 'var(--tinte)', stroke: 'var(--chart)', 'stroke-width': 2 })); } }
      const pts = V.map(v => ({ px: fx(v.t), py: fy(v.w), titel: v.t === jetzt ? 'Heute' : datumText(new Date(v.t).toISOString().slice(0, 10)), tip: [['Marktwert', geld(v.w)]] })).concat(P.filter(q => q.h).map(q => ({ px: fx(q.t), py: fy(q.r), titel: 'In ' + jahrText(q.h) + ' (' + fensterText(o.heute, q.h) + ')', tip: [['optimistisch', geld(q.o)], ['realistisch', geld(q.r)], ['vorsichtig', geld(q.v)]] })));
      for (const p of pts) if (!(o.verkauf && p.titel.startsWith('In ' + jahrText(o.verkauf)))) svg.append(sv('circle', { cx: p.px, cy: p.py, r: 4.5, fill: 'var(--s1)', stroke: 'var(--chart)', 'stroke-width': 2 }));
      if (o.verkauf === 0 && start != null) svg.append(sv('circle', { cx: fx(jetzt), cy: fy(start), r: 8, fill: 'var(--tinte)', stroke: 'var(--chart)', 'stroke-width': 2 }));
      if (P.length > 1 && b >= 480) { const e = P[P.length - 1], x = fx(e.t) + 10; let ys = [fy(e.o), fy(e.r), fy(e.v)]; ys[0] = Math.min(ys[0], ys[1] - 15); ys[2] = Math.max(ys[2], ys[1] + 15); const zuTief = ys[2] - (ho - u - 5); if (zuTief > 0) { ys[2] -= zuTief; ys[1] = Math.min(ys[1], ys[2] - 15); ys[0] = Math.min(ys[0], ys[1] - 15); } if (e.o < 1) { svg.append(sv('text', { x, y: ho - u - 6, class: 't' }, 'ablösefrei weg')); } else [['optim.', e.o], ['real.', e.r], ['vors.', e.v]].forEach(([n, w], i) => svg.append(sv('text', { x, y: ys[i] + 4, class: i === 1 ? 't' : '' }, n + ' ' + geld(w)))); }
      naheSchicht(svg, b, ho, pts);
    }
  });
}

/* ---------- Netzdiagramm ---------- */
function netzdiagramm(o) {
  /* o: achsen [{name, a, b, aText, bText}], namen [A,B], fazit */
  const A = o.achsen; if (A.length < 3) return h('div', { class: 'leer' }, h('p', null, 'Für das Netzdiagramm sind zu wenige Werte bekannt. Importiere Statistik je 90 Minuten oder Attribute.'));
  const legendeN = [['var(--s1)', o.namen[0], 'q'], ['var(--s2)', o.namen[1], 'l']];
  return grafik({
    titel: o.titel || 'Netzdiagramm', unter: o.unter, fazit: o.fazit, hoehe: b => Math.min(b * .92, 420), legende: () => legende(legendeN),
    tabelle: () => tabelle(['Merkmal', { t: o.namen[0], z: 1 }, { t: 'Rang', z: 1 }, { t: o.namen[1], z: 1 }, { t: 'Rang', z: 1 }], A.map(x => [x.name, x.aText, zahl(x.a), x.bText, zahl(x.b)])),
    male(svg, b, ho) {
      const cx = b / 2, cy = ho / 2 + 2, R = Math.min(ho / 2 - 34, b / 2 - (b < 480 ? 84 : 130)), n = A.length;
      const pkt = (i, v) => { const w = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * v / 100; return [cx + r * Math.cos(w), cy + r * Math.sin(w)]; };
      for (const v of [25, 50, 75, 100]) svg.append(sv('polygon', { points: A.map((_, i) => pkt(i, v).join(',')).join(' '), fill: 'none', stroke: v === 100 ? 'var(--achse)' : 'var(--gitter)' }));
      A.forEach((x, i) => { const [ex, ey] = pkt(i, 100), [tx, ty] = pkt(i, 100 + 1400 / R); svg.append(sv('line', { x1: cx, y1: cy, x2: ex, y2: ey, stroke: 'var(--gitter)' })); const an = Math.abs(tx - cx) < 12 ? 'middle' : tx > cx ? 'start' : 'end'; const worte = x.name.length > 14 ? x.name.split(/(?<=[\s/-])/) : [x.name], z = ['']; for (const w of worte) { if ((z[z.length - 1] + w).length > 16 && z[z.length - 1]) z.push(w); else z[z.length - 1] += w; } z.forEach((q, j) => svg.append(sv('text', { x: tx, y: ty + 4 + (j - (z.length - 1) / 2) * 13, 'text-anchor': an }, q.trim()))); });
      const poly = (k) => A.map((x, i) => pkt(i, klemme(x[k] == null || isNaN(x[k]) ? 0 : x[k], 2, 100)).join(',')).join(' ');
      svg.append(sv('polygon', { points: poly('a'), fill: 'var(--s1)', 'fill-opacity': .16, stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }), sv('polygon', { points: poly('b'), fill: 'none', stroke: 'var(--s2)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      const pts = A.map((x, i) => { const [px, py] = pkt(i, klemme(x.a, 2, 100)); svg.append(sv('circle', { cx: px, cy: py, r: 4.5, fill: 'var(--s1)', stroke: 'var(--chart)', 'stroke-width': 2 })); return { px, py, titel: x.name, tip: [[o.namen[0], x.aText + ' (Rang ' + Math.round(x.a) + ')'], [o.namen[1], x.bText + ' (Rang ' + zahl(x.b) + ')']] }; });
      naheSchicht(svg, b, ho, pts);
    }
  });
}

/* ---------- Waagrechte Balken, auch mit negativen Werten ---------- */
function balken(o) {
  /* o: werte [{name, w, tip, klick}], fmt, ref {w,name} */
  const W = o.werte; if (!W.length) return h('div', { class: 'leer' }, h('p', null, o.leer || 'Noch keine Daten.'));
  const zh = 34;
  return grafik({
    titel: o.titel, unter: o.unter, fazit: o.fazit, hoehe: () => W.length * zh + (o.ref ? 30 : 8),
    tabelle: () => tabelle([o.nameTitel || 'Name', { t: o.wertTitel || 'Wert', z: 1 }], W.map(w => [w.name, o.fmt(w.w)])),
    male(svg, b, ho) {
      const eng = b < 480, l = eng ? 124 : 210, r = 76, min = Math.min(0, ...W.map(w => w.w)), max = Math.max(0, ...W.map(w => w.w), o.ref ? o.ref.w : 0), neg = min < 0 ? 70 : 0, oben = o.ref ? 24 : 0;
      const fx = v => l + neg + (v - min) / (max - min || 1) * (b - l - r - neg);
      const pts = [];
      if (o.ref) svg.append(sv('line', { x1: fx(o.ref.w), x2: fx(o.ref.w), y1: oben - 4, y2: ho, stroke: 'var(--tinte2)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }), sv('text', { x: fx(o.ref.w), y: 12, 'text-anchor': 'middle' }, o.ref.name));
      W.forEach((w, i) => {
        const y = oben + i * zh + zh / 2, x0 = fx(0), x1 = fx(w.w), br = Math.max(1.5, Math.abs(x1 - x0)), li = Math.min(x0, x1), rr = Math.min(4, br);
        const d = w.w >= 0 ? `M${li} ${y - 8}h${br - rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}v${16 - 2 * rr}a${rr} ${rr} 0 0 1 -${rr} ${rr}h-${br - rr}z` : `M${li + br} ${y - 8}h-${br - rr}a${rr} ${rr} 0 0 0 -${rr} ${rr}v${16 - 2 * rr}a${rr} ${rr} 0 0 0 ${rr} ${rr}h${br - rr}z`;
        const maxZ = Math.floor((l - 12) / 7), nm = w.name.length > maxZ ? w.name.slice(0, maxZ - 1) + '…' : w.name;
        svg.append(sv('text', { x: 0, y: y + 4, style: 'fill:var(--tinte);font-size:13px' }, nm), sv('path', { d, fill: w.w < 0 && o.vorzeichen ? 'var(--s2)' : 'var(--s1)' }), sv('text', { x: w.w >= 0 ? x1 + 7 : x1 - 7, y: y + 4, 'text-anchor': w.w >= 0 ? 'start' : 'end', class: 't' }, o.fmt(w.w)));
        pts.push({ px: klemme((x0 + x1) / 2, l, b), py: y, titel: w.name, tip: w.tip || [[o.wertTitel || 'Wert', o.fmt(w.w)]], w });
      });
      svg.append(sv('line', { x1: fx(0), x2: fx(0), y1: oben, y2: oben + W.length * zh, stroke: 'var(--achse)' }));
      const ring = sv('rect', { fill: 'none', stroke: 'var(--linie2)', rx: 6, visibility: 'hidden', x: 0, width: b, height: zh - 4 }); svg.append(ring);
      W.forEach((w, i) => svg.append(sv('rect', { x: 0, y: oben + i * zh, width: b, height: zh, fill: 'transparent', tabindex: 0, 'aria-label': w.name + ': ' + o.fmt(w.w), style: w.klick ? 'cursor:pointer' : '', onpointermove: e => { ring.setAttribute('y', oben + i * zh + 2); ring.setAttribute('visibility', 'visible'); Tip.zeig(e.clientX, e.clientY, w.name, pts[i].tip); }, onpointerleave: () => { ring.setAttribute('visibility', 'hidden'); Tip.weg(); }, onfocus: e => { const q = e.target.getBoundingClientRect(); Tip.zeig(q.left + q.width / 2, q.top, w.name, pts[i].tip); }, onblur: () => Tip.weg(), onclick: () => w.klick && w.klick(), onkeydown: e => { if (e.key === 'Enter' && w.klick) w.klick(); } })));
    }
  });
}
/* ---------- Prognose gegen Wirklichkeit ---------- */
function hantel(o) {
  const W = o.werte; const zh = 40;
  return grafik({
    titel: o.titel, unter: o.unter, fazit: o.fazit, hoehe: () => W.length * zh + 30, legende: () => legende([['var(--s2)', 'Prognose (realistisch)'], ['var(--s1)', 'Wirklichkeit']]),
    tabelle: () => tabelle(['Spieler', { t: 'Prognose', z: 1 }, { t: 'Wirklichkeit', z: 1 }, { t: 'Abweichung', z: 1 }], W.map(w => [w.name, geld(w.p), geld(w.i), prozentV(w.i / w.p - 1)])),
    male(svg, b, ho) {
      const l = b < 480 ? 116 : 190, r = 24, max = Math.max(...W.flatMap(w => [w.p, w.i])) * 1.06, fx = v => l + v / max * (b - l - r);
      for (const v of schoeneTeilung(0, max, b < 480 ? 2 : 4)) svg.append(sv('line', { x1: fx(v), x2: fx(v), y1: 0, y2: W.length * zh, stroke: v ? 'var(--gitter)' : 'var(--achse)' }), sv('text', { x: fx(v), y: ho - 8, 'text-anchor': 'middle' }, geld(v)));
      const pts = []; W.forEach((w, i) => { const y = i * zh + zh / 2, mz = Math.floor((l - 12) / 7); svg.append(sv('text', { x: 0, y: y + 4, style: 'fill:var(--tinte);font-size:13px' }, w.name.length > mz ? w.name.slice(0, mz - 1) + '…' : w.name), sv('line', { x1: fx(w.p), x2: fx(w.i), y1: y, y2: y, stroke: 'var(--linie2)', 'stroke-width': 3 }), sv('circle', { cx: fx(w.p), cy: y, r: 6, fill: 'var(--s2)', stroke: 'var(--chart)', 'stroke-width': 2 }), sv('circle', { cx: fx(w.i), cy: y, r: 6, fill: 'var(--s1)', stroke: 'var(--chart)', 'stroke-width': 2 })); pts.push({ px: fx(w.i), py: y, titel: w.name, tip: [['Prognose', geld(w.p)], ['Wirklichkeit', geld(w.i)], ['Abweichung', prozentV(w.i / w.p - 1)]] }); });
      naheSchicht(svg, b, ho, pts);
    }
  });
}
