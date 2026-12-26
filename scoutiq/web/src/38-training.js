/* ===================================================================
   38 · TRAINING und UMSCHULUNG
   Maßstab ist immer die eigene Liga. Trainingspläne, Belastung und Verletzungen liest ScoutIQ nicht.
   =================================================================== */
/* Diese Attribute lassen sich im Training kaum gezielt verbessern (Annahme) */
const KAUM_TRAINIERBAR = new Set(['entschlossenheit', 'flair', 'fuehrung', 'aggressivitaet', 'mut', 'fitness']);
const PHYSIS_BIS = 30;   /* ab diesem Alter schlage ich keine körperlichen Attribute mehr vor (Annahme) */
/* je Datenstand gemerkt: meineLiga() geht jedes Mal alle Spieler durch */
function meineLigaNr() { const P = App.paket; if (meineLigaNr.p !== P) { const n = P.L.liga.indexOf(P.meineLiga()); meineLigaNr.p = P; meineLigaNr.n = n > 0 ? n : 0; } return meineLigaNr.n; }
/* Ziel für ein Attribut: ab hier beginnt das beste Viertel auf seiner Position, in der eigenen Liga, sonst weltweit */
function trainZiel(a, g) { let s = Scout.vergleich(a, g, meineLigaNr()), liga = true; if (s.length < 30) { s = Scout.vergleich(a, g); liga = false; } return s.length < 8 ? null : { z: s[Math.floor(.75 * (s.length - 1))], liga }; }
const trainRolle = i => { const P = App.paket, r = rolleZu(((App.training || {}).rolle || {})[P.id(i)]); return r && P.gruppen[i] >> GRUPPEN.indexOf(r.g) & 1 ? r : Scout.besteRolle(i).r; };
function trainPlan(i, r) {
  const P = App.paket, g = GRUPPEN.indexOf(r.g), alt = P.alter(i) >= PHYSIS_BIS, l = []; let sum = 0, luft = 0, liga = true;
  for (const [a, w] of Object.entries(r.a)) {
    const v = P.attr(i, a), z = trainZiel(a, g); if (v == null || !z) continue; sum += w; liga = liga && z.liga; const ab = Math.max(0, z.z - v), grund = KAUM_TRAINIERBAR.has(a) ? 'kaum trainierbar' : alt && FELD[a].bereich === 'Attribute: Physis' ? 'in seinem Alter kaum noch' : '';
    if (!grund) luft += w * ab; l.push({ a, w, v, z: z.z, ab, grund, p: grund ? 0 : w * ab });
  }
  l.sort((x, y) => y.p - x.p || y.w - x.w); return { l, fokus: l.filter(q => q.p > 0).slice(0, 3), e: Scout.eignung(i, r), luft: sum ? luft / sum : 0, liga };
}
const fokusText = f => f.length ? liste(f.map(q => FELD[q.a].name + ' ' + q.v)) : 'nichts, er liegt überall im besten Viertel';
function oeffneTraining(i) { App.blattWunsch = 'training'; oeffneSpieler(spielerZu(App.paket.id(i))); }

