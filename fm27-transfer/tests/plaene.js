/* Teil C: Lernen, Einkaufsplaner, Scouting, Verhandlung, Leihe, Kaderplan, Merkliste. Aufruf: node tests/plaene.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), src = path.join(__dirname, '..', 'src');
vm.runInThisContext(fs.readdirSync(src).filter(f => /^0[1-6]/.test(f)).sort().map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n') + '\n;globalThis.Z={STANDARD,Testdaten};');
const { STANDARD, Testdaten: T } = Z; let ok = 0; const fehler = [];
const wahr = (name, x, info) => { if (x) ok++; else fehler.push(name + (info !== undefined ? ': ' + info : '')); };
const gleich = (name, a, b) => wahr(name, JSON.stringify(a) === JSON.stringify(b), 'erwartet ' + JSON.stringify(b) + ', bekommen ' + JSON.stringify(a));
const nah = (name, a, b, tol) => wahr(name, Math.abs(a - b) <= (tol || 1), a + ' statt ' + b);
const E = () => JSON.parse(JSON.stringify(STANDARD));
const imp = (typ, datum, zeilen, id) => { const t = leseDatei('x.csv', zeilen, {})[0]; return { id: id || typ + datum, typ, datum, erstellt: datum + (id || ''), dateien: ['x'], saetze: zuDatensaetzen(t, E()).saetze }; };
const ausT = (typ, datum, sp) => imp(typ, datum, T.alsCSV(T.tabelle(sp, datum, true)));

/* 1. Zusammenführen: vereinslos geworden, Leihe beendet, Klausel weg */
{
  const kopf = 'UID;Name;Alter;Position;Verein;Liga;Marktwert;Vertragsende;Geliehen von;Ausstiegsklausel\n';
  const A = imp('markt', '2026-07-01', kopf + '1;Anna Eins;20;ST (Z);FC Alt;Eredivisie;€500 Tsd.;30.6.2027;FC Leih;€2 Mio.\n2;Bo Zwei;22;ST (Z);FC Bleibt;Eredivisie;€300 Tsd.;30.6.2029;-;-\n');
  const B = imp('markt', '2027-07-01', kopf + '1;Anna Eins;21;ST (Z);-;-;-;-;-;-\n2;Bo Zwei;23;ST (Z);FC Bleibt;Eredivisie;€400 Tsd.;30.6.2029;-;-\n');
  const h = (l) => { const m = {}; for (const p of fuehreZusammen(l, E()).spieler) m[p.uid] = p; return m; };
  let m = h([A, B]); wahr('Vereinslos geworden: Verein und Vertrag weg', m[1].verein == null && m[1].vertrag == null && m[1].wert == null && m[1].klausel == null && m[1].leihe == null, JSON.stringify([m[1].verein, m[1].vertrag, m[1].wert])); wahr('Frühere Liga bleibt bekannt', m[1].liga === 'Eredivisie'); wahr('Früherer Marktwert bleibt im Verlauf', m[1].verlauf[0].w === 500000); wahr('Der andere bleibt unberührt', m[2].verein === 'FC Bleibt' && m[2].wert === 400000); wahr('Hilfsfeld landet nicht beim Spieler', !('leer' in m[1]));
  const C = imp('markt', '2027-07-01', 'UID;Name;Alter;Position;Note\n1;Anna Eins;21;ST (Z);7,10\n', 'c'); m = h([A, C]); wahr('Fehlt die Spalte, bleibt der Verein', m[1].verein === 'FC Alt' && m[1].vertrag === '2027-06-30');
  const D = imp('markt', '2027-07-01', 'UID;Name;Verein\n1;Anna Eins;FC Neu\n', 'a'); m = h([A, D, Object.assign({}, B, { id: 'z', erstellt: '2027-07-01z' })]); wahr('Zwei Dateien am selben Tag: genannter Verein schlägt Strich', m[1].verein === 'FC Neu', m[1].verein);
  const V = imp('verein', '2027-07-01', kopf.replace('Verein;', 'Verein;') + '1;Anna Eins;21;ST (Z);-;-;€600 Tsd.;30.6.2030;-;-\n', 'v'); m = h([A, V]); wahr('Im eigenen Kader nie vereinslos', m[1].eigen && !!m[1].verein && m[1].vertrag === '2030-06-30');
  const F = imp('markt', '2026-07-01', kopf + '1;Anna Eins;20;ST (Z);FC Alt;Eredivisie;Unverkäuflich;30.6.2027;-;-\n', 'f'), G = imp('markt', '2027-07-01', kopf + '1;Anna Eins;21;ST (Z);FC Alt;Eredivisie;€1 Mio.;30.6.2028;-;-\n', 'g'); wahr('Unverkäuflich gilt nur bis zum nächsten Import', h([F])[1].unverkaeuflich === true && !h([F, G])[1].unverkaeuflich);
}

