/* ===================================================================
   21 · PAKET: alle Spieler des Spiels als Spalten
   Der Dienst schickt Spalten statt Zeilen. So bleiben Filtern und Sortieren auch mit 60.000 Spielern flüssig.
   =================================================================== */
const POS_KURZ = ['TW', 'LIB', 'LV', 'IV', 'RV', 'DM', 'LM', 'ZM', 'RM', 'LA', 'ZOM', 'RA', 'ST', 'LFV', 'RFV'];
const POS_LANG = ['Torwart', 'Libero', 'Linker Verteidiger', 'Innenverteidiger', 'Rechter Verteidiger', 'Defensives Mittelfeld', 'Linkes Mittelfeld', 'Zentrales Mittelfeld', 'Rechtes Mittelfeld', 'Linksaußen', 'Offensives Mittelfeld', 'Rechtsaußen', 'Stürmer', 'Linker Flügelverteidiger', 'Rechter Flügelverteidiger'];
/* Welche Gruppe des Modells gehört zu welcher Position? */
const POS_GRUPPE = ['TW', 'IV', 'AV', 'IV', 'AV', 'DM', 'FL', 'ZM', 'FL', 'FL', 'OM', 'FL', 'ST', 'AV', 'AV'].map(g => GRUPPEN.indexOf(g));
const KANN = 15;   /* ab diesem Wert gilt eine Position als beherrscht */
const datumAusZahl = z => { if (!z) return null; const t = String(z); return t.slice(0, 4) + '-' + t.slice(4, 6) + '-' + t.slice(6); };
const zahlAusDatum = d => d ? +d.replace(/-/g, '') : 0;

