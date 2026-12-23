/* ===================================================================
   48 · SPIELERKARTE: das Wichtigste zu einem Spieler auf einem Bild
   =================================================================== */
const KARTE_FELD = [['Tempo', 'tempo antritt'], ['Abschluss', 'abschluss weitschuesse nerven'], ['Spielaufbau', 'passen uebersicht technik'], ['Dribbling', 'dribbling ballannahme beweglichkeit'], ['Abwehr', 'tackling deckung stellungsspiel'], ['Körper', 'kraft ausdauer sprung']];
const KARTE_TOR = [['Reflexe', 'reflexe'], ['Fangen', 'fangen'], ['Strafraum', 'strafraum hohebaelle'], ['Eins gegen eins', 'eins herauslaufen'], ['Ballverteilung', 'abschlag abwurf passen'], ['Kopf', 'konzentration nerven stellungsspiel']];
function kartenDaten(i) {
  const P = App.paket, tw = P.istTW(i), w = (tw ? KARTE_TOR : KARTE_FELD).map(([n, a]) => { const v = a.split(' ').map(k => P.attr(i, k)).filter(x => x != null); return { n, v: v.length ? schnitt(v) : null }; }), r = Scout.besteRolle(i), t = P.S.alter[i] >= 0 && P.S.alter[i] <= TALENT_BIS ? Talent.info(i) : null;
  const best = FELDER.filter(f => f.attr && (tw ? f.bereich !== 'Attribute: Technik' : f.bereich !== 'Attribute: Torwart') && !['exzentrik', 'fausten'].includes(f.key)).map(f => [f.name, P.attr(i, f.key) || 0]).sort((a, b) => b[1] - a[1]).slice(0, 5); return { w, r, t, best };
}
function karteSvg(i) {
  const P = App.paket, d = kartenDaten(i), B = 420, H = 590, s = sv('svg', { viewBox: `0 0 ${B} ${H}`, class: 'karte1', role: 'img', 'aria-label': 'Spielerkarte ' + P.name[i] }), FF = '"Segoe UI",system-ui,sans-serif', ZF = 'Bahnschrift,"DIN Alternate","Segoe UI Semibold",sans-serif';
  const T = (x, y, t, gr, o) => { o = o || {}; const e = sv('text', { x, y, 'text-anchor': o.an || 'start', style: `font-family:${o.z ? ZF : FF};font-size:${gr}px;font-weight:${o.f || 400};fill:${o.c || '#fff'};fill-opacity:${o.d || 1}` }, t); s.append(e); return e; }, kurz = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
  s.append(sv('rect', { width: B, height: H, rx: 18, fill: '#14182f' }), sv('path', { d: `M0 18a18 18 0 0 1 18-18h${B - 36}a18 18 0 0 1 18 18v104H0z`, fill: '#2f4fdc' }));
  const name = P.name[i].replace(/ \(T\)$/, ''); T(24, 48, kurz(name, 26), name.length > 19 ? 22 : 28, { f: 700, z: 1 }); T(24, 74, kurz([P.posText(i), P.alter(i) == null ? null : P.alter(i) + ' Jahre', P.nation(i)].filter(Boolean).join(' · '), 44), 15, { d: .92 }); T(24, 98, kurz([P.verein(i) || 'vereinslos', P.liga(i)].filter(Boolean).join(', '), 46), 15, { d: .92 });
  const zahl_ = (x, w, t) => { T(x, 162, w, 27, { f: 700, z: 1 }); T(x, 182, t, 12.5, { c: '#a9b2d6' }); }; zahl_(24, isNaN(d.r.e) ? '–' : komma(d.r.e, 1), kurz(d.r.n || 'Eignung', 24)); if (d.t) { const p = d.t.prognose; zahl_(200, p ? komma(p[p.length - 1].r, 1) : '–', 'mit 24 (Prognose)'); zahl_(330, zahl(d.t.wert), 'Talentwert'); } else zahl_(250, P.wert(i) == null ? '–' : geld(P.wert(i)), 'Marktwert');
  /* Netz */
  const cx = B / 2, cy = 330, R = 92, n = d.w.length, pk = (j, v) => { const w = -Math.PI / 2 + j * 2 * Math.PI / n; return [cx + R * v / 20 * Math.cos(w), cy + R * v / 20 * Math.sin(w)]; };
  for (const v of [5, 10, 15, 20]) s.append(sv('polygon', { points: d.w.map((_, j) => pk(j, v).join(',')).join(' '), fill: v === 20 ? '#1c2242' : 'none', stroke: '#3a4270', 'stroke-width': 1 })); s.append(sv('polygon', { points: d.w.map((x, j) => pk(j, x.v || 0).join(',')).join(' '), fill: '#8fa6ff', 'fill-opacity': .38, stroke: '#8fa6ff', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  d.w.forEach((x, j) => { const [a, b] = pk(j, 24.5), an = Math.abs(a - cx) < 12 ? 'middle' : a > cx ? 'start' : 'end'; T(a, b + (j === 0 ? -8 : j === 3 ? 8 : 0), x.n, 13, { an, c: '#a9b2d6' }); T(a, b + (j === 0 ? 8 : j === 3 ? 24 : 17), x.v == null ? '–' : komma(x.v, 0), 16, { an, f: 700, z: 1 }); });
  T(24, 486, 'Das kann er am besten', 12.5, { c: '#a9b2d6' }); let x = 24, y = 512; const c = document.createElement('canvas').getContext('2d'); c.font = '600 14px ' + FF; for (const [m, v] of d.best) { const t = m + ' ' + v, w = c.measureText(t).width + 20; if (x + w > B - 20) { x = 24; y += 32; if (y > 550) break; } s.append(sv('rect', { x, y: y - 18, width: w, height: 26, rx: 6, fill: '#2b3263' })); T(x + 10, y, t, 14, { f: 600 }); x += w + 8; }
  T(24, H - 14, (d.t && d.t.stufe ? d.t.stufe + ' · ' : '') + (d.t && P.wert(i) != null ? 'Marktwert ' + geld(P.wert(i)) : ''), 13, { f: 600 }); T(B - 24, H - 14, 'ScoutIQ, ' + datumText(P.datum), 11.5, { an: 'end', c: '#a9b2d6' }); return s;
}
async function karteAlsBild(i) {
  const svg = karteSvg(i), k = 3; svg.setAttribute('xmlns', NS); svg.setAttribute('width', 420 * k); svg.setAttribute('height', 590 * k); const b = new Image(); b.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await b.decode();
  const c = document.createElement('canvas'); c.width = 420 * k; c.height = 590 * k; c.getContext('2d').drawImage(b, 0, 0); const x = await new Promise(ok => c.toBlob(ok, 'image/png')); if (!x) throw new Error('kein Bild'); speichereDatei('ScoutIQ-Karte-' + dateiName(App.paket.name[i]) + '.png', x, 'image/png'); melde('Karte gespeichert. Du findest sie bei deinen Downloads.');
}
function spielerKarte(i) {
  const d = h('dialog', { class: 'kartend', 'aria-label': 'Spielerkarte' }), zu = () => { d.close(); d.remove(); }; d.addEventListener('cancel', e => { e.preventDefault(); zu(); }); d.addEventListener('click', e => { if (e.target === d) zu(); });
  fuege(d, [karteSvg(i), h('div', { class: 'reihe' }, knopf('Als Bild speichern', () => karteAlsBild(i).catch(e => { console.warn(e); melde('Das Bild lässt sich nicht erzeugen.'); }), 'stark'), knopf('Schließen', zu))]); document.body.append(d); d.showModal();
}