/* 2. Planer: Suchbaum gegen vollständiges Durchprobieren */
{
  const R = T.zufall(4711), typen = ['ST', 'IV', 'TW', 'AV'];
  for (let k = 0; k < 400; k++) {
    const n = 6 + Math.floor(R() * 8), kand = Array.from({ length: n }, (_, i) => ({ p: { nr: i }, typ: typen[Math.floor(R() * 4)], kosten: Math.round(R() * 9) * 50000, gehalt: Math.round(R() * 8) * 20000, wert: Math.round((R() - .1) * 900000) }));
    const g = { geld: 200000 + R() * 900000, gehalt: 50000 + R() * 400000, anzahl: 1 + Math.floor(R() * 5), platz: { ST: 1, IV: 2, TW: 1, AV: 1 }, streit: new Set(k % 3 ? [] : ['0|1', '2|3']) };
    let best = 0; for (let b = 0; b < 1 << n; b++) { let w = 0, c = 0, l = 0, z = 0, okk = true; const v = {}; for (let i = 0; i < n && okk; i++) if (b >> i & 1) { const q = kand[i]; w += q.wert; c += q.kosten; l += q.gehalt; z++; v[q.typ] = (v[q.typ] || 0) + 1; if (c > g.geld || l > g.gehalt || z > g.anzahl || v[q.typ] > g.platz[q.typ]) okk = false; } if (okk && w > best && !(g.streit.size && ((b & 3) === 3 || (b & 12) === 12))) best = w; }
    const r = planLoese(kand, g); if (Math.abs(r.wert - best) > 1) fehler.push('Planer findet nicht das Optimum: ' + r.wert + ' statt ' + best + ' (Fall ' + k + ')'); else ok++;
  }
}

/* 3. Verhandlung von Hand nachgerechnet */
{
  const a = angebotsWert({ sofort: 100000, raten: 300000, jahre: 3, bonus: 50000, bonusP: .4, wv: .2, wvP: .5 }, 10, 1000000, 2);
  nah('Raten: 100 je Jahr bei 10 %', a.raten, 100000 / 1.1 + 100000 / 1.21 + 100000 / 1.331); nah('Bonus 40 % von 50 in einem Jahr', a.bonus, 20000 / 1.1); nah('20 % von 1 Mio. zu 50 % in zwei Jahren', a.wv, 100000 / 1.21); nah('Summe', a.summe, a.sofort + a.raten + a.bonus + a.wv, .01); nah('Ohne Zins zählt alles voll', angebotsWert({ raten: 300000, jahre: 3 }, 0).summe, 300000);
  for (const g of gleichwertig(500000, 8, 900000, 2)) nah('Gleich teuer: ' + g.name, angebotsWert(g, 8, 900000, 2).summe, 500000);
}

