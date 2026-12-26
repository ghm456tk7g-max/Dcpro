/* ===================================================================
   70 · SPIELWEISE: Block, Abwehrlinie, Pressing, Aufbau und Tempo passend zur Elf aus der Taktik
   Erst die Stärken der Elf im Vergleich mit den Vereinen der eigenen Liga, daraus die Teamanweisungen.
   Die Statistik führt, Attribute ergänzen sie. Was im Spiel eingestellt ist, liest ScoutIQ nicht.
   =================================================================== */
/* pl: Plätze der Elf, gr: Positionen beim Vergleichsverein, a: Attribute, s: Statistik, sa: Anteil der Statistik, wenn sie weniger aussagt als sonst (1 = voll) */
const SW_STAERKEN = {
  vorne: { n: 'Pressing vorne', pl: 'OML OMZ OMR ST', gr: 'OM FL ST', a: 'ausdauer einsatz aggressivitaet teamwork antizipation', s: 'press90 gew90 sprint90' },
  mitte: { n: 'Pressing im Mittelfeld', pl: 'DML DMR', gr: 'DM ZM', a: 'ausdauer einsatz aggressivitaet teamwork stellungsspiel', s: 'press90 gew90 int90' },
  abwehr: { n: 'Schnelle Abwehr', pl: 'LV IVL IVR RV', gr: 'IV AV', a: 'tempo antritt antizipation stellungsspiel', s: 'sprint90 int90', sa: .4 },
  kraft: { n: 'Laufstärke', pl: 'LV IVL IVR RV DML DMR OML OMZ OMR ST', gr: 'IV AV DM ZM OM FL ST', a: 'ausdauer einsatz fitness', s: 'km90 sprint90', sa: .7 },
  zweikampf: { n: 'Zweikampf', pl: 'LV IVL IVR RV DML DMR', gr: 'IV AV DM ZM', a: 'tackling mut aggressivitaet', s: 'tckq tck90' },
  aufbau: { n: 'Spielaufbau hinten', pl: 'TW IVL IVR DML DMR', gr: 'TW IV DM ZM', a: 'passen ballannahme nerven entscheidungen', s: 'passq prog90 verl90' },
  pass: { n: 'Passspiel', pl: 'LV IVL IVR RV DML DMR OML OMZ OMR ST', gr: 'IV AV DM ZM OM FL ST', a: 'passen ballannahme technik ohneball', s: 'passq verl90' },
  konter: { n: 'Kontertempo', pl: 'OML OMZ OMR ST', gr: 'OM FL ST', a: 'tempo antritt ohneball dribbling', s: 'sprint90 drb90', sa: .7 },
  dribbling: { n: 'Dribbling', pl: 'OML OMZ OMR', gr: 'OM FL', a: 'dribbling flair beweglichkeit', s: 'drb90' },
  kreativ: { n: 'Kreativität', pl: 'OML OMZ OMR', gr: 'OM FL', a: 'uebersicht flair technik', s: 'kp90 xa90 chc90' },
  flanken: { n: 'Flanken', pl: 'LV RV OML OMR', gr: 'AV FL', a: 'flanken technik', s: 'fl90 flq' },
  luft: { n: 'Kopfball im Sturm', pl: 'ST', gr: 'ST', a: 'kopfball sprung kraft', s: 'kopfq kopf90' },
  fern: { n: 'Fernschüsse', pl: 'DML DMR OML OMZ OMR', gr: 'DM ZM OM FL', a: 'weitschuesse technik', s: '' },
  gesamt: { n: 'Leistung der ganzen Elf', pl: 'TW LV IVL IVR RV DML DMR OML OMZ OMR ST', gr: 'TW IV AV DM ZM OM FL ST', a: '', s: '', l: 'L' }
};
for (const q of Object.values(SW_STAERKEN)) { for (const k of ['pl', 'gr', 'a', 's']) q[k] = q[k].split(' ').filter(Boolean); for (const k of q.a.concat(q.s)) if (!Scout.feld(k)) throw new Error('Spielweise: ' + k); }
/* o: Auswahl von viel bis wenig, norm: Normalstellung, kern: steht immer in der Liste */
const SW_ANWEISUNGEN = [
  { k: 'block', n: 'Block', ph: 'ohne', norm: 'mittel', kern: 1, o: { hoch: 'Hohes Pressing', mittel: 'Mittlerer Block', tief: 'Tiefer Block' } },
  { k: 'linie', n: 'Abwehrlinie', ph: 'ohne', norm: 'normal', kern: 1, o: { hoch: 'Höher', normal: 'Normal', tief: 'Tiefer' } },
  { k: 'pressing', n: 'Pressing', ph: 'ohne', norm: 'normal', kern: 1, o: { mehr: 'Öfter', normal: 'Normal', weniger: 'Seltener' } },
  { k: 'verlust', n: 'Nach Ballverlust', ph: 'ohne', norm: 'normal', kern: 1, o: { gegen: 'Gegenpressing', normal: 'Normal', zurueck: 'Zurückziehen' } },
  { k: 'abstoss', n: 'Kurze Abstöße des Gegners stören', ph: 'ohne', norm: 'nein', o: { ja: 'Ja', nein: 'Nein' } },
  { k: 'zweikampf', n: 'Zweikämpfe', ph: 'ohne', norm: 'normal', o: { hart: 'Härter', normal: 'Normal', sanft: 'Vorsichtiger' } },
  { k: 'mentalitaet', n: 'Mentalität', ph: 'mit', norm: 'normal', kern: 1, o: { mehr: 'Offensiver', normal: 'Ausgewogen', weniger: 'Vorsichtiger' } },
  { k: 'aufbau', n: 'Aufbau', ph: 'mit', norm: 'normal', kern: 1, o: { kurz: 'Von hinten herausspielen', normal: 'Gemischt', lang: 'Lange Bälle' } },
  { k: 'pass', n: 'Passspiel', ph: 'mit', norm: 'normal', o: { kurz: 'Kürzer', normal: 'Normal', lang: 'Direkter' } },
  { k: 'tempo', n: 'Tempo', ph: 'mit', norm: 'normal', o: { hoch: 'Höher', normal: 'Normal', tief: 'Niedriger' } },
  { k: 'gewinn', n: 'Nach Ballgewinn', ph: 'mit', norm: 'normal', kern: 1, o: { konter: 'Kontern', normal: 'Normal', halten: 'Ball sichern' } },
  { k: 'breite', n: 'Breite', ph: 'mit', norm: 'normal', o: { breit: 'Breiter', normal: 'Normal', eng: 'Enger' } },
  { k: 'dribbling', n: 'Dribbling', ph: 'mit', norm: 'normal', o: { mehr: 'Öfter', normal: 'Normal', weniger: 'Seltener' } },
  { k: 'flanken', n: 'Flanken', ph: 'mit', norm: 'normal', o: { hoch: 'Hoch', normal: 'Gemischt', flach: 'Flach' } },
  { k: 'fern', n: 'Fernschüsse', ph: 'mit', norm: 'normal', o: { mehr: 'Öfter', normal: 'Normal', weniger: 'Seltener' } },
  { k: 'geduld', n: 'Im letzten Drittel', ph: 'mit', norm: 'normal', o: { geduld: 'Ball in den Strafraum spielen', normal: 'Normal' } },
  { k: 'freiheit', n: 'Kreative Freiheit', ph: 'mit', norm: 'normal', o: { mehr: 'Mehr Freiheit', normal: 'Normal', weniger: 'Mehr Disziplin' } }
];
const SW_ANW = Object.fromEntries(SW_ANWEISUNGEN.map(a => [a.k, a])), SW_STILE = { kader: 'Passend zum Kader', huerzeler: 'Hürzeler' }, SW_HUERZELER = { block: 'hoch', linie: 'hoch', pressing: 'mehr', verlust: 'gegen', aufbau: 'kurz' };
const SW_MAX = 6, SW_ANTEIL = { statistik: .7, beides: .5, attribute: 0 }, SW_AB = 900;   /* SW_MAX: so viele Anweisungen höchstens ändern. SW_AB: wenige Minuten ziehen den Rang zur Mitte, wie beim Saisonabschluss */

