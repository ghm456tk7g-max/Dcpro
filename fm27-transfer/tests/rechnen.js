/* Teil A: Lesen und Rechnen. Aufruf: node tests/rechnen.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), src = path.join(__dirname, '..', 'src');
const code = ['01-felder.js', '02-lesen.js', '02b-scoutiq.js', '03-daten.js', '04-modell.js', '05-text.js', '06-testdaten.js'].map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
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

/* 1b. Daten von ScoutIQ: Einheiten, eigener Verein, Sonderfälle */
{ const P = require('./scoutiq-attrappe.js').paket(2500, 3, 'Telstar'), pk = { eurRate: 1.2, daten: P }, alle = ausScoutIQ(pk, { umfang: 0, jugend: false }), id = new Map(P.rows.map(r => [String(r.id), r])), attr = Object.keys(FELD).filter(k => FELD[k].attr);
  const alles = alle.kader.concat(alle.markt); wahr('ScoutIQ: niemand geht verloren', alles.length + alle.jugend === P.rows.length && alle.jugend === 1, alles.length + ' von ' + P.rows.length);
  wahr('ScoutIQ: Marktwert in Euro', alles.every(d => { const r = id.get(d.uid); return r.value > 0 ? d.wert === Math.round(r.value * 1.2) : d.wert === undefined; })); wahr('ScoutIQ: Gehalt pro Jahr', alles.every(d => { const r = id.get(d.uid); return r.wage > 0 ? d.gehalt === Math.round(r.wage * 1.2 * 52) : d.gehalt === undefined; }));
  const o = alles.find(d => { const r = id.get(d.uid); return !r.gk && r.attrs && r.mins > 900; }), r = id.get(o.uid), an = n => r.attrs[P.meta.attr_names.indexOf(n)] / 5; pruef('ScoutIQ: Abschluss', o.abschluss, Math.round(an('Finishing'))); pruef('ScoutIQ: Schnelligkeit', o.tempo, Math.round(an('Pace'))); wahr('ScoutIQ: Feldspieler ohne Torwartwerte', o.reflexe === undefined && o.svq === undefined);
  wahr('ScoutIQ: alle Attribute erkannt', attr.filter(k => alles.some(d => d[k] != null)).length === attr.length, attr.filter(k => !alles.some(d => d[k] != null)).join()); wahr('ScoutIQ: Attribute 1 bis 20', alles.every(d => attr.every(k => d[k] === undefined || Number.isInteger(d[k]) && d[k] >= 1 && d[k] <= 20)));
  const st = P.meta.stat_keys, sv = k => r.s[st.indexOf(k)]; pruef('ScoutIQ: xG', o.xg90, sv('xG/90') == null ? undefined : Math.round(sv('xG/90') * 1000) / 1000); wahr('ScoutIQ: Chancenverwertung in Prozent', sv('npG/Shot') == null || Math.abs(o.konv - sv('npG/Shot') * 100) < .01); pruef('ScoutIQ: Note', o.note, r.t[4]);
  wahr('ScoutIQ: ohne Minuten keine Statistik', alles.filter(d => !id.get(d.uid).mins).every(d => d.xg90 === undefined && d.min === 0)); wahr('ScoutIQ: jede Position lesbar', alles.every(d => lesePosition(d.pos)), (alles.find(d => !lesePosition(d.pos)) || {}).pos);
  pruef('ScoutIQ: Position', spielPosition({ ratings: [1, 1, 15, 20, 1, 1, 1, 1, 1, 1, 1, 1, 1, 16, 1] }), 'V (LZ), FV (L)'); pruef('ScoutIQ: Position nur schwach', spielPosition({ ratings: [1, 1, 1, 1, 1, 12, 1, 9, 1, 1, 1, 1, 1, 1, 1] }), 'DM'); pruef('ScoutIQ: Position ohne Werte', spielPosition({ pos: 'D (C)' }), 'D (C)');
  const v = alle.kader.find(d => d.name.startsWith('Verliehen')); wahr('ScoutIQ: Verliehener bleibt im Kader', v && v.verein === 'Telstar' && !v.leihe && /^Verliehen an /.test(v.info)); const f = alle.markt.find(d => d.name.startsWith('Vereinslos')); wahr('ScoutIQ: Vereinsloser ohne Verein und Wert', f && f.verein === undefined && f.wert === undefined && f.leer.includes('verein'));
  wahr('ScoutIQ: Jugend auf Wunsch dabei', ausScoutIQ(pk, { umfang: 0, jugend: true }).kader.some(d => d.name.startsWith('Jugend'))); pruef('ScoutIQ: Liga des Vereins', alle.liga, 'Eredivisie'); pruef('ScoutIQ: Datum', alle.datum, '2027-07-01');
  const k = ausScoutIQ(pk, { umfang: 1000, jugend: false }), jahr = l => { const m = {}; for (const d of l) m[d.alter] = (m[d.alter] || 0) + 1; return m; }, a = jahr(alle.markt), b = jahr(k.markt); wahr('ScoutIQ: Auswahl trifft die Menge', Math.abs(k.markt.length - 1000) < 40 && k.kader.length === alle.kader.length, k.markt.length); wahr('ScoutIQ: jeder Jahrgang gleich stark ausgewählt', Object.keys(a).filter(x => a[x] > 60).every(x => Math.abs(b[x] / a[x] - .4) < .05), JSON.stringify([a, b]));
  const wirf = (n, x) => { let e = null; try { ausScoutIQ(x, { umfang: 0 }); } catch (y) { e = y; } wahr(n, e); }; wirf('ScoutIQ: leere Antwort abgelehnt', { eurRate: 1, daten: { meta: P.meta, rows: [] } }); wirf('ScoutIQ: ohne Datum abgelehnt', { eurRate: 1, daten: { meta: {}, rows: P.rows } }); wirf('ScoutIQ: ohne Kurs abgelehnt', { daten: P });
  const tag = n => ({ spiel: true, typ: 'markt', datum: new Date(Date.UTC(2026, 6, 1) + n * 864e5).toISOString().slice(0, 10), erstellt: 'x' + n }); let l = []; for (let n = 0; n <= 366; n += 7) { l.push(tag(n)); const w = new Set(ueberzaehlig(l)); l = l.filter(i => !w.has(i)); }
  wahr('Spielstände vom Markt ausgedünnt, erster und letzter bleiben', l.length >= 6 && l.length <= 8 && l[0].datum === '2026-07-01' && l[l.length - 1].datum === tag(364).datum, l.map(i => i.datum).join());
  /* CSV-Datei aus ScoutIQ */
  const t = leseDatei('scoutiq_2027-07-01_1.csv', '\ufeffSpieler-ID;Name;Position;Alter;Verein;Liga;Marktwert (€);Gehalt (€/Monat);Vertrag bis;Minuten;Statistikprofil;Profilwert;Leistung;Beste Spielrollen (mit / ohne Ball);Eignung;Taktik;Kauf;Modellwert (€);G/90;SoT%;PsC/90;PresC/90;Conc/90;G/90 Perzentil;SoT% Perzentil\r\n7;Test Sieben;V (Z), DM;22;Telstar;Eredivisie;250000;8000;2028-06-30;1200;Anker;61,5;70;A / B;12,1;x;y;300000;0,12;41,5;33,1;2,5;;88;12', {})[0], s = zuDatensaetzen(t, STANDARD).saetze[0];
  pruef('ScoutIQ-CSV', [s.uid, s.name, s.alter, s.wert, s.gehalt, s.vertrag, s.min, s.tore90, s.storq, s.press90], ['7', 'Test Sieben', 22, 250000, 96000, '2028-06-30', 1200, .12, 41.5, 2.5]); wahr('ScoutIQ-CSV: keine offenen Spalten', t.spalten.every(q => q.status === 'erkannt' || q.status === 'egal'), t.spalten.filter(q => q.status !== 'erkannt').map(q => q.kopf + '=' + q.status).join()); pruef('Fremde Währung nur im Spaltenkopf gemeldet', Object.keys(zuDatensaetzen(leseDatei('x.csv', 'Name;Marktwert (£)\nA B;250000\nC D;1200000', {})[0], STANDARD).waehr), ['£']); wahr('ScoutIQ-CSV: Modellwert ist nicht der Marktwert', t.spalten.filter(q => q.feld === 'wert').length === 1);
}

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
