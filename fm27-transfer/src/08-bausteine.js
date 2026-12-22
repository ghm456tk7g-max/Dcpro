/* ===================================================================
   08 · BAUSTEINE der Oberfläche
   Texte aus Dateien landen immer als reiner Text im Dokument, nie als HTML.
   =================================================================== */
function h(tag, attr, ...kinder) {
  const e = document.createElement(tag);
  setzeAttr(e, attr); fuege(e, kinder); return e;
}
const NS = 'http://www.w3.org/2000/svg';
function sv(tag, attr, ...kinder) { const e = document.createElementNS(NS, tag); setzeAttr(e, attr, true); fuege(e, kinder); return e; }
function setzeAttr(e, attr, svg) {
  if (!attr) return;
  for (const k in attr) {
    const v = attr[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'object') for (const s in v) e.style.setProperty(s, v[s]);
    else if (!svg && (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
}
function fuege(e, kinder) { for (const k of kinder.flat(9)) if (k != null && k !== false && k !== true) e.append(k.nodeType ? k : document.createTextNode(String(k).replace(/(\d) (?=%|Tsd\.|Mio\.|Mrd\.)/g, '$1\u00a0').replace(/ p\. (?=[WMJ]\.)/g, '\u00a0p.\u00a0').replace(/(Tsd|Mio|Mrd|W|M|J)\.\.(?!\.)/g, '$1.').replace(/([+−])€/g, '$1\u2060€'))); }
function leere(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
const $id = id => document.getElementById(id);
/* Neu zeichnen nach einer Eingabe: erst wenn der laufende Klick fertig ist, danach bleibt der Fokus im selben Feld.
   Sonst würde der angeklickte Knopf unter dem Finger verschwinden. */
let zeigerUnten = false;
addEventListener('pointerdown', () => { zeigerUnten = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { zeigerUnten = false; }), true);
function nachEingabe(f) {
  const los = () => { const id = document.activeElement && document.activeElement.id; f(); const e = id && $id(id); if (e && e !== document.activeElement) { e.focus({ preventScroll: true }); if (e.select && e.type === 'text') e.select(); } };
  if (zeigerUnten) addEventListener('pointerup', () => setTimeout(los, 20), { once: true, capture: true }); else setTimeout(los);
}

/* Zeichen: immer Form + Text, nie nur Farbe */
const FORM = { ja: 'M3.5 8.5l3 3 6-7', nein: 'M4 4l8 8M12 4l-8 8', warn: 'M8 3v6M8 12.2v.6', auge: 'M1.5 8S4 3.8 8 3.8 14.5 8 14.5 8 12 12.2 8 12.2 1.5 8 1.5 8zM8 9.6a1.6 1.6 0 100-3.2 1.6 1.6 0 000 3.2z', pfeil: 'M3 13L13 3M6 3h7v7', halt: 'M5.5 3.5v9M10.5 3.5v9', stift: 'M3 13l.6-3L11 2.6 13.4 5 6 12.4z', stern: 'M8 1.8l1.9 4 4.3.6-3.1 3 .8 4.3L8 11.6l-3.9 2.1.8-4.3-3.1-3 4.3-.6z', info: 'M8 7.2v5M8 3.8v.6' };
function zeichen(n, farbe, gr, voll) { return sv('svg', { width: gr || 16, height: gr || 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, sv('path', { d: FORM[n], fill: voll ? farbe || 'currentColor' : 'none', stroke: farbe || 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); }
const URTEIL_ART = { 'KAUFEN': ['g', 'ja'], 'BEOBACHTEN': ['m', 'auge'], 'FINGER WEG': ['r', 'nein'], 'JETZT VERKAUFEN': ['r', 'pfeil'], 'HALTEN': ['g', 'halt'], 'ERST VERLÄNGERN': ['m', 'stift'], 'VERLEIHEN': ['g', 'ja'], 'LIEBER VERKAUFEN': ['r', 'pfeil'], 'LOHNT KAUM': ['n', 'halt'] };
function stempel(text, gross) { const [a, z] = URTEIL_ART[text] || ['n', 'auge']; return h('span', { class: 'stempel ' + a + (gross ? ' gross' : '') }, zeichen(z, null, gross ? 20 : 14), text); }
function sicher(stufe) { return h('span', { class: stufe === 'hoch' ? 'gut' : stufe === 'mittel' ? 'mittel' : 'schlecht' }, stufe); }

function kachel(name, wert, klein, art) { return h('div', { class: 'kachel' + (art ? ' ' + art : '') }, h('span', null, name), h('b', null, wert), klein ? h('small', null, klein) : null); }
function knopf(text, tun, art) { return h('button', { type: 'button', class: 'knopf ' + (art || ''), onclick: tun }, text); }
function feldBox(name, eingabe, hilfe) { return h('label', { class: 'feld' }, h('span', null, name), eingabe, hilfe ? h('small', null, hilfe) : null); }
function auswahl(id, werte, wert, tun) { return h('select', { id, onchange: e => tun(e.target.value) }, werte.map(w => { const [v, t] = Array.isArray(w) ? w : [w, w]; return h('option', { value: v, selected: String(v) === String(wert) }, t); })); }
function zahlEingabe(id, wert, tun, o) { o = o || {}; return h('input', { type: 'number', id, value: wert == null ? '' : wert, min: o.min, max: o.max, step: o.step || 1, inputmode: 'decimal', placeholder: o.platz || '', onchange: e => tun(e.target.value === '' ? null : klemme(+e.target.value, o.min == null ? -Infinity : o.min, o.max == null ? Infinity : o.max)) }); }
/* Geldfeld: versteht "500000", "500 Tsd.", "1,2 Mio." */
function geldEingabe(id, wert, tun, o) {
  o = o || {}; const f = o.faktor || 1; const zeig = w => w == null ? '' : zahl(w / f);
  return h('input', { type: 'text', id, value: zeig(wert), inputmode: 'text', placeholder: o.platz || '', autocomplete: 'off', onchange: e => { const t = e.target.value.trim(); if (!t) { tun(null); return; } const w = leseGeld(t); if (w == null || Array.isArray(w)) { e.target.value = zeig(wert); melde('Betrag nicht erkannt. Beispiele: 500000, 500 Tsd., 1,2 Mio.'); return; } e.target.value = zahl(w); tun(w * f); } });
}
function segment(werte, wert, tun, name) {
  const s = h('div', { class: 'segment', role: 'group', 'aria-label': name }, werte.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === wert), onclick: () => tun(v) }, t)));
  requestAnimationFrame(() => { const a = s.querySelector('[aria-pressed=true]'); if (a && s.scrollWidth > s.clientWidth) s.scrollLeft = a.offsetLeft - s.offsetLeft - 40; }); return s;
}
let meldungUhr;
function melde(text) { const alt = $id('meldung'); if (alt) alt.remove(); const m = h('div', { class: 'meldung', id: 'meldung', role: 'status' }, text); document.body.append(m); clearTimeout(meldungUhr); meldungUhr = setTimeout(() => m.remove(), 4500); }

/* Tabelle mit Kopf, auf dem Handy gestapelt */
function tabelle(kopf, zeilen, o) {
  o = o || {};
  const koepfe = kopf.map(k => typeof k === 'string' ? { t: k } : k);
  return h('div', { class: 'rolle' }, h('table', { class: o.stapel === false ? '' : 'stapel' },
    h('thead', null, h('tr', null, koepfe.map(k => h('th', { class: k.z ? 'z' : '' }, k.t)))),
    h('tbody', null, zeilen.map(z => { const zz = Array.isArray(z) ? { z } : z; return h('tr', { class: (zz.klick ? 'klick ' : '') + (zz.art || ''), onclick: zz.klick, tabindex: zz.klick ? 0 : null, onkeydown: zz.klick ? e => { if (e.key === 'Enter' && e.target === e.currentTarget) zz.klick(e); } : null }, zz.z.map((c, i) => h('td', { class: koepfe[i] && koepfe[i].z ? 'z' : '', 'data-l': koepfe[i] ? koepfe[i].t : '' }, c))); }))));
}
function schritte(zeilen) { return h('div', { class: 'schritte' }, zeilen.filter(Boolean).map(z => h('div', { class: z[2] || '' }, h('span', null, z[0]), h('span', null, z[1])))); }
function klappe(titel, wert, inhalt, offen) {
  /* Inhalt erst beim Öffnen bauen */
  const innen = h('div', { class: 'innen' }); let da = false;
  const d = h('details', { ontoggle: () => { if (d.open && !da) { da = true; fuege(innen, [inhalt()]); } } }, h('summary', null, h('span', null, titel), h('span', { class: 'wert' }, wert)), innen);
  if (offen) d.open = true; return d;
}

/* ---------- Große Tabelle: nur sichtbare Zeilen werden gezeichnet ---------- */
function grosseTabelle(o) {
  const schmal = window.matchMedia('(max-width:760px)');
  const wurzel = h('div', { class: 'vt' }), kopf = h('div', { class: 'vtk' }), rolle = h('div', { class: 'vtr', tabindex: -1 }), platz = h('div');
  let zeilen = [], von = -1, bis = -1, hoehe = 56;
  const spalten = () => o.spalten.filter(s => !(schmal.matches && s.hm));
  function kopfZeichnen() {
    wurzel.style.setProperty('--spalten', spalten().map(s => schmal.matches && s.schmal || s.breite).join(' ')); leere(kopf);
    for (const s of spalten()) kopf.append(h('div', { class: s.z ? 'z' : '' }, s.wert ? h('button', { type: 'button', 'aria-sort': o.sort.k === s.k ? (o.sort.r > 0 ? 'ascending' : 'descending') : null, title: s.hilfe || '', onclick: () => o.aufSort(s.k) }, s.t, o.sort.k === s.k ? (o.sort.r > 0 ? ' ▲' : ' ▼') : '') : h('span', { class: 'klein leise' }, s.t)));
  }
  function male(zwang) {
    if (App.laeuft) return;
    const a = Math.max(0, Math.floor(rolle.scrollTop / hoehe) - 6), b = Math.min(zeilen.length, Math.ceil((rolle.scrollTop + (rolle.clientHeight || 700)) / hoehe) + 6);
    if (!zwang && a === von && b === bis) return; von = a; bis = b;
    leere(platz); const sp = spalten();
    for (let i = a; i < b; i++) { const p = zeilen[i]; platz.append(h('div', { class: 'vtz', role: 'button', tabindex: 0, style: 'top:' + i * hoehe + 'px', onclick: () => o.klick(p), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.klick(p); } } }, sp.map(s => h('div', { class: s.z ? 'z zahl' : '' }, s.zelle(p, i))))); }
  }
  rolle.append(platz); wurzel.append(kopf, rolle);
  rolle.addEventListener('scroll', () => requestAnimationFrame(() => male()), { passive: true });
  const neu = () => { hoehe = schmal.matches ? 64 : 56; platz.style.height = zeilen.length * hoehe + 'px'; wurzel.style.setProperty('--leiste', (rolle.offsetWidth - rolle.clientWidth) + 'px'); kopfZeichnen(); male(true); };
  new ResizeObserver(() => neu()).observe(rolle);
  return { el: wurzel, setze(z, oben) { zeilen = z; if (oben) rolle.scrollTop = 0; neu(); }, get anzahl() { return zeilen.length; } };
}

/* ---------- Tooltip ---------- */
const Tip = (() => {
  let el = null;
  return {
    zeig(x, y, titel, zeilen) { this.weg(); el = h('div', { class: 'tip' }, titel ? h('b', null, titel) : null, (zeilen || []).map(z => Array.isArray(z) ? h('div', null, h('span', null, z[0]), h('strong', null, z[1])) : h('div', null, z))); document.body.append(el); const r = el.getBoundingClientRect(); el.style.left = klemme(x + 14, 6, innerWidth - r.width - 6) + 'px'; el.style.top = (y - r.height - 12 < 6 ? y + 18 : y - r.height - 12) + 'px'; },
    weg() { if (el) el.remove(); el = null; }
  };
})();
addEventListener('scroll', () => Tip.weg(), true);