/* ---------- Stärken ---------- */
/* Rang eines Werts unter allen auf der Position g in der eigenen Liga, sonst weltweit */
function swRang(k, i, g) { const v = Scout.werte(k)[i]; if (isNaN(v)) return null; const nr = GRUPPEN.indexOf(g); let s = Scout.vergleich(k, nr, meineLigaNr()); if (s.length < 20) s = Scout.vergleich(k, nr); if (s.length < 8) return null; const r = rangAnteil(s, v); return 100 * (Scout.feld(k).neg ? 1 - r : r); }
/* Ein Spieler in einer Stärke: { w, st, at, aS } oder null, wenn alle Daten fehlen */
function swSpieler(i, g, q, basis) {
  const P = App.paket, m = l => { l = l.filter(v => v != null); return l.length ? schnitt(l) : null; }, min = P.S.min[i]; if (q.l) { const w = swRang(q.l, i, g); return w == null ? null : { w, st: null, at: null, aS: 0 }; }
  let st = min >= REF_MINUTEN && basis !== 'attribute' ? m(q.s.map(k => swRang(k, i, g))) : null; if (st != null) st = 50 + (st - 50) * min / (min + SW_AB); const at = experte() ? null : m(q.a.map(k => swRang(k, i, g))); if (st == null && at == null) return null;
  const aS = st == null ? 0 : at == null ? 1 : SW_ANTEIL[basis] * (q.sa || 1); return { w: (aS ? aS * st : 0) + (aS < 1 ? (1 - aS) * at : 0), st, at, aS };
}
/* p: 0 bis 100. Mit Liga der Platz unter den Vereinen, sonst der Schnitt der Spieler. Der ist gespreizt, weil Schnitte aus mehreren Spielern eng beieinander liegen */
function swStaerken(e) {
  const L = ligaElf(), S = {};
  for (const [k, q] of Object.entries(SW_STAERKEN)) {
    const l = e.elf.filter(x => x.q && q.pl.includes(x.s.k)).map(x => ({ x, i: x.q.i, g: x.s.g, r: swSpieler(x.q.i, x.s.g, q, e.basis) })), da = l.filter(z => z.r), wert = da.length ? schnitt(da.map(z => z.r.w)) : null, A = S[k] = { k, q, n: q.n, l, wert, p: null, platz: null, von: null }; if (wert == null || 2 * da.length < l.length) continue;
    const v = []; if (L) for (const [verein, elf] of L.e) if (verein !== L.ich) { const w = elf.filter(i => q.gr.includes(GRUPPEN[App.paket.haupt[i]])).map(i => swSpieler(i, GRUPPEN[App.paket.haupt[i]], q, e.basis)).filter(Boolean); if (w.length) v.push(schnitt(w.map(z => z.w))); }
    if (v.length >= 5) { A.p = 100 * rangAnteil(Float64Array.from(v).sort(), wert); A.platz = 1 + v.filter(w => w > wert + 1e-9).length; A.von = v.length + 1; } else A.p = klemme(50 + (wert - 50) * Math.min(2, Math.sqrt(da.length)), 0, 100);
  }
  return S;
}
const swPlatz = A => A.p == null ? 'keine Daten' : A.platz ? 'Platz ' + A.platz + ' von ' + A.von : 'Rang ' + zahl(A.wert);

