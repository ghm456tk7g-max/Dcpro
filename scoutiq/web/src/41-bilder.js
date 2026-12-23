/* ===================================================================
   41 · BILDER: Grafiken als PNG speichern
   =================================================================== */
const dateiName = t => t.replace(/[^\wäöüÄÖÜß]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
/* Malt Überschrift, Legende und Grafik auf ein Blatt. „legende“: [[Farbe, Text], …] */
function alsPng(titel, unter, legende, b, ho, male) {
  const dp = 2, R = 24, eng = b - 2, c = document.createElement('canvas'), g = c.getContext('2d'), S = '"Segoe UI",system-ui,sans-serif', T = farbeAus('--tinte'), t2 = farbeAus('--tinte2');
  const brich = (t, f) => { g.font = f; const z = []; let a = ''; for (const w of String(t || '').split(' ')) { const n = a ? a + ' ' + w : w; if (a && g.measureText(n).width > eng) { z.push(a); a = w; } else a = n; } if (a) z.push(a); return z; }, F1 = '600 20px ' + S, F2 = '14px ' + S, F3 = '13px ' + S, z1 = brich(titel, F1), z2 = brich(unter, F2);
  g.font = F3; const L = []; let lx = 0, ly = 0; for (const [f, t] of legende) { const w = 18 + g.measureText(t).width + 18; if (lx && lx + w > eng) { lx = 0; ly += 20; } L.push([lx, ly, f, t]); lx += w; } const hL = L.length ? ly + 30 : 0, oben = R + z1.length * 26 + z2.length * 20 + 8;
  c.width = (b + 2 * R) * dp; c.height = (oben + hL + ho + 44) * dp; g.scale(dp, dp); g.fillStyle = farbeAus('--blatt'); g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'alphabetic';
  g.fillStyle = T; g.font = F1; z1.forEach((z, i) => g.fillText(z, R, R + 18 + i * 26)); g.fillStyle = t2; g.font = F2; z2.forEach((z, i) => g.fillText(z, R, R + z1.length * 26 + 14 + i * 20));
  g.font = F3; for (const [x, y, f, t] of L) { g.fillStyle = f; g.beginPath(); g.arc(R + x + 5, oben + y + 10, 5, 0, 7); g.fill(); g.fillStyle = t2; g.fillText(t, R + x + 16, oben + y + 14); }
  male(g, R, oben + hL, dp); g.font = '12px ' + S; g.fillStyle = t2; g.textAlign = 'right'; g.fillText('ScoutIQ' + (App.paket ? ', Stand ' + datumText(App.paket.datum) : ''), b + R, oben + hL + ho + 28);
  return new Promise(ok => c.toBlob(x => { if (!x) melde('Das Bild lässt sich nicht erzeugen.'); else { speichereDatei('ScoutIQ-' + dateiName(titel) + '.png', x, 'image/png'); melde('Bild gespeichert. Du findest es bei deinen Downloads.'); } ok(x); }, 'image/png'));
}
/* Farben und Schrift stehen im Stil der Seite. Das Bild braucht sie direkt an jedem Teil */
const BILD_STIL = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'paint-order', 'visibility', 'dominant-baseline'];
async function svgAlsBild(svg, titel, unter, wo) {
  if (!svg.isConnected || !svg.clientWidth) { melde('Zeige zuerst die Grafik statt der Tabelle.'); return; }
  const k = svg.cloneNode(true), a = [svg, ...svg.querySelectorAll('*')], n = [k, ...k.querySelectorAll('*')], b = svg.clientWidth, ho = svg.clientHeight; a.forEach((e, i) => { const s = getComputedStyle(e); for (const p of BILD_STIL) n[i].style.setProperty(p, s.getPropertyValue(p)); });
  k.setAttribute('xmlns', NS); k.setAttribute('width', b * 2); k.setAttribute('height', ho * 2); const bild_ = new Image(); bild_.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(k)); await bild_.decode();
  const l = wo.querySelector('.legende'), leg = l ? [...l.children].map(s => [getComputedStyle(s.querySelector('i')).backgroundColor, s.textContent]) : []; return alsPng(titel, unter, leg, b, ho, (g, x, y) => g.drawImage(bild_, x, y, b, ho));
}
const bildKnopf = (svg, o, wo) => h('button', { type: 'button', class: 'textknopf klein', onclick: () => svgAlsBild(svg, o.titel, o.unter, wo).catch(e => { console.warn(e); melde('Das Bild lässt sich nicht erzeugen.'); }) }, 'Als Bild speichern');