/* ---------- Seite „Training“ ---------- */
function trainingAnsicht() {
  const V = App.verein, P = App.paket; V.tr = V.tr || 'team'; V.trA = V.trA || 'alle';
  return [segment([['team', 'Mannschaft'], ['einzeln', 'Einzeln'], ['standards', 'Standards']], V.tr, v => { V.tr = v; zeichne(); }, 'Training'), { team: teamTraining, einzeln: einzelTraining, standards: standardSchuetzen }[V.tr](P, V)];
}
function einzelTraining(P, V) {
  const alle = meineZeilen().map(i => { const r = trainRolle(i); return r ? { i, r, t: trainPlan(i, r) } : null; }).filter(q => q && q.t.l.length), l = alle.filter(q => V.trA === 'alle' || (V.trA === 'jung' ? P.alter(q.i) <= 23 : P.alter(q.i) > 23)).sort((a, b) => b.t.luft - a.t.luft);
  if (!alle.length) return h('section', { class: 'blatt leer' }, h('p', null, 'Für deine Spieler sind keine Attribute lesbar.')); const top = l.find(q => q.t.fokus.length);
  return h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, top ? 'Am meisten Luft nach oben hat ' + P.name[top.i] : 'Hier ist niemand mehr weit vom besten Viertel entfernt'), segment([['alle', 'Alle'], ['jung', 'Bis 23 Jahre'], ['alt', 'Ab 24 Jahren']], V.trA, v => { V.trA = v; zeichne(); }, 'Alter')),
    h('p', { class: 'leise' }, 'Für jeden Spieler stehen hier die drei Attribute, die ihm in seiner Rolle am meisten bringen. „Möglich“ ist seine Eignung, wenn er dort das beste Viertel deiner Liga erreicht. Ein Klick zeigt mehr und lässt dich die Rolle ändern.'),
    tabelle(['Spieler', { t: 'Alter', z: 1 }, 'Rolle', { t: 'Eignung', z: 1 }, { t: 'möglich', z: 1 }, 'Zuerst trainieren'], l.map(q => ({ klick: () => oeffneTraining(q.i), z: [h('strong', null, P.name[q.i]), zahl(P.alter(q.i)), q.r.n, komma(q.t.e, 1), q.t.luft >= .05 ? h('span', { class: 'gut' }, komma(q.t.e + q.t.luft, 1)) : komma(q.t.e, 1), fokusText(q.t.fokus)] }))));
}
/* Im Blatt eines eigenen Spielers */
function trainingTeil(p, i) {
  const P = App.paket, w = h('div', { class: 'lb-teile' }), gr = GRUPPEN.filter((_, g) => P.gruppen[i] >> g & 1), z = vergleichsStand(120), zj = z ? zeitPlatz(z, P.uid(i)) : -1;
  const mal = () => {
    leere(w); const r = trainRolle(i), t = trainPlan(i, r), kaum = t.l.filter(q => q.grund && q.ab > 0);
    w.append(h('section', { class: 'blatt' }, h('h3', null, t.fokus.length ? 'Zuerst ' + liste(t.fokus.map(q => FELD[q.a].name)) : 'In dieser Rolle liegt er schon überall im besten Viertel'),
      h('div', { class: 'filter breiter' }, feldBox('Trainieren für die Rolle', rollenWahl('trolle', gr, r.k, v => { const T = App.training || (App.training = {}); T.rolle = T.rolle || {}; if (v) T.rolle[P.id(i)] = v; else delete T.rolle[P.id(i)]; Speicher.schreib('training', T); mal(); }, 'Seine beste Rolle'))),
      h('div', { class: 'gitter3' }, kachel('Eignung heute', komma(t.e, 1), r.n), kachel('Möglich', komma(t.e + t.luft, 1), 'mit dem besten Viertel ' + (t.liga ? 'der Liga' : 'aller Ligen')), kachel('Alter', P.alter(i) == null ? '–' : P.alter(i), P.alter(i) >= PHYSIS_BIS ? 'Körperliches wird kaum noch besser' : P.alter(i) <= 23 ? 'gutes Alter zum Lernen' : null)),
      t.fokus.length ? tabelle(['Attribut', { t: 'heute', z: 1 }, { t: 'Ziel', z: 1 }, 'Für die Rolle'], t.l.filter(q => q.p > 0).slice(0, 6).map(q => [h('strong', null, FELD[q.a].name), q.v, komma(q.z), ['', 'hilft', 'wichtig', 'sehr wichtig'][q.w]])) : null,
      kaum.length ? h('p', { class: 'klein leise' }, 'Auch unter dem Ziel, aber schwer zu trainieren: ' + liste(kaum.map(q => FELD[q.a].name + ' ' + q.v)) + '.') : null,
      klappe('Wie kommt der Vorschlag zustande?', '', () => h('p', null, 'Das Ziel ist der Wert, ab dem das beste Viertel auf seiner Position beginnt, ' + (t.liga ? 'verglichen mit deiner Liga' : 'verglichen mit allen Ligen, weil es in deiner zu wenige Spieler gibt') + '. Der Abstand zum Ziel zählt so oft, wie das Attribut in der Rolle wiegt. Annahmen: Zielstrebigkeit, Kreativität, Führungsqualitäten, Aggressivität, Mut und Grundfitness lassen sich kaum gezielt trainieren, Körperliches ab ' + PHYSIS_BIS + ' Jahren auch nicht mehr. Ob er das Ziel erreichen kann, weiß ScoutIQ nicht, denn sein Potenzial liest es nicht.'))));
    if (zj >= 0) { const d = FELDER.filter(f => f.attr).map(f => ({ f, a: zeitAttr(z, zj, f.key), b: P.attr(i, f.key) })).filter(q => q.a != null && q.b != null && q.a !== q.b), auf = d.filter(q => q.b > q.a), ab = d.filter(q => q.b < q.a), t_ = l => liste(l.map(q => q.f.name + ' ' + q.a + ' → ' + q.b));
      w.append(h('section', { class: 'blatt' }, h('h3', null, d.length ? 'Fortschritt seit dem ' + datumText(z.datum) : 'Seit dem ' + datumText(z.datum) + ' hat sich nichts verändert'), auf.length ? h('p', null, h('span', { class: 'gut' }, 'Besser: '), t_(auf) + '.') : null, ab.length ? h('p', null, h('span', { class: 'schlecht' }, 'Schlechter: '), t_(ab) + '.') : null)); }
    const um = umschulTeil(i); if (um) w.append(um);
  };
  mal(); return w;
}