class Paket {
  constructor(puffer, kurs) {
    const kenn = new TextDecoder().decode(new Uint8Array(puffer, 0, 4)); if (kenn !== 'SIQ2') throw new Error('Diese Datei ist kein ScoutIQ-Stand.');
    const lang = new DataView(puffer).getUint32(4, true), k = this.kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(puffer, 8, lang)));
    this.n = k.anzahl; this.S = {}; this.kurs = kurs; let o = 8 + lang;
    for (const { n, a, t } of k.spalten) { const l = this.n * t; this.S[n] = a === 'i' ? new Int32Array(puffer, o, l) : a === 'f' ? new Float32Array(puffer, o, l) : new Uint8Array(puffer, o, l); o += a === 'b' ? l : 4 * l; }
    this.L = k.listen; this.name = k.listen.name; this.datum = k.datum; this.nAttr = k.attribute.length;
    this.attrNr = new Map(k.attribute.map((a, i) => [a, i])); this.kennzahlen = k.spalten.filter(s => s.a === 'f').map(s => s.n);
    this.klub = k.vereine[0] || null;
    this.positionen();
  }
  /* Beherrschte Positionen als Bits, dazu die Gruppen des Modells und die stärkste Gruppe */
  positionen() {
    const { n } = this, P = this.S.pos, m = this.posBits = new Uint16Array(n), g = this.gruppen = new Uint8Array(n), h = this.haupt = new Uint8Array(n).fill(255), s = this.hauptPos = new Uint8Array(n).fill(255);
    for (let i = 0; i < n; i++) {
      let hoch = 0, wo = -1; for (let j = 0; j < 15; j++) if (P[15 * i + j] > hoch) { hoch = P[15 * i + j]; wo = j; }
      if (wo < 0) continue; const ab = Math.min(KANN, hoch); let b = 0, q = 0;
      for (let j = 0; j < 15; j++) if (P[15 * i + j] >= ab) { b |= 1 << j; q |= 1 << POS_GRUPPE[j]; }
      m[i] = b; g[i] = q; h[i] = POS_GRUPPE[wo]; s[i] = wo;
    }
  }
  uid(i) { return this.S.uid[i] >>> 0; }
  id(i) { return 'u' + this.uid(i); }
  platz(id) { if (!this.nach) { this.nach = new Map(); for (let i = 0; i < this.n; i++) this.nach.set(this.S.uid[i] >>> 0, i); } const p = this.nach.get(typeof id === 'number' ? id : +String(id).slice(1)); return p == null ? -1 : p; }
  istTW(i) { return this.haupt[i] === 0; }
  alter(i) { const a = this.S.alter[i]; return a < 0 ? null : a; }
  wert(i) { const w = this.S.wert[i]; return w < 0 ? null : Math.round(w * this.kurs); }
  gehalt(i) { const w = this.S.gehalt[i]; return w < 0 ? null : Math.round(w * this.kurs * 52); }
  attr(i, k) { const j = this.attrNr.get(k); if (j == null) return null; const v = this.S.attr[i * this.nAttr + j]; return v > 0 ? klemme(Math.round(v / 5), 1, 20) : null; }
  stat(i, k) { const v = this.S[k][i]; return isNaN(v) ? null : v; }
  /* Nennt das Spiel für ihn Saisondaten? Ältere Stände auf der Platte wissen das nicht, dann zählt, ob er gespielt hat */
  statDa(i) { const S = this.S; return S.statDa ? S.statDa[i] === 1 : S.min[i] > 0 || S.starts[i] + S.einw[i] > 0; }
  verein(i) { return this.L.verein[this.S.verein[i]]; }
  besitzer(i) { return this.L.verein[this.S.besitzer[i]]; }
  liga(i) { return this.L.liga[this.S.liga[i]]; }
  nation(i) { return this.L.nation[this.S.nation[i]]; }
  team(i) { return this.L.team[this.S.team[i]]; }
  fuss(i) { const l = this.S.fuss[2 * i], r = this.S.fuss[2 * i + 1]; if (!l && !r) return ''; return Math.abs(l - r) < 15 && Math.min(l, r) >= 75 ? 'Beidfüßig' : l > r ? 'Links' : 'Rechts'; }
  geliehen(i) { return this.S.besitzer[i] > 0 && this.S.besitzerId[i] !== this.S.vereinId[i]; }
  mein(i) { return !!this.klub && (this.S.vereinId[i] === (this.klub.uid | 0) || this.S.besitzerId[i] === (this.klub.uid | 0)); }
  verliehen(i) { return !!this.klub && this.S.besitzerId[i] === (this.klub.uid | 0) && this.S.vereinId[i] !== (this.klub.uid | 0); }
  posText(i) { return spielPosition({ ratings: Array.from(this.S.pos.subarray(15 * i, 15 * i + 15)) }) || ''; }
  /* Ein Datensatz für das Bewertungsmodell. Was das Spiel nicht nennt, bleibt weg */
  satz(i) {
    const S = this.S, d = { uid: String(this.uid(i)), name: this.name[i], leer: [] }, tw = this.istTW(i);
    const geb = datumAusZahl(S.geb[i]); if (geb) d.geb = geb; const a = this.alter(i); if (a != null) d.alter = a;
    const na = this.nation(i); if (na) d.nation = na; const pos = this.posText(i); if (pos) d.pos = pos;
    const v = this.verein(i), b = this.besitzer(i);
    if (this.verliehen(i)) { d.verein = this.klub.name; d.leer = ['leihe']; d.info = 'Verliehen an ' + (v || 'unbekannt'); }
    else if (v) { d.verein = v; if (this.geliehen(i)) d.leihe = b; else d.leer.push('leihe'); } else d.leer.push('verein', 'leihe');
    const l = this.liga(i); if (l) d.liga = l; if (S.groesse[i] > 0) d.groesse = S.groesse[i]; const f = this.fuss(i); if (f) d.fuss = f;
    const w = this.wert(i), g = this.gehalt(i); if (w != null) d.wert = w; if (g != null) d.gehalt = g; if (S.vertrag[i]) d.vertrag = datumAusZahl(S.vertrag[i]);
    d.min = S.min[i]; d.starts = S.starts[i]; d.einw = S.einw[i];
    if (d.min > 0) for (const k of this.kennzahlen) { const f = FELD[k]; if (!f || !tw && NUR_TW.has(k)) continue; const x = S[k][i]; if (!isNaN(x)) d[k] = Math.round(x * 1000) / 1000; }
    for (const [k, j] of this.attrNr) { const x = S.attr[i * this.nAttr + j]; if (x > 0 && (tw || FELD[k].bereich !== 'Attribute: Torwart')) d[k] = klemme(Math.round(x / 5), 1, 20); }
    if (!d.leer.length) delete d.leer; return d;
  }
  /* Mittel der Attribute auf der Skala des Spiels. Dient nur der Auswahl und der Entwicklung */
  mittel(i) { if (!this.guete) { const { n, nAttr, S } = this, g = this.guete = new Float32Array(n), tor = [...this.attrNr].map(([k]) => FELD[k].bereich === 'Attribute: Torwart'); for (let i = 0; i < n; i++) { let s = 0, m = 0; const tw = this.istTW(i); for (let j = 0; j < nAttr; j++) { const v = S.attr[i * nAttr + j]; if (v > 0 && tor[j] === tw) { s += v; m++; } } g[i] = m ? s / m / 5 : NaN; } } return this.guete[i]; }
  /* Mein Kader und die Auswahl vom Markt: aus jedem Jahrgang derselbe Anteil der Besten, damit der Vergleich
     zwischen jungen und älteren Spielern stimmt. „dabei“ sind Spieler, die nie fehlen dürfen (Merkliste, Handelsbuch …) */
  teile(o) {
    const kader = [], jugend = [], rest = [], dabei = o.dabei || new Set();
    for (let i = 0; i < this.n; i++) if (this.mein(i)) (!o.jugend && !this.verliehen(i) && JUGEND.test(this.team(i)) ? jugend : kader).push(i); else rest.push(i);
    const teil = o.anzahl ? o.anzahl / Math.max(1, rest.length) : 1; if (teil >= 1) return { kader, jugend, markt: rest };
    this.mittel(0); const g = new Map(); for (const i of rest) { const k = (this.istTW(i) ? 1000 : 0) + this.S.alter[i]; if (!g.has(k)) g.set(k, []); g.get(k).push(i); }
    const markt = []; for (const l of g.values()) { l.sort((a, b) => (this.guete[b] || 0) - (this.guete[a] || 0) || this.uid(a) - this.uid(b)); const z = Math.max(1, Math.round(l.length * teil)); markt.push(...l.slice(0, z)); for (const i of l.slice(z)) if (dabei.has(this.uid(i))) markt.push(i); }
    return { kader, jugend, markt };
  }
  /* Nur Kennung und Minuten der eigenen Spieler: daran erkennt der Saisonabschluss, ob eine neue Saison läuft */
  kurzKader() { const l = []; for (let i = 0; i < this.n; i++) if (this.mein(i)) l.push({ uid: this.uid(i), min: this.S.min[i] }); return l; }
  /* Liga, in der die meisten eigenen Spieler stehen */
  meineLiga() { const z = {}; for (let i = 0; i < this.n; i++) if (this.mein(i) && !this.verliehen(i) && !JUGEND.test(this.team(i)) && this.S.liga[i]) z[this.liga(i)] = (z[this.liga(i)] || 0) + 1; return Object.keys(z).sort((a, b) => z[b] - z[a])[0] || null; }
}
