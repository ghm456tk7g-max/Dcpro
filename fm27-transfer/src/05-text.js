/* ===================================================================
   05 · TEXT: Zahlen, Geld und Daten auf Deutsch
   =================================================================== */
const komma = (x, n) => x == null || isNaN(x) ? '–' : x.toLocaleString('de-DE', { minimumFractionDigits: n || 0, maximumFractionDigits: n || 0 });
const zahl = x => x == null || isNaN(x) ? '–' : Math.round(x).toLocaleString('de-DE');
function geld(x) {
  if (x == null || isNaN(x)) return '–';
  const a = Math.abs(x), v = x < 0 ? '−' : '';
  if (a >= 999500) { const m = a / 1e6; return v + '€' + komma(m, m >= 100 ? 0 : m >= 10 ? 1 : 2).replace(/,00$/, '').replace(/(,\d)0$/, '$1') + ' Mio.'; }
  if (a >= 9995) return v + '€' + zahl(a / 1e3) + ' Tsd.';
  return v + '€' + zahl(a);
}
const geldV = x => x == null || isNaN(x) ? '–' : (x > 0 ? '+' : '') + geld(x);
const EINHEIT_KURZ = { woche: 'p. W.', monat: 'p. M.', jahr: 'p. J.' };
let anzeigeEinheit = 'woche';
const EINHEIT_WORT = { woche: 'Woche', monat: 'Monat', jahr: 'Jahr' };
const gehaltText = x => x == null || isNaN(x) ? '–' : geld(x / PRO_JAHR[anzeigeEinheit]) + ' ' + EINHEIT_KURZ[anzeigeEinheit];
const prozent = (x, n) => x == null || isNaN(x) ? '–' : (x > 9.99 ? '> 999' : komma(x * 100, n || 0)) + ' %';
const prozentV = x => x == null || isNaN(x) ? '–' : x > 9.99 ? 'über +999 %' : (x > 0 ? '+' : '') + prozent(x).replace('-', '−');
const jahrText = h => h === 1 ? 'einem Jahr' : h === 2 ? 'zwei Jahren' : h === 3 ? 'drei Jahren' : h + ' Jahren';
function monatText(j) { const m = Math.max(0, Math.round(j * 12)); return m <= 0 ? 'wenigen Tagen' : m === 1 ? 'einem Monat' : m < 24 ? m + ' Monaten' : komma(j, 1) + ' Jahren'; }
function datumText(d) { if (!d) return '–'; const [j, m, t] = d.split('-'); return +t + '.' + +m + '.' + j; }
const MONATSNAME = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function plusJahre(d, h) { const t = new Date(Date.parse(d + 'T00:00:00Z') + h * 365.25 * 864e5); return t.toISOString().slice(0, 10); }
/* Nächstes offenes Transferfenster rund um das Zieldatum */
function fensterText(d, h) {
  if (h === 0) return 'sofort';
  const z = plusJahre(d, h), j = +z.slice(0, 4), m = +z.slice(5, 7);
  return m === 12 ? 'Winter ' + j + '/' + String(j + 1).slice(2) : m <= 2 ? 'Winter ' + (j - 1) + '/' + String(j).slice(2) : m <= 9 ? 'Sommer ' + j : 'Winter ' + j + '/' + String(j + 1).slice(2);
}
function liste(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]; }
function wertText(v, n) { return v == null ? '–' : Array.isArray(v) ? komma(v[0], n) + '–' + komma(v[1], n) : komma(v, n); }
function heuteISO() { const d = new Date(); return d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()); }
/* "€209 Tsd.." → "€209 Tsd." */
function punkt(t) { return t.replace(/\.\.(?!\.)/g, '.'); }