/* ---------- Mannschaft: Vergleich mit den Vereinen der eigenen Liga ---------- */
/* [Name, was gemeint ist, [[Positionen, Attribute, Statistik], …]] */
const TEAM_BEREICHE = [
  ['Verteidigen', 'Deckung, Tackling und Stellungsspiel der Abwehr', [['IV AV DM', 'deckung tackling stellungsspiel antizipation konzentration', 'tckq']]],
  ['Pressing', 'Laufbereitschaft und Ballgewinne von der Sechs bis zum Sturm', [['DM ZM OM FL ST', 'einsatz ausdauer aggressivitaet antritt teamwork', 'press90 gew90']]],
  ['Passspiel', 'Sicher passen und den Ball behalten', [['IV AV DM ZM OM', 'passen ballannahme technik nerven entscheidungen', 'passq verl90']]],
  ['Ball nach vorne', 'Mit Pass oder Dribbling Raum gewinnen', [['AV DM ZM OM FL', 'uebersicht dribbling tempo technik', 'prog90 drb90']]],
  ['Chancen herausspielen', 'Der letzte Pass und die Laufwege davor', [['ZM OM FL ST', 'uebersicht passen ohneball ballannahme', 'xa90 kp90']]],
  ['Torabschluss', 'Aus Chancen Tore machen', [['OM FL ST', 'abschluss nerven ohneball technik', 'npxg90 konv storq']]],
  ['Flanken und Kopfball', 'Flanken von außen, Lufthoheit in beiden Strafräumen', [['AV FL', 'flanken', 'flq'], ['IV ST', 'kopfball sprung', 'kopfq']]],
  ['Athletik', 'Tempo, Kraft und Ausdauer', [['IV AV DM ZM OM FL ST', 'tempo antritt ausdauer kraft beweglichkeit', '']]],
  ['Disziplin und Zusammenspiel', 'Konzentriert bleiben, wenig Fouls und Karten', [['IV AV DM ZM OM FL ST', 'teamwork konzentration entscheidungen', 'foul90 gelb90']]],
  ['Standards', 'Der jeweils beste Schütze zählt', [['*', 'freistoesse ecken elfmeter einwuerfe', '']]],
  ['Torwart', 'Paraden, Stellungsspiel und Strafraumkontrolle', [['TW', 'reflexe fangen stellungsspiel eins hohebaelle strafraum', 'xgp90 svq']]]
];
for (const b of TEAM_BEREICHE) for (const t of b[2]) for (const k of (t[1] + ' ' + t[2]).split(' ')) if (k && !Scout.feld(k)) throw new Error('Training: ' + k);
/* Je Verein die elf Spieler mit den meisten Minuten: ein Torwart und zehn Feldspieler. Vor den ersten Spielen zählen die besten Attribute */
function ligaElf() {
  const P = App.paket; if (ligaElf.p === P) return ligaElf.e; const nr = meineLigaNr(), v = new Map(); ligaElf.p = P; ligaElf.e = null; if (!nr || !P.klub) return null;
  for (let i = 0; i < P.n; i++) if (P.S.liga[i] === nr && P.S.vereinId[i] && !JUGEND.test(P.team(i)) && P.haupt[i] < 8 && !isNaN(P.mittel(i))) { const k = P.S.vereinId[i]; if (!v.has(k)) v.set(k, []); v.get(k).push(i); }
  const gespielt = [...v.values()].filter(l => l.reduce((a, i) => a + P.S.min[i], 0) >= 11 * REF_MINUTEN).length >= v.size * .6, e = new Map();
  for (const [k, l] of v) { l.sort((a, b) => gespielt ? P.S.min[b] - P.S.min[a] || P.mittel(b) - P.mittel(a) : P.mittel(b) - P.mittel(a)); const tw = l.filter(i => P.istTW(i)), f = l.filter(i => !P.istTW(i)); if (tw.length && f.length >= 10) e.set(k, tw.slice(0, 1).concat(f.slice(0, 10))); }
  const ich = P.klub.uid | 0; ligaElf.e = e.size >= 6 && e.has(ich) ? { e, ich, gespielt } : null; return ligaElf.e;
}
function teamWerte() {
  const L = ligaElf(); if (!L) return null; if (L.w) return L.w; const P = App.paket, ks = [...L.e.keys()];
  const wert = (l, gr, k, bester) => { const f = l.filter(i => gr === '*' || gr.includes(GRUPPEN[P.haupt[i]])); let s = 0, n = 0, m = -1; for (const i of f) { if (Scout.feld(k).stat) { const v = P.stat(i, k), mi = P.S.min[i]; if (v == null || !mi) continue; s += v * mi; n += mi; } else { const v = P.attr(i, k); if (v == null) continue; s += v; n++; m = Math.max(m, v); } } return n ? bester ? m : s / n : NaN; };
  L.w = TEAM_BEREICHE.map(([name, was, teile]) => {
    const punkte = new Map(ks.map(k => [k, []])), einzel = [];
    for (const [gr, attr, stat] of teile) for (const k of attr.split(' ').concat(L.gespielt && stat ? stat.split(' ') : [])) {
      const w = new Map(ks.map(v => [v, wert(L.e.get(v), gr === '*' ? '*' : gr.split(' '), k, gr === '*')])), ok = ks.filter(v => !isNaN(w.get(v))); if (ok.length < 6 || isNaN(w.get(L.ich))) continue; const s = Float64Array.from(ok, v => w.get(v)).sort(), neg = Scout.feld(k).neg;
      for (const v of ok) { const r = rangAnteil(s, w.get(v)); punkte.get(v).push(100 * (neg ? 1 - r : r)); }
      const ich = w.get(L.ich); einzel.push({ k, ich, mitte: s[s.length >> 1], platz: 1 + ok.filter(v => neg ? w.get(v) < ich - 1e-9 : w.get(v) > ich + 1e-9).length, von: ok.length });
    }
    const m = new Map(ks.filter(k => punkte.get(k).length).map(k => [k, punkte.get(k).reduce((a, b) => a + b, 0) / punkte.get(k).length])), ich = m.get(L.ich); return ich == null ? null : { name, was, p: ich, platz: 1 + [...m.values()].filter(v => v > ich + 1e-9).length, von: m.size, einzel };
  }).filter(Boolean).sort((a, b) => a.p - b.p); return L.w;
}
function teamTraining(P) {
  const L = ligaElf(), l = teamWerte(); if (!l || !l.length) return h('section', { class: 'blatt leer' }, h('h2', null, 'Kein Vergleich mit deiner Liga möglich'), h('p', null, 'Dafür müssen von mindestens sechs Vereinen deiner Liga genug Spieler geladen sein. Das Einzeltraining geht trotzdem.'), knopf('Zum Einzeltraining', () => { App.verein.tr = 'einzeln'; zeichne(); }));
  const schwach = l.filter(q => q.p < 50).slice(0, 3);
  return h('section', { class: 'blatt' }, h('h2', null, schwach.length ? 'Übt öfter: ' + schwach.map(q => q.name).join(', ') : 'In allen Bereichen gehört ihr zur besseren Hälfte der Liga'),
    h('p', { class: 'leise' }, 'Verglichen mit ' + (L.e.size - 1) + ' Vereinen: ' + P.meineLiga() + '. ' + (L.gespielt ? 'Es zählen je Verein die elf Spieler mit den meisten Minuten.' : 'Weil noch kaum gespielt wurde, zählen je Verein die elf Spieler mit den besten Attributen, Statistik noch nicht.') + ' Der Strich ist die Mitte der Liga.'),
    h('div', null, l.map(q => { const d = klappe(q.name, q.platz + '. von ' + q.von, () => [h('p', { class: 'leise klein' }, q.was + '. Je Zeile steht dein Schnitt neben dem mittleren Verein.'), tabelle(['', { t: 'Ihr', z: 1 }, { t: 'Liga', z: 1 }, { t: 'Platz', z: 1 }], q.einzel.slice().sort((a, b) => b.platz - a.platz).map(e => { const q = Scout.feld(e.k), f = q.attr ? v => komma(v, 1) : q.fmt; return [q.name, f(e.ich), f(e.mitte), e.platz + '.']; }))]); d.classList.add('tbereich'); d.querySelector('summary').insertBefore(streifen(q.p, 50), d.querySelector('.wert')); return d; })),
    h('p', { class: 'klein leise' }, 'Deinen Trainingsplan, die Belastung und Verletzungen kann ScoutIQ nicht lesen. Es sieht nur, wo die Mannschaft im Vergleich schwächer ist.'));
}
function standardSchuetzen(P) {
  const l = meineZeilen().filter(i => !P.verliehen(i)), arten = [['freistoesse', 'Freistöße'], ['ecken', 'Ecken'], ['elfmeter', 'Elfmeter'], ['einwuerfe', 'Weite Einwürfe']];
  return h('section', { class: 'blatt' }, h('h2', null, 'Wer schießt?'), h('p', { class: 'leise' }, 'Die besten vier deiner Spieler für jeden Standard. Bei Elfmetern zählt bei gleichem Wert die Nervenstärke, sonst die Technik.'),
    h('div', { class: 'gitter3 standards' }, arten.map(([k, n]) => { const z = k === 'elfmeter' ? 'nerven' : k === 'einwuerfe' ? 'kraft' : 'technik', b = l.filter(i => P.attr(i, k) != null).sort((a, c) => P.attr(c, k) - P.attr(a, k) || (P.attr(c, z) || 0) - (P.attr(a, z) || 0)).slice(0, 4); return h('div', { class: 'kachel' }, h('h3', null, n), b.map(i => h('button', { type: 'button', class: 'szeile', onclick: () => oeffneSpieler(spielerZu(P.id(i))) }, h('span', { class: 'n' }, P.name[i]), h('b', null, P.attr(i, k))))); })));
}

