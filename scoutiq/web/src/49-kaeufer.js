/* ===================================================================
   49 · KÄUFER FINDEN: welcher Verein braucht meinen Spieler und könnte ihn bezahlen?
   Interesse und Transferbudget anderer Vereine liest ScoutIQ nicht. Gerechnet wird mit dem, was im Spiel zu sehen ist:
   1. Bedarf: Wäre er dort besser als der schwächste Stammspieler auf seiner Position?
   2. Geld: Wie viel sind die teuersten Spieler dort wert, und was verdienen die Bestbezahlten?
   3. Reiz: Ist der Verein stärker als meiner, und käme er dort zum Spielen?
   =================================================================== */
const STAMM_ZAHL = { TW: 1, IV: 2, AV: 2, DM: 1, ZM: 2, OM: 1, FL: 2, ST: 1 };   /* so viele Stammspieler je Position (Annahme) */
const KAEUFER_GEW = { bedarf: 45, geld: 35, reiz: 20 }, KADER_AB = 14, MEHR_LOHN = 1.1;
Object.assign(URTEIL_ART, { 'HEISSE SPUR': ['g', 'ja'], 'GUTE CHANCE': ['m', 'pfeil'], 'DENKBAR': ['n', 'auge'] });
const pluralVon = g => GRUPPE_PLURAL[g].replace(/^(\w+)en /, '$1e ');
const kaeuferStufe = w => w >= 75 ? 'HEISSE SPUR' : w >= 55 ? 'GUTE CHANCE' : 'DENKBAR';

