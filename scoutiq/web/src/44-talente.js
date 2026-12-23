/* ===================================================================
   44 · TALENTE: Wunderkinder, neue Gesichter, meine Talente, Talentschmieden
   =================================================================== */
const TL = App.talente = { sub: 'wunder', welt: false, pos: '', aMax: 21, stufe: '', ort: null, sicht: 'tabelle', sort: { k: 'talent', r: -1 }, nach: 'verein' };
const TALENT_LEER = { pos: '', aMax: 21, stufe: '', ort: null };
function bereichTalente() {
  return [reiter([['wunder', 'Wunderkinder'], ['neu', 'Neue Gesichter', TL.sub === 'neu' ? 0 : neueTalente()], ['meine', 'Meine Talente'], ['orte', 'Talentschmieden'], ['elf', 'Traumelf']], TL.sub, v => { TL.sub = v; TL.ort = null; zeichne(); }, 'Talente'),
    { wunder: wunderAnsicht, neu: neueAnsicht, meine: meineTalente, orte: schmiedenAnsicht, elf: elfAnsicht }[TL.sub]()];
}
const besitzVerein = i => { const P = App.paket; return P.geliehen(i) ? P.besitzer(i) : P.verein(i); };
const spanne = p => p ? komma(p[p.length - 1].v, 1) + ' bis ' + komma(p[p.length - 1].o, 1) : '';
const talentStempel = s => s ? stempel(s) : h('span', { class: 'leise klein' }, '–');
const zurZeile = (i, tab) => { App.blattWunsch = tab || 'talent'; oeffneSpieler(spielerZu(App.paket.id(i))); };
const mehrzahl = (n, eins, viele) => zahl(n) + ' ' + (n === 1 ? eins : viele);

