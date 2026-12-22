/* Teil A: Lesen und Rechnen. Aufruf: node tests/rechnen.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), src = path.join(__dirname, '..', 'src');
const code = ['01-felder.js', '02-lesen.js', '03-daten.js', '04-modell.js', '05-text.js', '06-testdaten.js'].map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
vm.runInThisContext(code + '\n;globalThis.Z={STANDARD,Testdaten,GRUPPEN,FELD,HORIZONTE};');
const { STANDARD, Testdaten, GRUPPEN } = Z; let ok = 0; const fehler = [];
const pruef = (name, a, b) => { const g = JSON.stringify(a) === JSON.stringify(b); if (g) ok++; else fehler.push(name + ': erwartet ' + JSON.stringify(b) + ', bekommen ' + JSON.stringify(a)); };
const wahr = (name, x, info) => { if (x) ok++; else fehler.push(name + (info ? ': ' + info : '')); };
const nah = (name, a, b, tol) => wahr(name, Math.abs(a - b) <= (tol || 1), a + ' statt ' + b);

/* 1. Werte lesen */
const wert = x => { const r = leseGeld(x); return r && typeof r === 'object' && !Array.isArray(r) && 'w' in r ? r.w : r; };
for (const [t, e] of [['€1,2 Mio.', 1200000], ['€1.2M', 1200000], ['€850 Tsd.', 850000], ['€850K', 850000], ['1.250.000 €', 1250000], ['€0', 0], ['-', undefined], ['N/A', undefined], ['', undefined], ['€1,5 Mio. - €3,1 Mio.', [1500000, 3100000]], ['€1.5M - €3.1M', [1500000, 3100000]]]) pruef('Geld „' + t + '“', wert(t), e);
const at = x => leseAttr(x); pruef('Attribut 9-11', JSON.parse(JSON.stringify(at('9-11'))), [9, 11]); pruef('Attribut 14', at('14'), 14); pruef('Attribut -', at('-'), undefined);
const liesEins = (kopf, zeile) => { const t = leseDatei('x.csv', kopf.join(';') + '\n' + zeile.join(';') + '\n', {})[0]; return zuDatensaetzen(t, { ...STANDARD, liga: '' }).saetze[0]; };
{ const s = liesEins(['Name', 'Alter', 'Position', 'Marktwert', 'Einsätze', 'Minuten', 'Gehalt', 'Vertragsende', 'Tore/90'], ['Test Eins', '21', 'M/OM (Z)', '€1,2 Mio.', '24 (3)', '1.980', '€3.500 p.W.', '30.6.2028', '-']);
  pruef('Einsätze 24 (3): Startelf', s.starts, 24); pruef('Einsätze 24 (3): Einwechslungen', s.einw, 3); pruef('Minuten 1.980', s.min, 1980); pruef('Gehalt pro Jahr', s.gehalt, 182000); pruef('Vertragsende', s.vertrag, '2028-06-30'); wahr('Strich bleibt fehlend', s.t90 == null && !Object.values(s).some(v => typeof v === 'number' && isNaN(v))); }

