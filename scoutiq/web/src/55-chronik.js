/* ===================================================================
   55 · CHRONIK und ERFOLGE: deine Zeit im Verein, erzählt aus allen geladenen Ständen
   =================================================================== */
const betragVon = w => typeof w === 'number' ? w : Array.isArray(w) ? mitte(w) : null;
/* Ein Eintrag je Stand, ältester zuerst. Leihspieler zählen beim Wert nicht mit */
function chronik() {
  const l = App.kaderAlt.slice().sort((a, b) => a.datum < b.datum ? -1 : 1), E = [];
  l.forEach((k, j) => {
    const vor = l[j - 1], da = k.saetze.filter(d => !d.leihe), alter = k.saetze.map(d => d.alter).filter(a => a != null), alt = vor ? new Set(vor.saetze.map(d => String(d.uid)).concat((vor.jugend || []).map(String))) : null, jetzt = new Set(k.saetze.map(d => String(d.uid)).concat((k.jugend || []).map(String)));
    E.push({ d: k.datum, n: k.saetze.length, wert: da.reduce((a, d) => a + (betragVon(d.wert) || 0), 0), gehalt: k.saetze.reduce((a, d) => a + (betragVon(d.gehalt) || 0), 0), alter: alter.length ? schnitt(alter) : null, top: da.filter(d => betragVon(d.wert) > 0).sort((a, b) => betragVon(b.wert) - betragVon(a.wert))[0] || null, zu: alt ? k.saetze.filter(d => !alt.has(String(d.uid))) : [], ab: vor ? vor.saetze.filter(d => !jetzt.has(String(d.uid))) : [] });
  }); return E;
}
/* Wer war einmal bei mir und ist es nicht mehr? Verglichen wird der Preis (oder der letzte Marktwert bei mir) mit heute */
Object.assign(URTEIL_ART, { 'GUT GETROFFEN': ['g', 'ja'], 'ZU FRÜH WEG': ['r', 'pfeil'], 'ETWA GLEICH': ['n', 'halt'] });
function ehemalige() {
  const P = App.paket, M = new Map(); if (!P) return []; for (const k of App.kaderAlt) for (const d of k.saetze) if (!d.leihe) M.set(String(d.uid), { d, datum: k.datum }); const l = [];
  for (const [u, q] of M) { const i = P.platz(+u); if (i >= 0 && P.mein(i) || q.datum >= P.datum) continue; const b = App.buch.filter(b => b.spielerId === 'u' + u && b.verkauf && b.verkauf.abloese != null).pop(), basis = b ? b.verkauf.abloese : betragVon(q.d.wert), heute = i < 0 ? null : P.wert(i), f = basis > 0 && heute != null ? heute / basis - 1 : null; l.push({ u, i, name: q.d.name, seit: q.datum, basis, verkauft: !!b, heute, d: f == null ? null : heute - basis, f, urteil: f == null ? null : f > .25 && heute - basis > 2e4 ? 'ZU FRÜH WEG' : f < -.1 ? 'GUT GETROFFEN' : 'ETWA GLEICH' }); }
  return l.sort((a, b) => Math.abs(nz(b.d)) - Math.abs(nz(a.d)));
}
function linienBild(o) {
  const p = o.punkte; return grafik({ titel: o.titel, unter: o.unter, fazit: o.fazit, hoehe: b => b < 480 ? 240 : 280, tabelle: () => tabelle(['Datum', { t: o.yName, z: 1 }], p.map(q => [datumText(q.d), o.fmt(q.v)])),
    male(svg, b, ho) {
      const l = 78, r = 20, t = 14, u = 30, t0 = Date.parse(p[0].d), t1 = Date.parse(p[p.length - 1].d), max = Math.max(...p.map(q => q.v)) * 1.1 || 1, fx = d => l + (t1 > t0 ? (Date.parse(d) - t0) / (t1 - t0) : .5) * (b - l - r), fy = v => ho - u - v / max * (ho - t - u);
      for (const v of schoeneTeilung(0, max, 4)) svg.append(sv('line', { x1: l, x2: b - r, y1: fy(v), y2: fy(v), stroke: v ? 'var(--gitter)' : 'var(--achse)' }), sv('text', { x: l - 8, y: fy(v) + 4, 'text-anchor': 'end' }, o.fmt(v)));
      let lx = -99; p.forEach((q, i) => { const x = fx(q.d), e = i === p.length - 1; if (x - lx < 78 || !e && fx(p[p.length - 1].d) - x < 78) return; lx = x; svg.append(sv('text', { x, y: ho - 8, 'text-anchor': i === 0 && p.length > 1 ? 'start' : e && p.length > 1 ? 'end' : 'middle' }, datumText(q.d))); });
      svg.append(sv('polyline', { points: p.map(q => fx(q.d) + ',' + fy(q.v)).join(' '), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round' })); const pts = p.map(q => { const px = fx(q.d), py = fy(q.v); svg.append(sv('circle', { cx: px, cy: py, r: 4.5, fill: 'var(--s1)', stroke: 'var(--chart)', 'stroke-width': 2 })); return { px, py, titel: datumText(q.d), tip: q.tip || [[o.yName, o.fmt(q.v)]] }; }); naheSchicht(svg, b, ho, pts);
    } });
}
function chronikAnsicht() {
  const l = chronik(), P = App.paket; if (!l.length) return h('section', { class: 'blatt leer' }, h('h2', null, 'Deine Chronik ist noch leer'), h('p', null, 'Sie beginnt, sobald du einen Verein trainierst und zum ersten Mal aus dem Spiel lädst.'));
  const a = l[0], b = l[l.length - 1], hoch = l.reduce((x, y) => y.wert > x.wert ? y : x), ex = ehemalige(), exD = ex.filter(q => q.d != null), sum = exD.reduce((s, q) => s + q.d, 0), namen = (m, n) => m.length ? liste(m.slice(0, n).map(d => d.name)) + (m.length > n ? ' und ' + (m.length - n) + ' weitere' : '') : null, frueh = exD.filter(q => q.urteil === 'ZU FRÜH WEG'), gut = exD.filter(q => q.urteil === 'GUT GETROFFEN');
  return [h('section', { class: 'blatt' }, h('h2', null, l.length === 1 ? 'Deine Chronik beginnt am ' + datumText(a.d) : b.wert >= a.wert ? 'Dein Kader ist heute ' + geld(b.wert - a.wert) + ' mehr wert als am ' + datumText(a.d) : 'Dein Kader ist heute ' + geld(a.wert - b.wert) + ' weniger wert als am ' + datumText(a.d)), h('p', { class: 'leise' }, l.length === 1 ? 'Mit jedem weiteren Laden kommt ein Eintrag dazu.' : 'Erzählt aus ' + l.length + ' geladenen Ständen.'),
      h('div', { class: 'gitter3' }, kachel('Kaderwert heute', geld(b.wert), l.length > 1 && a.wert ? prozentV(b.wert / a.wert - 1) + ' seit dem Anfang' : null), kachel('Höchster Kaderwert', geld(hoch.wert), 'am ' + datumText(hoch.d)), kachel('Alter im Schnitt', b.alter == null ? '–' : komma(b.alter, 1), l.length > 1 && a.alter != null ? 'am Anfang ' + komma(a.alter, 1) : null), kachel('Wertvollster Spieler', b.top ? geld(betragVon(b.top.wert)) : '–', b.top ? b.top.name : null))),
    l.length > 1 ? h('section', { class: 'blatt' }, linienBild({ titel: 'Kaderwert über die Zeit', unter: 'Marktwerte aller Spieler, die dir gehören', yName: 'Kaderwert', fmt: geld, punkte: l.map(q => ({ d: q.d, v: q.wert, tip: [['Kaderwert', geld(q.wert)], ['Spieler', zahl(q.n)], ['Alter im Schnitt', q.alter == null ? '–' : komma(q.alter, 1)]] })), fazit: (hoch === b ? 'So wertvoll wie heute war dein Kader noch nie. ' : 'Am wertvollsten war dein Kader am ' + datumText(hoch.d) + '. ') + (b.top ? 'Am meisten steckt zurzeit in ' + b.top.name + '.' : '') })) : null,
    P && ex.length ? h('section', { class: 'blatt', id: 'ehemalige' }, h('h3', null, 'Was wurde aus ihnen?'), h('p', { class: 'leise' }, exD.length ? (sum > 0 ? 'Deine ehemaligen Spieler sind heute zusammen ' + geld(sum) + ' mehr wert als bei ihrem Abschied. ' : sum < 0 ? 'Deine ehemaligen Spieler sind heute zusammen ' + geld(-sum) + ' weniger wert als bei ihrem Abschied. ' : '') + (gut.length || frueh.length ? 'Gut getroffen: ' + gut.length + ', zu früh weg: ' + frueh.length + '.' : '') : 'Zu ihnen fehlen Marktwerte.'),
      tabelle(['Spieler', 'Heute bei', { t: 'Beim Abschied', z: 1 }, { t: 'Heute', z: 1 }, { t: 'Unterschied', z: 1 }, 'Zeitpunkt'], ex.slice(0, 25).map(q => ({ klick: q.i >= 0 ? () => oeffneSpieler(spielerZu('u' + q.u)) : null, z: [h('div', null, h('strong', null, q.name), h('div', { class: 'klein leise' }, 'zuletzt bei dir am ' + datumText(q.seit))), q.i < 0 ? h('span', { class: 'leise' }, 'nicht mehr im Spiel') : P.verein(q.i) || h('span', { class: 'leise' }, 'vereinslos'), q.basis == null ? '–' : h('div', null, geld(q.basis), h('div', { class: 'klein leise' }, q.verkauft ? 'Verkaufspreis' : 'Marktwert')), q.heute == null ? '–' : geld(q.heute), q.d == null ? '–' : farbig(q.d), q.urteil ? stempel(q.urteil) : '–'] }))), ex.length > 25 ? h('p', { class: 'klein leise' }, 'Gezeigt werden die 25 mit dem größten Unterschied von ' + ex.length + '.') : null, h('p', { class: 'klein leise' }, 'Trägst du Verkäufe ins Handelsbuch ein, zählt hier der echte Verkaufspreis.')) : null,
    h('section', { class: 'blatt' }, h('h3', null, 'Stand für Stand'), h('ol', { class: 'zeitleiste' }, l.slice().reverse().map((q, j, R) => { const v = R[j + 1]; return h('li', null, h('b', null, datumText(q.d)), h('span', null, 'Kaderwert ' + geld(q.wert), v ? [' (', farbig(q.wert - v.wert), ')'] : null, ' · ' + q.n + ' Spieler' + (q.alter == null ? '' : ' · ' + komma(q.alter, 1) + ' Jahre im Schnitt')), q.zu.length ? h('span', null, h('strong', null, 'Neu: '), namen(q.zu, 6)) : null, q.ab.length ? h('span', null, h('strong', null, 'Weg: '), namen(q.ab, 6)) : null, !v && l.length > 1 ? h('span', { class: 'leise' }, 'Hier fängt deine Chronik an.') : null); })))];
}

/* ---------- Erfolge ---------- */
/* [Stand heute, Ziel, Schreibweise, weniger ist besser, Anfang der Skala]. Jeder Erfolg wird aus echten Daten geprüft. „ist“ null: noch nicht prüfbar. Einmal erreicht, bleibt er */
function erfolgDaten() {
  const K = App.K, P = App.paket, B = App.buch.filter(b => b.verkauf).map(b => ({ b, r: rechneBuch(b) })).filter(q => q.r.ohne != null).sort((x, y) => (x.b.verkauf.datum || '') < (y.b.verkauf.datum || '') ? -1 : 1), da = K && !K.leer && K.eigene.length && P && P.klub, S = da ? K.eigene.filter(p => !p.pseudo) : [], l = chronik(); let reihe = 0, best = 0; for (const q of B) { reihe = q.r.ohne > 0 ? reihe + 1 : 0; best = Math.max(best, reihe); }
  const viel = B.filter(q => q.r.ein >= 1e4).map(q => q.r.wert / q.r.ein), pr = App.buch.map(rechneBuch).filter(r => r.prog && r.ist).map(r => Math.abs(r.ist / r.prog - 1)), elf = da ? [...K.elf.besetzt.values()] : [], erst = new Map(); for (const k of App.kaderAlt.slice().sort((a, b) => a.datum < b.datum ? -1 : 1)) for (const d of k.saetze) if (!erst.has(String(d.uid)) && betragVon(d.wert) >= 5e4) erst.set(String(d.uid), betragVon(d.wert));
  const geh = da ? S.map(gehaltsCheck).filter(r => r.urteil) : [], bl = App.blind || { n: 0, treffer: 0 };
  return { B, gewinn: B.reduce((a, q) => a + q.r.ohne, 0), reihe: best, mal: viel.length ? Math.max(...viel) : null, frei: Math.max(0, ...B.filter(q => q.b.kauf.abloese === 0).map(q => q.r.wert)), pr, elf, jung: elf.length === 11 && elf.every(p => p.$.alter != null) ? schnitt(elf.map(p => p.$.alter)) : null, bald: elf.length === 11 && elf.every(p => p.leihe || p.$.rest != null) ? elf.filter(p => !p.leihe && p.$.rest <= 1).length : null, l, mehr: l.length > 1 && l[0].wert > 0 ? l[l.length - 1].wert / l[0].wert : null, roh: Math.max(0, ...S.map(p => { const w = erst.get(p.uid); return w && p.$.wert ? p.$.wert / w : 0; })), talente: da ? S.filter(p => { const i = P.platz(p.id); return i >= 0 && !p.leihe && ['Wunderkind', 'Großes Talent'].includes(Talent.stufe(i)) && P.S.alter[i] <= WUNDER_BIS; }).length : null, geh, teuer: geh.filter(r => r.urteil === 'ZU TEUER').length, bl, tp: App.tipps && App.tipps.n >= 0 ? App.tipps : { n: 0 } };
}
const mal_ = x => (x % 1 ? komma(x, 1) : x) + '-fach', ERFOLGE = [
  ['handel1', 'Erster Handel', 'Trage den ersten Verkauf mit Kaufpreis ins Handelsbuch ein.', d => [d.B.length, 1]],
  ['handel10', 'Stammgast auf dem Markt', 'Schließe zehn Geschäfte ab.', d => [d.B.length, 10]],
  ['plus1', 'Erste Million', 'Mach zusammen €1 Mio. Gewinn mit Verkäufen.', d => [d.gewinn, 1e6, geld]],
  ['plus10', 'Zweistellig', 'Mach zusammen €10 Mio. Gewinn.', d => [d.gewinn, 1e7, geld]],
  ['plus50', 'Geldmaschine', 'Mach zusammen €50 Mio. Gewinn.', d => [d.gewinn, 5e7, geld]],
  ['doppelt', 'Verdoppelt', 'Verkaufe jemanden für das Doppelte deines Einsatzes.', d => [d.mal, 2, mal_, 0, 1]],
  ['fuenf', 'Verfünffacht', 'Verkaufe jemanden für das Fünffache deines Einsatzes.', d => [d.mal, 5, mal_, 0, 1]],
  ['nichts', 'Aus dem Nichts', 'Hol jemanden ohne Ablöse und verkaufe ihn für mindestens €500 Tsd.', d => [d.frei, 5e5, geld]],
  ['serie', 'Lauf', 'Mach fünf Verkäufe hintereinander mit Gewinn.', d => [d.reihe, 5]],
  ['kader2', 'Doppelt so wertvoll', 'Verdopple den Kaderwert seit deinem ersten Stand.', d => [d.mehr, 2, mal_, 0, 1]],
  ['rohdiamant', 'Rohdiamant', 'Verdreifache den Marktwert eines Spielers, seit er bei dir ist.', d => [d.roh || null, 3, mal_, 0, 1]],
  ['schmiede', 'Talentschmiede', 'Hab drei Wunderkinder oder große Talente im Kader.', d => [d.talente, 3]],
  ['jung', 'Jugend forscht', 'Deine erste Elf ist im Schnitt höchstens 23 Jahre alt.', d => [d.jung, 23, x => komma(x, 1) + ' Jahre', 1]],
  ['gehalt', 'Gehaltsfuchs', 'Kein Spieler verdient mehr als üblich, bei mindestens 15 geprüften.', d => [d.geh.length < 15 ? null : d.teuer, 0, x => mehrzahl(x, 'Spieler zu teuer', 'Spieler zu teuer'), 1]],
  ['vertrag', 'Vorausschauend', 'Bei keinem Stammspieler endet der Vertrag in den nächsten zwölf Monaten.', d => [d.bald, 0, x => mehrzahl(x, 'Vertrag endet bald', 'Verträge enden bald'), 1]],
  ['prognose', 'Treffsicher', 'Bei fünf Geschäften liegt die Prognose im Mittel höchstens 20 % daneben.', d => [d.pr.length < 5 ? null : median(d.pr) * 100, 20, x => zahl(x) + ' % daneben', 1]],
  ['auge', 'Scouting-Auge', 'Liege beim Blind-Scouting nach 20 Runden mindestens zu 65 % richtig.', d => [d.bl.n < 20 ? null : 100 * d.bl.treffer / d.bl.n, 65, x => zahl(x) + ' % richtig']],
  ['tipp', 'Schlauer als die Maschine', 'Liege im Tippspiel nach 20 gewerteten Tipps vor ScoutIQ.', d => [d.tp.n < 20 ? null : d.tp.ich - d.tp.sq, 1, x => mehrzahl(x, 'Tipp', 'Tipps') + ' vor ScoutIQ']],
  ['treu', 'Chronist', 'Lade zehn verschiedene Stände aus dem Spiel.', d => [d.l.length, 10]]
];
const erfolgErreicht = ([ist, soll, , kleiner]) => ist != null && !isNaN(ist) && (kleiner ? ist <= soll : ist >= soll);
/* Trägt neu erreichte Erfolge mit Datum ein und meldet sie */
function pruefeErfolge() {
  if (!App.erfolge || !App.K || App.K.leer || App.laeuft || !App.paket) return []; let d; try { d = erfolgDaten(); } catch (e) { console.warn(e); return []; } const neu = ERFOLGE.filter(e => !App.erfolge[e[0]] && erfolgErreicht(e[3](d))); if (!neu.length) return neu;
  for (const e of neu) App.erfolge[e[0]] = App.paket.datum; Speicher.schreib('erfolge', App.erfolge); melde(neu.length === 1 ? 'Neuer Erfolg: ' + neu[0][1] + '.' : neu.length + ' neue Erfolge: ' + liste(neu.slice(0, 3).map(e => e[1])) + (neu.length > 3 ? ' …' : '') + '.'); return neu;
}
function erfolgAnsicht() {
  pruefeErfolge(); const d = App.K && !App.K.leer ? erfolgDaten() : null, l = ERFOLGE.map(e => ({ e, am: (App.erfolge || {})[e[0]], w: d ? e[3](d) : [null, 1] })), da = l.filter(q => q.am), teil = q => { const [ist, soll, , kleiner, ab = 0] = q.w; return ist == null || isNaN(ist) || kleiner ? null : klemme((ist - ab) / (soll - ab), 0, 1); }, nah = l.filter(q => !q.am && teil(q) != null).sort((a, b) => teil(b) - teil(a))[0];
  return [h('section', { class: 'blatt' }, h('h2', null, da.length + ' von ' + l.length + ' Erfolgen erreicht'), h('p', { class: 'leise' }, 'Erfolge kommen aus deinen echten Daten: Handelsbuch, Kader und Stände. Einmal erreicht, bleiben sie.' + (nah && teil(nah) > 0 ? ' Am nächsten dran bist du bei „' + nah.e[1] + '“.' : ''))),
    h('div', { class: 'erfolge' }, l.sort((a, b) => !!b.am - !!a.am).map(q => { const [ist, , f, kleiner] = q.w, t = teil(q), fm = f || zahl; return h('section', { class: 'blatt erfolg' + (q.am ? ' da' : '') }, zeichen('stern', q.am ? 'var(--mittelF)' : 'var(--linie2)', 30, q.am), h('div', null, h('h3', null, q.e[1]), h('p', { class: 'klein' }, q.e[2]), q.am ? h('p', { class: 'klein gut' }, 'Erreicht am ' + datumText(q.am)) : t == null ? h('p', { class: 'klein leise' }, ist == null || isNaN(ist) ? 'Noch nicht prüfbar' : 'Heute: ' + fm(ist)) : [h('div', { class: 'spur klein', role: 'img', 'aria-label': prozent(t) }, h('i', { style: 'width:' + Math.round(t * 100) + '%' })), h('p', { class: 'klein leise' }, 'Heute: ' + fm(Math.max(0, ist)) + ' von ' + fm(q.w[1]))])); }))];
}
