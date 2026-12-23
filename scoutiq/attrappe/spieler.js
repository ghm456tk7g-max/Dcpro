#!/usr/bin/env node
/* Erfindet Spieler für das künstliche Spiel: node spieler.js <Anzahl> <Stand 1|3> <Verein> > spieler.json
   Es sind dieselben Testspieler wie im Transferbüro, damit das Bewertungsmodell sinnvolle Preise sieht. */
const fs = require('fs'), path = require('path'), vm = require('vm'), ORT = path.join(__dirname, '..', '..', 'fm27-transfer', 'src');
const [anzahl, stand, verein] = [+process.argv[2] || 3000, +process.argv[3] || 3, process.argv[4] || 'Telstar'];
const c = vm.createContext({ console, setTimeout, performance });
vm.runInContext(['01-felder.js', '02-lesen.js', '02b-scoutiq.js', '03-daten.js', '04-modell.js', '05-text.js', '06-testdaten.js'].map(f => fs.readFileSync(path.join(ORT, f), 'utf8')).join('\n') + '\n;globalThis.Z={STANDARD,Testdaten,FELDER,SPIEL_POS,leseDatei,zuDatensaetzen};', c);
const { STANDARD, Testdaten: T, FELDER, SPIEL_POS, leseDatei, zuDatensaetzen } = c.Z, d = T.alles(anzahl, 7, verein), datum = stand === 1 ? T.D1 : T.D3;
const lies = sp => zuDatensaetzen(leseDatei('x.csv', T.alsCSV(T.tabelle(sp, datum, true)), {})[0], STANDARD).saetze;
const mitte = v => v == null ? null : Array.isArray(v) ? (v[0] + v[1]) / 2 : v, attr = FELDER.filter(f => f.attr), statistik = FELDER.filter(f => f.stat);
let saat = 11; const R = () => { saat = (saat * 1103515245 + 12345) & 0x7fffffff; return saat / 0x7fffffff; };
const wandle = eigen => (s, i) => {
  const se = {}; for (const t of String(s.pos || '').split(',')) { const q = t.trim().match(/^([A-ZÄÖÜ/]+)\s*(?:\(([RLZ]+)\))?$/); if (q) for (const a of q[1].split('/')) for (const b of (q[2] || '-')) se[a + b] = 1; }
  const o = { uid: +String(s.uid).replace(/\D/g, '') || 9e6 + i, name: s.name, geb: s.geb, nation: s.nation || '', verein: eigen ? verein : s.verein || '', liga: s.liga || '', leihe: s.leihe || '', wert: Math.round((mitte(s.wert) || 0) / 1.15), gehalt: Math.round((mitte(s.gehalt) || 0) / 52 / 1.15), vertrag: s.vertrag || '', groesse: s.groesse || 0, min: s.min || 0, starts: s.starts || 0, ein: s.einw || 0, attr: {}, stat: {}, pos: SPIEL_POS.map(([p, x]) => se[p + (x || '-')] || !x && se[p + 'Z'] ? 15 + Math.floor(R() * 6) : 1 + Math.floor(R() * 9)) };
  for (const f of attr) { const v = mitte(s[f.key]); o.attr[f.key] = v == null ? 5 + Math.floor(R() * 10) : Math.max(1, Math.min(100, Math.round(v * 5) + Math.floor(R() * 5) - 2)); }
  if (o.pos[0] >= 15) for (const k of ['abschluss', 'weitschuesse', 'kopfball', 'dribbling', 'tackling', 'deckung', 'flanken']) o.attr[k] = 5 + Math.floor(R() * 12);
  for (const f of statistik) if (s[f.key] != null) o.stat[f.key] = s[f.key];
  return o;
};
const liga = (lies(stand === 1 ? d.kader1 : d.kader3)[0] || {}).liga;
process.stdout.write(JSON.stringify({ datum, verein, spieler: lies(stand === 1 ? d.kader1 : d.kader3).map(wandle(true)).map(o => Object.assign(o, { liga: o.liga || liga })).concat(lies(stand === 1 ? d.markt1 : d.markt).map(wandle(false))) }));