(async () => {
  const lauf = (typ, datum, sp, id, teil, html) => { const T = Testdaten, tab = T.tabelle(sp, datum, !html, teil), t = leseDatei('x.csv', T.alsCSV(tab), {})[0]; return { id, typ, datum, erstellt: datum + id, dateien: ['x'], saetze: zuDatensaetzen(t, STANDARD).saetze }; };
  const E = JSON.parse(JSON.stringify(STANDARD)), T = Testdaten;
  for (const saat of [27, 5, 101]) {
    const d = T.alles(3000, saat, E.verein), imps = [lauf('verein', T.D1, d.kader1, '1'), lauf('verein', T.D3, d.kader3, '2'), lauf('markt', T.D3, d.markt, '3')];
    const db = fuehreZusammen(imps, E); db.spieler.forEach(p => { p.deal = null; }); const K = await berechne(db, E, () => {});
    pruef('Saat ' + saat + ': alle Spieler da', K.markt.length, 3000);
    /* Prozentrang und faire Werte sind gültige Zahlen */
    wahr('Leistung 0–100', K.spieler.every(p => p.$.L == null || (p.$.L >= 0 && p.$.L <= 100))); wahr('Fairer Wert positiv', K.spieler.every(p => p.$.fair == null || (p.$.fair > 0 && isFinite(p.$.fair))));
    let n = 0; for (const p of K.markt) {
      const k = p.$.k, u = p.$.u, b = k.best; if (!b) { wahr('ohne Rechnung kein KAUFEN', u.urteil !== 'KAUFEN', p.name); continue; }
      for (const f of k.faelle) if (!(f.v.erloes <= f.r.erloes + 1 && f.r.erloes <= f.o.erloes + 1)) fehler.push('Fälle nicht geordnet: ' + p.name);
      /* Gewinn unabhängig nachrechnen */
      const h = b.h, bet = b.r.erloes * (k.frei ? 0 : E.weiterverkauf / 100), hand = k.gehalt == null ? 0 : k.gehalt * (k.frei ? E.handgeldFrei : E.handgeld) / 100, ohne = b.r.erloes - bet - k.preis - hand - k.preis * E.berater / 100;
      if (Math.abs(ohne - b.r.ohne) > 1) fehler.push('Gewinn ohne Gehalt falsch: ' + p.name); if (k.gehalt != null && Math.abs(ohne - k.gehalt * h - b.r.mit) > 1) fehler.push('Gewinn mit Gehalt falsch: ' + p.name);
      if (u.nurPreis) { wahr('Preis noch zu hoch: mit Maximalgebot KAUFEN', urteile(K, p, rechneKauf(K, p, { preis: k.maxGebot })).urteil === 'KAUFEN', p.name); }
      if (u.urteil === 'KAUFEN') { n++;
        wahr('KAUFEN: Mindestgewinn', b.r.mit >= E.mindestgewinn, p.name); wahr('KAUFEN: Verlust höchstens 20 %', -b.v.ohne / (k.preis + hand + k.preis * E.berater / 100) <= E.maxVerlust / 100 + 1e-6, p.name); wahr('KAUFEN: Spielzeit', p.$.sz.anteil * 100 >= E.minSpielzeit, p.name); wahr('KAUFEN: Datensicherheit', p.$.ds.stufe !== 'niedrig', p.name); wahr('KAUFEN: Budget', k.preis <= E.transferbudget * E.budgetanteil / 100, p.name); wahr('KAUFEN: Alter', p.$.alter < E.altersgrenze + 1, p.name);
        if (!k.frei) { wahr('KAUFEN: Preis unter Maximalgebot', k.preis <= k.maxGebot, p.name + ' ' + k.preis + ' > ' + k.maxGebot); const g = rechneKauf(K, p, { preis: k.maxGebot }), v = urteile(K, p, g); wahr('Maximalgebot hält alle Regeln ein', v.urteil === 'KAUFEN', p.name + ' ' + v.regeln.filter(r => !r.ok).map(r => r.name)); const g2 = rechneKauf(K, p, { preis: k.maxGebot * 1.08 + 1000 }); wahr('Darüber wird eine Regel verletzt', urteile(K, p, g2).urteil !== 'KAUFEN', p.name); }
        else if (k.maxGehalt > 0) { const g = rechneKauf(K, p, { gehalt: k.maxGehalt * .999 }); wahr('Höchstes Gehalt hält Mindestgewinn ein', g.best.r.mit >= E.mindestgewinn - 1, p.name); } }
    }
    console.log('Saat', saat, 'KAUFEN:', n, 'Dauer', Math.round(K.dauer), 'ms');
    for (const p of K.eigene) { const s = p.$.verkauf; wahr('Status gültig', ['JETZT VERKAUFEN', 'HALTEN', 'ERST VERLÄNGERN'].includes(s.status)); wahr('Begründung vorhanden', s.gruende.length > 0, p.name); if (s.mindest != null && s.halten) { wahr('Mindestpreis bis Wunschpreis', s.mindest <= s.wunsch, p.name); if (s.status === 'HALTEN') wahr('HALTEN: Mindestpreis nicht unter Marktwert', s.mindest >= p.$.wert * .999, p.name); } }
    for (const p of K.eigene.slice(0, 8)) { const erl = p.$.verkauf.mindest || p.$.wert || 0, l = nachfolger(K, p, 3, erl); wahr('Nachfolger bezahlbar', l.every(q => q.p.$.k.preis <= E.transferbudget + erl), p.name); wahr('Drei Nachfolger', l.length === 3, p.name + ': ' + l.length); }
    for (const q of abloesefrei(K, 12)) if (!(q.art === 'vereinslos' || q.rest <= 1.001)) fehler.push('Radar: Vertrag zu lang ' + q.p.name); for (const q of abloesefrei(K, 12)) if (q.art !== 'vereinslos' && q.frei.best && q.frei.best.h <= q.rest) fehler.push('Radar: Verkauf vor Ankunft ' + q.p.name);
  }
  /* Fehlende Daten: nichts erfinden, Datensicherheit sinkt */
  const d = T.alles(1500, 3, E.verein), voll = T.tabelle(d.markt, T.D3, true);
  const ohneSp = (tab, weg) => { const i = tab.kopf.map((k, j) => weg.test(k) ? -1 : j).filter(j => j >= 0); return { kopf: i.map(j => tab.kopf[j]), zeilen: tab.zeilen.map(z => i.map(j => z[j])) }; };
  const rech = async (tab, einst) => { const EE = { ...E, ...einst }, t = leseDatei('x.csv', T.alsCSV(tab), {})[0], db = fuehreZusammen([lauf('verein', T.D3, d.kader3, '1'), { id: 'm', typ: 'markt', datum: T.D3, erstellt: '2', dateien: ['m'], saetze: zuDatensaetzen(t, EE).saetze }], EE); db.spieler.forEach(p => { p.deal = null; }); return berechne(db, EE, () => {}); };
  const mittel = K => K.markt.reduce((a, p) => a + p.$.ds.wert, 0) / K.markt.length, basis = await rech(voll), m0 = mittel(basis);
  for (const [name, re] of [['Marktwert', /^Marktwert$/], ['Gehalt', /^Gehalt$/], ['Vertragsende', /^Vertragsende$/], ['Minuten', /^(Minuten|Einsätze)$/], ['Statistik', /\/90|quote|note|genauigkeit|verwertung/i], ['Liga', /^Liga$/]]) { const K = await rech(ohneSp(voll, re)); wahr('Ohne ' + name + ' sinkt die Datensicherheit', mittel(K) < m0 - 1, mittel(K) + ' gegen ' + m0);
    if (name === 'Marktwert') { wahr('Ohne Marktwert kein KAUFEN', !K.markt.some(p => p.$.u.urteil === 'KAUFEN' && !p.$.vereinslos)); wahr('Marktwert wird nicht erfunden', K.markt.every(p => p.wert == null && p.$.wert == null)); } if (name === 'Gehalt') { wahr('Gehalt wird nicht erfunden', K.markt.every(p => p.$.k.gehalt == null && (!p.$.k.best || p.$.k.best.r.mit == null))); wahr('Ohne Gehalt kein KAUFEN bei Regel mit Gehalt', !K.markt.some(p => p.$.u.urteil === 'KAUFEN')); } }
  { const K = await rech(voll, { mindestgewinn: 5e6 }); wahr('Höherer Mindestgewinn: weniger KAUFEN', K.markt.filter(p => p.$.u.urteil === 'KAUFEN').length <= basis.markt.filter(p => p.$.u.urteil === 'KAUFEN').length); }
  { const l = { ...E.ligen, [normKopf('Eliteserien')]: .9 }, K = await rech(voll, { ligen: l }), s = K => schnitt(K.markt.filter(p => p.liga === 'Eliteserien' && p.$.L != null).map(p => p.$.L)); wahr('Höherer Ligafaktor hebt die Leistung', s(K) > s(basis) + 3, s(K) + ' gegen ' + s(basis)); }
  /* Nur Attribute, keine Statistik und umgekehrt läuft ebenfalls */
  console.log('\nTeil A:', ok, 'Prüfungen bestanden,', fehler.length, 'Fehler'); for (const f of [...new Set(fehler)].slice(0, 25)) console.log('  ✗', f); process.exit(fehler.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