/* 4. Meldungen der Merkliste */
{
  const s = (d, o) => Object.assign({ d, da: true, stand: d, preis: 500000, wert: 450000, L: 60, urteil: 'BEOBACHTEN', max: 400000, erw: 1, vertrag: '2029-06-30', verein: 'FC A' }, o), m = (a, b, z) => merkMeldungen({ id: 'x', name: 'X', ziel: z == null ? null : z, staende: a ? [a, b] : [b] }), t = l => l.map(q => q.art + ':' + q.text).join(' | ');
  const A = s('2027-01-01'), D = '2027-07-01';
  gleich('Nichts geändert: keine Meldung', m(A, s(D)), []); gleich('Erster Stand: keine Meldung', m(null, s(D)), []);
  wahr('Preis gefallen', /gut:Preis um 20 % gefallen, von €500 Tsd. auf €400 Tsd./.test(t(m(A, s(D, { preis: 400000 })))), t(m(A, s(D, { preis: 400000 })))); wahr('Kleine Preisänderung: still', !m(A, s(D, { preis: 470000 })).length); wahr('Jetzt KAUFEN', /gut:Jetzt KAUFEN, vorher BEOBACHTEN/.test(t(m(A, s(D, { urteil: 'KAUFEN' })))));
  wahr('Nicht mehr KAUFEN ist schlecht', /^schlecht:Urteil jetzt BEOBACHTEN, vorher KAUFEN/.test(t(m(s('2027-01-01', { urteil: 'KAUFEN' }), s(D))))); wahr('Vereinslos geworden', /gut:Er ist jetzt vereinslos/.test(t(m(A, s(D, { verein: null, preis: 0, vertrag: null }))))); wahr('Neuer Verein', /info:Neuer Verein: FC B/.test(t(m(A, s(D, { verein: 'FC B' }))))); wahr('Verlängert', /schlecht:Vertrag verlängert bis 30.6.2031/.test(t(m(A, s(D, { vertrag: '2031-06-30' })))));
  wahr('Vertrag unter einem Jahr', /gut:Sein Vertrag läuft in weniger als zwölf Monaten aus/.test(t(m(s('2027-01-01', { vertrag: '2028-06-20' }), s(D, { vertrag: '2028-06-20' }))))); wahr('Vertrag unter sechs Monaten', /Vorvertrag/.test(t(m(s('2027-07-01', { vertrag: '2028-06-30' }), s('2028-01-05', { vertrag: '2028-06-30' }))))); wahr('Abgelaufener Vertrag', /abgelaufen/.test(t(m(s('2027-01-01', { vertrag: '2027-06-30' }), s(D, { vertrag: '2027-06-30' })))));
  wahr('Zielpreis erreicht', /gut:Dein Zielpreis von €400 Tsd. ist erreicht/.test(t(m(A, s(D, { preis: 390000 }), 400000)))); wahr('Zielpreis nur einmal melden', !/Zielpreis/.test(t(m(s('2027-01-01', { preis: 380000 }), s(D, { preis: 390000 }), 400000)))); wahr('Jetzt im eigenen Kader', /spielt jetzt bei dir/.test(t(m(A, { d: D, eigen: true })))); wahr('Verschwunden', /nicht mehr gefunden/.test(t(m(A, { d: D, weg: true })))); wahr('Alter Datenstand wird genannt', /Im letzten Import nicht dabei/.test(t(m(A, s(D, { da: false, stand: '2027-01-01' })))));
}

/* 5. Lehren aus dem Handelsbuch */
{
  const k = (a, w) => ({ kauf: { datum: '2027-07-01', abloese: a }, prognose: { start: w, datum: '2027-07-01' } }), v = (a, w) => ({ kauf: { datum: '2025-07-01' }, verkauf: { datum: '2027-07-01', abloese: a, wert: w } }), e = E();
  gleich('Zwei Geschäfte reichen nicht', buchLehren([k(130, 100), k(140, 100)], [], e), []); const l = buchLehren([k(130, 100), k(140, 100), k(100, 100), v(90, 100), v(80, 100), v(85, 100)], [], e); nah('Aufschlag beim Kauf 30 %', l[0].ist, 30, .01); nah('Abschlag beim Verkauf 15 %', l[1].ist, 15, .01); wahr('Weiß, wie viele', l[0].n === 3 && l[1].n === 3);
}