/* ---------- Vorschlag: aus den Stärken die Anweisungen ---------- */
/* Ergebnis je Anweisung: w Einstellung, t Grund, st beteiligte Stärken. Oben ab 60, unten bis 35. Fehlt etwas, bleibt es normal */
function swVorschlag(e, S) {
  const p = k => S[k].p == null ? 50 : S[k].p, V = {}, s = (k, w, t, ...st) => { const fehlt = st.filter(x => S[x].p == null); V[k] = fehlt.length === st.length ? { w: SW_ANW[k].norm, t: 'Dafür fehlen Daten. Lass es auf Normal.', st, d: 0 } : { w, t, st, d: Math.max(...st.map(x => Math.abs(p(x) - 50))) }; };
  const druck = .6 * p('vorne') + .4 * p('mitte'), schnell = p('abwehr'), stark = druck >= 60 && p('vorne') >= 50;
  if (stark && schnell >= 40) s('block', 'hoch', 'Vorne und im Mittelfeld presst deine Elf besser als die meisten in der Liga, und die Abwehr ist schnell genug für den Platz im Rücken.', 'vorne', 'mitte', 'abwehr');
  else if (stark) s('block', 'mittel', 'Pressen könnte deine Elf auch weiter vorne. Aber die Abwehr ist zu langsam für den großen Raum dahinter.', 'vorne', 'mitte', 'abwehr');
  else if (druck <= 25 || druck <= 35 && schnell <= 35) s('block', 'tief', 'Fürs Pressing ist deine Elf im Vergleich mit der Liga zu schwach. Tief und eng zu stehen passt besser.', 'vorne', 'mitte', 'abwehr');
  else s('block', 'mittel', p('mitte') >= 60 && p('vorne') < 50 ? 'Deine Sechser sind beim Pressing stark, vorne reicht es aber nicht für hohes Pressing. Lass den Gegner bis zur Mitte kommen.' : p('vorne') >= 60 && p('mitte') < 50 ? 'Vorne könntest du früh stören, aber dahinter fehlt es im Mittelfeld. Dann wäre ein Pass durch die Lücke gefährlich.' : druck < 42 ? 'Beim Pressing gehört deine Elf zum unteren Teil der Liga. Hohes Pressing würde der Gegner leicht umspielen.' : 'Beim Pressing liegt deine Elf im Mittelfeld der Liga. Hohes Pressing kostet mehr, als es bringt.', 'vorne', 'mitte', 'abwehr');
  const B = V.block.w;
  if (B === 'hoch') s('linie', schnell >= 50 ? 'hoch' : 'normal', schnell >= 50 ? 'Beim hohen Pressing muss die Abwehr mit nach vorne rücken, sonst reißt ein Loch auf. Schnell genug ist sie.' : 'Zum hohen Pressing würde eine höhere Linie passen. Für ganz hoch ist die Abwehr aber nicht schnell genug.', 'abwehr');
  else if (B === 'tief') s('linie', schnell >= 60 ? 'normal' : 'tief', schnell >= 60 ? 'Der Block steht tief, die Abwehr ist aber schnell genug, um nicht ganz hinten zu kleben.' : 'Zum tiefen Block gehört eine tiefe Abwehrlinie.', 'abwehr');
  else s('linie', schnell >= 65 ? 'hoch' : schnell <= 30 && druck < 56 ? 'tief' : 'normal', schnell >= 65 ? 'Deine Abwehr gehört zu den schnellsten der Liga und kann höher stehen.' : schnell <= 30 && druck < 56 ? 'Deine Abwehr ist langsam. Weiter hinten kann der Gegner keine Bälle in ihren Rücken spielen.' : schnell <= 30 ? 'Deine Abwehr ist langsam. Noch tiefer würde aber ein Loch hinter deinem Pressing entstehen.' : 'Deine Abwehr ist weder besonders schnell noch besonders langsam.', 'abwehr');
  s('pressing', druck >= 65 && p('kraft') >= 60 && B !== 'tief' ? 'mehr' : druck <= 30 ? 'weniger' : 'normal', druck >= 65 && p('kraft') >= 60 && B !== 'tief' ? 'Beim Pressing gehört deine Elf zu den stärkeren der Liga, und laufstark genug ist sie auch.' : druck >= 65 ? 'Pressen kann deine Elf, aber für mehr ist sie nicht laufstark genug.' : druck <= 30 ? 'Beim Pressing gehört deine Elf zu den schwächeren der Liga. Mehr davon macht sie nur müde.' : 'Mehr Pressing würde deine Elf nur müde machen.', 'vorne', 'mitte', 'kraft');
  s('verlust', p('vorne') >= 60 && p('mitte') >= 50 && B !== 'tief' ? 'gegen' : p('vorne') <= 30 && p('mitte') <= 50 || B === 'tief' ? 'zurueck' : 'normal', p('vorne') >= 60 && p('mitte') >= 50 && B !== 'tief' ? 'Vorne setzen alle sofort nach, und das Mittelfeld rückt nach.' : p('vorne') <= 30 && p('mitte') <= 50 || B === 'tief' ? 'Nach einem Ballverlust gleich hinten ordnen. Fürs Nachsetzen fehlt es vorne.' : 'Dauerndes Gegenpressing gibt deine Elf nicht her. Wer nah am Ball ist, darf nachsetzen.', 'vorne', 'mitte');
  s('abstoss', B === 'hoch' && p('vorne') >= 65 ? 'ja' : 'nein', B === 'hoch' && p('vorne') >= 65 ? 'Wer so gut presst, kann den Torwart zu langen Bällen zwingen.' : 'Das lohnt sich nur mit hohem Pressing und sehr laufstarken Leuten vorne.', 'vorne');
  s('zweikampf', p('zweikampf') >= 75 ? 'hart' : p('zweikampf') <= 20 ? 'sanft' : 'normal', p('zweikampf') >= 75 ? 'Im Zweikampf gehört deine Elf zu den stärksten der Liga und darf hart rangehen. Denk an die Karten.' : p('zweikampf') <= 20 ? 'Im Zweikampf ist deine Elf schwach. Besser stellen als grätschen.' : 'Weder besonders zweikampfstark noch schwach.', 'zweikampf');
  s('mentalitaet', p('gesamt') >= 70 ? 'mehr' : p('gesamt') <= 30 ? 'weniger' : 'normal', p('gesamt') >= 70 ? 'Deine Elf gehört zu den besten der Liga. Gegen die meisten Gegner darfst du mehr riskieren.' : p('gesamt') <= 30 ? 'Die meisten Gegner sind besser besetzt. Geh weniger Risiko ein.' : 'Deine Elf liegt im Mittelfeld der Liga. Gegen schwache Gegner darf es eine Stufe mehr sein.', 'gesamt');
  s('aufbau', p('aufbau') >= 60 ? 'kurz' : p('aufbau') <= 30 && p('luft') >= 50 ? 'lang' : 'normal', p('aufbau') >= 60 ? 'Torwart, Innenverteidiger und Sechser sind sicher am Ball. Spiel auch die Abstöße kurz.' : p('aufbau') <= 30 && p('luft') >= 50 ? 'Hinten ist deine Elf unsicher am Ball, vorne ist dein Stürmer aber stark im Kopfball. Spiel auch die Abstöße lang.' : p('aufbau') <= 30 ? 'Hinten fehlt die Sicherheit am Ball. Lange Bälle bringen aber auch wenig, denn vorne kann sie keiner festmachen.' : 'Ganz sicher ist der Aufbau nicht. Unter Druck darf es auch mal lang werden.', 'aufbau', 'luft');
  const kurz = p('pass') >= 62 && V.aufbau.w !== 'lang', lang = p('pass') <= 40 && Math.max(p('konter'), p('luft')) >= 60 && V.aufbau.w !== 'kurz', halten = p('konter') <= 33 && p('pass') >= 55, flott = p('pass') >= 55 && p('kraft') >= 60 && !halten, eng = p('flanken') <= 35 && p('kreativ') >= 50 && p('luft') < 67;   /* Kein Vorschlag darf einem anderen widersprechen */
  s('pass', kurz ? 'kurz' : lang ? 'lang' : 'normal', kurz ? 'Im Passspiel gehört deine Elf zu den besseren der Liga.' : lang ? 'Im Passspiel ist deine Elf schwach, vorne ist aber Tempo oder Kopfballstärke da.' : p('pass') >= 62 ? 'Am Ball ist deine Elf sicher, nur hinten nicht. Deshalb nicht nur kurz spielen.' : p('pass') <= 40 ? 'Im Passspiel ist deine Elf schwach. Direkter zu spielen hilft aber auch nicht.' : 'Weder für viele kurze noch für viele lange Pässe ist deine Elf besonders gut.', 'pass', 'konter', 'luft');
  s('tempo', flott ? 'hoch' : p('kraft') <= 25 && p('pass') >= 45 ? 'tief' : 'normal', flott ? 'Sicher am Ball und laufstark: Das reicht für mehr Tempo.' : p('kraft') <= 25 && p('pass') >= 45 ? 'Besonders laufstark ist deine Elf nicht. Dann hilft es, den Ball ruhig laufen zu lassen.' : halten ? 'Deine Elf ist sicher am Ball, aber vorne nicht schnell. Ruhig bleiben bringt mehr als Hektik.' : p('kraft') >= 60 ? 'Laufstark genug ist deine Elf, aber nicht sicher genug am Ball.' : 'Für mehr Tempo ist deine Elf nicht laufstark genug.', 'pass', 'kraft');
  s('gewinn', p('konter') >= 60 ? 'konter' : halten ? 'halten' : 'normal', p('konter') >= 60 ? 'Vorne hast du Tempo. Nach einem Ballgewinn sofort nach vorne.' : halten ? 'Vorne fehlt das Tempo für Konter, am Ball ist deine Elf aber sicher.' : 'Für ein reines Konterspiel ist deine Elf vorne nicht schnell genug.', 'konter', 'pass');
  s('breite', p('flanken') >= 65 ? 'breit' : eng ? 'eng' : 'normal', p('flanken') >= 65 ? 'Außen hast du gute Flankengeber.' : eng ? 'Beim Flanken ist deine Elf schwach, durch die Mitte geht mehr.' : p('flanken') <= 35 ? 'Von außen kommt wenig, enger zu spielen hilft aber auch nicht.' : 'Außen und innen ist deine Elf etwa gleich stark.', 'flanken', 'kreativ', 'luft');
  s('dribbling', p('dribbling') >= 72 ? 'mehr' : p('dribbling') <= 25 ? 'weniger' : 'normal', p('dribbling') >= 72 ? 'Deine Leute hinter der Spitze sind stark im Dribbling.' : p('dribbling') <= 25 ? 'Im Dribbling ist deine Elf schwach.' : 'Beim Dribbling liegt deine Elf im Mittelfeld der Liga.', 'dribbling');
  s('flanken', p('luft') >= 67 ? 'hoch' : p('luft') <= 33 && p('flanken') >= 40 ? 'flach' : 'normal', p('luft') >= 67 ? 'Dein Stürmer ist stark im Kopfball.' : p('luft') <= 33 && p('flanken') >= 40 ? 'Dein Stürmer ist schwach im Kopfball. Flach kommt er eher an den Ball.' : 'Kein klarer Vorteil für hohe oder flache Flanken.', 'luft', 'flanken');
  s('fern', p('fern') >= 75 ? 'mehr' : p('fern') <= 25 ? 'weniger' : 'normal', p('fern') >= 75 ? 'Aus dem Mittelfeld kommen gute Schützen.' : p('fern') <= 25 ? 'Aus der Ferne hast du keine guten Schützen. Lieber weiterspielen.' : 'Weder besonders gute noch schlechte Schützen aus der Ferne.', 'fern');
  s('geduld', p('kreativ') >= 65 && p('pass') >= 55 ? 'geduld' : 'normal', p('kreativ') >= 65 && p('pass') >= 55 ? 'Deine Elf ist kreativ und sicher am Ball.' : 'Für langes Kombinieren am Strafraum fehlen die Ideen oder die Sicherheit.', 'kreativ', 'pass');
  s('freiheit', p('kreativ') >= 78 ? 'mehr' : p('kreativ') <= 20 ? 'weniger' : 'normal', p('kreativ') >= 78 ? 'Deine Kreativen gehören zu den besten der Liga. Lass sie machen.' : p('kreativ') <= 20 ? 'Klare Vorgaben helfen, denn Ideen hat deine Elf wenige.' : 'Kein Grund, vom Normalen abzuweichen.', 'kreativ');
  return V;
}
/* Gilt am Ende: eigene Wahl, sonst der Stil, sonst der Vorschlag. Mehr als sechs Änderungen schlägt ScoutIQ nicht vor, die übrigen stehen als Möglichkeit dabei */
function swRechne(probe) {   /* probe: Stärken für die Prüfung */
  const T = taktik(), e = tkElf(), S = probe || swStaerken(e), V = swVorschlag(e, S), stil = T.stil === 'huerzeler' ? SW_HUERZELER : {}, l = SW_ANWEISUNGEN.map(a => { const v = V[a.k], eigen = a.o[T.spiel[a.k]] ? T.spiel[a.k] : null, ziel = stil[a.k] || null; return { a, v, eigen, ziel, w: eigen || ziel || v.w, auch: null, weg: false }; });
  /* Beißt sich ein Vorschlag mit der eigenen Wahl oder dem Stil, gibt er nach */
  const wahl = () => Object.fromEntries(l.map(z => [z.a.k, z.w])), beisst = () => swStreit(wahl(), S, []).length;
  const auf = (...m) => { const vor = beisst(), w = m.map(z => z.w); for (const z of m) z.w = z.a.norm; if (beisst() < vor) { m.forEach((z, i) => { z.auch = w[i]; z.weg = true; }); return true; } m.forEach((z, i) => { z.w = w[i]; }); return false; };
  while (beisst()) { const f = l.filter(z => !z.eigen && !z.ziel && z.w !== z.a.norm); if (!f.some(z => auf(z)) && !f.some((z, i) => f.slice(i + 1).some(y => auf(z, y)))) break; }   /* erst einzeln, dann zu zweit: Manche hängen aneinander, wie Abstöße stören am hohen Pressing */
  let n = l.filter(z => z.w !== z.a.norm && (z.eigen || z.ziel)).length; for (const z of l.filter(z => z.w !== z.a.norm && !z.eigen && !z.ziel).sort((x, y) => (y.a.kern || 0) - (x.a.kern || 0) || y.v.d - x.v.d)) if (n < SW_MAX) n++; else { z.auch = z.w; z.w = z.a.norm; }
  const W = wahl(); return { e, S, V, l, W, n: l.filter(z => z.w !== z.a.norm).length, streit: swStreit(W, S, l) };
}
/* Was sich beißt. Prüft, was am Ende gilt, also auch die eigene Wahl */
function swStreit(W, S, l) {
  const r = [], A = (titel, text) => r.push({ titel, text }), p = k => S[k].p == null ? 50 : S[k].p, n = l.filter(z => z.w !== z.a.norm).length, kraft = [W.block === 'hoch', W.pressing === 'mehr', W.verlust === 'gegen', W.tempo === 'hoch'].filter(Boolean).length;
  if (W.block === 'hoch' && W.linie === 'tief') A('Hohes Pressing mit tiefer Abwehrlinie', 'Dazwischen entsteht ein großes Loch. Stell die Linie höher oder den Block auf mittel.'); if (W.block === 'tief' && W.linie === 'hoch') A('Tiefer Block mit hoher Abwehrlinie', 'Beides steht sich im Weg. Zum tiefen Block gehört eine tiefe oder normale Linie.');
  if (W.block === 'tief' && (W.pressing === 'mehr' || W.verlust === 'gegen')) A('Tiefer Block mit viel Pressing', 'Wer tief steht, wartet ab. Mehr Pressing zieht deine Leute aus der Ordnung.'); if (W.linie === 'tief' && W.block === 'mittel' && (W.pressing === 'mehr' || W.verlust === 'gegen')) A('Viel Pressing mit tiefer Abwehrlinie', 'Hinter den Leuten, die pressen, entsteht ein Loch. Stell die Linie auf Normal.'); if (W.abstoss === 'ja' && W.block !== 'hoch') A('Abstöße stören ohne hohes Pressing', 'Dafür müssen deine Leute vorne stehen. Ohne hohes Pressing läuft es ins Leere.');
  if (W.linie === 'hoch' && p('abwehr') <= 35) A('Hohe Abwehrlinie mit langsamer Abwehr', 'Bälle in den Rücken werden gefährlich. Deine Abwehr: ' + swPlatz(S.abwehr) + '.'); if (W.block === 'hoch' && p('vorne') <= 35) A('Hohes Pressing mit zu wenig Druck vorne', 'Der Gegner spielt sich leicht frei. Pressing vorne: ' + swPlatz(S.vorne) + '.');
  if (kraft >= 3 && p('kraft') < 60) A('Das macht deine Elf schnell müde', 'Laufstärke: ' + swPlatz(S.kraft) + '. Plane früh Wechsel ein oder stell eine Sache auf Normal, wenn du führst.');
  if (W.aufbau === 'kurz' && p('aufbau') <= 35) A('Herausspielen mit unsicherer Abwehr', 'Ballverluste vor dem eigenen Tor sind teuer. Spielaufbau hinten: ' + swPlatz(S.aufbau) + '.'); if (W.aufbau === 'lang' && W.pass === 'kurz' || W.aufbau === 'kurz' && W.pass === 'lang') A('Aufbau und Passspiel widersprechen sich', 'Entscheide dich hinten und vorne für kurz oder für lang.');
  if (W.gewinn === 'halten' && (W.pass === 'lang' || W.tempo === 'hoch')) A('Ball sichern und trotzdem schnell nach vorne', 'Nach dem Ballgewinn ruhig, danach hektisch: Das passt nicht zusammen.'); if (W.flanken === 'hoch' && p('luft') <= 35) A('Hohe Flanken ohne Kopfballspieler', 'Kopfball im Sturm: ' + swPlatz(S.luft) + '. Flach ist besser.'); if (W.breite === 'eng' && W.flanken === 'hoch') A('Eng spielen und hoch flanken', 'Wer eng steht, kommt selten zum Flanken.');
  if (n > SW_MAX + 2) A(n + ' geänderte Anweisungen', 'Je mehr du vorgibst, desto schwerer verstehen deine Spieler die Taktik. Fang mit den wichtigsten an.'); return r;
}
/* Wem fehlt etwas für hohes Pressing? Spieler unter der Mitte der Liga, der schwächste zuerst, dazu der beste Ersatz im Kader */
function swLuecken(R) {
  const e = R.e, l = []; for (const k of ['vorne', 'mitte', 'abwehr', 'aufbau']) for (const z of R.S[k].l) if (z.r && z.r.w < 42 && !(k === 'aufbau' && l.some(y => y.i === z.i))) l.push({ k, i: z.i, x: z.x, r: z.r });
  const je = new Map(); for (const z of l.sort((a, b) => a.r.w - b.r.w)) if (!je.has(z.i)) je.set(z.i, z);
  return [...je.values()].slice(0, 5).map(z => { const besser = z.x.ersatz.map(q => ({ i: q.i, r: swSpieler(q.i, z.x.s.g, SW_STAERKEN[z.k], e.basis) })).filter(q => q.r && q.r.w >= z.r.w + 10).sort((a, b) => b.r.w - a.r.w)[0]; return Object.assign(z, { besser: besser || null }); });
}
/* Scout: gleiche Position, in der fehlenden Stärke im besseren Drittel */
function swSuche(z) {
  const q = SW_STAERKEN[z.k], T = tkBasis(), geld_ = App.E.transferbudget, stat = experte() || T !== 'attribute' && (q.sa || 1) > .5, regeln = (stat ? q.s : q.a).slice(0, 2).map(k => ({ k, op: '>', art: 'rang', w: 65 }));
  SU.F = Object.assign(kopie(Scout.LEER), { pos: [z.x.s.j], wMax: geld_ > 0 ? geld_ : null, minMin: T === 'attribute' ? null : REF_MINUTEN, regeln }); SU.sort = { k: 'swert', r: -1 }; SU.satz = 'ueberblick'; SU.view = null; SU.sicht = 'tabelle'; SU.auf = false; Scout.alles = true; gehe('scout');
}

