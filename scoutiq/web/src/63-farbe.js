/* ===================================================================
   63 · FARBE: die Vereinsfarbe färbt Menü, Knöpfe und Kopfzeilen
   Das Spiel verrät ScoutIQ die Farbe nicht, deshalb wählt sie der Trainer. Alles andere wird gerechnet:
   Schrift und Knöpfe bleiben auf jeder Farbe lesbar, auch auf Weiß, Gelb und Schwarz.
   =================================================================== */
/* Diese Einstellungen kennt nur ScoutIQ. Sie gelten je Spielstand und liegen auch in der Sicherung */
Object.assign(STANDARD, { farbe: '', experte: false, gewAttrVor: 0 });
const FARBE_START = '#4366f2', VEREINSFARBEN = [['#4366f2', 'ScoutIQ-Blau'], ['#c8202f', 'Rot'], ['#7d1f3a', 'Weinrot'], ['#ef7d1a', 'Orange'], ['#f2c413', 'Gelb'], ['#138a4b', 'Grün'], ['#5fb4e8', 'Himmelblau'], ['#16306e', 'Dunkelblau'], ['#6b3fa8', 'Violett'], ['#f2f2f2', 'Weiß'], ['#1c1c1f', 'Schwarz']];
const farbeOk = f => typeof f === 'string' && /^#[0-9a-f]{6}$/i.test(f), rgbAus = f => [1, 3, 5].map(j => parseInt(f.slice(j, j + 2), 16)), rgbZu = l => '#' + l.map(v => Math.round(klemme(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mische = (a, b, t) => { const x = rgbAus(a), y = rgbAus(b); return rgbZu(x.map((v, j) => v + (y[j] - v) * t)); };
const leuchte = f => { const [r, g, b] = rgbAus(f).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const kontrast = (a, b) => { const x = leuchte(a), y = leuchte(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/* Heller oder dunkler, bis sich die Farbe von jedem Grund genug abhebt. Heller heißt: erst leuchtender, dann Richtung Weiß. So bleibt Dunkelblau blau und wird nicht grau */
function hebAb(f, gruende, ziel) {
  const hell = leuchte(gruende[0]) < .2, l = rgbAus(f), m = Math.max(...l), voll = hell && m > 0 ? rgbZu(l.map(v => v * 255 / m)) : f, hin = hell ? '#ffffff' : '#000000', gut = x => gruende.every(g => kontrast(x, g) >= ziel);
  if (hell) for (let t = 0; t <= 1; t += .05) { const x = mische(f, voll, t); if (gut(x)) return x; } for (let t = 0; t <= 1; t += .04) { const x = mische(voll, hin, t); if (gut(x)) return x; } return hin;
}
const schriftAuf = f => kontrast('#ffffff', f) >= 4.5 || kontrast('#ffffff', f) > kontrast('#14161c', f) ? '#ffffff' : '#14161c';
/* Mittlere Töne, auf denen weder Weiß noch Schwarz gut lesbar ist, werden etwas dunkler */
function traegt(f, ziel) { for (let j = 0; j < 20 && kontrast(schriftAuf(f), f) < ziel; j++) f = mische(f, '#000000', .06); return f; }
function farbenAus(v, dunkel) {
  const blatt = dunkel ? '#181a21' : '#ffffff', blatt2 = dunkel ? '#22252e' : '#f4f5f8', grund = dunkel ? '#0f1014' : '#eef0f4', nacht = dunkel ? '#0a0b0e' : '#15171d';
  const akzent = traegt(hebAb(v, [blatt], 3), 4.5), auf = schriftAuf(akzent), akzentBg = mische(blatt, akzent, dunkel ? .26 : .13), band = traegt(v, 4.8), aufBand = schriftAuf(band);
  return { '--akzent': akzent, '--akzent2': mische(akzent, auf === '#ffffff' ? '#000000' : '#ffffff', .14), '--aufAkzent': auf, '--akzentBg': akzentBg, '--link': hebAb(v, [blatt, blatt2, grund, akzentBg], 4.6), '--band': band, '--band2': mische(band, aufBand === '#ffffff' ? '#000000' : '#ffffff', .3), '--aufBand': aufBand, '--marke': hebAb(v, [nacht], 5) };
}
const vereinsfarbe = () => App.E && farbeOk(App.E.farbe) ? App.E.farbe : FARBE_START;
function setzeFarben() { const st = document.documentElement, F = farbenAus(vereinsfarbe(), st.dataset.farbe === 'dunkel'); for (const k in F) st.style.setProperty(k, F[k]); }
function farbWahl() {
  const w = h('div', { class: 'farbwahl', role: 'group', 'aria-label': 'Vereinsfarbe' });
  const nimm = f => { App.E.farbe = f; sichereEinst(); setzeFarben(); mal(); if (App.ansicht === 'scout') zeichne(); };
  const mal = () => { const a = vereinsfarbe().toLowerCase(), eigen = !VEREINSFARBEN.some(f => f[0] === a); fuege(leere(w), [VEREINSFARBEN.map(([f, n]) => h('button', { type: 'button', style: 'background:' + f, title: n, 'aria-label': n, 'aria-pressed': String(f === a), onclick: () => nimm(f) }, f === a ? zeichen('ja', schriftAuf(f), 18) : null)), h('label', { class: 'eigen' + (eigen ? ' an' : '') }, h('input', { type: 'color', id: 'e_farbe', value: a, onchange: e => nimm(e.target.value) }), h('span', null, 'Eigene Farbe'))]); };
  mal(); return w;
}
/* Der neue Look ist dunkel. Wer „Wie Windows“ nie geändert hat, bekommt ihn einmal, danach gilt wieder die eigene Wahl */
function neuerLook() { if (!(App.P.look >= 24)) { if (App.P.hell === 'auto') App.P.hell = 'dunkel'; App.P.look = 24; sichereProgramm(); } }
/* Einmaliger Gruß auf der Startseite: neuer Look und Vereinsfarbe */
function lookGruss() {
  if (App.P.look >= 25) return null; const fertig = () => { App.P.look = 25; sichereProgramm(); const g = $id('lookgruss'); if (g) g.remove(); };
  return h('section', { class: 'blatt', id: 'lookgruss' }, h('div', { class: 'kopfzeile' }, h('h2', null, 'Welche Farbe hat dein Verein?'), h('button', { type: 'button', class: 'textknopf', onclick: fertig }, 'Fertig')), h('p', { class: 'leise' }, 'ScoutIQ färbt sich passend ein. Ändern kannst du das jederzeit in den Einstellungen, dort stellst du auch Hell oder Dunkel ein.'), farbWahl());
}