/* ---------- Tabelle für Finder und neue Gesichter ---------- */
function talentTabelle(menge) {
  const P = App.paket, S = TL.sort, schmal = matchMedia('(max-width:760px)').matches, knapp = matchMedia('(max-width:1000px)').matches, unter = i => [knapp ? P.posText(i) : null, P.verein(i) || 'vereinslos', P.liga(i)].filter(Boolean).join(' · ');
  const zwei = (a, b, art) => [h('div', { class: art || '' }, a), b ? h('div', { class: 'u' }, b) : null];
  const spalten = [
    { k: 'talent', t: 'Talent', breite: '64px', schmal: '44px', hilfe: 'Talentwert von 0 bis 100', wert: i => Talent.wert(i), zelle: i => [h('b', { class: 'tzahl' }, zahl(Talent.wert(i))), schmal ? null : streifen(Talent.wert(i))] },
    { k: 'name', t: 'Spieler', breite: 'minmax(130px,2fr)', schmal: 'minmax(0,1fr)', wert: i => P.name[i], zelle: i => schmal ? [h('div', { class: 'n' }, P.name[i]), h('div', { class: 'u' }, [P.posText(i), P.alter(i) + ' J.', P.verein(i) || 'vereinslos'].join(' · ')), Talent.stufe(i) ? h('div', { class: 'klein', style: 'font-weight:600' }, Talent.stufe(i)) : null] : zwei(h('span', { class: 'n' }, P.name[i]), unter(i)) },
    { k: 'pos', t: 'Position', breite: 'minmax(84px,.8fr)', hm: 1, wert: i => P.haupt[i], zelle: i => P.posText(i) },
    { k: 'alter', t: 'Alter', breite: '52px', z: 1, hm: 1, wert: i => P.S.alter[i], zelle: i => P.alter(i) },
    { k: 'stufe', t: 'Einstufung', breite: '142px', hm: 1, hilfe: 'Nach seinem Platz unter Gleichaltrigen auf seiner Position', wert: i => -(Talent.rang(i) || { platz: 1e9 }).platz, zelle: i => { const r = Talent.rang(i); return zwei(talentStempel(Talent.stufe(i)), r ? 'Platz ' + zahl(r.platz) + ' von ' + zahl(r.von) : null); } },
    { k: 'heute', t: 'Heute', breite: '60px', z: 1, hm: 1, hilfe: 'Eignung in seiner besten Rolle, 1 bis 20', wert: i => Talent.eignung(i), zelle: i => komma(Talent.eignung(i), 1) },
    { k: 'mit24', t: 'Mit 24', breite: '104px', schmal: '62px', z: 1, hilfe: 'Prognose der Eignung mit 24 Jahren, realistisch. Darunter vorsichtig bis optimistisch', wert: i => Talent.mit24(i), zelle: i => zwei(isNaN(Talent.mit24(i)) ? '–' : h('b', null, komma(Talent.mit24(i), 1)), schmal ? null : spanne(Talent.prognose(i))) },
    { k: 'wert', t: 'Marktwert', breite: '112px', schmal: '84px', z: 1, wert: i => P.S.wert[i], zelle: i => zwei(P.wert(i) == null ? '–' : geld(P.wert(i)), P.S.verein[i] === 0 ? 'vereinslos' : machbar(i) ? 'machbar' : null) }
  ].filter(q => !knapp || schmal || !['pos', 'heute'].includes(q.k));
  const tab = grosseTabelle({ spalten, sort: S, klick: i => zurZeile(i), aufSort: k => { if (S.k === k) S.r *= -1; else { S.k = k; S.r = ['name', 'pos', 'alter'].includes(k) ? 1 : -1; } setze(menge, true); } });
  tab.el.classList.add('ttab');
  function setze(l, obenan) { menge = l; const s = spalten.find(q => q.k === S.k) || spalten[0], w = new Map(l.map(i => [i, s.wert(i)])); tab.setze(l.slice().sort((a, b) => { const x = w.get(a), y = w.get(b); if (typeof x === 'string') return S.r * x.localeCompare(y, 'de'); const nx = isNaN(x), ny = isNaN(y); return nx || ny ? nx - ny : x === y ? Talent.wert(b) - Talent.wert(a) : S.r * (x - y); }), obenan); }
  setTimeout(() => setze(menge)); return { el: tab.el, setze };
}
function talentFilter(l) {
  const P = App.paket, st = TALENT_STUFEN.findIndex(s => s[0] === TL.stufe), b = TL.pos === '' ? 0 : 1 << +TL.pos | (+TL.pos === 3 ? 2 : 0);
  return l.filter(i => P.S.alter[i] <= TL.aMax && !P.mein(i) && (!b || P.posBits[i] & b) && (st < 0 || TALENT_STUFEN.findIndex(s => s[0] === Talent.stufe(i)) + 1 && TALENT_STUFEN.findIndex(s => s[0] === Talent.stufe(i)) <= st) && (!TL.ort || ortVon(i, TL.ort.art) === TL.ort.name) && (TL.welt || machbar(i)));
}
const ortVon = (i, art) => art === 'verein' ? besitzVerein(i) : art === 'liga' ? App.paket.liga(i) : App.paket.nation(i);
function talentRegler(neu, bis) {
  return h('div', { class: 'filter tfilter' }, feldBox('Position', auswahl('t_pos', [['', 'Alle']].concat(POS_LANG.map((n, j) => [j, n]).filter(([j]) => j !== 1)), TL.pos, v => { TL.pos = v; neu(); })),
    feldBox('Alter höchstens', auswahl('t_alter', [15, 16, 17, 18, 19, 20, 21].filter(a => a <= (bis || 21)).map(a => [a, a + ' Jahre']), Math.min(TL.aMax, bis || 21), v => { TL.aMax = +v; neu(); })),
    feldBox('Einstufung', auswahl('t_stufe', [['', 'Alle'], ['Talent', 'mindestens Talent'], ['Großes Talent', 'mindestens großes Talent'], ['Wunderkind', 'nur Wunderkinder']], TL.stufe, v => { TL.stufe = v; neu(); })));
}
const weltWahl = () => segment([[false, 'Für mich machbar'], [true, 'Ganze Welt']], TL.welt, v => { TL.welt = v; zeichne(); }, 'Auswahl');
const machbarText = () => 'Machbar heißt: Er kostet höchstens ' + geld(App.E.transferbudget * App.E.budgetanteil / 100) + ' und passt mit Marktwert und Gehalt zu deinem Kader.';