(async () => {
  const e = E();
  for (const saat of [7, 27]) {
    const d = T.alles(2500, saat, 'Telstar'), I = [ausT('verein', T.D1, d.kader1), ausT('verein', T.D3, d.kader3), ausT('markt', T.D1, d.markt1), ausT('markt', T.D3, d.markt)], S = 'Saat ' + saat + ': ';
    /* Lernen */
    const L = await lerne(I, e); wahr(S + 'genug Vergleiche', L.n > 1500, L.n); wahr(S + 'Lernen aktiv', L.aktiv && L.grund === 'ok', L.grund); wahr(S + 'Fehler an fremden Spielern sinkt', L.fehlerNach <= L.fehlerVor, L.fehlerVor + ' → ' + L.fehlerNach); wahr(S + 'besser als Wert fortschreiben', L.fehlerNach < L.fehlerGleich); wahr(S + 'gelernte Werte plausibel', L.aufholen.v < L.aufholen.r && L.aufholen.r < L.aufholen.o && L.aufholen.r > 0 && L.aufholen.r < 1 && L.korrektur.every(k => Math.abs(k) < .7) && L.breiteV >= .85 && L.breiteV <= 3, JSON.stringify([L.aufholen, L.korrektur, L.breiteV]));
    wahr(S + 'Lernen verändert die Importe nicht', I.every(i => i.saetze.length && !('$' in i.saetze[0]))); wahr(S + 'Schlüssel stabil', L.schluessel === lernSchluessel(I, e) && L.schluessel !== lernSchluessel(I.slice(0, 3), e)); gleich(S + 'ein Marktimport reicht nicht', [(await lerne([I[0], I[1], I[3]], e)).grund, (await lerne([I[3]], e)).aktiv], ['import', false]);
    const wenig = [I[2], I[3]].map(i => Object.assign({}, i, { saetze: i.saetze.slice(0, 90) })), W = await lerne(wenig, e); wahr(S + 'mit wenigen Spielern nichts lernen', !W.aktiv, W.grund);
    const lade = async (lern, ee) => { const db = fuehreZusammen(I, ee || e); db.spieler.forEach(p => { p.deal = null; }); return berechne(db, ee || e, null, lern); }, K = await lade(L), K0 = await lade(L, Object.assign(E(), { lernen: false }));
    wahr(S + 'Schalter „Lernen aus“ wirkt', K.L === L && K0.L === null && K.markt.some((p, i) => p.$.proj && K0.markt[i].$.proj && Math.abs(p.$.proj[0].r - K0.markt[i].$.proj[0].r) > 1)); wahr(S + 'Fälle bleiben geordnet', K.markt.every(p => !p.$.proj || p.$.proj.every(q => q.v <= q.r + 1 && q.r <= q.o + 1)));
    for (const p of K.markt.filter(p => !p.$.vereinslos && !d.markt.some(s => s.uid === p.uid && !s.frei)).slice(0, 5)) fehler.push(S + 'vereinslos nicht erkannt: ' + p.name);

    /* Planer an ganzen Kadern */
    const vorher = K.markt.map(p => p.$.u.urteil + p.$.k.preis + (p.$.sz ? p.$.sz.anteil : '')).join(), weg = K.eigene.filter(p => p.$.verkauf.status === 'JETZT VERKAUFEN' && p.$.verkauf.mindest).slice(0, 2).map(p => p.id), alle = [];
    for (const o of [{ anzahl: 4, verkauf: [] }, { anzahl: 2, verkauf: [], reserve: 50 }, { anzahl: 6, druecken: true, verkauf: weg }]) {
      const r = await einkaufsplan(K, o), n = S + JSON.stringify(o).slice(0, 40) + ' '; alle.push(r); const soll = e.transferbudget * (1 - (o.reserve || 0) / 100) + K.eigene.filter(p => o.verkauf.includes(p.id)).reduce((a, p) => a + p.$.verkauf.mindest, 0);
      nah(n + 'Budget samt Verkäufen', r.budget, soll); wahr(n + 'Kosten im Budget', r.kosten <= r.budget + 1, r.kosten + ' > ' + r.budget); wahr(n + 'Gehalt im Budget', r.gehalt <= r.gehaltFrei + 1); wahr(n + 'nicht zu viele', r.wahl.length <= o.anzahl); wahr(n + 'niemand doppelt, niemand Eigenes', new Set(r.wahl.map(q => q.p)).size === r.wahl.length && r.wahl.every(q => !q.p.eigen));
      wahr(n + 'alle kommen gemeinsam auf Spielzeit', r.wahl.every(q => q.szPlan.anteil * 100 >= e.minSpielzeit)); wahr(n + 'mindestens so gut wie der beste Einzelkauf', !r.einzeln || r.wert >= r.einzeln.wert - 1); wahr(n + 'Kosten je Spieler: Ablöse + Handgeld + Berater', r.wahl.every(q => Math.abs(q.kosten - (q.k.preis + q.k.handgeld + q.k.preis * e.berater / 100)) < 2 || q.p.deal)); wahr(n + 'Mindestgewinn bei jedem', r.wahl.every(q => q.k.best.r.mit >= e.mindestgewinn - 1)); if (!o.druecken) wahr(n + 'nichts gedrückt', r.wahl.every(q => !q.gedrueckt));
    }
    wahr(S + 'Plan gefunden', alle[0].wahl.length > 0); wahr(S + 'Planer verändert keine Bewertung', vorher === K.markt.map(p => p.$.u.urteil + p.$.k.preis + (p.$.sz ? p.$.sz.anteil : '')).join());
    /* Scouting */
    const sc = scoutListe(K).liste; wahr(S + 'Scouting nur bezahlbar, lohnend und mit Lücke', sc.every(q => q.p.$.k.preis <= e.transferbudget * e.budgetanteil / 100 && q.p.$.k.erwartet > 0 && q.luecke.length && q.o >= e.mindestgewinn)); wahr(S + 'Scouting sortiert', sc.every((q, i) => !i || sc[i - 1].note >= q.note));
    /* Leihe */
    const le = leihCheck(K); wahr(S + 'Leih-Check nur für junge Ersatzspieler', le.length > 0 && le.every(q => q.p.eigen && q.p.$.alter < 25 && q.anteil * 100 < e.minSpielzeit)); wahr(S + 'VERLEIHEN nur mit Vertrag und Gewinn', le.filter(q => q.rat === 'VERLEIHEN').every(q => q.plus > 0 && q.p.$.rest >= 1.5)); nah(S + 'Leihe bringt = Unterschied', le[0].plus, le[0].weg.r - le[0].heim.r);
    /* Kaderplan */
    const kp = kaderplan(K, {}), r = K.stichtag; wahr(S + 'elf Plätze, vier Zeitpunkte', kp.zeilen.length === 11 && kp.zeilen.every(z => z.felder.length === 4));
    for (let h = 0; h < 4; h++) { const l = kp.zeilen.map(z => z.felder[h]).filter(Boolean); wahr(S + 'Jahr ' + h + ': niemand spielt doppelt', new Set(l.map(q => q.p)).size === l.length); if (h) wahr(S + 'Jahr ' + h + ': nur mit Vertrag und unter 31', l.every(q => !q.p.vertrag || q.p.vertrag > plusJahre(r, h)) && l.every(q => q.p.$.alter + h < PLAN_ALTER)); }
    wahr(S + 'Lücken stimmen mit der Tabelle', kp.luecken.every(q => kp.zeilen.some(z => z.s.typ === q.typ && (q.faellt ? z.felder[q.h] && z.felder[q.h].L < q.faellt[1] + 1 : !z.felder[q.h]))) && kp.luecken.every(q => !q.faellt || q.faellt[0] - q.faellt[1] >= PLAN_ABFALL) && kp.zeilen.every(z => z.felder.every(Boolean) || kp.luecken.some(q => q.typ === z.s.typ && !q.faellt))); const ov = kaderplan(K, { ohneVerkauf: true }); wahr(S + 'ohne Verkaufskandidaten', ov.zeilen.every(z => z.felder.every(f => !f || f.p.$.verkauf.status !== 'JETZT VERKAUFEN')));
    /* Merkliste: Stände */
    const p = K.markt.find(q => q.$.k.best), merk = { [p.id]: { id: p.id, name: p.name, ziel: null, staende: [merkStand(K, p)] }, weg: { id: 'weg', name: 'Weg', ziel: null, staende: [] } }; merkPflege(merk, K); merkPflege(merk, K); wahr(S + 'je Datenstand nur ein Eintrag', merk[p.id].staende.length === 1 && merk.weg.staende[0].weg === true);
    console.log(S + 'Fehler ' + Math.round(L.fehlerVor * 100) + ' → ' + Math.round(L.fehlerNach * 100) + ' %, Plan ' + alle.map(q => q.wahl.length + ' für ' + geld(q.kosten) + ' = ' + geldV(q.wert)).join(' | '));
  }
  console.log('\nTeil C:', ok, 'Prüfungen bestanden,', fehler.length, 'Fehler'); for (const f of [...new Set(fehler)].slice(0, 25)) console.log('  ✗', f); process.exit(fehler.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
