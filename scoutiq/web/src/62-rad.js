/* ===================================================================
   62 · LEISTUNGSRAD: Worin ist er gut?
   Jedes Stück ist eine Statistik. Je weiter es nach außen reicht, desto mehr Spieler auf derselben Position lässt er hinter sich.
   Es sind dieselben Statistiken wie in der Saisonwertung, deshalb passen Rad, Wertung und Zeugnis immer zusammen.
   =================================================================== */
const RAD_STUFEN = [[90, 'Spitze', '--r4', 'ab 90'], [65, 'Gut', '--r3', '65 bis 89'], [35, 'Mittel', '--r2', '35 bis 64'], [0, 'Schwach', '--r1', 'unter 35']];
const radStufe = r => RAD_STUFEN.find(s => Math.round(r) >= s[0]) || RAD_STUFEN[3];
const radLegende = () => legende(RAD_STUFEN.map(s => ['var(' + s[2] + ')', s[1] + ' (' + s[3] + ')', 'q']));
const radGruppen = i => { const P = App.paket, l = []; for (let g = 0; g < 8; g++) if (P.gruppen[i] >> g & 1) l.push(g); return l.sort((a, b) => (b === P.haupt[i]) - (a === P.haupt[i])); };
/* Verglichen wird mit allen auf der Position ab 450 Minuten, wenn gewünscht nur in seiner Liga. Sind das zu wenige, zählen alle Ligen */
function radDaten(i, g, liga) {
  const P = App.paket; if (g == null) g = P.haupt[i]; if (i < 0 || g > 7 || !(P.S.min[i] > 0)) return null; const nur = liga && P.S.liga[i] > 0, R = saisonPool(P, g, nur ? P.S.liga[i] : -1); if (R.n < 8) return null;
  const werte = R.keys.map(k => { const f = Scout.feld(k), v = P.S[k][i], r = saisonRang(R, k, v), s = R.s[k]; return { k, f, v: isNaN(v) ? null : v, r, mitte: s.length ? s[s.length >> 1] : null }; }), da = werte.filter(q => q.r != null); if (da.length < 3) return null;
  const roh = R.roh(i), sicher = P.S.min[i] >= REF_MINUTEN; return { i, g, liga: R.liga, n: R.n, zuWenig: !!nur && R.liga < 0, werte, da: da.slice().sort((a, b) => b.r - a.r), sicher, roh, wertung: sicher && roh != null && R.alle.length >= 8 ? 100 * rangAnteil(R.alle, roh) : null };
}
const radGegen = d => GRUPPE_PLURAL[GRUPPEN[d.g]] + (d.liga > 0 ? ' in ' + App.paket.L.liga[d.liga] : ' aus allen Ligen');
function radSatz(d, name) {
  const oben = d.da.filter(q => q.r >= 65).slice(0, 2), unten = d.da.filter(q => q.r < 35).slice(-2).reverse(), n = q => q.f.name.replace(/\/90$/, '') + ' (' + Math.round(q.r) + ')';
  return (oben.length ? name + ' ist stark bei ' + liste(oben.map(n)) + '. ' : name + ' ragt in keiner Statistik heraus. ') + (unten.length ? 'Schwach ist ' + (unten.length === 1 ? 'nur ' : '') + liste(unten.map(n)) + '.' : 'Eine echte Schwäche zeigt das Rad nicht.');
}
/* Zeichnet das Rad um (cx, cy). Ohne Beschriftung für kleine Karten, dann reicht der Tipp */
function radMale(svg, d, cx, cy, R, o) {
  o = o || {}; const n = d.werte.length, r0 = R * .16, w = 2 * Math.PI / n, pk = (r, a) => (cx + r * Math.sin(a)).toFixed(2) + ' ' + (cy - r * Math.cos(a)).toFixed(2), stueck = (r, a, b) => 'M' + pk(r0, a) + 'L' + pk(r, a) + 'A' + r + ' ' + r + ' 0 0 1 ' + pk(r, b) + 'L' + pk(r0, b) + 'A' + r0 + ' ' + r0 + ' 0 0 0 ' + pk(r0, a) + 'Z';
  const farbe = o.farbe || (v => 'var(' + v + ')'), t = []; svg.append(sv('circle', { cx, cy, r: R, fill: farbe('--radgrund') }));
  d.werte.forEach((q, j) => { const a = j * w - w / 2, b = a + w; if (q.r != null) svg.append(t[j] = sv('path', { d: stueck(r0 + (R - r0) * Math.max(2, q.r) / 100, a, b), fill: farbe(radStufe(q.r)[2]), stroke: farbe('--blatt'), 'stroke-width': o.klein ? 1.5 : 2, 'stroke-linejoin': 'round' })); });
  for (const v of [25, 50, 75]) svg.append(sv('circle', { cx, cy, r: r0 + (R - r0) * v / 100, fill: 'none', stroke: farbe('--tinte2'), 'stroke-opacity': v === 50 ? .75 : .28, 'stroke-width': 1, 'stroke-dasharray': v === 50 ? '3 3' : null, 'pointer-events': 'none' }));
  svg.append(sv('circle', { cx, cy, r: R, fill: 'none', stroke: farbe('--linie2'), 'stroke-width': 1 }));
  if (o.text) d.werte.forEach((q, j) => { const a = j * w, x = cx + (R + 13) * Math.sin(a), y = cy - (R + 13) * Math.cos(a), an = Math.abs(Math.sin(a)) < .25 ? 'middle' : Math.sin(a) > 0 ? 'start' : 'end', hoch = Math.cos(a) > .9 ? -14 : Math.cos(a) < -.9 ? 8 : -4; svg.append(sv('text', { x, y: y + hoch, 'text-anchor': an, class: 'radn' }, o.text === 'lang' ? radWort(q.f) : q.f.kurz), sv('text', { x, y: y + hoch + 17, 'text-anchor': an, class: 'radz' }, q.r == null ? '–' : Math.round(q.r))); });
  if (o.stumm) return;
  /* Tippen, Zeigen oder Pfeiltasten: das ganze Stück bis zum Rand reagiert */
  let akt = -1; const zeig = (j, x, y) => { if (t[akt]) t[akt].style.opacity = ''; akt = j; for (const e of t) if (e) e.style.opacity = j < 0 ? '' : .45; if (j < 0) { Tip.weg(); return; } if (t[j]) t[j].style.opacity = 1; const q = d.werte[j]; if (x == null) { const b = svg.getBoundingClientRect(), k = b.width / svg.viewBox.baseVal.width; x = b.left + k * (cx + R * .7 * Math.sin(j * w)); y = b.top + k * (cy - R * .7 * Math.cos(j * w)); } Tip.zeig(x, y, q.f.name, [['Sein Wert', q.v == null ? '–' : q.f.fmt(q.v)], ['Rang', q.r == null ? 'kein Vergleich' : Math.round(q.r) + ' von 100, ' + radStufe(q.r)[1]], ['Mitte der Position', q.mitte == null ? '–' : q.f.fmt(q.mitte)]]); };
  d.werte.forEach((q, j) => svg.append(sv('path', { d: stueck(R, j * w - w / 2, j * w + w / 2), fill: 'transparent', onpointermove: e => zeig(j, e.clientX, e.clientY), onpointerdown: e => zeig(j, e.clientX, e.clientY) })));
  svg.addEventListener('pointerleave', () => zeig(-1)); if (o.klein) return; svg.setAttribute('tabindex', 0); svg.addEventListener('blur', () => zeig(-1)); svg.addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (s) { e.preventDefault(); zeig((akt + s + n) % n); } });
}
const radWort = f => { const n = f.name.replace(/\/90$/, ''); return n.length <= 19 ? n : f.kurz; };
const radName = d => 'Leistungsrad: ' + d.da.map(q => q.f.name + ' ' + Math.round(q.r)).join(', ');
function radMini(d, gr) { const s = sv('svg', { viewBox: '0 0 ' + gr + ' ' + gr, width: gr, height: gr, role: 'img', class: 'radmini', 'aria-label': radName(d) }); radMale(s, d, gr / 2, gr / 2, gr / 2 - 2, { klein: true }); return s; }
/* Großes Rad als Grafik: mit Tabelle, Bild und Fazit */
function radBild(d, o) {
  o = o || {}; const P = App.paket, name = kurzName(P.name[d.i]), n = d.werte.length, passt = (b, wort) => { let R = o.max || 140; d.werte.forEach((q, j) => { const c = Math.abs(Math.sin(j * 2 * Math.PI / n)); if (c >= .25) R = Math.min(R, (b / 2 - 4 - Math.max(18, wort(q.f).length * 6.7)) / c - 13); }); return R; }, lang = b => passt(b, radWort) >= 100, radius = b => Math.max(56, passt(b, lang(b) ? radWort : f => f.kurz));
  return grafik({ titel: o.titel || 'Leistungsrad', unter: o.unter == null ? 'Rang gegen ' + zahl(d.n) + ' ' + radGegen(d) + ', ab ' + REF_MINUTEN + ' Minuten' : o.unter, h: o.h, legende: o.ohneLegende ? null : radLegende, hoehe: b => 2 * radius(b) + 92, fazit: o.fazit === false ? null : radSatz(d, name),
    tabelle: () => tabelle(['Statistik', { t: 'Wert', z: 1 }, { t: 'Mitte', z: 1 }, { t: 'Rang', z: 1 }], d.werte.map(q => [q.f.name, q.v == null ? '–' : q.f.fmt(q.v), q.mitte == null ? '–' : q.f.fmt(q.mitte), q.r == null ? '–' : radMarke(q.r)])),
    male(svg, b, ho) { svg.setAttribute('aria-label', radName(d)); radMale(svg, d, b / 2, ho / 2, radius(b), { text: lang(b) ? 'lang' : 'kurz' }); } });
}
/* Rang als Zahl auf der Farbe seiner Stufe */
const radMarke = r => h('span', { class: 'rang s' + (4 - RAD_STUFEN.indexOf(radStufe(r))) }, Math.round(r));
/* Rad auf der Spielerseite: Position wählbar, daneben die Saisonwertung und die Stufen */
function radTeil(i, liga) {
  const P = App.paket, w = h('div'), gr = radGruppen(i); let g = P.haupt[i];
  const mal = () => {
    leere(w); const d = radDaten(i, g, liga); if (!d) { w.append(h('section', { class: 'blatt leer' }, h('p', null, 'Für ein Leistungsrad gibt es hier noch zu wenig Statistik.'))); return; }
    w.append(h('section', { class: 'blatt radblatt' }, gr.length > 1 ? h('div', { class: 'reihe' }, segment(gr.map(x => [x, GRUPPE_NAME[GRUPPEN[x]]]), g, v => { g = v; mal(); }, 'Verglichen als')) : null, h('div', { class: 'radlage' }, radBild(d),
      h('div', { class: 'radseite' }, d.wertung == null ? kachel('Saisonwertung', '–', d.sicher ? 'zu wenige Statistiken bekannt' : 'erst ab ' + REF_MINUTEN + ' Minuten') : kachel('Saisonwertung', radMarke(d.wertung), 'besser als ' + Math.round(d.wertung) + ' % der ' + radGegen(d)), h('p', { class: 'klein leise' }, 'Die Saisonwertung ist der Schnitt aller Stücke, bei wenig Spielzeit zur Mitte gezogen, und dann sein Platz unter den anderen.'), d.zuWenig ? h('p', { class: 'klein leise' }, 'In seiner Liga spielen zu wenige auf dieser Position. Deshalb zählen hier alle Ligen.') : null, d.liga > 0 ? h('p', { class: 'klein leise' }, 'Wie stark seine Liga ist, steckt hier nicht drin. Das rechnet erst die Leistung im Kaufcheck ein.') : null))));
  };
  mal(); return w;
}
/* Räder nebeneinander für den Vergleich */
function radVergleich(l) {
  const P = App.paket, liga = !!radVergleich.liga, D = l.map(q => radDaten(q.i, null, liga)), da = D.filter(Boolean); if (da.length < 2) return null;
  return h('section', { class: 'blatt', id: 'vraeder' }, h('div', { class: 'kopfzeile' }, h('h3', null, 'Leistungsräder'), segment([[false, 'Gegen alle Ligen'], [true, 'Gegen die eigene Liga']], liga, v => { radVergleich.liga = v; const n = radVergleich(l); $id('vraeder').replaceWith(n); }, 'Vergleich der Räder')), new Set(da.map(d => d.g)).size > 1 ? h('p', { class: 'klein leise' }, 'Jeder wird mit seiner eigenen Position verglichen. Deshalb stehen in den Rädern verschiedene Statistiken.') : null, radLegende(),
    h('div', { class: 'raeder' }, l.map((q, j) => D[j] ? h('div', null, radBild(D[j], { titel: P.name[q.i], unter: GRUPPE_NAME[GRUPPEN[D[j].g]] + (D[j].wertung == null ? '' : ', Saisonwertung ' + Math.round(D[j].wertung)), ohneLegende: true, h: 'h4', max: 104 })) : h('div', { class: 'leer' }, h('p', null, P.name[q.i] + ': zu wenig Statistik')))));
}
/* Ähnlich nach Zahlen: mittlerer Abstand der Ränge auf derselben Position, gegen alle Ligen gerechnet */
function aehnlichStatistik(i, o) {
  const P = App.paket, S = P.S, g = P.haupt[i], ich = radDaten(i, g, false); if (!ich || !ich.sicher) return []; const R = saisonPool(P, g, -1), k = ich.werte.filter(q => q.r != null), l = [];
  for (let j = 0; j < P.n; j++) { if (j === i || P.haupt[j] !== g || S.min[j] < REF_MINUTEN || P.mein(j) && !o.eigene) continue; if (o.juenger && !(S.alter[j] >= 0 && S.alter[j] < S.alter[i])) continue; if (o.billiger && !(S.verein[j] === 0 || S.wert[j] >= 0 && S.wert[j] < S.wert[i])) continue; let s = 0, n = 0; for (const q of k) { const r = saisonRang(R, q.k, S[q.k][j]); if (r != null) { s += Math.abs(r - q.r); n++; } } if (n >= .7 * k.length) l.push([100 - s / n, j]); }
  return l.sort((a, b) => b[0] - a[0]).slice(0, 20);
}