/* ---------- Wunderkinder ---------- */
function wunderAnsicht() {
  const P = App.paket, alle = Talent.liste(), titel = h('h2'), box = h('div', { class: 'teile' }), wo = TL.ort ? ' ' + (TL.ort.art === 'nation' ? 'aus ' : TL.ort.art === 'liga' ? 'in der ' : 'bei ') + TL.ort.name : ''; let tab = null;
  if (!alle.length) return h('section', { class: 'blatt leer' }, h('h2', null, 'Keine jungen Spieler gefunden'), h('p', null, 'In den geladenen Daten steht niemand bis 21 Jahre mit lesbaren Attributen.'));
  const neu = () => {
    const l = talentFilter(alle), n = s => l.filter(i => Talent.stufe(i) === s).length, w = n('Wunderkind'), g = n('Großes Talent');
    leere(titel).append(!l.length ? 'Niemand passt zu dieser Auswahl' : w ? mehrzahl(w, 'Wunderkind', 'Wunderkinder') + (g ? ' und ' + mehrzahl(g, 'großes Talent', 'große Talente') : '') + (TL.welt ? wo : wo + ' für dich') : g ? mehrzahl(g, 'großes Talent', 'große Talente') + (TL.welt ? wo : wo + ' für dich') : n('Talent') ? 'Kein Wunderkind' + wo + (TL.welt ? '' : ' in Reichweite') + ', aber ' + mehrzahl(n('Talent'), 'Talent', 'Talente') : mehrzahl(l.length, 'junger Spieler', 'junge Spieler') + wo);
    if (!l.length) { leere(box).append(h('section', { class: 'blatt leer' }, h('p', null, TL.welt ? 'Lockere einen Filter.' : 'Lockere einen Filter oder schau dir die ganze Welt an.'), TL.welt ? knopf('Filter zurücksetzen', () => { Object.assign(TL, TALENT_LEER); zeichne(); }) : knopf('Ganze Welt zeigen', () => { TL.welt = true; zeichne(); }))); tab = null; return; }
    if (TL.sicht === 'karte') { tab = null; leere(box).append(h('section', { class: 'blatt' }, talentKarte(l))); return; }
    if (!tab) { tab = talentTabelle(l); leere(box).append(tab.el); } else tab.setze(l, true);
  };
  neu();
  return [h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, titel, weltWahl()), h('p', { class: 'leise' }, 'Spieler bis 21, verglichen mit allen Gleichaltrigen auf ihrer Position. ' + (TL.welt ? '' : machbarText())),
    TL.ort ? h('div', { class: 'marken' }, marke(TL.ort.name, () => { TL.ort = null; zeichne(); })) : null, talentRegler(neu), h('div', { class: 'reihe' }, segment([['tabelle', 'Tabelle'], ['karte', 'Preis gegen Zukunft']], TL.sicht, v => { TL.sicht = v; zeichne(); }, 'Darstellung'), h('button', { type: 'button', class: 'textknopf', onclick: () => talentImScout() }, 'Im Scout weiterfiltern'))), box, talentErklaerung()];
}
/* Preis gegen Zukunft: links oben stehen die günstigen mit der besten Prognose */
function talentKarte(l) {
  const P = App.paket, q = l.map(i => ({ i, x: preisZu(i), y: Talent.mit24(i) })).filter(q => q.x > 0 && !isNaN(q.y)).sort((a, b) => b.y - a.y).slice(0, 160), vorn = new Set(); let tief = Infinity; for (const p of q) if (p.x < tief * .7) { tief = p.x; if (vorn.size < 9) vorn.add(p.i); }
  const best = q.filter(p => vorn.has(p.i)), guenstig = best[best.length - 1];
  return streudiagramm({ titel: 'Preis gegen Zukunft', unter: 'Links oben sind die günstigen mit der besten Prognose. Gezeigt werden die besten ' + q.length + '. Doppelklick öffnet den Spieler.', punkte: q.map(p => ({ i: p.i, titel: P.name[p.i], kurz: kurzName(P.name[p.i]), x: p.x, y: p.y, stark: vorn.has(p.i), tip: [['Alter', P.alter(p.i)], ['Heute', komma(Talent.eignung(p.i), 1)], ['Mit 24', komma(p.y, 1)], ['Preis', geld(p.x)]] })), xName: 'Voraussichtlicher Preis', yName: 'Eignung mit 24', xf: geld, yf: v => komma(v, 1), logX: 1, hatStark: 1, klick: p => zurZeile(p.i),
    fazit: best.length > 1 ? 'Die beschrifteten Spieler schlägt niemand, der weniger kostet. ' + (guenstig ? P.name[guenstig.i] + ' ist mit ' + geld(guenstig.x) + ' der günstigste davon.' : '') : null });
}
function talentImScout() { SU.F = Object.assign(kopie(Scout.LEER), { aMax: TL.aMax, pos: TL.pos === '' ? [] : [+TL.pos] }); if (TL.ort) { if (TL.ort.art === 'verein') SU.F.text = TL.ort.name; else SU.F[TL.ort.art === 'liga' ? 'ligen' : 'nationen'] = [TL.ort.name]; } if (!TL.welt) SU.F.wMax = Math.round(App.E.transferbudget * App.E.budgetanteil / 100 / (1 + App.E.kaufaufschlag / 100)); SU.satz = 'talente'; SU.sort = { k: 'talent', r: -1 }; SU.sicht = 'tabelle'; SU.name = ''; Scout.alles = true; gehe('scout'); }

