#!/usr/bin/env node
/* Attrappe von ScoutIQ mit frei erfundenen Spielern: gleiche Schnittstelle, gleiche Einheiten. Nur für Tests.
   Als Programm gestartet, verhält sie sich wie „ScoutIQ_FM27.exe -headless“. */
const fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const ORT = process.env.ATTRAPPE_QUELLE || path.join(__dirname, '..', 'src');
function paket(anzahl, wann, verein) {
  const c = vm.createContext({ console, setTimeout, performance }); vm.runInContext(['01-felder.js', '02-lesen.js', '02b-scoutiq.js', '03-daten.js', '04-modell.js', '05-text.js', '06-testdaten.js'].map(f => fs.readFileSync(path.join(ORT, f), 'utf8')).join('\n') + '\n;globalThis.Z={STANDARD,Testdaten,FELDER,SPIEL_STAT,SPIEL_POS,leseDatei,zuDatensaetzen,lesePosition};', c);
  const { STANDARD, Testdaten: T, FELDER, SPIEL_STAT, SPIEL_POS, leseDatei, zuDatensaetzen } = c.Z, d = T.alles(anzahl, 7, verein), datum = wann === 1 ? T.D1 : T.D3;
  const lies = sp => zuDatensaetzen(leseDatei('x.csv', T.alsCSV(T.tabelle(sp, datum, true)), {})[0], STANDARD).saetze, kader = lies(wann === 1 ? d.kader1 : d.kader3), markt = lies(wann === 1 ? d.markt1 : d.markt);
  const attr = FELDER.filter(f => f.attr), sk = Object.keys(SPIEL_STAT), tk = ['Apps', 'Starts', 'Subs', 'Mins', 'AvRat'], uid = new Map(), klub = n => { if (!n) return 0; if (!uid.has(n)) uid.set(n, 1000 + uid.size); return uid.get(n); };
  const m = v => v == null ? null : Array.isArray(v) ? Math.round((v[0] + v[1]) / 2) : v, meinId = klub(verein);
  const zeile = (s, i) => {
    const gk = /^TW|^GK/.test(s.pos || ''), se = {}; for (const [p, x] of String(s.pos || '').split(',').flatMap(t => { const q = t.trim().match(/^([A-ZÄÖÜ/]+)\s*(?:\(([RLZ]+)\))?$/); return q ? q[1].split('/').flatMap(a => (q[2] || '-').split('').map(b => [a, b])) : []; })) se[p + x] = 1;
    return { id: +String(s.uid).replace(/\D/g, '') || 9e6 + i, name: s.name, dob: s.geb || '', age: s.alter, nat: s.nation || '', nation: s.nation || '', club: s.verein || '', club_id: klub(s.verein), team: i % 9 === 8 ? 'Reserves' : 'Senior Team', league: s.liga || '', loan_from: s.leihe || '', loan_from_id: s.leihe ? klub(s.leihe) : 0, loan_team: '',
      value: s.wert != null ? Math.round(m(s.wert) / 1.2) : null, wage: s.gehalt != null ? Math.round(m(s.gehalt) / 52 / 1.2) : null, contract_end: s.vertrag || '', height: s.groesse || 0, foot: 'Right', gk, pos: '', groups: [], pset: [], detail: 'full',
      ratings: SPIEL_POS.map(([p, x]) => se[p + (x || '-')] ? 18 : 3), mins: s.min == null ? 0 : s.min,
      s: s.min > 0 ? sk.map(k => { const [f, x] = [].concat(SPIEL_STAT[k], 1); return s[f] == null ? null : s[f] / x; }) : null, t: [s.starts != null ? s.starts + (s.einw || 0) : null, s.starts ?? null, s.einw ?? null, s.min ?? null, s.note ?? null],
      attrs: attr.some(f => s[f.key] != null) ? attr.map((f, j) => s[f.key] == null ? 5 : Math.max(1, Math.min(100, m(s[f.key]) * 5 + (i + j) % 5 - 2))) : null };
  };
  const rows = kader.map(s => zeile(Object.assign({}, s, { verein }), 0)).concat(markt.map(zeile));
  /* Sonderfälle: verliehen, Jugend, ohne Verein */
  const f = rows[rows.length - 1]; const ver = Object.assign({}, rows[1], { id: 8000001, name: 'Verliehen Beispiel (T)', club: f.club || 'FC Probe', club_id: f.club_id || 77, loan_from: verein, loan_from_id: meinId }), jug = Object.assign({}, rows[2], { id: 8000002, name: 'Jugend Beispiel (T)', team: 'U19', age: 17 }), frei = Object.assign({}, rows[40], { id: 8000003, name: 'Vereinslos Beispiel (T)', club: '', club_id: 0, contract_end: '', value: 0 });
  rows.push(ver, jug, frei);
  return { meta: { date: datum, my_clubs: [{ uid: meinId, name: verein }], stat_keys: sk, total_keys: tk, attr_names: attr.map(f => ({ hohebaelle: 'Aerial Reach', eins: 'One On Ones', teamwork: 'Teamwork', tempo: 'Pace' })[f.key] || f.aliasse.find(a => /^[A-Z][a-z]+( [A-Z][A-Za-z]*)*$/.test(a) && a !== f.name && a.length > 4) || f.name), attributes: true, count: rows.length, scanned: rows.length, warnings: [], scope_label: 'Alle Pflichtspiele', loaded_at: '2026-12-23T17:00:00Z' }, rows };
}
module.exports = { paket };
if (require.main === module) {
  const U = process.env, ablage = path.join(U.LOCALAPPDATA, 'ScoutIQ FM27'), token = 'attrappe' + process.pid; if (!process.argv.includes('-headless')) process.exit(3);
  let lauf = 0, geladen = null, fehler = U.ATTRAPPE_FEHLER ? { code: 'not_running', message: 'Football Manager läuft nicht (kein Prozess fm.exe gefunden).', hint: 'Starte Football Manager 27, lade deinen Spielstand und klicke dann auf „Aus Spiel laden“.' } : null, letzter = null;
  const s = http.createServer((q, a) => {
    const raus = (c, x) => { a.writeHead(c, { 'content-type': 'application/json' }); a.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    if (q.url === '/api/ping') return raus(200, { app: 'scoutiq-fm27', name: 'ScoutIQ FM27', version: '1.6.1' });
    if (q.headers['x-scoutiq-token'] !== token) return raus(403, { ok: false, problem: { code: 'token', message: 'Ungültige Sitzung.', hint: '' } });
    if (q.url === '/api/load') { letzter = null; if (fehler) { letzter = fehler; return raus(200, { ok: true }); } lauf = 1; setTimeout(() => { geladen = JSON.stringify(paket(+U.ATTRAPPE_ANZAHL || 3000, +U.ATTRAPPE_STAND || 3, 'Telstar')); lauf = 0; }, 900); return raus(200, { ok: true }); }
    if (q.url === '/api/progress') return raus(200, lauf ? { running: true, phase: 'read', label: 'Lese Spieler', done: 40, total: 100 } : { running: false, phase: '', label: '', done: 0, total: 0 });
    if (q.url === '/api/status') return raus(200, { connected: !fehler, running: !fehler, last_error: letzter || undefined });
    if (q.url === '/api/players') return geladen ? raus(200, geladen) : raus(404, { ok: false, problem: { code: 'no_data', message: 'Noch keine Spieler geladen.', hint: '' } });
    if (q.url === '/api/doc/settings') return raus(200, { eurRate: 1.2 });
    if (q.url === '/api/quit') { raus(200, { ok: true }); fs.rmSync(path.join(ablage, 'instance.json'), { force: true }); setTimeout(() => process.exit(0), 50); return; }
    raus(404, {});
  });
  s.listen(0, '127.0.0.1', () => { fs.mkdirSync(ablage, { recursive: true }); fs.writeFileSync(path.join(ablage, 'instance.json'), JSON.stringify({ port: s.address().port, token, version: '1.6.1', pid: process.pid })); });
}
