/* ===================================================================
   02b · SCOUTIQ: Spielerdaten und CSV-Datei von ScoutIQ verstehen
   =================================================================== */
/* Statistikname bei ScoutIQ → eigenes Feld, dazu der Faktor. Quoten kommen als 0 bis 100 */
const SPIEL_STAT = { 'G/90': 'tore90', 'xG/90': 'xg90', 'npxG/90': 'npxg90', 'Shots/90': 'schuss90', 'SoT/90': 'stor90', 'SoT%': 'storq', 'npG/Shot': ['konv', 100], 'Ast/90': 'vorl90', 'xA/90': 'xa90', 'KP/90': 'kp90', 'CCC/90': 'chc90', 'Drb/90': 'drb90', 'PrPass/90': 'prog90', 'Pas%': 'passq', 'CrC/90': 'fl90', 'Cr%': 'flq', 'TckWon/90': 'tck90', 'Tck%': 'tckq', 'Int/90': 'int90', 'Blk/90': 'blk90', 'Clr/90': 'klar90', 'HdrWon/90': 'kopf90', 'Hdr%': 'kopfq', 'PossWon/90': 'gew90', 'PossLost/90': 'verl90', 'PresC/90': 'press90', 'Sprints/90': 'sprint90', 'xGP/90': 'xgp90', 'Sv%': 'svq', 'Conc/90': 'gg90', 'CS/90': 'zn90' };
/* CSV aus ScoutIQ: eigene Kurznamen zuordnen. Prozentränge und Urteile von ScoutIQ braucht das Modell nicht, es rechnet selbst */
const SCOUTIQ_KOPF = {}; for (const k in SPIEL_STAT) if (!Array.isArray(SPIEL_STAT[k])) SCOUTIQ_KOPF[normKopf(k)] = SPIEL_STAT[k];
const SCOUTIQ_STAMM = new Set(['uid', 'name', 'pos', 'alter', 'verein', 'liga', 'wert', 'gehalt', 'vertrag', 'min']);
const istScoutIQ = spalten => { const n = new Set(spalten.map(s => s.norm)); return n.has('spielerid') && n.has('statistikprofil') && n.has('profilwert'); };
const NUR_TW = new Set(['xgp90', 'svq', 'gg90', 'zn90']);
/* Reihenfolge der 15 Positionswerte. Ab 15 beherrscht ein Spieler die Position */
const SPIEL_POS = [['TW'], ['IV'], ['V', 'L'], ['V', 'Z'], ['V', 'R'], ['DM'], ['M', 'L'], ['M', 'Z'], ['M', 'R'], ['OM', 'L'], ['OM', 'Z'], ['OM', 'R'], ['ST', 'Z'], ['FV', 'L'], ['FV', 'R']];
const SPIEL_FUSS = { Left: 'Links', Right: 'Rechts', Either: 'Beidfüßig' };
const JUGEND = /\bU ?-?\d\d\b|youth|jugend|junior/i;