/* Alle Vereine mit Kader: je Position die Eignung absteigend, dazu Marktwerte, Gehälter und die Stärke der besten Elf */
function vereinsBilder() {
  const P = App.paket; if (vereinsBilder.P === P) return vereinsBilder.l; const l = [], mein = P.klub ? P.klub.uid | 0 : null, S = P.S, runter = (a, b) => b - a; let ich = null;
  for (const [id, v] of vereinsLage()) {
    const alle = Object.values(v.g).flat(); if (alle.length < KADER_AB && id !== mein) continue; const g = {}, bester = [], ligen = new Map();
    for (const k in v.g) { g[k] = v.g[k].map(i => ({ i, e: eignungHaupt(i) })).filter(q => !isNaN(q.e)).sort((a, b) => b.e - a.e); bester.push(...g[k].map(q => q.e)); }
    for (const i of alle) ligen.set(S.liga[i], (ligen.get(S.liga[i]) || 0) + 1); bester.sort(runter); if (!bester.length) continue;
    const b = { id, name: P.verein(alle[0]), liga: P.L.liga[[...ligen].sort((x, y) => y[1] - x[1])[0][0]], g, n: alle.length, wert: alle.map(i => P.wert(i)).filter(w => w > 0).sort(runter), lohn: v.lohn.map(w => w * P.kurs * 52), staerke: schnitt(bester.slice(0, 11)) }; if (id === mein) ich = b; else l.push(b);
  }
  vereinsBilder.P = P; vereinsBilder.ich = ich; return vereinsBilder.l = l;
}
/* Von 1 (locker) bis 0 (geht nicht mehr), dazwischen gleichmäßig im Verhältnis */
const locker = (x, gut, ende) => klemme(1 - Math.log(x / gut) / Math.log(ende / gut), 0, 1);
/* Ein Verein und mein Spieler. Ergebnis null: passt nicht. „was“: { i, preis, lohn, g: [[Gruppe, Eignung]] } */
function kaeuferPruefen(b, was, weg) {
  let best = null; const ich = vereinsBilder.ich;
  for (const [g, e] of was.g) {
    const l = b.g[g] || [], n = STAMM_ZAHL[GRUPPEN[g]], platz = l.filter(q => q.e > e).length + 1, stamm = l[n - 1] || null, duenn = l.length <= n, d = stamm ? e - stamm.e : e - (b.staerke - 1);
    if (d < (duenn ? -.7 : -.1)) continue; const ab = weg && weg.get(b.id + '|' + g) || null, w = klemme(.35 + d / 3 + (duenn ? .15 : 0) + (ab ? .15 : 0), 0, 1); if (!best || w > best.w) best = { g, e, d, w, n, platz, stamm, da: l.length, duenn, ab };
  }
  if (!best || !b.wert.length) return null; const top3 = schnitt(b.wert.slice(0, 3)), teurer = b.wert.filter(w => w > was.preis).length; if (was.preis > 1.25 * b.wert[0]) return null;
  const gp = locker(was.preis, .15 * top3, 1.5 * top3), elf = b.lohn.length >= 11 ? schnitt(b.lohn.slice(0, 11)) : null; if (elf != null && was.lohn > 1.3 * b.lohn[0]) return null;
  const gl = elf == null || was.lohn == null || !(was.lohn > 0) ? null : locker(was.lohn, .5 * elf, 2 * elf), geldW = gl == null ? gp : Math.min(gp, gl), dS = ich ? b.staerke - ich.staerke : 0; if (dS < -2) return null;
  const reiz = .5 * klemme(.5 + dS / 3, 0, 1) + .5 * klemme(.5 + best.d / 3, 0, 1), G = KAEUFER_GEW, wert = G.bedarf * best.w + G.geld * geldW + G.reiz * reiz;
  return { b, wert, stufe: kaeuferStufe(wert), bedarf: best, geld: { w: geldW, preis: gp, lohn: gl, teurer, elf, top3 }, reiz: { w: reiz, dS } };
}
/* Vereine, die seit dem letzten Stand auf einer Position jemanden abgegeben und niemanden geholt haben: „Verein|Gruppe“ → { i, seit } */
function ohneErsatz() {
  const P = App.paket, z = App.zeitDa ? letzterStand() : null; if (!z) return null; if (ohneErsatz.P === P && ohneErsatz.z === z) return ohneErsatz.M; const weg = new Map(), dazu = new Set();
  for (const q of neuigkeiten(z).wechsel) { const g = P.haupt[q.i], a = z.vereinId[q.j], b = P.S.vereinId[q.i]; if (g > 7) continue; if (b) dazu.add(b + '|' + g); if (a) { const k = a + '|' + g, v = weg.get(k); if (!v || eignungHaupt(q.i) > eignungHaupt(v.i)) weg.set(k, { i: q.i, seit: z.datum }); } }
  for (const k of dazu) weg.delete(k); ohneErsatz.P = P; ohneErsatz.z = z; return ohneErsatz.M = weg;
}
function kaeuferFuer(p) {
  const K = App.K, P = App.paket; if (kaeuferFuer.K !== K || kaeuferFuer.Z !== App.zeitDa) { kaeuferFuer.K = K; kaeuferFuer.Z = App.zeitDa; kaeuferFuer.M = new Map(); } let r = kaeuferFuer.M.get(p.id); if (r) return r; const i = P.platz(p.id), s = p.$.verkauf || {}; r = { l: [], i, grund: null };
  const preis = s.mindest > 0 ? s.mindest : P.wert(i), g = []; for (let k = 0; k < 8; k++) if (P.gruppen[i] >> k & 1) { const e = Scout.besteRolle(i, 1 << k).e; if (!isNaN(e)) g.push([k, e]); }
  if (p.leihe || P.geliehen(i) && !P.verliehen(i)) r.grund = 'Er ist nur ausgeliehen. Verkaufen kann ihn nur ' + (P.besitzer(i) || 'sein Verein') + '.'; else if (!(preis > 0)) r.grund = 'Sein Marktwert fehlt. Ohne Preis lässt sich nicht sagen, wer ihn bezahlen könnte.'; else if (!g.length) r.grund = 'Seine Attribute fehlen.';
  else { r.was = { i, preis, ausWert: !(s.mindest > 0), lohn: P.gehalt(i) == null ? null : P.gehalt(i) * MEHR_LOHN, g }; const wo = P.S.vereinId[i], weg = ohneErsatz(); for (const b of vereinsBilder()) { if (b.id === wo) continue; const q = kaeuferPruefen(b, r.was, weg); if (q) r.l.push(q); } r.l.sort((a, b) => b.wert - a.wert || b.b.wert[0] - a.b.wert[0]); }
  kaeuferFuer.M.set(p.id, r); return r;
}
/* Alle Gründe in Worten: [Zeichen, Farbe, Überschrift, Satz] */
function kaeuferGruende(q, was) {
  const P = App.paket, b = q.b, n = q.bedarf, ich = vereinsBilder.ich, GP = pluralVon(GRUPPEN[n.g]), l = [], art = w => w >= .6 ? ['ja', 'var(--gut)'] : w >= .3 ? ['auge', 'var(--mittel)'] : ['warn', 'var(--mittel)'];
  l.push([...art(n.w), 'Bedarf', !n.stamm ? 'Dort gibt es ' + (n.da ? 'nur ' + n.da : 'keine') + ' ' + GP + ', gebraucht werden mindestens ' + n.n + '. Er wäre sofort Stammspieler.' : n.d >= 0 ? 'Er wäre dort ' + (n.platz === 1 ? 'der Beste' : 'die Nummer ' + n.platz) + ' auf seiner Position (' + GRUPPE_NAME[GRUPPEN[n.g]] + ') und besser als ' + P.name[n.stamm.i] + (experte() ? '.' : ': ' + komma(n.e, 1) + ' gegen ' + komma(n.stamm.e, 1) + '.') : 'Er wäre fast so gut wie ' + P.name[n.stamm.i] + (experte() ? '' : ' (' + komma(n.e, 1) + ' gegen ' + komma(n.stamm.e, 1) + ')') + (n.duenn ? ', und der Verein hat dort nur ' + n.da + ' ' + GP : '') + '.']);
  if (n.ab) l.push(['ja', 'var(--gut)', 'Lücke', 'Seit dem ' + datumText(n.ab.seit) + ' ist ' + P.name[n.ab.i] + ' weg' + (P.wert(n.ab.i) > 0 ? ' (Marktwert ' + geld(P.wert(n.ab.i)) + ')' : '') + ', und auf der Position kam niemand dazu.']);
  const w = q.geld; l.push([...art(w.w), 'Geld', (w.teurer ? (w.teurer === 1 ? 'Ein Spieler dort ist' : w.teurer + ' Spieler dort sind') + ' mehr wert als ' + geld(was.preis) + '. ' : 'Er wäre dort der teuerste Spieler. ') + (w.lohn == null ? 'Zu den Gehältern fehlen Angaben.' : was.lohn <= w.elf ? 'Sein Gehalt passt: Die elf Bestbezahlten bekommen im Schnitt ' + gehaltText(w.elf) + '.' : 'Sein Gehalt wäre dort hoch: Die elf Bestbezahlten bekommen im Schnitt ' + gehaltText(w.elf) + '.')]);
  if (ich) l.push([...art(q.reiz.w), 'Reiz', (q.reiz.dS > .3 ? 'Der Verein ist stärker als deiner' : q.reiz.dS < -.3 ? 'Der Verein ist schwächer als deiner, das könnte ihn stören' : 'Der Verein ist etwa so stark wie deiner') + ' (beste Elf im Schnitt ' + komma(b.staerke, 1) + ', bei dir ' + komma(ich.staerke, 1) + ').']);
  return l;
}
const kaeuferTeile = q => { const G = KAEUFER_GEW; return schritte([['Bedarf ' + zahl(q.bedarf.w * 100) + ' von 100, zählt ' + G.bedarf + ' %', komma(G.bedarf * q.bedarf.w, 1)], ['Geld ' + zahl(q.geld.w * 100) + ' von 100, zählt ' + G.geld + ' %', komma(G.geld * q.geld.w, 1)], ['Reiz ' + zahl(q.reiz.w * 100) + ' von 100, zählt ' + G.reiz + ' %', komma(G.reiz * q.reiz.w, 1)], ['Zusammen', komma(q.wert, 1), 'sum']]); };
function kaeuferKarte(q, was) {
  return h('article', { class: 'merk1' }, h('div', { class: 'kopfzeile' }, h('div', null, h('b', { class: 'mname' }, q.b.name), h('div', { class: 'klein leise' }, [q.b.liga, 'teuerster Spieler ' + geld(q.b.wert[0])].filter(Boolean).join(' · '))), stempel(q.stufe)),
    h('ul', { class: 'gruende' }, kaeuferGruende(q, was).map(([z, f, t, s]) => h('li', null, zeichen(z, f, 17), h('span', null, h('b', null, t + ': '), s)))), klappe('Aufschlüsseln', zahl(q.wert) + ' von 100 Punkten', () => kaeuferTeile(q)));
}
const KF = App.kaeufer = { id: null, liga: '', heim: true, n: 12 };
function oeffneKaeufer(p) { KF.id = p.id; KF.liga = ''; KF.n = 12; App.verkauf.sub = 'kaeufer'; gehe('verkaufen'); scrollTo(0, 0); }
const verkaeuflich = () => App.K.eigene.filter(p => !p.pseudo && App.paket.platz(p.id) >= 0 && !kaeuferFuer(p).grund);
function kaeuferAnsicht() {
  const K = App.K, P = App.paket, p = KF.id && K.eigene.find(q => q.id === KF.id); if (KF.id && !p) KF.id = null; return p && P.platz(p.id) >= 0 ? kaeuferEinzeln(p) : kaeuferListe();
}
function kaeuferListe() {
  const P = App.paket, reih = { 'JETZT VERKAUFEN': 0, 'ERST VERLÄNGERN': 1, 'HALTEN': 2 }, l = verkaeuflich().map(p => { const r = kaeuferFuer(p); return { p, r, gut: r.l.filter(q => q.wert >= 55).length }; }).sort((a, b) => (reih[a.p.$.verkauf.status] ? 1 : 0) - (reih[b.p.$.verkauf.status] ? 1 : 0) || b.gut - a.gut || nz(b.p.$.wert) - nz(a.p.$.wert)), dr = l.filter(q => !reih[q.p.$.verkauf.status]), ohne = l.filter(q => !q.gut);
  if (!l.length) return h('section', { class: 'blatt leer' }, h('h2', null, 'Kein Spieler zu verkaufen'), h('p', null, 'Keiner deiner Spieler gehört dir und hat einen Marktwert.')); const top = l.slice().sort((a, b) => b.gut - a.gut)[0];
  return [h('section', { class: 'blatt' }, h('h2', null, top.gut ? 'Am meisten gefragt wäre ' + top.p.name : 'Zurzeit passt keiner deiner Spieler richtig gut zu einem anderen Verein'), h('p', { class: 'leise' }, 'ScoutIQ prüft für jeden deiner Spieler alle Vereine: Wer braucht ihn, wer könnte ihn bezahlen, und wohin würde er gehen? Klicke auf einen Spieler, dann siehst du die Vereine. Biete ihn dort im Spiel gezielt an.'),
    h('div', { class: 'gitter3' }, kachel('Verkaufskandidaten mit guten Käufern', dr.filter(q => q.gut).length + ' von ' + dr.length, 'Status „Jetzt verkaufen“'), kachel('Spieler ohne guten Käufer', ohne.length, ohne.length ? liste(ohne.slice(0, 2).map(q => kurzName(q.p.name))) + (ohne.length > 2 ? ' …' : '') : 'für jeden gibt es Interessenten'), kachel('Geprüfte Vereine', zahl(vereinsBilder().length), 'ab ' + KADER_AB + ' bekannten Spielern'))),
  h('section', { class: 'blatt' }, tabelle(['Spieler', 'Status', { t: 'Mindestpreis', z: 1 }, { t: 'Gute Käufer', z: 1 }, 'Beste Spur'], l.map(q => ({ klick: () => { KF.id = q.p.id; KF.liga = ''; KF.n = 12; zeichne(); scrollTo(0, 0); }, z: [h('div', null, h('strong', null, q.p.name), h('div', { class: 'klein leise' }, P.posText(q.r.i) + ' · ' + (P.alter(q.r.i) == null ? '' : P.alter(q.r.i) + ' J.'))), stempel(q.p.$.verkauf.status), geld(q.p.$.verkauf.mindest || q.p.$.wert), q.gut ? h('strong', null, zahl(q.gut)) : h('span', { class: 'leise' }, 'keiner'), q.r.l.length ? h('div', null, q.r.l[0].b.name, h('div', { class: 'klein leise' }, q.r.l[0].b.liga || '')) : '–'] })))),
  kaeuferErklaerung()];
}
const kaeuferErklaerung = () => h('section', { class: 'blatt' }, klappe('So rechnet ScoutIQ', 'Bedarf, Geld, Reiz', () => [h('p', null, 'Ob ein Verein wirklich Interesse hat und wie viel er ausgeben darf, liest ScoutIQ nicht aus dem Spiel. Die Punkte zeigen, wo eine Anfrage am ehesten lohnt.'), h('ul', { class: 'faust' }, h('li', null, 'Bedarf (' + KAEUFER_GEW.bedarf + ' %): Wie gut er im Vergleich zum schwächsten Stammspieler dort ist, gerechnet aus den Attributen. Mehr Punkte gibt es, wenn der Verein dort dünn besetzt ist oder gerade jemanden ohne Ersatz abgegeben hat. Angenommen sind ' + liste(GRUPPEN.map(g => STAMM_ZAHL[g] + ' ' + (STAMM_ZAHL[g] === 1 ? GRUPPE_NAME[g] : pluralVon(g)))) + '.'), h('li', null, 'Geld (' + KAEUFER_GEW.geld + ' %): Dein Mindestpreis gegen die drei wertvollsten Spieler dort, sein Gehalt plus 10 % gegen die elf Bestbezahlten. Das Schlechtere von beiden zählt.'), h('li', null, 'Reiz (' + KAEUFER_GEW.reiz + ' %): Stärke des Vereins gegen deinen und die Aussicht auf Einsätze.'), h('li', null, 'Ab 75 Punkten steht dort „Heiße Spur“, ab 55 „Gute Chance“.'))]));
function kaeuferEinzeln(p) {
  const P = App.paket, r = kaeuferFuer(p), s = p.$.verkauf, wahl = verkaeuflich().sort((a, b) => a.name.localeCompare(b.name, 'de')), zur = h('button', { type: 'button', class: 'textknopf', onclick: () => { KF.id = null; zeichne(); } }, 'Alle meine Spieler');
  const kopf = t => h('div', { class: 'kopfzeile' }, h('h2', null, t), zur); if (r.grund) return h('section', { class: 'blatt' }, kopf(p.name), h('p', null, r.grund));
  const meine = App.E.liga, ligen = [...new Set(r.l.map(q => q.b.liga).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')), l = r.l.filter(q => (!KF.liga || q.b.liga === KF.liga) && (KF.heim || q.b.liga !== meine)), gut = l.filter(q => q.wert >= 55).length;
  return [h('section', { class: 'blatt' }, kopf(gut ? mehrzahl(gut, 'Verein passt', 'Vereine passen') + ' gut zu ' + p.name : l.length ? 'Für ' + p.name + ' gibt es nur schwache Spuren' : 'Kein passender Verein für ' + p.name), h('div', { class: 'filter tfilter' }, feldBox('Spieler', auswahl('kf_wer', wahl.map(q => [q.id, q.name]), p.id, v => { KF.id = v; KF.liga = ''; KF.n = 12; zeichne(); })), feldBox('Liga', auswahl('kf_liga', [['', 'Alle Ligen']].concat(ligen), KF.liga, v => { KF.liga = v; KF.n = 12; zeichne(); }))),
      h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'kf_heim', checked: !KF.heim, onchange: e => { KF.heim = !e.target.checked; zeichne(); } }), h('span', null, 'Nicht an Vereine aus meiner Liga verkaufen')),
      h('div', { class: 'gitter3' }, kachel('Mindestpreis', geld(s.mindest || null), 'darunter ist Behalten besser'), kachel('Wunschpreis', geld(s.wunsch || null), 'damit in die Verhandlung gehen'), kachel('Marktwert', geld(P.wert(r.i))), kachel('Status', s.status[0] + s.status.slice(1).toLowerCase(), r.l.length ? mehrzahl(r.l.length, 'Verein', 'Vereine') + ' insgesamt möglich' : null)),
      r.was.ausWert ? h('p', { class: 'warn' }, zeichen('info', 'var(--tinte2)'), h('span', null, 'Für ihn gibt es keinen Mindestpreis, weil Daten fehlen. Gerechnet wird mit dem Marktwert.')) : null,
      h('div', { class: 'reihe' }, knopf('Spieler öffnen', () => oeffneSpieler(p), 'klein'), l.length ? knopf('Vereine kopieren', async () => { const t = l.slice(0, 10).map(q => q.b.name + (q.b.liga ? ' (' + q.b.liga + ')' : '')).join('\n'); try { await navigator.clipboard.writeText(t); melde('Die besten ' + Math.min(10, l.length) + ' Vereine sind kopiert.'); } catch (e) { melde('Kopieren klappt hier nicht.'); } }, 'klein') : null)),
    l.length ? h('section', { class: 'blatt' }, h('div', { class: 'merkl' }, l.slice(0, KF.n).map(q => kaeuferKarte(q, r.was))), l.length > KF.n ? knopf('Weitere zeigen (' + zahl(l.length - KF.n) + ')', () => { KF.n += 12; zeichne(); }) : null) : h('section', { class: 'blatt leer' }, h('p', null, r.l.length ? 'Mit diesen Filtern bleibt kein Verein übrig.' : 'Entweder ist er überall höchstens Ersatz, oder die Vereine können ihn nicht bezahlen. Ein niedrigerer Preis oder eine Leihe kann helfen.')), kaeuferErklaerung()];
}
/* Kurzfassung auf der Seite des Spielers */
function kaeuferTeil(p) {
  const r = kaeuferFuer(p); if (r.grund) return null; const l = r.l.slice(0, 3);
  return h('section', { class: 'blatt', id: 'kaeuferteil' }, h('div', { class: 'kopfzeile' }, h('h3', null, 'Wer könnte ihn kaufen?'), l.length ? h('button', { type: 'button', class: 'textknopf', onclick: () => oeffneKaeufer(p) }, r.l.length === 1 ? 'Ansehen' : 'Alle ' + zahl(r.l.length) + ' Vereine') : null),
    l.length ? h('div', null, l.map(q => h('div', { class: 'szeile' }, h('span', { class: 'n' }, q.b.name, h('small', null, [q.b.liga, q.bedarf.stamm ? 'dort die Nummer ' + q.bedarf.platz + ' auf seiner Position' : 'dort fehlt so ein Spieler'].filter(Boolean).join(' · '))), stempel(q.stufe)))) : h('p', { class: 'leise' }, 'Zurzeit passt kein Verein: Er wäre überall höchstens Ersatz, oder die Vereine können ihn nicht bezahlen.'));
}
