/* ===================================================================
   02 · LESEN: Dateien, Spalten und Werte aus dem Football Manager
   =================================================================== */

const FEHLT = /^(?:[-–—\s]*|n\/?a|k\.?\s?a\.?|keine angabe|unbekannt|unknown|none|\?+|null|nicht verfügbar)$/i;
const UNVERKAEUFLICH = /(not for sale|nicht zu verkaufen|unverk[äa]uflich|nicht verk[äa]uflich)/i;

/* ---------- Zahlen ----------
   ganz=true: eine einzelne Dreiergruppe ist ein Tausendertrenner ("1.234" Minuten).
   ganz=false: eine einzelne Trennstelle ist das Komma ("0,123" oder "1.234" je 90). */
function leseZahl(roh, ganz) {
  let s = String(roh).replace(/[\s'’\u00a0\u202f]/g, '').replace(/^[−–]/, '-');
  const m = s.match(/-?\d[\d.,]*/);
  if (!m) return NaN;
  s = m[0].replace(/[.,]+$/, '');
  const p = s.lastIndexOf('.'), k = s.lastIndexOf(',');
  if (p >= 0 && k >= 0) {
    const dez = p > k ? '.' : ',', tsd = p > k ? ',' : '.';
    return parseFloat(s.split(tsd).join('').replace(dez, '.'));
  }
  const t = p >= 0 ? '.' : k >= 0 ? ',' : '';
  if (!t) return parseFloat(s);
  const teile = s.split(t);
  if (teile.length > 2) return parseFloat(teile.join(''));
  if (ganz && teile[1].length === 3 && !/^-?0$/.test(teile[0]) && teile[0].replace('-', '').length <= 3) return parseFloat(teile.join(''));
  return parseFloat(teile.join('.'));
}

/* ---------- Geld: "€1,2 Mio.", "€1.5M - €3.1M", "€65.000.000", "ablösefrei" ----------
   Ergebnis: Zahl oder [von, bis] */
const EINHEIT = { mrd: 1e9, bn: 1e9, b: 1e9, mio: 1e6, mill: 1e6, m: 1e6, tsd: 1e3, k: 1e3, t: 1e3 };
function leseGeld(roh) {
  const s = String(roh).trim();
  if (FEHLT.test(s)) return undefined;
  if (/^(kostenlos|ablösefrei|free|free transfer|gratis|umsonst)$/i.test(s)) return 0;
  const re = /(\d[\d.,\u00a0\u202f']*(?:\s\d{3})*)\s*(mrd|bn|mio|mill|tsd|m|k|b|t)?(?![a-zäöü])/gi;
  const teile = []; let m;
  while ((m = re.exec(s)) && teile.length < 2) teile.push({ z: m[1], e: (m[2] || '').toLowerCase() });
  if (!teile.length) return null;
  if (teile.length === 2 && !/[-–—]|bis|to/i.test(s)) teile.length = 1;
  if (teile.length === 2 && !teile[0].e && teile[1].e && leseZahl(teile[0].z) < 1000) teile[0].e = teile[1].e;
  const w = teile.map(t => { const z = leseZahl(t.z, !t.e); return Math.round(z * (EINHEIT[t.e] || 1)); });
  if (w.some(x => !isFinite(x))) return null;
  if (w.length === 2) return w[0] === w[1] ? w[0] : [Math.min(...w), Math.max(...w)];
  return w[0];
}
function waehrung(s) { return /£|gbp/i.test(s) ? '£' : /\$|usd/i.test(s) ? '$' : /€|eur/i.test(s) ? '€' : ''; }

/* ---------- Gehalt: immer auf ein Jahr umgerechnet ---------- */
function gehaltsEinheit(s) {
  if (/(p\.?\s?\/?w\b|pro woche|\/\s?woche|w[öo]chentlich|per week|wöch|wochengehalt|\/w\b)/i.test(s)) return 'woche';
  if (/(p\.?\s?\/?m\b|pro monat|\/\s?monat|monatlich|per month|monatsgehalt|\/m\b)/i.test(s)) return 'monat';
  if (/(p\.?\s?\/?a\b|p\.?\s?\/?j\b|pro jahr|\/\s?jahr|j[äa]hrlich|per year|per annum|jahresgehalt|\/y\b|\/a\b)/i.test(s)) return 'jahr';
  return '';
}
const PRO_JAHR = { woche: 52, monat: 12, jahr: 1 };
function leseGehalt(roh, einheitStandard) {
  const s = String(roh);
  const e = gehaltsEinheit(s) || einheitStandard || 'woche';
  const g = leseGeld(s.replace(/(p\.?\s?\/?[wmaj]\b\.?|pro\s\w+|\/\s?\w+)\s*$/i, ''));
  if (g == null) return g;
  const f = PRO_JAHR[e];
  return Array.isArray(g) ? g.map(x => x * f) : g * f;
}

/* ---------- Datum → "JJJJ-MM-TT" ---------- */
const MONATE = { jan: 1, feb: 2, mär: 3, mar: 3, mrz: 3, mae: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
const zwei = n => String(n).padStart(2, '0');
function leseDatum(roh) {
  const s = String(roh).trim();
  if (FEHLT.test(s)) return undefined;
  let m, j, mo, t;
  if ((m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) { j = +m[1]; mo = +m[2]; t = +m[3]; }
  else if ((m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/))) {
    t = +m[1]; mo = +m[2]; j = +m[3]; if (j < 100) j += j > 60 ? 1900 : 2000;
    if (mo > 12 && t <= 12) [t, mo] = [mo, t];
  } else if ((m = s.match(/(?:(\d{1,2})\.?\s*)?([a-zäöü]{3})[a-zäöü]*\.?\s*(?:(\d{1,2}),?\s+)?(\d{4})/i)) && MONATE[m[2].toLowerCase()]) {
    mo = MONATE[m[2].toLowerCase()]; j = +m[4]; t = +(m[1] || m[3] || (mo === 6 ? 30 : 28));
  } else if ((m = s.match(/^(\d{4})$/))) { j = +m[1]; mo = 6; t = 30; }
  else return null;
  if (mo < 1 || mo > 12 || t < 1 || t > 31 || j < 1900 || j > 2200) return null;
  return j + '-' + zwei(mo) + '-' + zwei(t);
}

/* ---------- Attribut: "12", "9-11"; auch von Excel verfälscht ("09. Nov") ---------- */
function leseAttr(roh) {
  const s = String(roh).trim();
  if (FEHLT.test(s)) return undefined;
  let m = s.match(/^(\d{1,2})\s*(?:-|–|—|bis|to)\s*(\d{1,2})$/i), a, b;
  if (m) { a = +m[1]; b = +m[2]; }
  else if ((m = s.match(/^0?(\d{1,2})[.\s-]+([a-zäöü]{3})[a-zäöü]*\.?$/i)) && MONATE[m[2].toLowerCase()]) { a = +m[1]; b = MONATE[m[2].toLowerCase()]; if (a > b) [a, b] = [b, a]; }
  else if (/^\d{1,2}([.,]\d+)?$/.test(s)) { a = b = leseZahl(s); }
  else return null;
  if (a < 1 || b > 20 || a > b) return null;
  return a === b ? a : [a, b];
}

/* ---------- Position: "V/FV (RL), DM", "D (C), DM", "IV", "OM (RZ), ST (Z)" ---------- */
function lesePosition(roh) {
  const s = String(roh).toUpperCase().trim();
  if (FEHLT.test(s)) return undefined;
  const erg = {}; const reihenfolge = [];
  const plus = (g, seite) => { if (!erg[g]) { erg[g] = ''; reihenfolge.push(g); } if (!erg[g].includes(seite)) erg[g] += seite; };
  const direkt = { TW: 'TW:Z', GK: 'TW:Z', T: 'TW:Z', IV: 'IV:Z', LIV: 'IV:Z', RIV: 'IV:Z', ZIV: 'IV:Z', CB: 'IV:Z', DC: 'IV:Z', LV: 'AV:L', RV: 'AV:R', LAV: 'AV:L', RAV: 'AV:R', LB: 'AV:L', RB: 'AV:R', LFV: 'AV:L', RFV: 'AV:R',
    ZDM: 'DM:Z', DM: 'DM:Z', CDM: 'DM:Z', ZM: 'ZM:Z', CM: 'ZM:Z', ZOM: 'OM:Z', CAM: 'OM:Z', LM: 'FL:L', RM: 'FL:R', LA: 'FL:L', RA: 'FL:R', LW: 'FL:L', RW: 'FL:R', LF: 'FL:L', RF: 'FL:R', MS: 'ST:Z', ST: 'ST:Z', STC: 'ST:Z', CF: 'ST:Z', SW: 'IV:Z', LIB: 'IV:Z' };
  const re = /([A-ZÄÖÜ/\s]+?)\s*(?:\(([A-Z\s/]+)\))?\s*(?:,|;|$)/g; let m;
  while ((m = re.exec(s))) {
    if (m[0] === '') break;
    const seiten = m[2] ? m[2].replace(/[^RLCZM]/g, '').replace(/[CM]/g, 'Z') : '';
    for (let c of m[1].split('/')) {
      c = c.trim(); if (!c) continue;
      if (!seiten && direkt[c]) { const [g, x] = direkt[c].split(':'); plus(g, x); continue; }
      const se = seiten || 'Z';
      for (const x of se) {
        if (c === 'V' || c === 'D' || c === 'AV' || c === 'IV') { if (x === 'Z') plus('IV', 'Z'); else plus('AV', x); }
        else if (c === 'FV' || c === 'WB') plus('AV', x === 'Z' ? 'R' : x);
        else if (c === 'DM') plus('DM', 'Z');
        else if (c === 'M' || c === 'ZM') { if (x === 'Z') plus('ZM', 'Z'); else plus('FL', x); }
        else if (c === 'OM' || c === 'AM') { if (x === 'Z') plus('OM', 'Z'); else plus('FL', x); }
        else if (c === 'ST' || c === 'S' || c === 'F') plus('ST', 'Z');
        else if (c === 'TW' || c === 'GK') plus('TW', 'Z');
      }
    }
  }
  return reihenfolge.length ? reihenfolge.map(g => g + ':' + erg[g]).join(' ') : null;
}

/* ---------- Ein Feld lesen ----------
   Rückgabe: Wert, undefined = fehlt, null = nicht lesbar */
function leseWert(typ, roh, opt) {
  const s = String(roh == null ? '' : roh).replace(/\u00a0/g, ' ').trim();
  if (FEHLT.test(s)) return undefined;
  let z;
  switch (typ) {
    case 'text': return s;
    case 'pos': return lesePosition(s) == null ? null : s;
    case 'attr': return leseAttr(s);
    case 'geld': if (UNVERKAEUFLICH.test(s)) return undefined; return leseGeld(s);
    case 'gehalt': return leseGehalt(s, opt && opt.einheit);
    case 'datum': return leseDatum(s);
    case 'geburt': return leseDatum(s);
    case 'alter': z = leseZahl(s, true); return z >= 13 && z <= 50 ? z : null;
    case 'ganz': z = leseZahl(s, true); return isFinite(z) ? z : null;
    case 'einsatz': { const m = s.match(/^(\d+)\s*(?:\((\d+)\))?$/); return m ? [+m[1], +(m[2] || 0)] : null; }
    case 'prozent': case 'dez': z = leseZahl(s, false); return isFinite(z) ? z : null;
    case 'sterne': { if (/^[★☆½\s]+$/.test(s)) return (s.match(/★/g) || []).length + (s.includes('½') ? .5 : 0); z = leseZahl(s.split(/\s*[-–]\s*/)[0], false); return isFinite(z) ? z : null; }
    case 'groesse': {
      let m = s.match(/(\d)\s*['′]\s*(\d{1,2})/); if (m) return Math.round(+m[1] * 30.48 + +m[2] * 2.54);
      z = leseZahl(s, false); if (z < 3) z *= 100; return z >= 130 && z <= 230 ? Math.round(z) : null;
    }
  }
  return s;
}

/* ---------- Spaltenköpfe vereinheitlichen und erkennen ---------- */
function normKopf(s) {
  return String(s).toLowerCase().replace(/\u00a0/g, ' ')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/(?:\/|\bpro|\bje|\bper|\bp\.?)\s*90(?:\s*(?:minuten|minutes|min\.?|mins))?/g, '/90')
    .replace(/[^a-z0-9%/]+/g, '');
}
function normName(s) {
  return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/đ/g, 'd')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
const ALIAS = new Map();
for (const f of FELDER) for (const a of f.aliasse) { const k = normKopf(a); if (!ALIAS.has(k)) ALIAS.set(k, []); if (!ALIAS.get(k).includes(f.key)) ALIAS.get(k).push(f.key); }

/* Wie viele Beispielwerte passen zum Feldtyp? null = keine Beispiele */
function passung(f, proben) {
  let n = 0, ok = 0;
  for (const p of proben) {
    if (FEHLT.test(String(p).trim())) continue;
    n++;
    const w = leseWert(f.typ, p, {});
    if (w == null) { if (f.typ === 'geld' && UNVERKAEUFLICH.test(p)) ok++; continue; }
    if (f.typ === 'text') { if (f.key === 'uid' ? /^\D{0,3}\d+$/.test(p) : !/^[\d.,\s%-]+$/.test(p)) ok++; continue; }
    if (f.stat && f.typ === 'prozent' && (w < 0 || w > 100)) continue;
    if (f.stat && f.typ === 'dez' && Math.abs(w) > 150) continue;
    if (f.typ === 'geld' && !/[€£$]|mio|tsd|\d[mk]\b|eur/i.test(p) && w < 1000) continue;
    ok++;
  }
  return n ? ok / n : null;
}
function bigramme(s) { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const b = s.substr(i, 2); m.set(b, (m.get(b) || 0) + 1); } return m; }
function aehnlich(a, b) {
  if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0;
  const x = bigramme(a), y = bigramme(b); let g = 0; for (const [k, v] of x) g += Math.min(v, y.get(k) || 0);
  return 2 * g / (a.length + b.length - 2);
}

/* Ergebnis je Spalte: {kopf, feld, status: 'erkannt'|'gelernt'|'vorschlag'|'doppelt'|'unbekannt', proben} */
function erkenneSpalten(koepfe, zeilen, gelernt) {
  const probenZeilen = zeilen.length > 400 ? zeilen.filter((_, i) => i % Math.ceil(zeilen.length / 400) === 0) : zeilen;
  const spalten = koepfe.map((kopf, i) => {
    const proben = []; for (const z of probenZeilen) { const v = z[i]; if (v != null && !FEHLT.test(String(v).trim())) { proben.push(String(v)); if (proben.length >= 40) break; } }
    return { nr: i, kopf: String(kopf || '').trim(), norm: normKopf(kopf || ''), proben, feld: '', status: 'unbekannt' };
  });
  const belegt = new Map();
  const setze = (s, key, status) => { s.feld = key; s.status = status; if (key) belegt.set(key, s); };
  if (istScoutIQ(spalten)) for (const s of spalten) { const k = SCOUTIQ_KOPF[s.norm] || (ALIAS.get(normKopf(s.kopf.replace(/\(.*\)/, ''))) || []).find(x => SCOUTIQ_STAMM.has(x)); if (k && !belegt.has(k)) setze(s, k, 'erkannt'); else s.status = 'egal'; }
  for (const s of spalten) {
    if (s.status === 'egal' || s.feld) continue;
    if (gelernt && s.norm in gelernt) {
      const k = gelernt[s.norm];
      if (!k) { s.status = 'gelernt'; continue; }
      if (FELD[k] && !belegt.has(k)) { setze(s, k, 'gelernt'); continue; }
    }
    const kand = ALIAS.get(s.norm);
    if (!kand) continue;
    let bester = null, wert = -1;
    for (const k of kand) { const p = passung(FELD[k], s.proben); const w = p == null ? .5 : p; if (w > wert + 1e-9) { wert = w; bester = k; } }
    /* "Nat" steht für Nationalität und Grundfitness, "Pos" für Position und Stellungsspiel: Inhalt entscheidet */
    if (wert < .5) { s.status = 'unbekannt'; s.hinweis = 'Kopf passt zu „' + FELD[bester].name + '“, die Werte aber nicht'; continue; }
    if (belegt.has(bester)) { s.status = 'doppelt'; s.hinweis = 'Doppelt: „' + FELD[bester].name + '“ kommt schon aus einer anderen Spalte'; continue; }
    setze(s, bester, 'erkannt');
  }
  /* Zweite Runde: Abkürzung eines deutschen Attributs oder ähnlicher Name → nur Vorschlag */
  const attrs = FELDER.filter(f => f.attr);
  for (const s of spalten) {
    if (s.status !== 'unbekannt' || !s.norm || s.hinweis) continue;
    if (s.norm.length >= 2 && s.norm.length <= 5) {
      const t = attrs.filter(f => !belegt.has(f.key) && normKopf(f.name).startsWith(s.norm));
      if (t.length === 1 && passung(t[0], s.proben) >= .9) { setze(s, t[0].key, 'vorschlag'); continue; }
    }
    let b = null, bw = .74;
    if (s.norm.length >= 4) for (const [a, ks] of ALIAS) {
      if (Math.abs(a.length - s.norm.length) > 8) continue;
      if (a.includes('/90') !== s.norm.includes('/90') || a.includes('%') !== s.norm.includes('%')) continue;
      const w = aehnlich(a, s.norm); if (w <= bw) continue;
      for (const k of ks) if (!belegt.has(k) && (passung(FELD[k], s.proben) || 0) >= .8) { b = k; bw = w; }
    }
    if (b) setze(s, b, 'vorschlag');
  }
  return spalten;
}

/* ---------- Dateien ---------- */
function dekodiere(puffer) {
  const b = new Uint8Array(puffer);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch (e) { return new TextDecoder('windows-1252').decode(b); }
}
function leseCSV(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  let trenner = '';
  const sep = text.match(/^sep=(.)\r?\n/i); if (sep) { trenner = sep[1]; text = text.slice(sep[0].length); }
  if (!trenner) {
    const kopf = text.slice(0, 20000).split(/\r?\n/).filter(z => z.trim()).slice(0, 5).map(z => z.replace(/"[^"]*"/g, ''));
    let best = -1;
    for (const t of [';', '\t', '|', ',']) { const n = Math.min(...kopf.map(z => z.split(t).length - 1)); if (n > best && n > 0) { best = n; trenner = t; } }
    if (!trenner) trenner = ';';
  }
  const zeilen = []; let z = [], i = 0; const L = text.length;
  while (i < L) {
    if (text[i] === '"') {
      let w = ''; i++;
      for (;;) { const j = text.indexOf('"', i); if (j < 0) { w += text.slice(i); i = L; break; } w += text.slice(i, j); if (text[j + 1] === '"') { w += '"'; i = j + 2; } else { i = j + 1; break; } }
      while (i < L && text[i] !== trenner && text[i] !== '\n' && text[i] !== '\r') i++;
      z.push(w);
    } else {
      let j = i; while (j < L) { const c = text[j]; if (c === trenner || c === '\n' || c === '\r') break; j++; }
      z.push(text.slice(i, j)); i = j;
    }
    if (i >= L) break;
    if (text[i] === trenner) { i++; if (i >= L) z.push(''); continue; }
    if (text[i] === '\r') i++; if (text[i] === '\n') i++;
    zeilen.push(z); z = [];
  }
  if (z.length) zeilen.push(z);
  let r = zeilen.filter(q => q.some(v => v.trim()));
  if (trenner === '|') r = r.filter(q => !q.every(v => /^[\s-]*$/.test(v))).map(q => q.slice(q[0].trim() === '' ? 1 : 0).map(v => v.trim()));
  return r;
}
function leseHTML(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const erg = [];
  for (const t of doc.querySelectorAll('table')) {
    if (t.querySelector('table')) continue;
    const zeilen = [];
    for (const tr of t.rows) { const z = []; for (const c of tr.cells) { z.push(c.textContent.replace(/\s+/g, ' ').trim()); for (let k = 1; k < c.colSpan && k < 300; k++) z.push(''); } if (z.some(Boolean)) zeilen.push(z); }
    if (zeilen.length > 1 && zeilen[0].length > 1) erg.push(zeilen);
  }
  return erg;
}
/* Kopfzeile suchen: Zeile mit den meisten bekannten Spalten unter den ersten sechs */
function teileKopf(zeilen) {
  let best = 0, treffer = -1;
  for (let i = 0; i < Math.min(6, zeilen.length); i++) { const n = zeilen[i].filter(v => ALIAS.has(normKopf(v))).length; if (n > treffer) { treffer = n; best = i; } }
  return { koepfe: zeilen[best], zeilen: zeilen.slice(best + 1), treffer };
}
function leseDatei(name, text, gelernt) {
  const istHTML = /\.html?$/i.test(name) || /^\s*(<!doctype|<html|<table|<head|<meta)/i.test(text);
  const tabellen = istHTML ? leseHTML(text) : [leseCSV(text)];
  const erg = tabellen.filter(t => t && t.length > 1).map((t, i) => {
    const k = teileKopf(t);
    return { datei: name + (tabellen.length > 1 ? ' (Tabelle ' + (i + 1) + ')' : ''), koepfe: k.koepfe, zeilen: k.zeilen, spalten: erkenneSpalten(k.koepfe, k.zeilen, gelernt), liga: '' };
  });
  /* Bei HTML mit mehreren Tabellen: reine Layout-Tabellen ohne bekannte Spalten weglassen */
  return erg.length > 1 ? erg.filter(t => t.spalten.some(s => s.feld)) : erg;
}

/* Zeilen einer Tabelle in Datensätze umwandeln */
/* Bei diesen Spalten bedeutet ein Strich „gibt es nicht“: kein Verein, keine Leihe, keine Klausel */
const LEER_HEISST_KEIN = new Set(['verein', 'leihe', 'klausel', 'forderung']);
function zuDatensaetzen(tab, opt) {
  const sp = tab.spalten.filter(s => s.feld);
  const kopfEinheit = {}; for (const s of sp) if (FELD[s.feld].typ === 'gehalt') kopfEinheit[s.nr] = gehaltsEinheit(s.kopf) || opt.gehaltEinheit;
  /* Steht die Währung nur im Spaltenkopf, gilt sie für alle Zeilen */
  const saetze = [], unlesbar = {}, waehr = {}; let ohneName = 0, excel = 0;
  for (const s of sp) if (FELD[s.feld].typ === 'geld' || FELD[s.feld].typ === 'gehalt') { const c = waehrung(s.kopf); if (c && c !== '€') waehr[c] = (waehr[c] || 0) + 1; }
  for (const z of tab.zeilen) {
    const d = {};
    for (const s of sp) {
      const roh = z[s.nr]; if (roh == null) continue;
      const f = FELD[s.feld];
      const w = leseWert(f.typ, roh, { einheit: kopfEinheit[s.nr] });
      if (f.typ === 'geld' || f.typ === 'gehalt') { const c = waehrung(roh); if (c) waehr[c] = (waehr[c] || 0) + 1; if (UNVERKAEUFLICH.test(roh)) d.unverkaeuflich = true; }
      if (w === undefined) { if (LEER_HEISST_KEIN.has(s.feld) && /^[-–—\s]*$/.test(roh)) (d.leer = d.leer || []).push(s.feld); continue; }
      if (w === null) { (unlesbar[s.feld] = unlesbar[s.feld] || { n: 0, bsp: String(roh).slice(0, 40), kopf: s.kopf }).n++; continue; }
      if (f.attr && /[a-z]/i.test(roh)) excel++;
      if (f.typ === 'einsatz') { d.starts = w[0]; d.einw = w[1]; continue; }
      if (f.typ === 'geburt') { const a = String(roh).match(/\((\d{2})/); if (a && d.alter == null) d.alter = +a[1]; }
      d[f.key] = w;
    }
    if (!d.name) { ohneName++; continue; }
    if (!d.unverkaeuflich && sp.some(s => s.feld === 'wert' || s.feld === 'forderung')) (d.leer = d.leer || []).push('unverkaeuflich');
    if (!d.liga && tab.liga) d.liga = tab.liga;
    saetze.push(d);
  }
  return { saetze, unlesbar, ohneName, waehr, excel };
}

/* Spieldatum eingrenzen: aus Geburtsdatum + Alter folgt für jeden Spieler ein Zeitraum von einem Jahr */
function schaetzeSpieldatum(saetze) {
  let von = '0000', bis = '9999', n = 0;
  for (const d of saetze) {
    if (!d.geb || d.alter == null) continue;
    const j = +d.geb.slice(0, 4), rest = d.geb.slice(4);
    const a = (j + d.alter) + rest, b = (j + d.alter + 1) + rest;
    if (a > von) von = a; if (b < bis) bis = b; n++;
  }
  return n >= 5 && von < bis ? { von, bis, n } : null;
}