/* ---------- Erklärung mit änderbaren Gewichten ---------- */
const TALENT_TEILE = { p: ['Platz im Jahrgang', 'Platz 1 gibt 100 Punkte, jeder zehnfache Platz kostet 20: Platz 10 gibt 80, Platz 100 gibt 60'], f: ['Fortschritt', 'Rang seiner Verbesserung unter Gleichaltrigen, sobald ein Stand mindestens 60 Tage alt ist'], s: ['Spielpraxis', 'Rang seiner Minuten mal Ligastärke unter Gleichaltrigen'], e: ['Entschlossenheit', 'Das Attribut aus dem Spiel, 1 bis 20 mal 5'] };
function talentErklaerung() {
  const T = Talent.tempo(), prozentJ = t => 'nach drei Jahren von Platz 10 auf Platz ' + zahl(10 * Math.pow(2, 3 * t));
  return h('section', { class: 'blatt' }, klappe('So rechnet ScoutIQ', '', () => {
    const G = talentGewichte(), setz = k => v => { App.P.talentGew = Object.assign(talentGewichte(), { [k]: v == null ? 0 : v }); sichereProgramm(); Scout.zeitNeu(); nachEingabe(zeichne); };
    return h('div', { class: 'teile' }, h('p', null, 'Das verborgene Potenzial aus dem Spiel liest ScoutIQ nicht. Der Talentwert zeigt, wie weit ein Spieler für sein Alter ist. Er ist eine Schätzung, kein Versprechen.'),
      h('h4', null, 'Einstufung'), schritte(TALENT_STUFEN.map(([n, p, a]) => [n, 'Platz 1 bis ' + p + ' auf seiner Position im Jahrgang, höchstens ' + prozent(a) + ' davon'])),
      h('h4', null, 'Talentwert'), h('div', { class: 'filter breiter' }, Object.keys(TALENT_TEILE).map(k => feldBox(TALENT_TEILE[k][0] + ' (Gewicht)', zahlEingabe('tg_' + k, G[k], setz(k), { min: 0, max: 100 }), TALENT_TEILE[k][1]))), h('p', { class: 'klein leise' }, 'Fehlt ein Teil, zählt der Rest entsprechend mehr und die Datensicherheit sinkt.'), App.P.talentGew ? h('button', { type: 'button', class: 'textknopf', onclick: () => { App.P.talentGew = null; sichereProgramm(); Scout.zeitNeu(); zeichne(); } }, 'Auf Startwerte zurücksetzen') : null,
      h('h4', null, 'Prognose bis 24'), h('p', null, 'Ich nehme seinen Platz im Jahrgang und schaue, was heute die 23- bis 25-Jährigen auf dem entsprechenden Platz können. Weil andere ihn überholen, rutscht er dabei ab:'),
      schritte([['Vorsichtig', prozentJ(T.v)], ['Realistisch', prozentJ(T.r)], ['Optimistisch', 'er hält seinen Platz']]), h('p', { class: 'klein leise' }, T.gemessen ? 'Gemessen in deinem Spielstand an ' + zahl(T.gemessen) + ' Talenten seit dem ' + datumText(T.seit) + '.' : 'Das ist eine Annahme. Sobald ein geladener Stand rund ein Jahr alt ist, messe ich es in deinem Spielstand nach.'));
  }));
}

