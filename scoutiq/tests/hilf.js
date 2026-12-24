/* Gemeinsames für alle Prüfungen: Programm bauen, künstliches Spiel, Browser */
const { chromium } = require('playwright'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const W = path.join(__dirname, '..'), T = path.join(os.tmpdir(), 'scoutiq-test'), PROG = path.join(T, 'siq');
fs.mkdirSync(T, { recursive: true });
/* Name → [Anzahl, Stand, Verein] */
const DATEN = { alt: [6000, 1, 'Telstar'], neu: [6000, 3, 'Telstar'], ajax: [3000, 3, 'Test Ajax'], gross: [57000, 3, 'Telstar'] };
const datei = n => path.join(T, n + '.json');
exports.baue = namen => {
  execFileSync('node', [path.join(W, 'web', 'bauen.js')]); execFileSync('go', ['build', '-tags', 'probe', '-o', PROG, '.'], { cwd: W, stdio: 'inherit' });
  const q = path.join(W, 'attrappe', 'spieler.js'), alt = fs.statSync(q).mtimeMs;
  for (const n of namen || Object.keys(DATEN)) if (!fs.existsSync(datei(n)) || fs.statSync(datei(n)).mtimeMs < alt) fs.writeFileSync(datei(n), execFileSync('node', [q].concat(DATEN[n].map(String)), { maxBuffer: 1 << 30 }));
};
exports.daten = n => JSON.parse(fs.readFileSync(datei(n), 'utf8'));
exports.lauf = async (name, port, o, f) => {
  const D = path.join(T, 'ablage-' + name), F = path.join(T, 'spiel-' + name + '.json'), t0 = Date.now(); fs.rmSync(D, { recursive: true, force: true }); fs.rmSync(F + '.art', { force: true }); fs.copyFileSync(datei(o.daten || 'alt'), F);
  let ok = 0, nein = 0, p = null; const err = [], b = await chromium.launch(), seiten = [];
  const H = {
    D, url: 'http://127.0.0.1:' + port + '/', err, b,
    pr(n, w, mehr) { if (w) ok++; else { nein++; console.log('  ✗ ' + name + ': ' + n + (mehr === undefined ? '' : ' | ' + (typeof mehr === 'string' ? mehr : JSON.stringify(mehr)))); } return w; },
    gleich(n, a, b) { return H.pr(n, JSON.stringify(a) === JSON.stringify(b), { ist: a, soll: b }); },
    /* Erst daneben schreiben, dann umbenennen: Das Programm liest vielleicht gerade */
    spiel(n) { if (typeof n === 'string') fs.copyFileSync(datei(n), F + '.neu'); else fs.writeFileSync(F + '.neu', JSON.stringify(n)); fs.renameSync(F + '.neu', F); }, art(t) { if (t) fs.writeFileSync(F + '.art', t); else fs.rmSync(F + '.art', { force: true }); },
    async an() { p = spawn(PROG, ['-ohne-fenster', '-port', String(port), '-daten', D], { env: Object.assign({}, process.env, { PROBE: F }), stdio: 'ignore' }); for (let i = 0; i < 100; i++) { try { if ((await fetch(H.url)).ok) return; } catch (e) { /* noch nicht */ } await new Promise(r => setTimeout(r, 50)); } throw new Error('Dienst startet nicht'); },
    async aus() { if (!p) return; const q = p; p = null; await new Promise(r => { q.on('exit', r); if (q.exitCode != null) r(); else q.kill(); }); },
    async seite(x) { const c = await b.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }, x)), s = await c.newPage(); s.setDefaultTimeout(o.frist || 15000); s.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') err.push(m.text()); }); s.on('pageerror', e => err.push('PAGEERROR ' + e.stack)); seiten.push(s); if (!o.selbst) s.on('load', () => s.evaluate(() => { SB.ruhe = 1e12; }).catch(() => {})); await s.goto(H.url); return s; },
    async bereit(s) { await s.waitForFunction(() => App.K && !App.laeuft && !App.laden.an && App.paket, null, { timeout: 60000 }); },
    async ruhe(s) { await s.waitForFunction(() => App.K && !App.laeuft && !App.laden.an && !App.lernt && App.zeitDa, null, { timeout: 60000 }); await s.waitForTimeout(150); await s.waitForFunction(() => !App.laeuft && !App.lernt && !Speicher.offen, null, { timeout: 60000 }); },
    /* Laden über den Knopf, bis alles gerechnet ist. „antwort“ ist der Text der Antwort im Dialog */
    async lade(s, antwort) { await s.evaluate(() => { window.vorher = App.paket; }); await s.click(await s.$('#ladestart') ? '#ladestart' : '#ladeknopf'); if (antwort !== undefined) { const d = s.locator('dialog.frage'); await d.waitFor(); H.frage = await d.innerText(); if (antwort === null) { await d.locator('text=Abbrechen').click(); await s.waitForFunction(() => !App.laden.an); return; } await d.locator('.antworten button', { hasText: antwort }).click(); } await s.waitForFunction(() => App.paket && App.paket !== window.vorher || App.laden.fehler, null, { timeout: 60000 }); if (!await s.evaluate(() => !!App.laden.fehler)) await H.ruhe(s); },
    async klick(s, bereich, reiter) { await s.click('[data-b=' + bereich + ']'); if (reiter) await s.click('main .reiter button:has-text("' + reiter + '")'); await s.waitForTimeout(120); },
    text: async (s, q) => (await s.$eval(q, e => e.innerText)).replace(/\u2060/g, '').replace(/[\u00a0\u202f]/g, ' '), datei: k => path.join(D, k + '.gz'), bild: (s, n) => process.env.BILD ? s.screenshot({ path: path.join(process.env.BILD, name + '-' + n + '.png') }) : null
  };
  try { await H.an(); await f(H); } catch (e) { nein++; console.log('  ✗ ' + name + ' abgebrochen: ' + e.stack.split('\n').slice(0, 7).join('\n')); for (const s of seiten.slice(-1)) await s.screenshot({ path: path.join(T, 'fehler-' + name + '.png') }).catch(() => {}); }
  if (!o.fehlerOk) H.pr('keine Fehler in der Konsole', !err.length, err.slice(0, 5));
  await b.close(); await H.aus(); console.log(name + ': ' + ok + ' Prüfungen bestanden, ' + nein + ' Fehler (' + Math.round((Date.now() - t0) / 1000) + ' s)'); if (nein) process.exitCode = 1; return nein;
};