/* ---------- Umschulung ---------- */
const VORWISSEN = v => v >= 12 ? 'kann er fast' : v >= 7 ? 'etwas' : 'kaum';
/* Eignung aller Spieler, die in der eigenen Liga auf dieser Position zu Hause sind */
function positionsMass(g) { const P = App.paket; if (positionsMass.p !== P) { positionsMass.p = P; positionsMass.m = {}; } let q = positionsMass.m[g]; if (q) return q; const nr = meineLigaNr(), s = liga => { const l = []; for (let i = 0; i < P.n; i++) if (P.haupt[i] === g && (!liga || P.S.liga[i] === liga)) { const e = Scout.besteRolle(i, 1 << g).e; if (!isNaN(e)) l.push(e); } return Float64Array.from(l).sort(); }; q = nr ? s(nr) : []; if (q.length < 20) q = s(0); return positionsMass.m[g] = q; }
const positionsRang = (e, g) => { const s = positionsMass(g); return isNaN(e) || s.length < 8 ? null : 100 * rangAnteil(s, e); };
/* Welche Position der Gruppe? Die mit dem meisten Vorwissen, bei Gleichstand nach dem starken Fuß */
function zielPosition(i, g) { const P = App.paket, links = P.S.fuss[2 * i] > P.S.fuss[2 * i + 1]; let b = -1, w = -1; for (let j = 0; j < 15; j++) if (POS_GRUPPE[j] === g && j !== 1) { const v = P.S.pos[15 * i + j] + (/^L/.test(POS_KURZ[j]) === links ? .5 : 0); if (v > w) { w = v; b = j; } } return b; }
function umschulWege(i) {
  const P = App.paket; if (P.istTW(i) || P.haupt[i] > 7) return { jetzt: null, l: [] }; let jetzt = null; const l = [];
  for (let g = 1; g < 8; g++) { const b = Scout.besteRolle(i, 1 << g), r = b.r ? positionsRang(b.e, g) : null; if (r == null) continue; if (P.gruppen[i] >> g & 1) { if (!jetzt || r > jetzt.r) jetzt = { g, r, rolle: b.r, e: b.e }; } else { const j = zielPosition(i, g); l.push({ i, g, r, rolle: b.r, e: b.e, j, kann: P.S.pos[15 * i + j] }); } }
  return { jetzt, l: l.sort((a, b) => b.r - a.r) };
}
/* Wie viele meiner Spieler beherrschen eine Gruppe, wie viele Plätze hat die Formation? */
function kaderDichte() { const P = App.paket, l = meineZeilen().filter(i => !P.verliehen(i)), z = {}; for (const s of plaetze(App.E.formation)) z[s.g] = (z[s.g] || 0) + 1; return GRUPPEN.map((g, n) => ({ g, plaetze: z[g] || 0, da: l.filter(i => P.gruppen[i] >> n & 1).length })); }
function umschulTeil(i) {
  const U = umschulWege(i), l = U.l.filter(q => q.r >= 50).slice(0, 3); if (App.paket.istTW(i) || !U.jetzt) return null;
  return h('section', { class: 'blatt' }, h('h3', null, l.length ? 'Könnte er auch woanders spielen?' : 'Umschulen lohnt sich bei ihm nicht'), h('p', { class: 'klein leise' }, l.length ? 'Seine Attribute, verglichen mit denen, die in deiner Liga dort zu Hause sind. 100 ist der Beste. Auf seiner jetzigen Position hat er ' + zahl(U.jetzt.r) + '.' : 'Auf keiner anderen Position käme er in deiner Liga in die bessere Hälfte.'),
    l.length ? tabelle(['Position', 'Beste Rolle dort', { t: 'Eignung', z: 1 }, { t: 'Rang', z: 1 }, 'Vorwissen'], l.map(q => [h('strong', null, POS_LANG[q.j]), q.rolle.n, komma(q.e, 1), zahl(q.r), VORWISSEN(q.kann) + ' (' + q.kann + ' von 20)'])) : null);
}
function umschulAnsicht() {
  const V = App.verein, P = App.paket; V.um = V.um || 'kader';
  return [segment([['kader', 'Mein Kader'], ['markt', 'Spieler anderer Vereine']], V.um, v => { V.um = v; zeichne(); }, 'Umschulung'), V.um === 'kader' ? umschulKader(P) : umschulMarkt(P, V)];
}
function umschulKader(P) {
  const D = kaderDichte(), duenn = new Set(D.filter(d => d.g !== 'TW' && d.plaetze && d.da < 2 * d.plaetze).map(d => GRUPPEN.indexOf(d.g))), l = [];
  for (const i of meineZeilen()) { const U = umschulWege(i); if (!U.jetzt) continue; const q = U.l.filter(q => q.r >= 55 && (q.r >= U.jetzt.r + 10 || duenn.has(q.g) && q.r >= U.jetzt.r - 10)).sort((a, b) => duenn.has(b.g) - duenn.has(a.g) || b.r - a.r)[0]; if (q) l.push(Object.assign(q, { jetzt: U.jetzt, hilft: duenn.has(q.g) })); }
  l.sort((a, b) => b.hilft - a.hilft || b.r - a.r); const h_ = l.filter(q => q.hilft);
  return h('section', { class: 'blatt' }, h('h2', null, h_.length ? P.name[h_[0].i] + ' könnte dir woanders helfen: ' + POS_LANG[h_[0].j] : l.length ? 'Für ' + (l.length === 1 ? 'einen Spieler' : l.length + ' Spieler') + ' passt eine andere Position besser' : 'Zurzeit lohnt sich keine Umschulung'),
    h('p', { class: 'leise' }, (duenn.size ? 'Dünn besetzt im ' + App.E.formation + ': ' + liste([...duenn].map(g => GRUPPE_NAME[GRUPPEN[g]])) + '. ' : 'Im ' + App.E.formation + ' ist jede Position mindestens doppelt besetzt. ') + 'Verglichen wird mit den Spielern, die in deiner Liga auf dieser Position zu Hause sind. Umschulen dauert Monate, mit Vorwissen und in jungen Jahren geht es schneller.'),
    l.length ? tabelle(['Spieler', { t: 'Alter', z: 1 }, 'Heute', { t: 'Rang', z: 1 }, 'Neue Position', { t: 'Rang dort', z: 1 }, 'Vorwissen', ''], l.map(q => ({ klick: () => oeffneTraining(q.i), z: [h('strong', null, P.name[q.i]), zahl(P.alter(q.i)), P.posText(q.i), zahl(q.jetzt.r), [h('strong', null, POS_LANG[q.j]), h('div', { class: 'klein leise' }, q.rolle.n + ' ' + komma(q.e, 1))], h('span', { class: q.r > q.jetzt.r ? 'gut' : '' }, zahl(q.r)), VORWISSEN(q.kann), q.hilft ? 'dort fehlt dir jemand' : ''] }))) : null);
}
function umschulMarkt(P, V) {
  const M = V.umM || (V.umM = { j: 3, aMax: 23, bezahlbar: true }), g = POS_GRUPPE[M.j], neu = k => v => { M[k] = v; nachEingabe(zeichne); }, bud = App.E.transferbudget * App.E.budgetanteil / 100, l = [];
  for (let i = 0; i < P.n; i++) { if (P.mein(i) || P.haupt[i] < 1 || P.haupt[i] > 7 || P.S.pos[15 * i + M.j] >= KANN || P.gruppen[i] >> g & 1 || M.aMax && !(P.alter(i) <= M.aMax)) continue; const w = P.wert(i); if (M.bezahlbar && !(w != null && w <= bud || !P.S.verein[i])) continue; const b = Scout.besteRolle(i, 1 << g); if (b.r) l.push({ i, e: b.e, rolle: b.r }); }
  l.sort((a, b) => b.e - a.e); const top = l.slice(0, 40).map(q => Object.assign(q, { r: positionsRang(q.e, g), kann: P.S.pos[15 * q.i + M.j] })).filter(q => q.r != null && q.r >= 60);
  return h('section', { class: 'blatt' }, h('h2', null, top.length ? 'Am besten passt ' + P.name[top[0].i] : 'Niemand Passendes gefunden'), h('p', { class: 'leise' }, 'Spieler, die diese Position noch nicht beherrschen, aber die Attribute dafür mitbringen. Sie sind oft günstiger als gelernte. Rang 100 ist der Beste, der in deiner Liga dort zu Hause ist.'),
    h('div', { class: 'filter breiter' }, feldBox('Gesuchte Position', auswahl('um_pos', POS_LANG.map((n, j) => [j, n]).filter(([j]) => j > 1), M.j, v => neu('j')(+v))), feldBox('Alter höchstens', zahlEingabe('um_alter', M.aMax, neu('aMax'), { min: 14, max: 45, platz: 'egal' }))), h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'um_geld', checked: M.bezahlbar, onchange: e => neu('bezahlbar')(e.target.checked) }), h('span', null, 'Nur bezahlbare, Marktwert bis ' + geld(bud))),
    top.length ? tabelle(['Spieler', { t: 'Alter', z: 1 }, 'Heute', { t: 'Marktwert', z: 1 }, 'Beste Rolle dort', { t: 'Eignung', z: 1 }, { t: 'Rang', z: 1 }, 'Vorwissen'], top.map(q => ({ klick: () => { App.blattWunsch = 'profil'; oeffneSpieler(spielerZu(P.id(q.i))); }, z: [[h('strong', null, P.name[q.i]), h('div', { class: 'klein leise' }, P.verein(q.i) || 'vereinslos')], zahl(P.alter(q.i)), P.posText(q.i), P.wert(q.i) == null ? '–' : geld(P.wert(q.i)), q.rolle.n, komma(q.e, 1), zahl(q.r), VORWISSEN(q.kann)] }))) : h('p', { class: 'leise' }, 'Nimm ein höheres Alter oder lass den Preis offen.'));
}