/* ---------- Neue Gesichter: seit dem letzten Laden dazugekommen ---------- */
function neueSeit() { const P = App.paket; if (!App.zeitDa || !P) return null; const z = App.zeit.filter(q => q.datum < P.datum).pop(); if (!z) return null; if (neueSeit.P === P && neueSeit.z === z) return neueSeit.e; const l = []; let n = 0; for (let i = 0; i < P.n; i++) if (zeitPlatz(z, P.uid(i)) < 0) { n++; if (P.S.alter[i] >= 0 && P.S.alter[i] <= 19) l.push(i); } neueSeit.P = P; neueSeit.z = z; return neueSeit.e = { seit: z.datum, l, alle: n, viele: n > P.n * .25 }; }
/* Zahl für das Menü: neue Wunderkinder und große Talente, bis du nachgesehen hast */
function neueTalente() { const k = karriere(), e = k && App.paket && k.talentGesehen !== App.paket.datum ? neueSeit() : null; return !e || e.viele ? 0 : e.l.filter(i => ['Wunderkind', 'Großes Talent'].includes(Talent.stufe(i))).length; }
function neueAnsicht() {
  const P = App.paket, e = neueSeit(), k = karriere(); if (!e) { const warte = !App.zeitDa && App.staende.length > 1; return h('section', { class: 'blatt leer' }, h('h2', null, warte ? 'Frühere Stände werden geladen' : 'Neue Gesichter sehe ich ab dem zweiten Laden'), h('p', null, warte ? 'Einen Moment noch.' : 'Lade nach ein paar Wochen im Spiel neu. Dann zeige ich dir alle Jugendspieler, die seitdem neu aufgetaucht sind. Am meisten kommen an den Jugendtagen im Frühjahr dazu.')); }
  if (k && k.talentGesehen !== P.datum) { k.talentGesehen = P.datum; sichereProgramm(); setTimeout(zeichneSeite); }
  const mein = e.l.filter(i => P.mein(i)).sort((a, b) => nz(Talent.wert(b)) - nz(Talent.wert(a))), box = h('div', { class: 'teile' }), andere = e.l.filter(i => !isNaN(Talent.wert(i))), titel = h('h2'); let tab = null;
  const neu = () => { const l = talentFilter(andere); leere(titel).append(l.length ? mehrzahl(l.length, 'neuer Jugendspieler', 'neue Jugendspieler') + ' seit dem ' + datumText(e.seit) : 'Keine neuen Jugendspieler in dieser Auswahl'); if (!l.length) { leere(box); tab = null; } else if (tab) tab.setze(l, true); else { tab = talentTabelle(l); leere(box).append(tab.el); } }; neu();
  return [h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, titel, weltWahl()), h('p', { class: 'leise' }, 'Spieler bis 19, die beim letzten Laden noch nicht dabei waren. ' + (TL.welt ? '' : machbarText())), e.viele ? h('p', { class: 'warn' }, zeichen('warn', 'var(--mittel)'), h('span', null, 'Insgesamt sind ' + zahl(e.alle) + ' Spieler neu. Wahrscheinlich hast du im Spiel weitere Ligen dazugenommen, dann sind viele davon nicht wirklich neu.')) : null, talentRegler(neu, 19)),
    mein.length ? h('section', { class: 'blatt' }, h('h3', null, 'Neu bei dir im Verein'), tabelle(['Spieler', { t: 'Alter', z: 1 }, 'Position', { t: 'Talent', z: 1 }, { t: 'Heute', z: 1 }, { t: 'Mit 24', z: 1 }, 'Einstufung'], mein.map(i => ({ klick: () => zurZeile(i), z: [h('strong', null, P.name[i]), P.alter(i), P.posText(i), isNaN(Talent.wert(i)) ? '–' : zahl(Talent.wert(i)), komma(Talent.eignung(i), 1), komma(Talent.mit24(i), 1), talentStempel(Talent.stufe(i))] })))) : null, box];
}

/* ---------- Meine Talente ---------- */
const SO_WEIT_TEXT = w => { const s = w.s, P = App.paket, n = s && s.i != null ? P.name[s.i] + ' (' + komma(s.e, 1) + ')' : '', j = w.jahre === 1 ? 'einem Jahr' : w.jahre + ' Jahren'; return { 'STAMMSPIELER': 'Er gehört schon zur Stammelf.', 'BEREIT': s.frei ? 'Auf seiner Position ist ein Platz frei.' : 'Er ist mindestens so gut wie ' + n + '.', 'BALD SO WEIT': 'In ' + j + ' auf dem Niveau von ' + n + '.', 'BRAUCHT ZEIT': 'In ' + j + ' auf dem Niveau von ' + n + '.', 'FRAGLICH': 'Nur im besten Fall erreicht er ' + n + ', in ' + j + '.', 'REICHT NICHT': 'Bis 24 kommt er nicht an ' + n + ' heran.', 'KEIN PLATZ': 'Seine Position gibt es in deiner Formation nicht.' }[w.art]; };
function talentTipp(i, w) {
  const P = App.paket, min = P.S.min[i], a = P.S.alter[i]; if (P.verliehen(i)) return 'Verliehen, ' + zahl(min) + ' Minuten.'; if (w.art === 'BEREIT') return min < 900 ? 'Gib ihm Einsätze.' : 'Er spielt schon regelmäßig.'; if (['BALD SO WEIT', 'BRAUCHT ZEIT', 'FRAGLICH'].includes(w.art)) return a >= 18 && min < 900 ? 'Eine Leihe mit viel Spielzeit würde ihm helfen.' : a < 18 ? 'Behalten und ausbilden.' : 'Behalten, er bekommt genug Minuten.'; if (w.art === 'REICHT NICHT') return a >= 19 ? 'Verkaufen oder ohne ihn planen.' : 'Noch abwarten, mit 19 entscheiden.'; return '';
}
function meineTalente() {
  const P = App.paket, K = App.K; if (!K.eigene.length) return ohneKader(); const l = Talent.liste().filter(i => P.mein(i)).map(i => ({ i, w: wannSoWeit(i), t: Talent.info(i) })).filter(q => q.w).sort((a, b) => b.t.wert - a.t.wert), n = a => l.filter(q => q.w.art === a).length;
  if (!l.length) return h('section', { class: 'blatt leer' }, h('h2', null, 'Bei dir spielt niemand unter 22'), h('p', null, 'Junge Spieler sind dein wichtigstes Kapital. Schau bei den Wunderkindern, wer zu dir passt.'), knopf('Zu den Wunderkindern', () => { TL.sub = 'wunder'; TL.welt = false; zeichne(); }, 'stark'));
  const b = n('BEREIT'), bald = n('BALD SO WEIT'), top = l[0];
  return [h('section', { class: 'blatt' }, h('h2', null, b ? mehrzahl(b, 'Talent ist', 'Talente sind') + ' bereit für die Stammelf' : bald ? mehrzahl(bald, 'Talent ist', 'Talente sind') + ' in höchstens zwei Jahren so weit' : 'Zurzeit ist keins deiner Talente nah an der Stammelf'), h('p', { class: 'leise' }, 'Alle bis 21, auch Jugend und Verliehene. Maßstab ist dein schwächster Stammspieler auf der Position. Verglichen wird die Eignung von 1 bis 20.'),
    h('div', { class: 'gitter3' }, kachel('Bestes Talent', zahl(top.t.wert), P.name[top.i]), kachel('Spielen schon', n('STAMMSPIELER'), 'in deiner Stammelf'), kachel('Bereit', b, 'so gut wie dein Stammspieler'), kachel('Reicht nicht', n('REICHT NICHT'), 'bis 24 kein Stammspieler'))),
  h('section', { class: 'blatt' }, tabelle(['Spieler', { t: 'Alter', z: 1 }, { t: 'Talent', z: 1 }, { t: 'Heute', z: 1 }, { t: 'Mit 24', z: 1 }, 'Wann so weit?', 'Was tun?'], l.map(q => ({ klick: () => zurZeile(q.i), z: [[h('strong', null, P.name[q.i]), h('div', { class: 'klein leise' }, [P.posText(q.i), P.verliehen(q.i) ? 'verliehen an ' + P.verein(q.i) : JUGEND.test(P.team(q.i)) ? 'Jugend' : null].filter(Boolean).join(' · '))], P.alter(q.i), zahl(q.t.wert), komma(q.t.e, 1), q.t.prognose ? komma(q.t.prognose[q.t.prognose.length - 1].r, 1) : '–', [stempel(q.w.art), h('div', { class: 'klein leise tgrund' }, SO_WEIT_TEXT(q.w))], h('span', { class: 'klein' }, talentTipp(q.i, q.w) || '–')] }))))];
}

