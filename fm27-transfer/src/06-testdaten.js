/* ===================================================================
   06 · TESTDATEN: frei erfundene Spieler, immer mit "(T)" markiert.
   Die Werte laufen als CSV-Text durch denselben Import wie echte Dateien.
   =================================================================== */
const Testdaten = (() => {
  function zufall(saat) { let a = saat >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const VOR = 'Luuk Daan Sem Milan Jesse Thijs Ruben Finn Lars Noah Emil Jonas Mats Oskar Viktor Tomás Diogo Rui Mateo Bruno Karim Yassin Samir Amadou Moussa Ibrahim Kofi Elias Leon Felix Jannik Paul Hugo Théo Lucas Enzo Marek Jakub Filip Luka Ivan Nikola Dejan Stefan Radu Andrei Kenji Haruto Min-jun Aaron Callum Rhys Declan Owen'.split(' ');
  const NACH = 'Vermeulen Dekkers Hoekstra Brouwers Kuipers Schaap Zwart Molenaar Winters Blom Hansen Lindqvist Nyberg Solheim Madsen Kjær Kowalczyk Nowicki Zieliński Horák Dvořák Kovačić Petrović Marić Ilić Popescu Ionescu Szabó Farkas Moreau Lefebvre Girard Fontaine Keller Brandt Vogt Lorenz Hartmann Seidel Costa Ferreira Moreira Pinto Navarro Ortega Vidal Rossi Greco Ferrara Diallo Traoré Koné Mensah Owusu Okafor Adeyemi Tanaka Mori Kang Walker Hughes Doyle Byrne Reid'.split(' ');
  const ORT = 'Nordhafen Westerveld Oosterbeek Zuidpoort Grünau Silberberg Altmark Rheinfeld Montclair Belleville Valbona Riomar Costalta Hillford Kingsmead Eastport Lakewood Brunnwald Stoneham Norrby Solvik Kamenec Dubravka Lipova'.split(' ');
  const LIGA = [['Premier League', 4], ['LaLiga', 3], ['Serie A', 3], ['Bundesliga', 4], ['Ligue 1', 3], ['Eredivisie', 9], ['Championship', 5], ['Jupiler Pro League', 7], ['Liga Portugal', 5], ['2. Bundesliga', 6], ['3F Superliga', 6], ['Allsvenskan', 6], ['Eliteserien', 5], ['Ekstraklasa', 5], ['Ligue 2', 5], ['Keuken Kampioen Divisie', 9], ['3. Liga', 6], ['Challenger Pro League', 5], ['Chance Liga', 4]];
  /* Preisniveau der Testligen: einige sind absichtlich billiger */
  const NIVEAU = { 'Premier League': .45, 'Championship': .25, 'Allsvenskan': -.3, 'Ekstraklasa': -.25, 'Challenger Pro League': -.35, 'Eliteserien': -.15, 'Bundesliga': .1 };
  const NAT = ['NED', 'NED', 'GER', 'BEL', 'FRA', 'ENG', 'ESP', 'POR', 'ITA', 'DEN', 'SWE', 'NOR', 'POL', 'CZE', 'CRO', 'GHA', 'CIV', 'JPN', 'BRA', 'ARG'];
  const FM_POS = { TW: ['TW'], IV: ['V (Z)', 'V (Z), DM', 'V (Z)'], AV: ['V/FV (R)', 'V/FV (L)', 'V/FV/M (R)', 'V (LZ)', 'V/FV (RL)'], DM: ['DM', 'DM, M (Z)', 'V (Z), DM'], ZM: ['M (Z)', 'DM, M (Z)', 'M/OM (Z)'], OM: ['OM (Z)', 'M/OM (Z)', 'OM (RLZ)'], FL: ['M/OM (R)', 'M/OM (L)', 'OM (RL)', 'OM (RLZ)', 'OM (L), ST (Z)'], ST: ['ST (Z)', 'ST (Z)', 'OM (Z), ST (Z)'] };
  const ANTEIL = [['TW', 9], ['IV', 18], ['AV', 16], ['DM', 11], ['ZM', 14], ['OM', 7], ['FL', 14], ['ST', 13]];
  /* Mittelwert und Streuung je Statistik */
  const S0 = {
    note: { alle: [6.85, .17] }, tore90: { ST: [.38, .17], FL: [.2, .11], OM: [.2, .1], ZM: [.09, .06], alle: [.04, .03] }, npxg90: { ST: [.36, .13], FL: [.19, .08], OM: [.18, .08], ZM: [.09, .05], alle: [.05, .03] },
    schuss90: { ST: [2.5, .7], FL: [1.9, .6], OM: [1.8, .6], ZM: [1, .4], alle: [.5, .25] }, stor90: { ST: [1, .35], FL: [.7, .28], OM: [.65, .25], ZM: [.3, .15], alle: [.15, .1] }, storq: { alle: [38, 7] }, konv: { ST: [15, 5], alle: [9, 4] },
    vorl90: { FL: [.2, .1], OM: [.21, .1], AV: [.11, .07], ZM: [.1, .06], ST: [.1, .06], alle: [.04, .03] }, xa90: { FL: [.19, .08], OM: [.21, .08], AV: [.11, .06], ZM: [.11, .05], ST: [.1, .05], alle: [.04, .03] },
    kp90: { FL: [1.7, .5], OM: [1.8, .5], AV: [1.1, .4], ZM: [1.2, .4], ST: [.9, .35], alle: [.5, .25] }, chc90: { FL: [.35, .15], OM: [.38, .15], ST: [.2, .1], ZM: [.2, .1], AV: [.18, .09], alle: [.06, .05] },
    drb90: { FL: [2.4, .9], OM: [1.6, .6], AV: [1.2, .5], ST: [1.1, .5], ZM: [.8, .4], alle: [.4, .2] }, prog90: { IV: [4.2, 1.3], DM: [5.5, 1.5], ZM: [5.2, 1.4], AV: [4.5, 1.3], OM: [3.6, 1.1], alle: [2, .7] },
    passq: { TW: [74, 8], IV: [87, 4], DM: [87, 4], ZM: [85, 4], alle: [79, 5] }, fl90: { AV: [1.1, .45], FL: [1.2, .5], alle: [.2, .15] }, flq: { AV: [24, 5], FL: [23, 5], alle: [18, 6] },
    tck90: { AV: [2.1, .6], DM: [2.3, .6], ZM: [1.7, .5], IV: [1.3, .4], alle: [.7, .3] }, tckq: { alle: [73, 7] }, int90: { IV: [2.6, .6], DM: [2.4, .6], AV: [2.3, .6], ZM: [1.6, .5], alle: [.7, .3] }, blk90: { IV: [.7, .25], alle: [.3, .15] }, klar90: { IV: [1.6, .5], alle: [.6, .3] },
    kopf90: { IV: [4.2, 1.2], ST: [2.8, 1.3], DM: [2, .8], alle: [1, .5] }, kopfq: { IV: [66, 8], ST: [40, 10], alle: [48, 9] }, gew90: { DM: [8.5, 1.4], ZM: [7, 1.3], AV: [7.5, 1.3], IV: [7, 1.2], alle: [4, 1] }, verl90: { FL: [13, 2.2], ST: [10, 2], alle: [9, 1.8], n: 1 },
    press90: { DM: [2.6, .7], ZM: [2.7, .7], ST: [2.3, .7], FL: [2.2, .6], alle: [1.6, .5] }, sprint90: { FL: [16, 3], AV: [15, 3], ST: [13, 3], alle: [8, 2.5] }, fehler90: { alle: [.03, .025], n: 1 },
    xgp90: { TW: [0, .14] }, svq: { TW: [70, 5] }, gg90: { TW: [1.35, .3], n: 1 }, zn90: { TW: [.27, .1] }
  };
  const ABW = (a) => a < 19 ? -26 + (a - 16) * 4.4 : a < 25 ? -13 + (a - 19) * 2 : a < 29 ? 0 : -(a - 29) * 2.4;   /* Entwicklungskurve */

  function baue(saat, anzahl, opt) {
    const R = zufall(saat), N = () => { let u = 0; for (let i = 0; i < 6; i++) u += R(); return (u - 3) / .7071; };
    const wahl = a => a[Math.floor(R() * a.length)];
    const gew = a => { let s = 0; for (const x of a) s += x[1]; let r = R() * s; for (const x of a) { r -= x[1]; if (r <= 0) return x[0]; } return a[0][0]; };
    const heute = opt.datum, spieler = [];
    for (let i = 0; i < anzahl; i++) {
      const g = opt.gruppen ? opt.gruppen[i % opt.gruppen.length] : gew(ANTEIL), liga = opt.liga || gew(LIGA);
      const f = LIGA_INDEX.get(normKopf(liga)).f;
      const alter = opt.gruppen ? 18 + Math.floor(Math.pow(R(), 1.2) * 15) : 16 + Math.floor(Math.pow(R(), 1.15) * 20);
      const tag = Math.floor(R() * 364) + 1, geb = new Date(Date.parse(heute + 'T00:00:00Z') - (alter * 365.25 + tag) * 864e5).toISOString().slice(0, 10);
      const a = jahre(geb, heute), klub = Math.floor(R() * 18);
      const basis = 40 + 110 * Math.pow(f, .8) + (klub - 9) * .8 + (opt.staerke || 0);
      const luft = -ABW(a) > 0 && a < 25 ? -ABW(a) : 0, talent = klemme(.85 + N() * .45, 0, 2);
      const ca = klemme(basis + N() * 11 + (a < 25 ? ABW(a) * .5 : ABW(a) * .5), 30, 190), pa = klemme(ca + luft * talent, ca, 197);
      const min = R() < .06 ? 0 : Math.round(klemme(1750 + N() * 950 + (a < 20 ? -900 : 0) + (ca - basis) * 16, 30, 3600));
      const restJ = R() < .16 ? 0 : 1 + Math.floor(R() * 4), jahr = +heute.slice(0, 4) + (heute.slice(5) >= '06-30' ? 1 : 0) + restJ;
      const frei = !opt.liga && R() < .025;
      spieler.push({ uid: String(opt.uid0 + i * 7 + 13), name: wahl(VOR) + ' ' + wahl(NACH) + ' (T)', g, liga, f, geb, klub: opt.verein || 'Test ' + ORT[(klub + Math.round(f * 100)) % ORT.length] + ' ' + (klub + 1), ca, pa, talent, min, vertrag: frei ? null : jahr + '-06-30', frei,
        nat: wahl(NAT), pos: wahl(FM_POS[g]), ruf: N() * .42, lohn: N() * .3, form: N() * .5, bekannt: opt.verein ? 1 : R(), verl: gew([['Niedrig', 5], ['Mittel', 3], ['Hoch', 1.3]]), groesse: Math.round((g === 'TW' ? 190 : g === 'IV' ? 188 : 181) + N() * 5), saat: Math.floor(R() * 1e9) });
      /* Gute Spieler sind selten vereinslos */
      const s = spieler[spieler.length - 1]; if (s.frei && i % 12 && lnWert(s, heute) > 12.9) { s.frei = false; s.vertrag = jahr + '-06-30'; }
    }
    return spieler;
  }
  /* wahrer Preis im Testmodell */
  function lnWert(s, datum, liga, anteil) {
    if (liga && anteil != null) return (1 - anteil) * lnWert(s, datum) + anteil * lnWert(s, datum, liga);
    const a = jahre(s.geb, datum), rest = s.vertrag ? jahre(datum, s.vertrag) : 1, f = LIGA_INDEX.get(normKopf(liga || s.liga)).f;
    return 14 + .08 * (s.ca - 119) + .032 * (s.pa - s.ca) + .9 * Math.log(f / .66) + (NIVEAU[liga || s.liga] || 0) - (a > 28 ? .2 * (a - 28) : 0) + (rest < .5 ? -.8 : rest < 1.05 ? -.45 : rest < 1.6 ? -.2 : rest > 3 ? .1 : 0) + s.ruf;
  }
  /* Spieler um h Jahre weiterentwickeln */
  function entwickle(s, datum, h, spielt, R) {
    const n = Object.assign({}, s), a0 = jahre(s.geb, datum), a1 = a0 + h, N = () => { let u = 0; for (let i = 0; i < 6; i++) u += R(); return (u - 3) / .7071; };
    const weg = Math.max(0, ABW(Math.min(a1, 25)) - ABW(Math.min(a0, 25)));
    const gesamt = Math.max(1, -ABW(Math.min(a0, 25)) || 1);
    n.ca = klemme(s.ca + (a0 < 25 ? (s.pa - s.ca) * Math.min(1, weg / gesamt) * (spielt ? 1 : .4) : 0) + (a1 > 29 ? ABW(a1) - Math.min(0, a0 > 29 ? ABW(a0) : 0) : 0) + N() * 3 * Math.sqrt(h), 25, 197);
    n.pa = Math.max(n.ca, s.pa); n.ruf = s.ruf * Math.pow(.6, h) + N() * .42 * Math.sqrt(1 - Math.pow(.6, 2 * h)); n.form = N() * .5; n.saat = Math.floor(R() * 1e9);
    return n;
  }
  /* Derselbe Markt ein Jahr früher: Entwicklung und Ruf rückwärts gerechnet, damit sich zwei Marktimporte vergleichen lassen */
  function einJahrFrueher(l, datum, saat) {
    const R = zufall(saat), N = () => { let u = 0; for (let i = 0; i < 6; i++) u += R(); return (u - 3) / .7071; }, frueh = plusJahre(datum, -1), aus = [];
    for (const s of l) {
      const a1 = jahre(s.geb, datum), a0 = a1 - 1; if (a0 < 15.5) continue; const n = Object.assign({}, s), andere = l[Math.floor(R() * l.length)];
      if (a0 < 25) { const k = Math.min(.5, Math.max(0, ABW(Math.min(a1, 25)) - ABW(a0)) / Math.max(1, -ABW(a0)) * (s.min > 1500 ? 1 : .4)); n.ca = (s.ca - k * s.pa) / (1 - k) + N() * 3; } else n.ca = s.ca - (a1 > 29 ? ABW(a1) - (a0 > 29 ? ABW(a0) : 0) : 0) + N() * 3;
      n.ca = klemme(n.ca, 20, 197); n.ruf = s.ruf * .6 + N() * .42 * .8; n.form = N() * .5; n.saat = Math.floor(R() * 1e9); n.min = Math.round(klemme(s.min * .5 + 900 + N() * 600, 0, 3400));
      if (s.frei) { n.frei = false; n.vertrag = datum.slice(0, 4) + '-06-30'; } else if (jahre(datum, s.vertrag) > 3.5 || R() < .12) n.vertrag = +datum.slice(0, 4) + Math.floor(R() * 2) + '-06-30';
      if (R() < .1 && andere.liga === s.liga) n.klub = andere.klub; n.datum = frueh; aus.push(n);
    }
    return aus;
  }
  const de = (x, n) => x.toFixed(n).replace('.', ',');
  const geldDe = x => x >= 1e6 ? '€' + de(x / 1e6, x >= 1e7 ? 0 : 1).replace(',0', '') + ' Mio.' : x >= 1e3 ? '€' + Math.round(x / 1e3) + ' Tsd.' : '€' + Math.round(x);
  const geldEn = x => x >= 1e6 ? '€' + (x / 1e6).toFixed(x >= 1e7 ? 0 : 1).replace('.0', '') + 'M' : x >= 1e3 ? '€' + Math.round(x / 1e3) + 'K' : '€' + Math.round(x);
  const rund = x => { const s = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / s) * s; };

  /* Einen Spieler so aufschreiben, wie ihn die FM-Tabelle zeigen würde */
  function messwerte(s, datum) {
    const R = zufall(s.saat), N = () => { let u = 0; for (let i = 0; i < 6; i++) u += R(); return (u - 3) / .7071; };
    const ligaM = 40 + 110 * Math.pow(s.f, .8), form = (s.ca - ligaM) / 14 + s.form, n90 = Math.max(.4, s.min / 90), st = {};
    for (const k in S0) { const q = S0[k][s.g] || S0[k].alle; if (!q || !s.min) continue; let v = q[0] + q[1] * (.62 * (S0[k].n ? -form : form) + .6 * N()) + q[1] * N() * Math.sqrt(4 / n90) * .8; if (k !== 'xgp90') v = Math.max(0, v); if (FELD[k].typ === 'prozent') v = Math.min(98, v); if (k === 'note') v = klemme(v, 5.9, 8.2); st[k] = v; }
    const at = {}, r = ROLLEN[s.g][0].a, r2 = Object.assign({}, ...ROLLEN[s.g].slice(1).map(q => q.a));
    for (const f of FELDER) if (f.attr) { const tw = f.bereich.endsWith('Torwart'); if (tw && s.g !== 'TW') continue; const off = r[f.key] ? r[f.key] - .5 : r2[f.key] ? .3 : -3.2; at[f.key] = Math.round(klemme(s.ca / 200 * 17.5 + 1 + off + N() * 1.5, 1, 20)); }
    const breite = s.bekannt > .4 ? 0 : s.bekannt > .08 ? 1 + Math.floor(R() * 4) : -1;
    return { st, at, breite, versatz: Array.from({ length: 60 }, () => R()) };
  }
  function tabelle(spieler, datum, deutsch, teil) {
    const g = deutsch ? geldDe : geldEn, d = (x, n) => deutsch ? de(x, n) : x.toFixed(n);
    const kopfD = { uid: 'UID', name: 'Name', geb: 'Geburtsdatum', alter: 'Alter', nation: 'Nat', pos: 'Position', verein: 'Verein', liga: 'Liga', wert: 'Marktwert', gehalt: 'Gehalt', vertrag: 'Vertragsende', min: 'Minuten', einsaetze: 'Einsätze', verl: 'Verletzungsrisiko', groesse: 'Größe' };
    const kopfE = { uid: 'Unique ID', name: 'Player', geb: 'DoB', alter: 'Age', nation: 'Nat', pos: 'Position', verein: 'Club', liga: 'Division', wert: 'Transfer Value', gehalt: 'Wage', vertrag: 'Expires', min: 'Mins', einsaetze: 'Apps', verl: 'Injury Risk', groesse: 'Height' };
    const stamm = Object.keys(kopfD), stats = Object.keys(S0), attrs = FELDER.filter(f => f.attr).map(f => f.key);
    const felder = teil === 'attribute' ? ['uid', 'name', 'alter', 'pos', 'verein'].concat(attrs) : teil === 'statistik' ? stamm.concat(stats) : stamm.concat(stats, attrs);
    const kopf = felder.map(k => (deutsch ? kopfD[k] : kopfE[k]) || (deutsch ? FELD[k].name : FELD[k].attr || FELD[k].stat ? FELD[k].aliasse[1] || FELD[k].name : FELD[k].name)); if (deutsch) kopf.push('Notiz des Scouts');
    const zeilen = spieler.map(s => {
      const m = messwerte(s, datum), a = Math.floor(jahre(s.geb, datum)), w = rund(Math.exp(lnWert(s, datum))), lohn = rund(Math.exp(Math.log(7000) + .072 * (s.ca - 119) + s.lohn));
      const v = { uid: s.uid, name: s.name, alter: a, geb: datumText(s.geb), nation: s.nat, pos: deutsch ? s.pos : s.pos.replace(/TW/g, 'GK').replace(/\bFV\b/g, 'WB').replace(/\bV\b/g, 'D').replace(/\bOM\b/g, 'AM').replace(/Z\)/g, 'C)'), verein: s.frei ? '-' : s.klub, liga: s.frei ? '-' : s.liga,
        wert: s.frei ? '-' : s.bekannt > .65 ? g(w) : g(rund(w * .72)) + ' - ' + g(rund(w * 1.4)), gehalt: g(lohn) + (deutsch ? ' p.W.' : ' p/w'), vertrag: s.vertrag ? datumText(s.vertrag) : '-', min: s.min ? (deutsch ? s.min.toLocaleString('de-DE') : s.min.toLocaleString('en-US')) : '-', einsaetze: s.min ? Math.max(1, Math.round(s.min / 84)) + (s.saat % 3 ? ' (' + s.saat % 7 + ')' : '') : '-', verl: s.saat % 5 === 0 ? '-' : deutsch ? s.verl : { Niedrig: 'Low', Mittel: 'Medium', Hoch: 'High' }[s.verl], groesse: s.groesse + ' cm' };
      const z = felder.map((k, i) => {
        if (k in v) return String(v[k]);
        if (FELD[k].attr) { const x = m.at[k]; if (x == null || m.breite < 0) return '-'; if (!m.breite) return String(x); const u = Math.max(1, x - Math.round(m.versatz[i % 60] * m.breite)), o = Math.min(20, u + m.breite); return u === o ? String(u) : u + '-' + o; }
        const x = m.st[k]; if (x == null) return '-'; return FELD[k].typ === 'prozent' ? d(x, 0) + '%' : d(x, 2);
      }); if (deutsch) z.push(''); return z;
    });
    return { kopf, zeilen };
  }
  const q = v => /[;"\n]/.test(v) || v !== v.trim() ? '"' + v.replace(/"/g, '""') + '"' : v;
  const alsCSV = (t, trenner) => '\uFEFF' + [t.kopf].concat(t.zeilen).map(z => z.map(q).join(trenner || ';')).join('\r\n');
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const alsHTML = t => '<html><head><meta charset="utf-8"><title>Testdaten</title></head><body><table border="1">\n<tr>' + t.kopf.map(k => '<th>' + esc(k) + '</th>').join('') + '</tr>\n' + t.zeilen.map(z => '<tr>' + z.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('\n') + '\n</table></body></html>';

  const D1 = '2026-07-01', D2 = '2027-01-04', D3 = '2027-07-01';
  function alles(anzahl, saat, verein) {
    const s0 = saat || 27, R = zufall(s0 + 5);
    const kader1 = baue(s0 + 1, 26, { datum: D1, liga: 'Eredivisie', verein: verein || 'Telstar', staerke: -9, uid0: 9100000, gruppen: ['TW', 'IV', 'AV', 'DM', 'ZM', 'FL', 'ST', 'IV', 'AV', 'ZM', 'FL', 'OM', 'IV'] });
    /* Seiten so verteilen, dass beide Außenbahnen besetzt sind */
    let nAV = 0, nFL = 0; for (const s of kader1) { if (s.g === 'AV') s.pos = nAV++ % 2 ? 'V/FV (R)' : 'V/FV (L)'; if (s.g === 'FL') s.pos = nFL++ % 2 ? 'M/OM (R)' : 'M/OM (L)'; }
    const kader2 = kader1.map(s => entwickle(s, D1, .5, s.min > 1500, R)), kader3 = kader2.map(s => { const n = entwickle(s, D2, .5, s.min > 1500, R); n.min = Math.round(klemme(s.min * (.6 + R() * .8), 0, 3300)); if (n.vertrag < '2028-06-30') n.vertrag = R() < .7 ? '2028-06-30' : '2029-06-30'; return n; });
    const markt = baue(s0 + 2, anzahl, { datum: D3, uid0: 2000000 });
    return { D1, D2, D3, kader1, kader2, kader3, markt, markt1: einJahrFrueher(markt, D3, s0 + 3) };
  }
  return { alles, tabelle, alsCSV, alsHTML, entwickle, lnWert, zufall, D1, D2, D3 };
})();