function spielPosition(r) {
  const w = r.ratings; if (!Array.isArray(w) || w.length !== SPIEL_POS.length) return r.pos || null;
  let ab = 15; const hoch = Math.max(...w); if (!(hoch > 0)) return r.pos || null; if (hoch < 15) ab = hoch;
  const l = new Map(); SPIEL_POS.forEach(([p, s], i) => { if (w[i] >= ab) { if (!l.has(p)) l.set(p, ''); if (s) l.set(p, l.get(p) + s); } });
  return [...l].map(([p, s]) => p + (s ? ' (' + 'RLZ'.replace(/./g, x => s.includes(x) ? x : '') + ')' : '')).join(', ');
}
/* Ergebnis: Kader, Markt und was weggelassen wurde. Fehlendes bleibt fehlend */
function ausScoutIQ(paket, o) {
  const { meta, rows } = paket.daten || {}, kurs = +paket.eurRate;
  if (!meta || !Array.isArray(rows) || !rows.length) throw new Error('ScoutIQ hat keine Spieler geliefert.');
  if (!/^\d{4}-\d\d-\d\d/.test(meta.date || '')) throw new Error('Das Datum im Spiel ist nicht lesbar.');
  if (!(kurs > 0)) throw new Error('Der Umrechnungskurs fehlt.');
  const attr = new Map(); for (const f of FELDER) if (f.attr) for (const a of f.aliasse) attr.set(normKopf(a), f);
  const af = (meta.attr_names || []).map(n => attr.get(normKopf(n)) || null), sf = (meta.stat_keys || []).map(k => { const z = SPIEL_STAT[k]; return z ? Array.isArray(z) ? z : [z, 1] : null; });
  const ti = {}; (meta.total_keys || []).forEach((k, i) => { ti[k] = i; });
  const klub = (meta.my_clubs || [])[0] || null, mein = r => klub && (r.club_id === klub.uid || r.loan_from_id === klub.uid);
  const zahlOk = v => typeof v === 'number' && isFinite(v), rund = v => Math.round(v * 1000) / 1000;
  const satz = r => {
    const d = { uid: String(r.id), name: r.name, leer: [] }, t = k => r.t && zahlOk(r.t[ti[k]]) ? r.t[ti[k]] : null;
    if (r.dob) d.geb = r.dob.slice(0, 10); if (zahlOk(r.age)) d.alter = r.age; if (r.nation || r.nat) d.nation = r.nation || r.nat;
    const pos = spielPosition(r); if (pos) d.pos = pos;
    if (r.club) { d.verein = r.club; if (r.loan_from) d.leihe = r.loan_from; else d.leer.push('leihe'); } else d.leer.push('verein', 'leihe');
    /* Verliehene eigene Spieler gehören weiter zum Kader */
    if (klub && r.loan_from_id === klub.uid && r.club_id !== klub.uid) { d.verein = klub.name; delete d.leihe; d.leer = ['leihe']; d.info = 'Verliehen an ' + (r.club || 'unbekannt'); }
    if (r.league) d.liga = r.league; if (r.height > 0) d.groesse = r.height; if (SPIEL_FUSS[r.foot]) d.fuss = SPIEL_FUSS[r.foot];
    if (r.value > 0) d.wert = Math.round(r.value * kurs); if (r.wage > 0) d.gehalt = Math.round(r.wage * kurs * 52); if (r.contract_end) d.vertrag = r.contract_end.slice(0, 10);
    if (zahlOk(r.mins)) d.min = r.mins; if (t('Starts') != null) { d.starts = t('Starts'); d.einw = t('Subs') || 0; } if (t('AvRat') > 0) d.note = rund(t('AvRat'));
    if (r.mins > 0 && Array.isArray(r.s)) sf.forEach((z, i) => { if (z && zahlOk(r.s[i]) && (r.gk || !NUR_TW.has(z[0]))) d[z[0]] = rund(r.s[i] * z[1]); });
    /* Attribute stehen im Speicher als 1 bis 100, im Spiel als 1 bis 20 */
    if (Array.isArray(r.attrs)) af.forEach((f, i) => { const v = r.attrs[i]; if (f && v > 0 && (r.gk || f.bereich !== 'Attribute: Torwart')) d[f.key] = klemme(Math.round(v / 5), 1, 20); });
    if (!d.leer.length) delete d.leer; return d;
  };
  /* Güte nur zum Auswählen: Mittel der Attribute, ohne Attribute der Marktwert */
  const guete = r => { if (!Array.isArray(r.attrs)) return r.value > 0 ? Math.log(r.value) / 100 : 0; let s = 0, n = 0; af.forEach((f, i) => { if (f && r.attrs[i] > 0 && (f.bereich === 'Attribute: Torwart') === !!r.gk) { s += r.attrs[i]; n++; } }); return n ? s / n : 0; };
  const kader = [], jugend = [], rest = []; for (const r of rows) { if (!r.name) continue; if (mein(r)) (!o.jugend && r.loan_from_id !== klub.uid && JUGEND.test(r.team || '') ? jugend : kader).push(r); else rest.push(r); }
  /* Aus jedem Jahrgang derselbe Anteil, damit der Vergleich zwischen jungen und älteren Spielern stimmt */
  let markt = rest; const teil = o.umfang ? o.umfang / rest.length : 1;
  if (teil < 1) { const g = new Map(); for (const r of rest) { const k = (r.gk ? 't' : 'f') + (r.age == null ? '?' : r.age); if (!g.has(k)) g.set(k, []); g.get(k).push(r); } markt = []; for (const l of g.values()) { l.forEach(r => { r.g = guete(r); }); l.sort((a, b) => b.g - a.g || a.id - b.id); markt.push(...l.slice(0, Math.max(1, Math.round(l.length * teil)))); } }
  const ligen = {}; for (const r of kader) if (r.league && !r.loan_from && r.club_id === klub.uid) ligen[r.league] = (ligen[r.league] || 0) + 1;
  return { datum: meta.date.slice(0, 10), verein: klub && klub.name, liga: Object.keys(ligen).sort((a, b) => ligen[b] - ligen[a])[0] || null, kader: kader.map(satz), markt: markt.map(satz), gesamt: rows.length, jugend: jugend.length, warnungen: meta.warnings || [], attribute: !!meta.attributes };
}
/* Vom Markt bleibt ein Stand je zwei Monate Spielzeit, dazu immer der neueste. Kader und Dateien bleiben alle */
function ueberzaehlig(importe) {
  const l = sortiereImporte(importe.filter(i => i.spiel && i.typ === 'markt')), weg = []; let halt = null;
  l.forEach((i, n) => { if (halt && n < l.length - 1 && tage(halt.datum, i.datum) < 60) weg.push(i); else halt = i; }); return weg;
}