/* ---------- Talentschmieden: Vereine, Ligen, Nationen ---------- */
function schmiedenAnsicht() {
  const P = App.paket, art = TL.nach, M = new Map(), jung = Talent.liste();
  for (const i of jung) { const n = ortVon(i, art); if (!n) continue; let o = M.get(n); if (!o) M.set(n, o = { n, jung: 0, s: [0, 0, 0], l: [], bank: 0 }); o.jung++; const s = TALENT_STUFEN.findIndex(x => x[0] === Talent.stufe(i)); if (s < 0) continue; o.s[s]++; o.l.push(i); if (P.S.min[i] < 450) o.bank++; }
  const l = [...M.values()].filter(o => o.l.length).sort((a, b) => b.s[0] - a.s[0] || b.s[1] - a.s[1] || b.s[2] - a.s[2]), top = l[0], wort = { verein: 'Verein', liga: 'Liga', nation: 'Nation' }[art], ist = !!top && jung.filter(i => P.S.min[i] >= 450).length > jung.length * .1;
  return [h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, top ? 'Die meisten Wunderkinder: ' + top.n : 'Keine Talente gefunden'), segment([['verein', 'Vereine'], ['liga', 'Ligen'], ['nation', 'Nationen']], art, v => { TL.nach = v; zeichne(); }, 'Gruppieren')), h('p', { class: 'leise' }, 'Hier lohnt sich ein zweiter Blick: Wer viele Talente hat, kann nicht alle spielen lassen. Ein Klick zeigt die Spieler.' + (art === 'verein' ? ' Verliehene zählen beim Verein, dem sie gehören.' : ''))),
    top ? h('section', { class: 'blatt' }, tabelle([wort, { t: 'Wunderkinder', z: 1 }, { t: 'Große Talente', z: 1 }, { t: 'Talente', z: 1 }, art === 'verein' ? { t: 'Kaum eingesetzt', z: 1 } : { t: 'Je 100 Junge', z: 1 }, 'Die besten'], l.slice(0, 40).map(o => ({ klick: () => { Object.assign(TL, TALENT_LEER, { sub: 'wunder', welt: true, stufe: 'Talent', ort: { art, name: o.n } }); zeichne(); scrollTo(0, 0); }, z: [h('strong', null, o.n), o.s[0] || '–', o.s[1] || '–', o.s[2] || '–', art === 'verein' ? (ist ? o.bank || '–' : '?') : o.jung < 20 ? '–' : komma(100 * o.l.length / o.jung, 0), h('span', { class: 'klein' }, o.l.sort((a, b) => Talent.wert(b) - Talent.wert(a)).slice(0, 3).map(i => P.name[i]).join(', '))] }))), h('p', { class: 'klein leise' }, art === 'verein' ? '„Kaum eingesetzt“ heißt: ein Talent mit weniger als 450 Minuten in dieser Saison.' : '„Je 100 Junge“: So viele von 100 Spielern bis 21 sind mindestens ein Talent. Das zeigt erst ab 20 jungen Spielern etwas.')) : null];
}