/* ===== Ansicht ===== */
function spielweiseAnsicht() {
  const T = taktik(), R = swRechne(), ex = experte(), H = T.stil === 'huerzeler', kurz = T.basis === 'attribute' && !ex ? 0 : R.e.elf.filter(x => x.q && App.paket.S.min[x.q.i] < REF_MINUTEN).length, zeigen = R.l.filter(z => z.a.kern || z.w !== z.a.norm || z.eigen), rest = R.l.filter(z => !zeigen.includes(z)), L = ligaElf(), eigene = Object.keys(T.spiel).length;
  const gruppe = ph => { const l = zeigen.filter(z => z.a.ph === ph); return h('div', null, h('h4', null, ph === 'ohne' ? 'Ohne Ball' : 'Mit Ball'), h('div', { class: 'swliste' }, l.map(z => swZeile(R, z)))); };
  return [h('section', { class: 'blatt', id: 'swkopf' }, h('div', { class: 'kopfzeile' }, h('h2', null, H ? 'Hürzeler-Fußball mit deiner Elf' : 'So sollte deine Elf spielen'), eigene ? h('button', { type: 'button', class: 'textknopf', id: 'swneu', onclick: () => tkAendern(T => { T.spiel = {}; }) }, 'Meine Änderungen verwerfen') : null),
    h('p', { class: 'leise' }, (H ? 'Früh und aggressiv pressen, hoch stehen, sofort nachsetzen und von hinten herausspielen: So beschreiben Berichte diesen Stil. Die fünf Anweisungen dafür sind fest, der Rest richtet sich nach deiner Elf.' : 'Aus den Stärken deiner Elf im Vergleich mit ' + (L ? 'den Vereinen deiner Liga' : 'anderen Spielern') + '. Klick auf eine Zeile zeigt den Grund.')),
    h('div', { class: 'reihe' }, segment(Object.entries(SW_STILE), T.stil, v => tkAendern(T => { T.stil = v; }), 'Spielstil'), ex ? null : segment(Object.entries(TK_BASIS), T.basis, v => tkAendern(T => { T.basis = v; }), 'Was zählt')),
    kurz ? h('p', { class: 'klein leise', id: 'swkurz' }, (kurz === 1 ? 'Einer aus der Elf hat' : kurz + ' aus der Elf haben') + ' noch keine ' + REF_MINUTEN + ' Minuten gespielt. ' + (ex ? 'Dafür fehlt die Statistik.' : 'Dort zählen nur die Attribute.')) : null),
  R.streit.length ? h('section', { class: 'blatt', id: 'swstreit' }, h('h3', null, R.streit.length === 1 ? 'Eine Sache passt nicht zusammen' : R.streit.length + ' Sachen passen nicht zusammen'), h('ul', { class: 'tkliste' }, R.streit.map(q => h('li', null, zeichen('warn', 'var(--mittel)'), h('div', null, h('strong', null, q.titel), h('p', { class: 'leise' }, q.text)))))) : null,
  h('section', { class: 'blatt', id: 'swliste' }, h('h3', null, 'Das stellst du im Spiel ein'), h('div', { class: 'tkzwei' }, gruppe('ohne'), gruppe('mit')), rest.length ? klappe('Alles andere auf Normal lassen', rest.length + ' Anweisungen', () => h('div', { class: 'swliste' }, rest.map(z => swZeile(R, z)))) : null, h('p', { class: 'klein leise' }, 'Im Spiel heißen manche Anweisungen etwas anders. Was dort gerade eingestellt ist, liest ScoutIQ nicht.')),
  H ? swLueckenTeil(R) : null, swStaerkenTeil(R, L), swErklaerung(L)];
}
function swZeile(R, z) {
  const a = z.a, d = klappe(a.n, a.o[z.w], () => {
    const wahl = auswahl('sw_' + a.k, [['', 'ScoutIQ wählt']].concat(Object.entries(a.o)), z.eigen || '', v => tkAendern(T => { if (v) T.spiel[a.k] = v; else delete T.spiel[a.k]; }));
    return [z.ziel ? h('p', null, 'Das gehört zum Hürzeler-Stil.' + (z.v.w === z.ziel ? ' Es passt auch zu deiner Elf: ' : ' Für deine Elf wäre „' + a.o[z.v.w] + '“ besser: ') + z.v.t) : h('p', null, z.v.t + (z.auch ? ' „' + a.o[z.auch] + (z.weg ? '“ würde zu deiner Elf passen, beißt sich aber mit einer anderen Anweisung.' : '“ wäre auch möglich, aber ändere nicht zu viel auf einmal.') : '')), z.eigen ? h('p', { class: 'leise' }, 'Du hast „' + a.o[z.eigen] + '“ gewählt. ScoutIQ rät zu „' + a.o[z.ziel || z.v.w] + '“.') : null,
      schritte(z.v.st.map(k => [R.S[k].n, swPlatz(R.S[k])])), feldBox('Selbst festlegen', wahl)];
  }, SW.auf === a.k); d.dataset.k = a.k; d.addEventListener('toggle', () => { if (d.open) SW.auf = a.k; else if (SW.auf === a.k) SW.auf = null; });
  const s = d.querySelector('summary .wert'); if (z.w !== a.norm) s.classList.add('swan'); if (z.ziel && !z.eigen && z.v.w !== z.ziel) s.prepend(zeichen('warn', 'var(--mittel)', 14), ' '); if (z.eigen) s.append(h('small', null, ' (deine Wahl)')); return d;
}
const SW = App.spielsicht = { auf: null };
function swLueckenTeil(R) {
  const P = App.paket, l = swLuecken(R), was = { vorne: 'presst zu wenig', mitte: 'presst zu wenig', abwehr: 'zu langsam für die hohe Linie', aufbau: 'unsicher im Aufbau' };
  return h('section', { class: 'blatt', id: 'swluecken' }, h('h3', null, l.length ? 'Wer dafür noch nicht passt' : 'Deine Elf passt zu diesem Stil'), h('p', { class: 'leise' }, l.length ? 'Diese Spieler liegen dabei klar unter der Mitte deiner Liga. Rang 50 ist die Mitte.' : 'Keiner aus der Elf fällt beim Pressing, beim Tempo in der Abwehr oder im Aufbau deutlich ab.'),
    l.length ? h('ul', { class: 'tkliste' }, l.map(z => h('li', null, h('div', null, h('strong', null, P.name[z.i] + ' (' + z.x.s.kurz + '): ' + was[z.k]), h('p', { class: 'leise' }, SW_STAERKEN[z.k].n + ': Rang ' + zahl(z.r.w) + '.' + (z.besser ? ' In deinem Kader besser: ' + P.name[z.besser.i] + ' mit Rang ' + zahl(z.besser.r.w) + '. ' : ' Im Kader hast du dafür keinen Besseren.'), z.besser ? h('button', { type: 'button', class: 'textknopf', onclick: () => tkSetze(z.x.s.k, P.id(z.besser.i)) }, 'Einsetzen') : null)), knopf('Spieler suchen', () => swSuche(z), 'klein')))) : null);
}
function swStaerkenTeil(R, L) {
  const l = Object.values(R.S).filter(A => A.p != null).sort((a, b) => b.p - a.p); return h('section', { class: 'blatt', id: 'swstaerken' }, h('h3', null, 'Stärken deiner Elf'), h('p', { class: 'leise' }, L ? 'Verglichen mit ' + (L.e.size - 1) + ' Vereinen: ' + App.paket.meineLiga() + '. Der Strich ist die Mitte der Liga.' : 'Für einen Vergleich mit deiner Liga sind zu wenige Vereine geladen. Verglichen wird mit einzelnen Spielern.'),
    l.length ? h('div', null, l.map(A => { const d = klappe(A.n, swPlatz(A), () => swTabelle(A)); d.classList.add('tbereich'); d.querySelector('summary').insertBefore(streifen(A.platz ? A.p : A.wert, 50), d.querySelector('.wert')); return d; })) : h('p', null, 'Dafür fehlen Daten.'));
}
/* Wer trägt wie viel bei, und welche Werte zählen */
function swTabelle(A) {
  const P = App.paket, q = A.q, ex = experte(), nr = meineLigaNr(), mitte = (k, g) => { let s = Scout.vergleich(k, GRUPPEN.indexOf(g), nr); if (s.length < 20) s = Scout.vergleich(k, GRUPPEN.indexOf(g)); return s.length ? s[s.length >> 1] : NaN; }, m = l => { l = l.filter(v => !isNaN(v)); return l.length ? schnitt(l) : NaN; }, r = v => v == null ? '–' : zahl(v), an = A.l.find(z => z.r && z.r.st != null && z.r.at != null), sp = q.l ? [] : ex ? [{ t: 'Statistik', z: 1 }] : [{ t: 'Statistik', z: 1 }, { t: 'Attribute', z: 1 }];
  const k = (tkBasis() === 'attribute' ? [] : q.s).concat(ex ? [] : q.a, q.l ? [q.l] : []); return h('div', null, tabelle(['Spieler', { t: 'Rang', z: 1 }].concat(sp), A.l.slice().sort((a, b) => (b.r ? b.r.w : -1) - (a.r ? a.r.w : -1)).map(z => ({ klick: () => oeffneSpieler(spielerZu(P.id(z.i))), z: [[h('strong', null, P.name[z.i]), h('div', { class: 'klein leise' }, z.x.s.n)], z.r ? zahl(z.r.w) : 'keine Daten'].concat(q.l ? [] : ex ? [r(z.r && z.r.st)] : [r(z.r && z.r.st), r(z.r && z.r.at)]) }))),
    h('p', { class: 'klein leise' }, 'Rang 0 bis 100 unter allen auf derselben Position in deiner Liga.' + (an ? ' Die Statistik zählt ' + zahl(an.r.aS * 100) + ' %, die Attribute ' + zahl(100 - an.r.aS * 100) + ' %.' : '') + (q.l ? '' : ' Unter ' + REF_MINUTEN + ' Minuten zählt die Statistik nicht.')),
    tabelle(['Wert', { t: 'Deine Elf', z: 1 }, { t: 'Mitte der Liga', z: 1 }], k.map(k => { const f = Scout.feld(k), fmt = v => isNaN(v) ? '–' : f.attr ? komma(v, 1) : f.fmt(v), w = Scout.werte(k); return [f.name + (f.neg ? ' (weniger ist besser)' : ''), fmt(m(A.l.filter(z => !f.stat || P.S.min[z.i] >= REF_MINUTEN).map(z => w[z.i]))), fmt(m(A.l.map(z => mitte(k, z.x.s.g))))]; })));
}
function swErklaerung(L) {
  const ex = experte(); return h('section', { class: 'blatt' }, klappe('So kommt die Spielweise zustande', '', () => h('ul', { class: 'faust' }, [
    'Zuerst misst ScoutIQ vierzehn Stärken deiner Elf. Jeder Spieler wird mit den anderen auf seiner Position in deiner Liga verglichen, daraus entsteht der Schnitt der Elf.', L ? 'Dann bekommt jeder andere Verein deiner Liga dieselbe Rechnung, mit den elf Spielern, die am meisten gespielt haben. So entsteht dein Platz.' : null,
    ex ? null : 'Bei „Statistik“ zählen die Zahlen dieser Saison 70 %, die Attribute 30 %. Bei „Beides“ je zur Hälfte. Bei Tempo und Laufstärke zählen die Attribute stärker, weil die Statistik das kaum misst.', 'Gehört deine Elf dabei zum oberen oder unteren Teil der Liga, weicht der Vorschlag von Normal ab. Höchstens ' + SW_MAX + ' Anweisungen, weil zu viele die Taktik schwerer verständlich machen.',
    'Wo die Grenzen liegen und was zusammenpasst, sind Annahmen von ScoutIQ, keine Werte aus dem Spiel. Den nächsten Gegner kennt es nicht.', 'Der Hürzeler-Stil ist eine Deutung aus Berichten, keine Vorlage aus dem Spiel.'
  ].filter(Boolean).map(t => h('li', null, t)))));
}