/* ---------- Reiter „Talent“ auf der Spielerseite ---------- */
function talentTeil(p, i) {
  const P = App.paket, t = Talent.info(i); if (!t) return h('section', { class: 'blatt leer' }, h('p', null, 'Für ihn sind keine Attribute lesbar.'));
  const g = P.haupt[i], G = GRUPPEN[g], a = P.alter(i), pr = t.prognose, ende = pr && pr[pr.length - 1], prof = ende && Talent.gegenProfis(g, ende.r), T = Talent.tempo(), w = !App.laeuft ? wannSoWeit(i) : null, s = w && w.s, vb = ende ? Talent.vorbilder(i, ende.r) : [];
  const text = { p: t.rang && 'Platz ' + zahl(t.rang.platz) + ' von ' + zahl(t.rang.von), f: t.teile.f == null ? 'fehlt, dafür brauche ich einen Stand, der mindestens 60 Tage alt ist' : 'besser als ' + prozent(t.teile.f / 100) + ' der Gleichaltrigen seit dem ' + datumText(t.seit), s: t.teile.s == null ? 'fehlt, die Saison ist noch zu jung' : zahl(P.S.min[i]) + ' Minuten, ' + (P.liga(i) || 'ohne Liga'), e: t.teile.e == null ? 'fehlt' : P.attr(i, 'entschlossenheit') + ' von 20' };
  return h('div', { class: 'lb-teile' },
    h('section', { class: 'blatt' }, h('div', { class: 'urteil' }, t.stufe ? stempel(t.stufe, true) : h('div', { class: 'tgross' }, zahl(t.wert)), h('div', null, h('h3', null, 'Platz ' + zahl(t.rang.platz) + ' von ' + zahl(t.rang.von) + ' unter den ' + (GRUPPE_PLURAL[G] || 'Spieler') + 'n' + (a <= 16 ? ' bis 16 Jahre' : ' mit ' + a + ' Jahren')), h('p', { class: 'leise klein' }, 'Talentwert ' + zahl(t.wert) + ' von 100, Datensicherheit ', sicher(t.sicher), '. Verglichen wird die Eignung in der besten Rolle.'))),
      klappe('So entsteht der Talentwert', zahl(t.wert), () => tabelle(['Teil', 'Bei ihm', { t: 'Punkte', z: 1 }, { t: 'Gewicht', z: 1 }], Object.keys(TALENT_TEILE).map(k => [TALENT_TEILE[k][0], text[k], t.teile[k] == null ? '–' : zahl(t.teile[k]), prozent(t.anteil(k))]).concat([{ art: 'sum', z: ['Talentwert', '', zahl(t.wert), ''] }])))),

    pr && pr.length > 1 ? h('section', { class: 'blatt' }, faecher({ titel: 'So könnte er sich entwickeln', unter: 'Eignung in seiner besten Rolle, 1 bis 20', punkte: pr, linie: s && s.i != null && s.i !== i ? { w: s.e, name: 'dein Stammspieler ' + kurzName(P.name[s.i]) } : null, fazit: (ende.o - pr[0].r < .15 ? 'Die heutigen 24-Jährigen auf seinem Platz können nicht mehr als er. Deshalb rechne ich ohne Steigerung, auch wenn sie möglich ist. ' : 'Realistisch erreicht er mit ' + REIF + ' eine Eignung von ' + komma(ende.r, 1) + '. ') + (prof == null ? '' : 'Damit wäre er besser als ' + (prof > .995 ? 'mehr als 99 %' : prozent(prof)) + ' der Profis auf seiner Position.') }),
      h('p', { class: 'klein leise' }, T.gemessen ? 'Wie schnell Talente ihren Platz verlieren, habe ich in deinem Spielstand gemessen.' : 'Vorsichtig heißt: Andere überholen ihn schnell. Optimistisch heißt: Er hält seinen Platz im Jahrgang.')) : h('section', { class: 'blatt leer' }, h('p', null, a >= REIF ? 'Er ist ausgereift, eine Prognose bis 24 entfällt.' : 'Für eine Prognose gibt es zu wenige Vergleichsspieler.')),
    vb.length ? h('section', { class: 'blatt' }, h('h3', null, 'So gut wie heute diese Spieler'), h('p', { class: 'klein leise' }, 'Sie sind 23 bis 25 und können heute so viel, wie er realistisch mit 24 kann. Ihr Marktwert zeigt, was das wert ist.'), h('div', null, vb.map(k => h('button', { type: 'button', class: 'szeile', onclick: () => oeffneSpieler(spielerZu(P.id(k))) }, h('span', { class: 'n' }, P.name[k], h('small', null, [P.alter(k) + ' J.', P.verein(k) || 'vereinslos', P.liga(k)].filter(Boolean).join(' · '))), h('b', null, P.wert(k) == null ? '–' : geld(P.wert(k))))))) : null,
    w ? h('section', { class: 'blatt' }, h('h3', null, 'Wann hilft er deiner Mannschaft?'), h('div', { class: 'reihe' }, stempel(w.art), h('span', null, SO_WEIT_TEXT(w))), P.mein(i) && talentTipp(i, w) ? h('p', { class: 'leise' }, talentTipp(i, w)) : null, !P.mein(i) && a < 18 ? h('p', { class: 'klein leise' }, 'Er ist noch nicht 18. Aus dem Ausland kann er deshalb oft erst mit 18 wechseln.') : null) : null);
}
/* Fächer aus drei Fällen über das Alter */
function faecher(o) {
  const q = o.punkte, reihen = [['o', 'Optimistisch', 'var(--s3)'], ['r', 'Realistisch', 'var(--s1)'], ['v', 'Vorsichtig', 'var(--s2)']];
  return grafik({ titel: o.titel, unter: o.unter, fazit: o.fazit, hoehe: () => 270, legende: () => legende(reihen.map(([, n, f]) => [f, n, 'q']).concat(o.linie ? [['var(--tinte2)', o.linie.name, 'l']] : [])), tabelle: () => tabelle(['Alter', { t: 'Vorsichtig', z: 1 }, { t: 'Realistisch', z: 1 }, { t: 'Optimistisch', z: 1 }], q.map(e => [e.a + ' Jahre', komma(e.v, 1), komma(e.r, 1), komma(e.o, 1)])), male(svg, b, ho) {
    const l = 44, r = 46, t = 12, u = 30, werte_ = q.flatMap(e => [e.v, e.o]).concat(o.linie ? [o.linie.w] : []); let y0 = Math.min(...werte_), y1 = Math.max(...werte_); const luft = Math.max(.4, (y1 - y0) * .12, 1.2 - (y1 - y0) / 2); y0 = Math.max(0, y0 - luft); y1 = Math.min(20, y1 + luft);
    const fx = a => l + (a - q[0].a) / (q[q.length - 1].a - q[0].a) * (b - l - r), fy = v => ho - u - (v - y0) / (y1 - y0) * (ho - t - u);
    for (const v of schoeneTeilung(y0, y1, 5)) svg.append(sv('line', { x1: l, x2: b - r, y1: fy(v), y2: fy(v), stroke: 'var(--gitter)' }), sv('text', { x: l - 8, y: fy(v) + 4, 'text-anchor': 'end' }, komma(v, y1 - y0 < 4 ? 1 : 0)));
    q.forEach(e => svg.append(sv('text', { x: fx(e.a), y: ho - 8, 'text-anchor': 'middle' }, e.a)));
    svg.append(sv('path', { d: 'M' + q.map(e => fx(e.a) + ' ' + fy(e.o)).join('L') + 'L' + q.slice().reverse().map(e => fx(e.a) + ' ' + fy(e.v)).join('L') + 'Z', fill: 'var(--s1)', 'fill-opacity': .1 }));
    if (o.linie) svg.append(sv('line', { x1: l, x2: b - r, y1: fy(o.linie.w), y2: fy(o.linie.w), stroke: 'var(--tinte2)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    const punkte = [], e = q[q.length - 1]; for (const [k, n, f] of reihen) { svg.append(sv('polyline', { points: q.map(x => fx(x.a) + ',' + fy(x[k])).join(' '), fill: 'none', stroke: f, 'stroke-width': k === 'r' ? 3 : 2, 'stroke-linejoin': 'round' })); for (const x of q.slice(1)) { svg.append(sv('circle', { cx: fx(x.a), cy: fy(x[k]), r: 4, fill: f, stroke: 'var(--chart)', 'stroke-width': 2 })); punkte.push({ px: fx(x.a), py: fy(x[k]), titel: 'Mit ' + x.a + ' Jahren', tip: [['Optimistisch', komma(x.o, 1)], ['Realistisch', komma(x.r, 1)], ['Vorsichtig', komma(x.v, 1)]] }); } }
    let y = -99; for (const k of ['o', 'r', 'v']) { y = Math.max(y + 15, fy(e[k]) + 4); svg.append(sv('text', { x: b - r + 8, y, class: k === 'r' ? 't' : '' }, komma(e[k], 1))); } naheSchicht(svg, b, ho, punkte);
  } });
}
