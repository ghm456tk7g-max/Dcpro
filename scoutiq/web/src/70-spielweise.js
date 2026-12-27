/* ===================================================================
   70 · SPIELWEISE: alle Teamanweisungen aus FM27 passend zur Elf aus der Taktik
   Erst die Stärken der Elf im Vergleich mit den Vereinen der eigenen Liga, daraus die Anweisungen.
   Die Statistik führt, Attribute ergänzen sie. Was im Spiel eingestellt ist, liest ScoutIQ nicht,
   der Nutzer trägt es einmal ein. Dann geht jeder Vorschlag davon aus und nennt nur die Änderungen.
   =================================================================== */
/* pl: Plätze der Elf, gr: Positionen beim Vergleichsverein, a: Attribute, s: Statistik, sa: Anteil der Statistik, wenn sie weniger aussagt als sonst (1 = voll),
   ol: ohne Vergleich der Vereine, weil bei ihnen links und rechts nicht bekannt sind */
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
  kette: { n: 'Zusammenspiel der Abwehr', pl: 'LV IVL IVR RV', gr: 'IV AV', a: 'stellungsspiel antizipation teamwork konzentration', s: 'int90', sa: .4 },
  aussen: { n: 'Außenverteidiger nach vorne', pl: 'LV RV', gr: 'AV', a: 'ausdauer tempo ohneball flanken', s: 'prog90 fl90 sprint90' },
  kopfhinten: { n: 'Kopfball in der Abwehr', pl: 'IVL IVR', gr: 'IV', a: 'kopfball sprung stellungsspiel', s: 'kopfq kopf90 klar90' },
  standards: { n: 'Kopfball bei Standards', pl: 'IVL IVR ST', gr: 'IV ST', a: 'kopfball sprung kraft', s: 'kopfq kopf90' },
  links: { n: 'Über links nach vorne', pl: 'LV OML', gr: 'AV FL', a: 'passen dribbling technik', s: 'prog90 drb90 kp90', ol: 1 },
  zentrum: { n: 'Durch die Mitte nach vorne', pl: 'DML DMR OMZ', gr: 'DM ZM OM', a: 'passen dribbling technik', s: 'prog90 drb90 kp90', ol: 1 },
  rechts: { n: 'Über rechts nach vorne', pl: 'RV OMR', gr: 'AV FL', a: 'passen dribbling technik', s: 'prog90 drb90 kp90', ol: 1 },
  gesamt: { n: 'Leistung der ganzen Elf', pl: 'TW LV IVL IVR RV DML DMR OML OMZ OMR ST', gr: 'TW IV AV DM ZM OM FL ST', a: '', s: '', l: 'L' }
};
for (const q of Object.values(SW_STAERKEN)) { for (const k of ['pl', 'gr', 'a', 's']) q[k] = q[k].split(' ').filter(Boolean); for (const k of q.a.concat(q.s)) if (!Scout.feld(k)) throw new Error('Spielweise: ' + k); }
/* Namen, Reihenfolge und Gruppen wie im Spiel (FM27, deutsch). gr: Gruppe dort, gr2: steht dort noch einmal, o: Auswahl, norm: neutrale Stellung, kern: steht immer in der Liste.
   Sicher aus dem Spiel sind alle Namen der Anweisungen und die Auswahl in SW_VORLAGE. Die übrige Auswahl folgt der englischen Fassung und kann im Spiel etwas anders heißen.
   Stufen mit viel_ und sehr_ schlägt ScoutIQ nie vor, sie zählen aber als eingestellt */
const SW_ANWEISUNGEN = [
  { k: 'mentalitaet', n: 'Grundausrichtung', ph: 'mit', gr: 'Ganz oben, neben dem Stil', norm: 'normal', kern: 1, o: { sehr_weniger: 'Sehr defensiv', viel_weniger: 'Defensiv', weniger: 'Vorsichtig', normal: 'Ausgewogen', mehr: 'Kontrolliert', viel_mehr: 'Offensiv', sehr_mehr: 'Sehr offensiv' } },
  { k: 'pass', n: 'Passspiel', ph: 'mit', gr: 'Übersicht', norm: 'normal', o: { viel_kurz: 'Viel kürzer', kurz: 'Kürzer', normal: 'Ausgewogen', lang: 'Direkter', viel_lang: 'Viel direkter' } },
  { k: 'tempo', n: 'Tempo', ph: 'mit', gr: 'Übersicht', norm: 'normal', o: { viel_tief: 'Viel geringer', tief: 'Geringer', normal: 'Standard', hoch: 'Höher', viel_hoch: 'Viel höher' } },
  { k: 'breite', n: 'Angriffsbreite', ph: 'mit', gr: 'Übersicht', norm: 'normal', o: { viel_eng: 'Viel enger', eng: 'Enger', normal: 'Standard', breit: 'Breiter', viel_breit: 'Viel breiter' } },
  { k: 'gewinn', n: 'Offensives Umschalten', ph: 'mit', gr: 'Übersicht', norm: 'normal', kern: 1, o: { konter: 'Konter', normal: 'Standard', halten: 'Geduldiger Aufbau' } },
  { k: 'freiheit', n: 'Kreative Freiheit', ph: 'mit', gr: 'Übersicht', norm: 'normal', o: { mehr: 'Kreativer spielen', normal: 'Ausgewogen', weniger: 'Disziplinierter spielen' } },
  { k: 'zeitspiel', n: 'Zeitspiel', ph: 'mit', gr: 'Übersicht', norm: 'normal', o: { weniger: 'Seltener', normal: 'Standard', mehr: 'Häufiger' } },
  { k: 'standards', n: 'Standards rausholen', ph: 'mit', gr: 'Übersicht', norm: 'normal', o: { halten: 'Ball im Spiel halten', normal: 'Standard' } },
  { k: 'geduld', n: 'Geduld', ph: 'mit', gr: 'Angriffsdrittel', norm: 'normal', o: { geduld: 'Geduldig spielen', normal: 'Ausgewogen', frueh: 'Früh in den Strafraum' } },
  { k: 'fern', n: 'Fernschüsse', ph: 'mit', gr: 'Angriffsdrittel', norm: 'normal', o: { mehr: 'Häufiger', normal: 'Ausgewogen', weniger: 'Seltener' } },
  { k: 'flanken', n: 'Flankenstil', ph: 'mit', gr: 'Angriffsdrittel', norm: 'normal', o: { flach: 'Flache Flanken', normal: 'Ausgewogen', hoch: 'Hohe Flanken' } },
  { k: 'dribbling', n: 'Dribbling', ph: 'mit', gr: 'Angriffsdrittel', gr2: 'Übergangsdrittel', norm: 'normal', o: { mehr: 'Häufiger', normal: 'Ausgewogen', weniger: 'Seltener' } },
  { k: 'laeufe', n: 'Unterstützende Läufe', ph: 'mit', gr: 'Übergangsdrittel', norm: 'normal', o: { beide: 'Auf beiden Flügeln', links: 'Auf dem linken Flügel', rechts: 'Auf dem rechten Flügel', normal: 'Ausgewogen' } },
  { k: 'richtung', n: 'Aufbauspiel', ph: 'mit', gr: 'Übergangsdrittel', norm: 'normal', o: { links: 'Links', mitte: 'Zentrum', rechts: 'Rechts', normal: 'Ausgewogen' } },
  { k: 'aufnahme', n: 'Pass-Aufnahme', ph: 'mit', gr: 'Übergangsdrittel', norm: 'normal', o: { fuss: 'In den Fuß', normal: 'Ausgewogen', raum: 'In den Raum' } },
  { k: 'aufbau', n: 'Spielaufbau-Strategie', ph: 'mit', gr: 'Aufbaudrittel', norm: 'normal', kern: 1, o: { kurz: 'Durch Pressing spielen', normal: 'Ausgewogen', lang: 'Pressing überspielen' } },
  { k: 'abstoesse', n: 'Abstöße', ph: 'mit', gr: 'Aufbaudrittel', norm: 'normal', o: { kurz: 'Kurz', normal: 'Gemischt', lang: 'Lang' } },
  { k: 'twtempo', n: 'Spielaufbau TW (Geschwindigkeit)', ph: 'mit', gr: 'Aufbaudrittel', norm: 'normal', o: { langsam: 'Langsamer', normal: 'Ausgewogen', schnell: 'Schneller' } },
  { k: 'twziel', n: 'Spielaufbau TW', ph: 'mit', gr: 'Aufbaudrittel', norm: 'normal', o: { iv: 'Innenverteidiger', av: 'Außenverteidiger', mf: 'Mittelfeldspieler', st: 'Stürmer', normal: 'Ausgewogen' } },
  { k: 'block', n: 'Pressinglinie', ph: 'ohne', gr: 'Übersicht', norm: 'mittel', kern: 1, o: { hoch: 'Hohes Pressing', mittel: 'Mittlerer Block', tief: 'Tiefer Block' } },
  { k: 'linie', n: 'Defensivlinie', ph: 'ohne', gr: 'Übersicht', norm: 'normal', kern: 1, o: { viel_hoch: 'Viel höher', hoch: 'Höher', normal: 'Standard', tief: 'Tiefer', viel_tief: 'Viel tiefer' } },
  { k: 'verhalten', n: 'Verhalten Defensivlinie', ph: 'ohne', gr: 'Übersicht', norm: 'normal', o: { raus: 'Öfter herausrücken', normal: 'Ausgewogen', fallen: 'Öfter fallen lassen' } },
  { k: 'pressing', n: 'Pressingauslösung', ph: 'ohne', gr: 'Übersicht', norm: 'normal', kern: 1, o: { mehr: 'Häufiger', normal: 'Ausgewogen', weniger: 'Seltener' } },
  { k: 'verlust', n: 'Defensives Umschalten', ph: 'ohne', gr: 'Übersicht', norm: 'normal', kern: 1, o: { gegen: 'Gegenpressing', normal: 'Standard', zurueck: 'Neu formieren' } },
  { k: 'zweikampf', n: 'Tackling', ph: 'ohne', gr: 'Übersicht', norm: 'normal', o: { hart: 'Aggressiver', normal: 'Standard', sanft: 'Zurückhaltender' } },
  { k: 'abstoss', n: 'Torwart – Spielaufbau kurz', ph: 'ohne', gr: 'Hohes Pressing', norm: 'nein', o: { ja: 'Ja', nein: 'Nein' } },
  { k: 'falle', n: 'Pressingfalle', ph: 'ohne', gr: 'Hohes Pressing', gr2: 'Mittlerer Block', norm: 'normal', o: { aussen: 'Nach außen lenken', normal: 'Ausgewogen', innen: 'Nach innen lenken' } },
  { k: 'gflanken', n: 'Gegnerische Flanken', ph: 'ohne', gr: 'Tiefer Block', norm: 'normal', o: { verhindern: 'Flanken verhindern', normal: 'Ausgewogen', zulassen: 'Flanken zulassen' } }
];
const SW_ANW = Object.fromEntries(SW_ANWEISUNGEN.map(a => [a.k, a])), SW_STILE = { kader: 'Passend zum Kader', huerzeler: 'Hürzeler' }, SW_HUERZELER = { block: 'hoch', linie: 'hoch', pressing: 'mehr', verlust: 'gegen', aufbau: 'kurz' };
/* So steht der Stil „Vertikales Tiki-Taka“ im Spiel, abgelesen von zwei Bildern */
const SW_VORLAGE = { n: 'Vertikales Tiki-Taka', ist: { mentalitaet: 'mehr', pass: 'kurz', tempo: 'tief', breite: 'viel_eng', gewinn: 'konter', freiheit: 'mehr', zeitspiel: 'normal', standards: 'halten', geduld: 'geduld', fern: 'normal', flanken: 'flach', dribbling: 'normal', laeufe: 'beide', richtung: 'mitte', aufnahme: 'normal', aufbau: 'kurz', abstoesse: 'kurz', twtempo: 'normal', twziel: 'iv', block: 'hoch', linie: 'hoch', verhalten: 'normal', pressing: 'mehr', verlust: 'gegen', zweikampf: 'normal', abstoss: 'ja', falle: 'normal', gflanken: 'normal' } };
const SW_PAKETE = [['aufbau', 'abstoesse', 'twziel', 'twtempo', 'pass', 'gewinn', 'tempo'], ['block', 'linie', 'verhalten', 'abstoss', 'pressing', 'verlust', 'falle']];   /* gehören zusammen */
const swArt = w => w.replace(/^(viel|sehr)_/, '');   /* „Viel enger“ zählt bei Widersprüchen wie „Enger“ */
const SW_MAX = 6, SW_ANTEIL = { statistik: .7, beides: .5, attribute: 0 }, SW_AB = 900;   /* SW_MAX: so viele Anweisungen höchstens ändern. SW_AB: wenige Minuten ziehen den Rang zur Mitte, wie beim Saisonabschluss */

/* ---------- Stärken ---------- */
/* Zahlen aus einer schwächeren Liga zählen weniger, wie bei der Leistung im Modell. In der eigenen Liga bleibt alles, wie es ist */
function swWert(k, i) {
  const P = App.paket, K = App.K, v = Scout.werte(k)[i], f = Scout.feld(k), lig = f.stat && FELD[k] ? FELD[k].lig || 0 : 0, nr = P.S.liga[i]; if (isNaN(v) || !lig || !meineLigaNr() || nr === meineLigaNr() || !K || !(K.ligaF > 0)) return v;
  if (swWert.K !== K) { swWert.K = K; swWert.m = new Map(); } let x = swWert.m.get(nr); if (x === undefined) swWert.m.set(nr, x = ligaFaktor(P.liga(i), App.E).f); const q = (1 - lig * (1 - x)) / (1 - lig * (1 - K.ligaF)); return f.neg ? v / q : v * q;
}
/* Rang eines Werts unter allen auf der Position g in der eigenen Liga, sonst weltweit */
function swRang(k, i, g) { const v = swWert(k, i); if (isNaN(v)) return null; const nr = GRUPPEN.indexOf(g); let s = Scout.vergleich(k, nr, meineLigaNr()); if (s.length < 20) s = Scout.vergleich(k, nr); if (s.length < 8) return null; const r = rangAnteil(s, v); return 100 * (Scout.feld(k).neg ? 1 - r : r); }
/* Ein Spieler in einer Stärke: { w, st, at, aS } oder null, wenn alle Daten fehlen */
function swSpieler(i, g, q, basis) {
  const P = App.paket, m = l => { l = l.filter(v => v != null); return l.length ? schnitt(l) : null; }, min = P.S.min[i]; if (q.l) { const w = swRang(q.l, i, g); return w == null ? null : { w, st: null, at: null, aS: 0 }; }
  let st = min >= REF_MINUTEN && basis !== 'attribute' ? m(q.s.map(k => swRang(k, i, g))) : null; if (st != null) st = 50 + (st - 50) * min / (min + SW_AB); const at = experte() ? null : m(q.a.map(k => swRang(k, i, g))); if (st == null && at == null) return null;
  const aS = st == null ? 0 : at == null ? 1 : SW_ANTEIL[basis] * (q.sa || 1); return { w: (aS ? aS * st : 0) + (aS < 1 ? (1 - aS) * at : 0), st, at, aS };
}
/* So stark sind die anderen Vereine der Liga darin. Ändert sich nur mit neuen Daten */
function swVereine(q, basis) {
  const P = App.paket, K = App.K, L = ligaElf(), M = swVereine; if (M.P !== P || M.K !== K || M.L !== L) { M.P = P; M.K = K; M.L = L; M.m = new Map(); } const k = q.n + basis + experte(); let v = M.m.get(k); if (v) return v; v = [];
  if (L && !q.ol) for (const [verein, elf] of L.e) if (verein !== L.ich) { const w = elf.filter(i => q.gr.includes(GRUPPEN[P.haupt[i]])).map(i => swSpieler(i, GRUPPEN[P.haupt[i]], q, basis)).filter(Boolean); if (w.length) v.push(schnitt(w.map(z => z.w))); }
  M.m.set(k, v = Float64Array.from(v).sort()); return v;
}
/* p: 0 bis 100. Mit Liga der Platz unter den Vereinen, sonst der Schnitt der Spieler. Der ist gespreizt, weil Schnitte aus mehreren Spielern eng beieinander liegen */
function swStaerken(e) {
  const S = {};
  for (const [k, q] of Object.entries(SW_STAERKEN)) {
    const l = e.elf.filter(x => x.q && q.pl.includes(x.s.k)).map(x => ({ x, i: x.q.i, g: x.s.g, r: swSpieler(x.q.i, x.s.g, q, e.basis) })), da = l.filter(z => z.r), wert = da.length ? schnitt(da.map(z => z.r.w)) : null, A = S[k] = { k, q, n: q.n, l, wert, p: null, platz: null, von: null }; if (wert == null || 2 * da.length < l.length) continue;
    const v = swVereine(q, e.basis);
    if (v.length >= 5) { A.p = 100 * rangAnteil(v, wert); A.platz = 1 + v.filter(w => w > wert + 1e-9).length; A.von = v.length + 1; } else A.p = klemme(50 + (wert - 50) * Math.min(2, Math.sqrt(da.length)), 0, 100);
  }
  return S;
}
const swPlatz = A => A.p == null ? 'keine Daten' : A.platz ? 'Platz ' + A.platz + ' von ' + A.von : 'Rang ' + zahl(A.wert);

/* ---------- Vorschlag: aus den Stärken die Anweisungen ---------- */
/* Ergebnis je Anweisung: w Einstellung, t Grund, st beteiligte Stärken, d wie deutlich, fehlt: keine Daten. Oben ab 60, unten bis 35. Fehlt alles, bleibt es neutral */
function swVorschlag(e, S) {
  const p = k => S[k].p == null ? 50 : S[k].p, V = {}, s = (k, w, t, ...st) => { const fehlt = st.filter(x => S[x].p == null); V[k] = st.length && fehlt.length === st.length ? { w: SW_ANW[k].norm, t: 'Dafür fehlen Daten.', st, d: 0, fehlt: true } : { w, t, st, d: Math.max(0, ...st.map(x => Math.abs(p(x) - 50))), fehlt: false }; };
  const druck = .6 * p('vorne') + .4 * p('mitte'), schnell = p('abwehr'), stark = druck >= 60 && p('vorne') >= 50;
  if (stark && schnell >= 40) s('block', 'hoch', 'Vorne und im Mittelfeld presst deine Elf besser als die meisten in der Liga, und die Abwehr ist schnell genug für den Platz im Rücken.', 'vorne', 'mitte', 'abwehr');
  else if (stark) s('block', 'mittel', 'Pressen könnte deine Elf auch weiter vorne. Aber die Abwehr ist zu langsam für den großen Raum dahinter.', 'vorne', 'mitte', 'abwehr');
  else if (druck <= 25 || druck <= 35 && schnell <= 35) s('block', 'tief', 'Fürs Pressing ist deine Elf im Vergleich mit der Liga zu schwach. Tief und eng zu stehen passt besser.', 'vorne', 'mitte', 'abwehr');
  else s('block', 'mittel', p('mitte') >= 60 && p('vorne') < 50 ? 'Deine Sechser sind beim Pressing stark, vorne reicht es aber nicht für hohes Pressing. Lass den Gegner bis zur Mitte kommen.' : p('vorne') >= 60 && p('mitte') < 50 ? 'Vorne könntest du früh stören, aber dahinter fehlt es im Mittelfeld. Dann wäre ein Pass durch die Lücke gefährlich.' : druck < 42 ? 'Beim Pressing gehört deine Elf zum unteren Teil der Liga. Hohes Pressing würde der Gegner leicht umspielen.' : 'Beim Pressing liegt deine Elf im Mittelfeld der Liga. Hohes Pressing kostet mehr, als es bringt.', 'vorne', 'mitte', 'abwehr');
  const B = V.block.w;
  if (B === 'hoch') s('linie', schnell >= 50 ? 'hoch' : 'normal', schnell >= 50 ? 'Beim hohen Pressing muss die Abwehr mit nach vorne rücken, sonst reißt ein Loch auf. Schnell genug ist sie.' : 'Zum hohen Pressing würde eine höhere Linie passen. Für ganz hoch ist die Abwehr aber nicht schnell genug.', 'abwehr');
  else if (B === 'tief') s('linie', schnell >= 60 ? 'normal' : 'tief', schnell >= 60 ? 'Der Block steht tief, die Abwehr ist aber schnell genug, um nicht ganz hinten zu kleben.' : 'Zum tiefen Block gehört eine tiefe Defensivlinie.', 'abwehr');
  else s('linie', schnell >= 65 ? 'hoch' : schnell <= 30 && druck < 56 ? 'tief' : 'normal', schnell >= 65 ? 'Deine Abwehr gehört zu den schnellsten der Liga und kann höher stehen.' : schnell <= 30 && druck < 56 ? 'Deine Abwehr ist langsam. Weiter hinten kann der Gegner keine Bälle in ihren Rücken spielen.' : schnell <= 30 ? 'Deine Abwehr ist langsam. Noch tiefer würde aber ein Loch hinter deinem Pressing entstehen.' : 'Deine Abwehr ist weder besonders schnell noch besonders langsam.', 'abwehr');
  s('pressing', druck >= 65 && p('kraft') >= 60 && B !== 'tief' ? 'mehr' : druck <= 30 ? 'weniger' : 'normal', druck >= 65 && p('kraft') >= 60 && B !== 'tief' ? 'Beim Pressing gehört deine Elf zu den stärkeren der Liga, und laufstark genug ist sie auch.' : druck >= 65 ? 'Pressen kann deine Elf, aber für mehr ist sie nicht laufstark genug.' : druck <= 30 ? 'Beim Pressing gehört deine Elf zu den schwächeren der Liga. Mehr davon macht sie nur müde.' : 'Mehr Pressing würde deine Elf nur müde machen.', 'vorne', 'mitte', 'kraft');
  s('verlust', p('vorne') >= 60 && p('mitte') >= 50 && B !== 'tief' ? 'gegen' : p('vorne') <= 30 && p('mitte') <= 50 || B === 'tief' ? 'zurueck' : 'normal', p('vorne') >= 60 && p('mitte') >= 50 && B !== 'tief' ? 'Vorne setzen alle sofort nach, und das Mittelfeld rückt nach.' : p('vorne') <= 30 && p('mitte') <= 50 || B === 'tief' ? 'Nach einem Ballverlust gleich hinten ordnen. Fürs Nachsetzen fehlt es vorne.' : 'Dauerndes Gegenpressing gibt deine Elf nicht her. Wer nah am Ball ist, darf nachsetzen.', 'vorne', 'mitte');
  s('abstoss', B === 'hoch' && p('vorne') >= 65 ? 'ja' : 'nein', B === 'hoch' && p('vorne') >= 65 ? '„Ja“ stört den gegnerischen Torwart beim kurzen Abspiel. Wer so gut presst, kann ihn zu langen Bällen zwingen.' : '„Ja“ stört den gegnerischen Torwart beim kurzen Abspiel. Das lohnt sich nur mit hohem Pressing und starken Leuten vorne.', 'vorne');
  s('zweikampf', p('zweikampf') >= 75 ? 'hart' : p('zweikampf') <= 20 ? 'sanft' : 'normal', p('zweikampf') >= 75 ? 'Im Zweikampf gehört deine Elf zu den stärksten der Liga und darf hart rangehen. Denk an die Karten.' : p('zweikampf') <= 20 ? 'Im Zweikampf ist deine Elf schwach. Besser stellen als grätschen.' : 'Weder besonders zweikampfstark noch schwach.', 'zweikampf');
  s('mentalitaet', p('gesamt') >= 70 ? 'mehr' : p('gesamt') <= 30 ? 'weniger' : 'normal', p('gesamt') >= 70 ? 'Deine Elf gehört zu den besten der Liga. Gegen die meisten Gegner darfst du mehr riskieren.' : p('gesamt') <= 30 ? 'Die meisten Gegner sind besser besetzt. Geh weniger Risiko ein.' : 'Deine Elf liegt im Mittelfeld der Liga. Gegen schwache Gegner darf es eine Stufe mehr sein.', 'gesamt');
  s('aufbau', p('aufbau') >= 60 ? 'kurz' : p('aufbau') <= 30 && p('luft') >= 50 ? 'lang' : 'normal', p('aufbau') >= 60 ? 'Torwart, Innenverteidiger und Sechser sind sicher am Ball und können sich durch das Pressing spielen.' : p('aufbau') <= 30 && p('luft') >= 50 ? 'Hinten ist deine Elf unsicher am Ball, vorne ist dein Stürmer aber stark im Kopfball. Spiel lieber über das Pressing hinweg.' : p('aufbau') <= 30 ? 'Hinten fehlt die Sicherheit am Ball. Lange Bälle bringen aber auch wenig, denn vorne kann sie keiner festmachen.' : 'Ganz sicher ist der Aufbau nicht. Unter Druck darf es auch mal lang werden.', 'aufbau', 'luft');
  const kurz = p('pass') >= 62 && V.aufbau.w !== 'lang', lang = p('pass') <= 40 && Math.max(p('konter'), p('luft')) >= 60 && V.aufbau.w !== 'kurz', halten = p('konter') <= 33 && p('pass') >= 55, flott = p('pass') >= 55 && p('kraft') >= 60 && !halten, eng = p('flanken') <= 35 && p('kreativ') >= 50 && p('luft') < 67;   /* Kein Vorschlag darf einem anderen widersprechen */
  s('pass', kurz ? 'kurz' : lang ? 'lang' : 'normal', kurz ? 'Im Passspiel gehört deine Elf zu den besseren der Liga.' : lang ? 'Im Passspiel ist deine Elf schwach, vorne ist aber Tempo oder Kopfballstärke da.' : p('pass') >= 62 ? 'Am Ball ist deine Elf sicher, nur hinten nicht. Deshalb nicht nur kurz spielen.' : p('pass') <= 40 ? 'Im Passspiel ist deine Elf schwach. Direkter zu spielen hilft aber auch nicht.' : 'Weder für viele kurze noch für viele lange Pässe ist deine Elf besonders gut.', 'pass', 'konter', 'luft');
  s('tempo', flott ? 'hoch' : p('kraft') <= 25 && p('pass') >= 45 ? 'tief' : 'normal', flott ? 'Sicher am Ball und laufstark: Das reicht für mehr Tempo.' : p('kraft') <= 25 && p('pass') >= 45 ? 'Besonders laufstark ist deine Elf nicht. Dann hilft es, den Ball ruhig laufen zu lassen.' : halten ? 'Deine Elf ist sicher am Ball, aber vorne nicht schnell. Ruhig bleiben bringt mehr als Hektik.' : p('kraft') >= 60 ? 'Laufstark genug ist deine Elf, aber nicht sicher genug am Ball.' : 'Für mehr Tempo ist deine Elf nicht laufstark genug.', 'pass', 'kraft');
  s('gewinn', p('konter') >= 60 ? 'konter' : halten ? 'halten' : 'normal', p('konter') >= 60 ? 'Vorne hast du Tempo. Nach einem Ballgewinn sofort nach vorne.' : halten ? 'Vorne fehlt das Tempo für Konter, am Ball ist deine Elf aber sicher.' : 'Für ein reines Konterspiel ist deine Elf vorne nicht schnell genug.', 'konter', 'pass');
  s('breite', p('flanken') >= 65 ? 'breit' : eng ? 'eng' : 'normal', p('flanken') >= 65 ? 'Außen hast du gute Flankengeber.' : eng ? 'Beim Flanken ist deine Elf schwach, durch die Mitte geht mehr.' : p('flanken') <= 35 ? 'Von außen kommt wenig, enger zu spielen hilft aber auch nicht.' : 'Außen und innen ist deine Elf etwa gleich stark.', 'flanken', 'kreativ', 'luft');
  s('dribbling', p('dribbling') >= 72 ? 'mehr' : p('dribbling') <= 25 ? 'weniger' : 'normal', p('dribbling') >= 72 ? 'Deine Leute hinter der Spitze sind stark im Dribbling.' : p('dribbling') <= 25 ? 'Im Dribbling ist deine Elf schwach.' : 'Beim Dribbling liegt deine Elf im Mittelfeld der Liga.', 'dribbling');
  s('flanken', p('luft') >= 67 ? 'hoch' : p('luft') <= 33 && p('flanken') >= 40 ? 'flach' : 'normal', p('luft') >= 67 ? 'Dein Stürmer ist stark im Kopfball.' : p('luft') <= 33 && p('flanken') >= 40 ? 'Dein Stürmer ist schwach im Kopfball. Flach kommt er eher an den Ball.' : 'Kein klarer Vorteil für hohe oder flache Flanken.', 'luft', 'flanken');
  s('fern', p('fern') >= 75 ? 'mehr' : p('fern') <= 25 ? 'weniger' : 'normal', p('fern') >= 75 ? 'Aus dem Mittelfeld kommen gute Schützen.' : p('fern') <= 25 ? 'Aus der Ferne hast du keine guten Schützen. Lieber weiterspielen.' : 'Weder besonders gute noch schlechte Schützen aus der Ferne.', 'fern');
  s('geduld', p('kreativ') >= 65 && p('pass') >= 55 ? 'geduld' : p('kreativ') <= 35 && p('luft') >= 70 ? 'frueh' : 'normal', p('kreativ') >= 65 && p('pass') >= 55 ? 'Deine Elf ist kreativ und sicher am Ball.' : p('kreativ') <= 35 && p('luft') >= 70 ? 'Ideen hat deine Elf wenige, aber einen starken Kopfballspieler. Bring den Ball früh in den Strafraum.' : 'Für langes Kombinieren am Strafraum fehlen die Ideen oder die Sicherheit.', 'kreativ', 'pass');
  s('freiheit', p('kreativ') >= 78 ? 'mehr' : p('kreativ') <= 20 ? 'weniger' : 'normal', p('kreativ') >= 78 ? 'Deine Kreativen gehören zu den besten der Liga. Lass sie machen.' : p('kreativ') <= 20 ? 'Klare Vorgaben helfen, denn Ideen hat deine Elf wenige.' : 'Für mehr Freiheit ist deine Elf nicht kreativ genug, strenge Vorgaben braucht sie aber auch nicht.', 'kreativ');
  /* Folgt aus dem Aufbau */
  const A = V.aufbau.w, G = V.gewinn.w, folgt = k => { V[k].d *= .5; };
  s('abstoesse', A, A === 'kurz' ? 'Wer hinten sicher am Ball ist, spielt auch den Abstoß kurz.' : A === 'lang' ? 'Hinten ist deine Elf unsicher. Schlag den Abstoß lang auf deinen kopfballstarken Stürmer.' : 'Mal kurz, mal lang: So kann sich der Gegner nicht darauf einstellen.', 'aufbau', 'luft'); folgt('abstoesse');
  s('twziel', A === 'kurz' ? 'iv' : A === 'lang' ? 'st' : 'normal', A === 'kurz' ? 'Deine Innenverteidiger können den Angriff eröffnen.' : A === 'lang' ? 'Dein Stürmer kann lange Bälle mit dem Kopf festmachen.' : 'Lass den Torwart selbst entscheiden, wen er anspielt.', 'aufbau', 'luft'); folgt('twziel');
  s('twtempo', G === 'konter' && p('konter') >= 70 ? 'schnell' : G !== 'konter' && V.tempo.w === 'tief' && p('pass') >= 55 ? 'langsam' : 'normal', G === 'konter' && p('konter') >= 70 ? 'Vorne bist du schnell. Ein schneller Abwurf startet den Konter.' : G !== 'konter' && V.tempo.w === 'tief' && p('pass') >= 55 ? 'Deine Elf spielt besser ruhig. Der Torwart darf sich Zeit lassen.' : 'Der Torwart soll je nach Lage schnell oder ruhig abspielen.', 'konter', 'pass'); folgt('twtempo');
  /* Wer trägt den Ball nach vorne: links, Mitte, rechts */
  const zone = [['links', p('links'), 'links'], ['mitte', p('zentrum'), 'in der Mitte'], ['rechts', p('rechts'), 'rechts']].sort((a, b) => b[1] - a[1]), klar = zone[0][1] >= 58 && zone[0][1] - zone[1][1] >= 12, sL = swSeite(S, 'LV'), sR = swSeite(S, 'RV'), av = p('aussen'), einer = sL != null && sR != null && Math.abs(sL - sR) >= 20 && Math.max(sL, sR) >= 58 ? sL > sR ? 'links' : 'rechts' : null;
  s('richtung', klar ? zone[0][0] : 'normal', klar ? 'Am besten kommt deine Elf ' + zone[0][2] + ' nach vorne.' : 'Links, rechts und in der Mitte kommt deine Elf etwa gleich gut nach vorne.', 'links', 'zentrum', 'rechts');
  s('laeufe', einer ? einer : av >= 60 && schnell >= 35 ? 'beide' : 'normal', einer ? 'Dein ' + (einer === 'links' ? 'linker' : 'rechter') + ' Außenverteidiger ist nach vorne deutlich stärker als der andere. Der andere sichert ab.' : av >= 60 && schnell >= 35 ? 'Beide Außenverteidiger sind nach vorne stark, und die Abwehr ist schnell genug zum Absichern.' : av >= 60 ? 'Nach vorne sind deine Außenverteidiger stark. Die Abwehr ist aber zu langsam, um beide ständig mitlaufen zu lassen.' : 'Deine Außenverteidiger sind nach vorne nicht besonders stark. Sie sollen nur mitlaufen, wenn es passt.', 'aussen', 'abwehr');
  s('aufnahme', p('konter') >= 70 ? 'raum' : p('konter') <= 30 && p('pass') >= 55 ? 'fuss' : 'normal', p('konter') >= 70 ? 'Vorne bist du schnell. Bälle in den Lauf nutzen das aus.' : p('konter') <= 30 && p('pass') >= 55 ? 'Vorne fehlt das Tempo, am Ball ist deine Elf aber sicher. Dann lieber in den Fuß.' : 'Kein klarer Vorteil für Pässe in den Fuß oder in den Lauf.', 'konter', 'pass');
  s('standards', p('pass') >= 62 && p('standards') <= 40 ? 'halten' : 'normal', p('pass') >= 62 && p('standards') <= 40 ? 'Bei Ecken und Freistößen ist deine Elf im Kopfball schwach. Am Ball bringt sie mehr.' : p('standards') >= 60 ? 'Bei Ecken und Freistößen ist deine Elf im Kopfball stark. Hol ruhig welche raus.' : 'Kein Grund, Ecken und Freistöße zu meiden.', 'standards', 'pass');
  s('zeitspiel', 'normal', 'Das hängt vom Spielstand ab. Stell es erst höher, wenn du kurz vor Schluss führst.');
  /* Ohne Ball */
  s('verhalten', schnell >= 70 && p('kette') >= 55 && V.linie.w === 'hoch' ? 'raus' : schnell <= 20 && B !== 'hoch' ? 'fallen' : 'normal', schnell >= 70 && p('kette') >= 55 && V.linie.w === 'hoch' ? 'Deine Abwehr ist schnell und eingespielt genug, um früh herauszurücken.' : schnell <= 20 && B !== 'hoch' ? 'Deine Abwehr ist langsam. Sie soll sich rechtzeitig fallen lassen.' : 'Die Abwehr soll je nach Lage herausrücken oder sich fallen lassen.', 'abwehr', 'kette');
  s('falle', B !== 'tief' && p('mitte') >= 72 ? 'innen' : B !== 'tief' && p('mitte') <= 30 ? 'aussen' : 'normal', B === 'tief' ? 'Beim tiefen Block spielt die Pressingfalle keine Rolle.' : p('mitte') >= 72 ? 'Deine Sechser sind beim Pressing stark. Lock den Gegner in die Mitte.' : p('mitte') <= 30 ? 'Im Mittelfeld ist deine Elf beim Pressing schwach. Lenk den Gegner nach außen.' : 'Kein klarer Vorteil für innen oder außen.', 'mitte');
  s('gflanken', p('kopfhinten') >= 70 ? 'zulassen' : p('kopfhinten') <= 30 ? 'verhindern' : 'normal', p('kopfhinten') >= 70 ? 'Deine Innenverteidiger sind stark im Kopfball. Flanken sind für dich nicht so gefährlich.' : p('kopfhinten') <= 30 ? 'Deine Innenverteidiger sind schwach im Kopfball. Lass den Gegner nicht in Ruhe flanken.' : 'Im Kopfball liegen deine Innenverteidiger im Mittelfeld der Liga.', 'kopfhinten');
  return V;
}
/* Rang eines Außenverteidigers nach vorne */
function swSeite(S, k) { const z = S.aussen.l.find(z => z.x.s.k === k); return z && z.r ? z.r.w : null; }
/* Passt eine Einstellung, die schon im Spiel steht? '' heißt ja, sonst der Grund dagegen. Großzügiger als der Vorschlag: Was ordentlich passt, bleibt stehen */
function swPasst(S, V) {
  const p = k => S[k].p == null ? 50 : S[k].p, druck = .6 * p('vorne') + .4 * p('mitte'), schnell = p('abwehr'), j = (gut, t) => gut ? '' : t, best = Math.max(p('links'), p('zentrum'), p('rechts')), seite = k => { const w = swSeite(S, k); return w == null ? 50 : w; };
  const unsicher = 'Dafür ist deine Elf am Ball nicht sicher genug.', schwachK = 'Dafür ist deine Elf nicht kreativ genug.', gut = 'Dafür ist deine Elf zu gut besetzt.', R = {
    mentalitaet: { mehr: j(p('gesamt') >= 45, 'Für so viel Risiko ist deine Elf nicht gut genug besetzt.'), viel_mehr: j(p('gesamt') >= 65, 'Für so viel Risiko ist deine Elf nicht gut genug besetzt.'), sehr_mehr: j(p('gesamt') >= 85, 'So viel Risiko lohnt sich nur, wenn du unbedingt ein Tor brauchst.'), weniger: j(p('gesamt') <= 65, gut), viel_weniger: j(p('gesamt') <= 40, gut), sehr_weniger: j(p('gesamt') <= 15, 'Das lohnt sich nur, um kurz vor Schluss eine Führung zu halten.') },
    pass: { kurz: j(p('pass') >= 40, unsicher), viel_kurz: j(p('pass') >= 60, unsicher), lang: j(Math.max(p('konter'), p('luft')) >= 45, 'Vorne fehlen Tempo und Kopfballstärke für direkte Bälle.'), viel_lang: j(Math.max(p('konter'), p('luft')) >= 65, 'Vorne fehlen Tempo und Kopfballstärke für direkte Bälle.') },
    tempo: { hoch: j(p('kraft') >= 45 && p('pass') >= 40, p('kraft') < 45 ? 'Dafür ist deine Elf nicht laufstark genug.' : unsicher), viel_hoch: j(p('kraft') >= 65 && p('pass') >= 60, p('kraft') < 65 ? 'Dafür ist deine Elf nicht laufstark genug.' : unsicher), tief: j(p('pass') >= 35, 'Langsam spielen hilft nur, wenn du den Ball sicher hältst.'), viel_tief: j(p('pass') >= 60, 'Langsam spielen hilft nur, wenn du den Ball sicher hältst.') },
    breite: { eng: j(p('kreativ') >= 40, 'Durch die enge Mitte kommst du nur mit kreativen Leuten.'), viel_eng: j(p('kreativ') >= 60, 'Durch die sehr enge Mitte kommst du nur mit sehr kreativen Leuten.'), breit: j(p('flanken') >= 45, 'Breit stehen bringt wenig, wenn von außen keine guten Flanken kommen.'), viel_breit: j(p('flanken') >= 65, 'So breit zu stehen bringt nur mit sehr guten Flanken etwas.') },
    gewinn: { konter: j(p('konter') >= 40, 'Vorne ist deine Elf nicht schnell genug für Konter.'), halten: j(p('pass') >= 45, unsicher) },
    freiheit: { mehr: j(p('kreativ') >= 45, schwachK), weniger: j(p('kreativ') <= 65, 'Deine Elf ist kreativ. Zu strenge Vorgaben bremsen sie.') },
    zeitspiel: { mehr: '', weniger: '' }, standards: { halten: j(p('standards') < 70, 'Bei Ecken und Freistößen ist deine Elf im Kopfball stark. Das verschenkst du damit.') },
    geduld: { geduld: j(p('kreativ') >= 40 && p('pass') >= 45, p('kreativ') < 40 ? schwachK : unsicher), frueh: j(p('luft') >= 50, 'Dafür brauchst du vorne einen starken Kopfballspieler.') },
    fern: { mehr: j(p('fern') >= 45, 'Aus der Ferne hast du nicht genug gute Schützen.'), weniger: j(p('fern') <= 72, 'Du hast gute Schützen aus der Ferne. Lass sie schießen.') },
    flanken: { flach: j(p('luft') <= 70, 'Dein Stürmer ist stark im Kopfball. Das verschenkst du damit.'), hoch: j(p('luft') >= 45, 'Dein Stürmer ist dafür im Kopfball zu schwach.') },
    dribbling: { mehr: j(p('dribbling') >= 45, 'Dafür ist deine Elf im Dribbling nicht stark genug.'), weniger: j(p('dribbling') <= 68, 'Deine Leute hinter der Spitze sind stark im Dribbling. Lass sie laufen.') },
    laeufe: { beide: j(p('aussen') >= 40 && schnell > 20, p('aussen') < 40 ? 'Deine Außenverteidiger sind dafür nach vorne nicht stark genug.' : 'Wenn beide Außenverteidiger mitlaufen, ist hinten viel Platz. Dafür ist deine Abwehr zu langsam.'), links: j(seite('LV') >= 40, 'Dein linker Außenverteidiger ist dafür nach vorne nicht stark genug.'), rechts: j(seite('RV') >= 40, 'Dein rechter Außenverteidiger ist dafür nach vorne nicht stark genug.') },
    richtung: { links: j(p('links') >= best - 15, 'Links kommt deine Elf deutlich schlechter nach vorne.'), mitte: j(p('zentrum') >= best - 15, 'Durch die Mitte kommt deine Elf deutlich schlechter nach vorne.'), rechts: j(p('rechts') >= best - 15, 'Rechts kommt deine Elf deutlich schlechter nach vorne.') },
    aufnahme: { raum: j(p('konter') >= 45, 'Für Bälle in den Lauf fehlt vorne das Tempo.'), fuss: j(p('pass') >= 40, unsicher) },
    aufbau: { kurz: j(p('aufbau') >= 40, 'Hinten ist deine Elf am Ball zu unsicher. Ballverluste dort sind teuer.'), lang: j(p('luft') >= 45, 'Vorne kann keiner lange Bälle festmachen.') },
    abstoesse: { kurz: j(p('aufbau') >= 40, 'Hinten ist deine Elf am Ball zu unsicher für kurze Abstöße.'), lang: j(p('luft') >= 45, 'Vorne kann keiner lange Bälle festmachen.') },
    twtempo: { schnell: j(p('konter') >= 45, 'Schnelle Abwürfe helfen nur mit Tempo vorne.'), langsam: j(p('pass') >= 40, unsicher) },
    twziel: { iv: j(p('aufbau') >= 40, 'Deine Innenverteidiger sind am Ball zu unsicher.'), av: '', mf: j(p('pass') >= 45, unsicher), st: j(p('luft') >= 45, 'Dein Stürmer kann lange Bälle nicht festmachen.') },
    block: { hoch: j(druck >= 45 && p('vorne') > 35 && schnell >= 30, schnell < 30 ? 'Die Abwehr ist zu langsam für den großen Raum im Rücken.' : 'Für hohes Pressing ist deine Elf nicht stark genug.'), tief: j(druck < 60, 'Pressen kann deine Elf gut. So tief zu stehen verschenkt das.') },
    linie: { hoch: j(schnell >= 40, 'Für diese Höhe ist deine Abwehr nicht schnell genug.'), viel_hoch: j(schnell >= 70, 'Für diese Höhe ist deine Abwehr nicht schnell genug.'), tief: j(schnell <= 70, 'Deine Abwehr ist schnell und kann höher stehen.'), viel_tief: j(schnell <= 35, 'So tief muss deine Abwehr nicht stehen.') },
    verhalten: { raus: j(schnell >= 45, 'Zum Herausrücken ist deine Abwehr nicht schnell genug.'), fallen: j(schnell <= 65, 'Deine Abwehr ist schnell. Sie muss sich nicht fallen lassen.') },
    pressing: { mehr: j(druck >= 50 && p('kraft') >= 45, p('kraft') < 45 ? 'Dafür ist deine Elf nicht laufstark genug.' : 'Dafür ist deine Elf beim Pressing nicht stark genug.'), weniger: j(druck <= 65, 'Pressen kann deine Elf gut. Das verschenkst du damit.') },
    verlust: { gegen: j(p('vorne') >= 45 && p('mitte') >= 40, 'Für dauerndes Gegenpressing ist deine Elf beim Pressing nicht stark genug.'), zurueck: j(p('vorne') <= 70, 'Vorne kann deine Elf gut nachsetzen. Das verschenkst du damit.') },
    zweikampf: { hart: j(p('zweikampf') >= 50, 'Dafür ist deine Elf im Zweikampf nicht stark genug. Das gibt nur Karten.'), sanft: j(p('zweikampf') <= 68, 'Im Zweikampf ist deine Elf stark. Sie muss sich nicht zurückhalten.') },
    abstoss: { ja: j(p('vorne') >= 45, 'Um den Torwart zu stören, ist deine Elf vorne beim Pressing nicht stark genug.') },
    falle: { innen: j(p('mitte') >= 45, 'In der Mitte ist deine Elf beim Pressing nicht stark genug.'), aussen: j(p('mitte') <= 75, 'Deine Sechser sind beim Pressing stark. Nach außen lenken nutzt das nicht.') },
    gflanken: { zulassen: j(p('kopfhinten') >= 50, 'Deine Innenverteidiger sind im Kopfball dafür nicht stark genug.'), verhindern: j(p('kopfhinten') <= 75, 'Deine Innenverteidiger sind stark im Kopfball. Du kannst Flanken zulassen und innen eng stehen.') }
  };
  return (k, w) => w === SW_ANW[k].norm || V[k].fehlt ? '' : R[k][w];
}
/* Ausgang ist, was im Spiel steht, sonst die neutrale Stellung. Dann gilt: eigene Wahl, sonst der Stil, sonst der Vorschlag.
   Was schon steht und ordentlich passt, bleibt. Mehr als sechs Änderungen auf einmal schlägt ScoutIQ nicht vor, die übrigen stehen als Möglichkeit dabei */
function swRechne(probe, wunsch) {   /* probe: Stärken für die Prüfung, wunsch: anderer Stil als der gewählte */
  const T = taktik(), e = tkElf(), S = probe || swStaerken(e), V = swVorschlag(e, S), nein = swPasst(S, V), stil = (wunsch || T.stil) === 'huerzeler' ? SW_HUERZELER : {}, da = Object.keys(T.ist).length > 0;
  const l = SW_ANWEISUNGEN.map(a => {
    const k = a.k, v = V[k], ist = T.ist[k] || null, eigen = T.spiel[k] || null, ziel = stil[k] || null, basis = ist || a.norm, z = { a, v, ist, eigen, ziel, basis, w: basis, auch: null, spaeter: null, streit: '', muss: false, t: v.t, nein: ist ? nein(k, ist) : '' };
    if (eigen) z.w = eigen; else if (ziel) z.w = swArt(basis) === ziel ? basis : ziel; else if (!ist) z.w = v.w; else if (v.w !== ist) {
      const n = z.nein, art = swArt(ist);
      if (n) { z.muss = true; z.w = art !== ist && !nein(k, art) && (v.w === a.norm || v.w === art) ? art : v.w; z.t = v.w === a.norm || z.w !== v.w ? n : v.t; }
      else if (v.w === a.norm || v.w === art) z.t = 'Das passt zu deiner Elf und kann so bleiben.'; else z.w = v.w;
    }
    return z;
  });
  /* Beißt sich etwas, gibt der Vorschlag nach. Reicht das nicht, geht zurück auf neutral, was schon eingestellt war */
  const wahl = () => Object.fromEntries(l.map(z => [z.a.k, z.w])), beisst = () => swStreit(wahl(), S).map(q => q.titel), frei = z => !z.eigen && !z.ziel;
  const auf = (nach, ...m) => { const vor = beisst(), w = m.map(z => z.w); if (m.some(z => z.w === nach(z))) return false; for (const z of m) z.w = nach(z); const jetzt = beisst(); if (jetzt.length >= vor.length) { m.forEach((z, i) => { z.w = w[i]; }); return false; } m.forEach((z, i) => { z.streit = vor.find(t => !jetzt.includes(t)); z.auch = w[i] === z.basis ? null : w[i]; z.muss = z.w !== z.basis; }); return true; };
  const basis = z => z.nein ? z.a.norm : z.basis, neutral = z => z.a.norm;
  while (beisst().length) { const f = l.filter(frei), zwei = nach => f.some((z, i) => f.slice(i + 1).some(y => auf(nach, z, y))); if (!f.some(z => auf(basis, z)) && !f.some(z => auf(neutral, z)) && !zwei(basis) && !zwei(neutral)) break; }   /* erst einzeln, dann zu zweit: Manche hängen aneinander, wie Abstöße stören am hohen Pressing */
  /* Höchstens sechs auf einmal, das Pressing zuerst: erst einzeln kürzen, dann ganze Pakete, die nur zusammen Sinn ergeben. Danach auffüllen. Zählen darf hier nur, was sich wirklich widerspricht, nicht, ob die Elf es kann */
  const neu = () => l.filter(z => z.w !== z.basis), rang = z => (z.muss ? 200 : 0) + (z.a.kern ? 100 : 0) + (SW_PAKETE[1].includes(z.a.k) ? 60 : 0) + z.v.d, gleich = Object.fromEntries(Object.keys(S).map(k => [k, k === 'kraft' ? S[k] : { p: 50, wert: 50 }])), hart = () => swStreit(wahl(), gleich).length;
  const weg = m => { const vor = hart(), w = m.map(z => z.w); if (!m.length || m.length === neu().length) return false; for (const z of m) z.w = z.basis; if (hart() > vor) { m.forEach((z, i) => { z.w = w[i]; }); return false; } m.forEach((z, i) => { z.spaeter = w[i]; }); return true; };
  while (neu().length > SW_MAX) { const f = neu().filter(frei).sort((a, b) => rang(a) - rang(b)); const pakete = SW_PAKETE.map(p => f.filter(z => p.includes(z.a.k)));
    const reihe = f.map(z => [z]).concat(pakete.filter(p => p.length > 1)).map(m => [Math.max(...m.map(rang)), m]).sort((a, b) => a[0] - b[0]);   /* das Unwichtigste zuerst, ein Paket zählt wie sein wichtigstes Teil */
    if (!reihe.some(q => weg(q[1])) && !f.some((z, i) => f.slice(i + 1).some(y => weg([z, y]))) && !pakete.some(p => p.length && f.some(z => !p.includes(z) && weg(p.concat(z))))) break; }
  for (const z of l.filter(z => z.spaeter).sort((a, b) => rang(b) - rang(a))) if (neu().length < SW_MAX) { const vor = hart(); z.w = z.spaeter; if (hart() > vor) z.w = z.basis; else z.spaeter = null; }
  while (l.some(z => z.spaeter) && neu().filter(frei).some(z => { const vor = beisst().length, w = z.w; if (!vor) return false; z.w = z.basis; if (beisst().length < vor) { z.spaeter = w; return true; } z.w = w; return false; }));   /* ohne die verschobenen kann eine Änderung stören, dann wartet sie mit */
  /* Gewarnt wird nur, wenn auch die Änderungen für später nichts daran ändern */
  const W = wahl(), danach = Object.fromEntries(l.map(z => [z.a.k, z.spaeter || z.w])), bleibt = new Set(swStreit(danach, S).map(q => q.titel)); return { e, S, V, l, W, da, n: neu().length, streit: swStreit(W, S, da ? null : l).filter(q => bleibt.has(q.titel) || /geänderte/.test(q.titel)) };
}
/* Was sich beißt. Prüft, was am Ende gilt, also auch die eigene Wahl. l: nur ohne Eintrag aus dem Spiel, dann zählt auch die Zahl der Änderungen */
function swStreit(W0, S, l) {
  const W = Object.fromEntries(Object.entries(W0).map(([k, w]) => [k, swArt(w)])), r = [], A = (titel, text) => r.push({ titel, text }), p = k => S[k].p == null ? 50 : S[k].p, n = l ? l.filter(z => z.w !== z.a.norm).length : 0, kraft = [W.block === 'hoch', W.pressing === 'mehr', W.verlust === 'gegen', W.tempo === 'hoch'].filter(Boolean).length;
  if (W.block === 'hoch' && W.linie === 'tief') A('Hohes Pressing mit tiefer Defensivlinie', 'Dazwischen entsteht ein großes Loch. Stell die Defensivlinie höher oder die Pressinglinie auf Mittlerer Block.');
  if (W.block === 'tief' && W.linie === 'hoch') A('Tiefer Block mit hoher Defensivlinie', 'Beides steht sich im Weg. Zum tiefen Block gehört eine tiefe oder normale Linie.');
  if (W.block === 'tief' && (W.pressing === 'mehr' || W.verlust === 'gegen')) A('Tiefer Block mit viel Pressing', 'Wer tief steht, wartet ab. Mehr Pressing zieht deine Leute aus der Ordnung.');
  if (W.linie === 'tief' && W.block === 'mittel' && (W.pressing === 'mehr' || W.verlust === 'gegen')) A('Viel Pressing mit tiefer Defensivlinie', 'Hinter den Leuten, die pressen, entsteht ein Loch. Stell die Defensivlinie auf Standard.');
  if (W.abstoss === 'ja' && W.block !== 'hoch') A('Torwart stören ohne hohes Pressing', 'Dafür müssen deine Leute vorne stehen. „Torwart – Spielaufbau kurz“ gehört zum hohen Pressing.');
  if (W.linie === 'hoch' && p('abwehr') <= 35) A('Hohe Defensivlinie mit langsamer Abwehr', 'Bälle in den Rücken werden gefährlich. Deine Abwehr: ' + swPlatz(S.abwehr) + '.');
  if (W.verhalten === 'raus' && p('abwehr') <= 35) A('Herausrücken mit langsamer Abwehr', 'Kommt der Ball durch, holt ihn keiner mehr ein. Deine Abwehr: ' + swPlatz(S.abwehr) + '.');
  if (W.block === 'hoch' && p('vorne') <= 35) A('Hohes Pressing mit zu wenig Druck vorne', 'Der Gegner spielt sich leicht frei. Pressing vorne: ' + swPlatz(S.vorne) + '.');
  if (kraft >= 3 && p('kraft') < 45) A('Das macht deine Elf schnell müde', 'Laufstärke: ' + swPlatz(S.kraft) + '. Plane früh Wechsel ein oder nimm bei einer Führung etwas zurück.');
  if (W.aufbau === 'kurz' && p('aufbau') <= 35) A('Durch Pressing spielen mit unsicherer Abwehr', 'Ballverluste vor dem eigenen Tor sind teuer. Spielaufbau hinten: ' + swPlatz(S.aufbau) + '.');
  if (W.aufbau === 'lang' && W.pass === 'kurz' || W.aufbau === 'kurz' && W.pass === 'lang') A('Aufbau und Passspiel widersprechen sich', 'Entscheide dich hinten und vorne für kurz oder für lang.');
  if (W.aufbau === 'kurz' && W.abstoesse === 'lang' || W.aufbau === 'lang' && W.abstoesse === 'kurz') A('Aufbau und Abstöße widersprechen sich', 'Kurze Abstöße gehören zum Aufbau durch das Pressing, lange zum Überspielen.');
  if (W.abstoesse === 'kurz' && W.twziel === 'st' || W.abstoesse === 'lang' && W.twziel === 'iv') A('Abstöße und Ziel des Torwarts widersprechen sich', 'Kurz geht auf die Innenverteidiger, lang auf den Stürmer.');
  if (W.gewinn === 'halten' && (W.pass === 'lang' || W.tempo === 'hoch')) A('Geduldiger Aufbau und trotzdem schnell nach vorne', 'Nach dem Ballgewinn ruhig, danach hektisch: Das passt nicht zusammen.');
  if (W.gewinn === 'konter' && W.twtempo === 'langsam') A('Konter mit langsamem Torwart', 'Lässt sich der Torwart Zeit, ist der Gegner wieder geordnet.');
  if (W.flanken === 'hoch' && p('luft') <= 35) A('Hohe Flanken ohne Kopfballspieler', 'Kopfball im Sturm: ' + swPlatz(S.luft) + '. Flach ist besser.');
  if (W.breite === 'eng' && W.flanken === 'hoch') A('Eng spielen und hoch flanken', 'Wer eng steht, kommt selten zum Flanken.');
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
const SW = App.spielsicht = { auf: null, eintrag: false }, SW_PHASE = [['mit', 'Mit Ball'], ['ohne', 'Ohne Ball']];
function spielweiseAnsicht() {
  const T = taktik(), R = swRechne(), ex = experte(), H = T.stil === 'huerzeler', da = R.da, neu = R.l.filter(z => z.w !== z.basis), zeigen = R.l.filter(z => z.eigen || (da ? z.w !== z.basis : z.a.kern || z.w !== z.a.norm)), spaeter = da ? R.l.filter(z => z.spaeter && !zeigen.includes(z)) : [], rest = R.l.filter(z => !zeigen.includes(z) && !spaeter.includes(z)), L = ligaElf(), eigene = Object.keys(T.spiel).length, kurz = T.basis === 'attribute' && !ex ? 0 : R.e.elf.filter(x => x.q && App.paket.S.min[x.q.i] < REF_MINUTEN).length;
  return [h('section', { class: 'blatt', id: 'swkopf' }, h('div', { class: 'kopfzeile' }, h('h2', null, H ? 'Hürzeler-Fußball mit deiner Elf' : 'So sollte deine Elf spielen'), eigene ? h('button', { type: 'button', class: 'textknopf', id: 'swneu', onclick: () => tkAendern(T => { T.spiel = {}; }) }, 'Meine Änderungen verwerfen') : null),
    h('p', { class: 'leise' }, (H ? 'Früh und aggressiv pressen, hoch stehen, sofort nachsetzen und von hinten herausspielen: So beschreiben Berichte diesen Stil. Die fünf Anweisungen dafür sind fest, der Rest richtet sich nach deiner Elf.' : 'Aus den Stärken deiner Elf im Vergleich mit ' + (L ? 'den Vereinen deiner Liga' : 'anderen Spielern') + '. Klick auf eine Zeile zeigt den Grund.')),
    h('div', { class: 'reihe' }, segment(Object.entries(SW_STILE), T.stil, v => tkAendern(T => { T.stil = v; }), 'Spielstil'), ex ? null : segment(Object.entries(TK_BASIS), T.basis, v => tkAendern(T => { T.basis = v; }), 'Was zählt')),
    kurz ? h('p', { class: 'klein leise', id: 'swkurz' }, (kurz === 1 ? 'Einer aus der Elf hat' : kurz + ' aus der Elf haben') + ' noch keine ' + REF_MINUTEN + ' Minuten gespielt. ' + (ex ? 'Dafür fehlt die Statistik.' : 'Dort zählen nur die Attribute.')) : null),
  swEintrag(R),
  R.streit.length ? h('section', { class: 'blatt', id: 'swstreit' }, h('h3', null, R.streit.length === 1 ? 'Eine Sache passt nicht zusammen' : R.streit.length + ' Sachen passen nicht zusammen'), h('ul', { class: 'tkliste' }, R.streit.map(q => h('li', null, zeichen('warn', 'var(--mittel)'), h('div', null, h('strong', null, q.titel), h('p', { class: 'leise' }, q.text)))))) : null,
  h('section', { class: 'blatt', id: 'swliste' }, h('div', { class: 'kopfzeile' }, h('h3', null, !da ? 'Das stellst du im Spiel ein' : neu.length ? 'Das änderst du im Spiel' : 'Du musst nichts ändern'), da && neu.length > 1 ? knopf('Alles umgestellt', () => swErledigt(neu), 'klein') : null),
    da && !neu.length ? h('p', { class: 'leise' }, 'Was du eingestellt hast, passt zu deiner Elf' + (R.streit.length ? ', bis auf die Warnung oben.' : '.')) : null,
    zeigen.length ? h('div', { class: 'tkzwei' }, SW_PHASE.map(([ph, n]) => { const l = zeigen.filter(z => z.a.ph === ph); return l.length ? h('div', null, h('h4', null, n), h('div', { class: 'swliste' }, l.map(z => swZeile(R, z)))) : null; })) : null,
    spaeter.length ? swKlappe(R, 'Danach lohnt sich noch', spaeter, 'swspaeter') : null,
    rest.length ? swKlappe(R, da ? 'Das kann so bleiben' : 'Alles andere auf Standard lassen', rest, 'swrest') : null),
  H ? swLueckenTeil(R) : h('section', { class: 'blatt', id: 'swneue' }, h('div', { class: 'kopfzeile' }, h('div', null, h('h3', null, 'Wer passt dazu?'), h('p', { class: 'leise' }, 'Spieler, die dich verstärken, zur Spielweise passen und ins Budget passen.')), knopf('Passende Spieler', () => psZeige(null, 'rat'), 'klein'))), swStaerkenTeil(R, L), swErklaerung(L)];
}
function swKlappe(R, titel, zeilen, id) {
  const d = klappe(titel, zeilen.length + (zeilen.length === 1 ? ' Anweisung' : ' Anweisungen'), () => h('div', { class: 'tkzwei' }, SW_PHASE.map(([ph, n]) => { const l = zeilen.filter(z => z.a.ph === ph); return l.length ? h('div', null, swGruppen(l.map(z => z.a)).map(([g, as]) => [h('h4', null, swGruppe(n, as[0])), h('div', { class: 'swliste' }, as.map(a => swZeile(R, l.find(z => z.a === a))))])) : null; }))); d.id = id; return d;
}
const swGruppe = (n, a) => a.k === 'mentalitaet' ? a.gr : n + ' · ' + a.gr;
/* Gruppen wie im Spiel, in derselben Reihenfolge */
function swGruppen(l) { const m = new Map(); for (const a of l) { if (!m.has(a.gr)) m.set(a.gr, []); m.get(a.gr).push(a); } return [...m]; }
function swErledigt(l, w) { return tkAendern(T => { for (const z of l) { T.ist[z.a.k] = w || z.w; if (z.eigen) delete T.spiel[z.a.k]; } }); }
/* Was im Spiel eingestellt ist: einmal eintragen, dann nennt ScoutIQ nur noch die Änderungen */
function swEintrag(R) {
  const T = taktik(), n = Object.keys(T.ist).length, vorlage = knopf('Vorlage „' + SW_VORLAGE.n + '“', () => tkAendern(T => { T.ist = Object.assign({}, SW_VORLAGE.ist); }), n ? 'klein' : 'stark'); vorlage.id = 'swvorlage';
  const d = klappe(n ? 'Im Spiel eingestellt' : 'Selbst eintragen', n ? n + ' von ' + SW_ANWEISUNGEN.length + ' eingetragen' : '', () => [n ? h('div', { class: 'reihe' }, vorlage, knopf('Leeren', () => tkAendern(T => { T.ist = {}; }), 'klein')) : null,
    SW_PHASE.map(([ph, name]) => swGruppen(SW_ANWEISUNGEN.filter(a => a.ph === ph)).map(([g, l]) => [h('h4', null, swGruppe(name, l[0])), h('div', { class: 'filter breiter' }, l.map(a => feldBox(a.n, auswahl('ist_' + a.k, [['', 'nicht eingetragen']].concat(Object.entries(a.o)), T.ist[a.k] || '', v => tkAendern(T => { if (v) T.ist[a.k] = v; else delete T.ist[a.k]; })))))])),
    h('p', { class: 'klein leise' }, 'Eine Auswahl, die in deinem Spiel gerade nicht eingestellt ist, kann dort etwas anders heißen.')], SW.eintrag); d.addEventListener('toggle', () => { SW.eintrag = d.open; });
  return h('section', { class: 'blatt', id: 'swist' }, n ? null : [h('h3', null, 'Was ist im Spiel gerade eingestellt?'), h('p', { class: 'leise' }, 'Trag es einmal ein, dann zeigt dir ScoutIQ nur noch, was du ändern solltest. Selbst lesen kann es das nicht.'), h('div', { class: 'reihe' }, vorlage)], d);
}
function swZeile(R, z) {
  const a = z.a, o = a.o, zu = w => '„' + o[w] + '“', neu = z.w !== z.basis ? z.w : R.da && z.spaeter && !z.eigen ? z.spaeter : null, anders = R.da && z.ist && neu, d = klappe(a.n, anders ? o[z.ist] + ' → ' + o[neu] : o[neu && R.da ? neu : z.w], () => {
    const wahl = auswahl('sw_' + a.k, [['', 'ScoutIQ wählt']].concat(Object.entries(o)), z.eigen || '', v => tkAendern(T => { if (v) T.spiel[a.k] = v; else delete T.spiel[a.k]; }));
    const grund = z.eigen ? 'Du hast ' + zu(z.eigen) + ' gewählt. ' + (z.eigen === (z.ziel || z.v.w) ? '' : 'ScoutIQ würde ' + zu(z.ziel || z.v.w) + ' nehmen. ') + z.v.t : z.ziel ? 'Das gehört zum Hürzeler-Stil.' + (z.v.w === z.ziel ? ' Es passt auch zu deiner Elf: ' : ' Für deine Elf wäre ' + zu(z.v.w) + ' besser: ') + z.v.t
      : (z.streit ? (z.auch ? (z.nein || z.v.t) + ' ' + zu(z.auch) + ' würde passen, aber dann beißt sich etwas: ' : 'Sonst beißt sich etwas: ') + z.streit + '.' : z.t) + (z.spaeter ? ' ' + zu(z.spaeter) + ' wäre besser, aber ändere nicht zu viel auf einmal.' : '');
    return [h('p', null, grund), z.v.st.length ? schritte(z.v.st.map(k => [R.S[k].n, swPlatz(R.S[k])])) : null, h('p', { class: 'klein leise' }, a.k === 'mentalitaet' ? 'Im Spiel ganz oben, neben dem Stil.' : 'Im Spiel unter ' + (a.ph === 'mit' ? 'Mit Ball' : 'Ohne Ball') + ', Gruppe ' + a.gr + (a.gr2 ? ' und ' + a.gr2 : '') + '.'), anders ? h('div', null, knopf('Habe ich umgestellt', () => swErledigt([z], neu), 'klein')) : null, feldBox('Selbst festlegen', wahl)];
  }, SW.auf === a.k); d.dataset.k = a.k; d.addEventListener('toggle', () => { if (d.open) SW.auf = a.k; else if (SW.auf === a.k) SW.auf = null; });
  const s = d.querySelector('summary .wert'); if (R.da ? z.w !== z.basis : z.w !== a.norm) s.classList.add('swan'); if (z.ziel && !z.eigen && z.v.w !== z.ziel) s.prepend(zeichen('warn', 'var(--mittel)', 14), ' '); if (z.eigen) s.append(h('small', null, ' (deine Wahl)')); return d;
}
function swLueckenTeil(R) {
  const P = App.paket, l = swLuecken(R), was = { vorne: 'presst zu wenig', mitte: 'presst zu wenig', abwehr: 'zu langsam für die hohe Linie', aufbau: 'unsicher im Aufbau' };
  return h('section', { class: 'blatt', id: 'swluecken' }, h('h3', null, l.length ? 'Wer dafür noch nicht passt' : 'Deine Elf passt zu diesem Stil'), h('p', { class: 'leise' }, l.length ? 'Diese Spieler liegen dabei klar unter der Mitte deiner Liga. Rang 50 ist die Mitte.' : 'Keiner aus der Elf fällt beim Pressing, beim Tempo in der Abwehr oder im Aufbau deutlich ab.'),
    l.length ? h('ul', { class: 'tkliste' }, l.map(z => h('li', null, h('div', null, h('strong', null, P.name[z.i] + ' (' + z.x.s.kurz + '): ' + was[z.k]), h('p', { class: 'leise' }, SW_STAERKEN[z.k].n + ': Rang ' + zahl(z.r.w) + '.' + (z.besser ? ' In deinem Kader besser: ' + P.name[z.besser.i] + ' mit Rang ' + zahl(z.besser.r.w) + '. ' : ' Im Kader hast du dafür keinen Besseren.'), z.besser ? h('button', { type: 'button', class: 'textknopf', onclick: () => tkSetze(z.x.s.k, P.id(z.besser.i)) }, 'Einsetzen') : null)), knopf('Passende Spieler', () => psZeige(z.x.s.k, 'huerzeler'), 'klein')))) : null);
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
    'Zuerst misst ScoutIQ die Stärken deiner Elf. Es ist die Elf aus „Aufstellung“. Spielst du mit anderen Leuten, leg sie dort fest. Jeder Spieler wird mit den anderen auf seiner Position in deiner Liga verglichen, daraus entsteht der Schnitt der Elf.', L ? 'Dann bekommt jeder andere Verein deiner Liga dieselbe Rechnung, mit den elf Spielern, die am meisten gespielt haben. So entsteht dein Platz.' : null,
    ex ? null : 'Bei „Statistik“ zählen die Zahlen dieser Saison 70 %, die Attribute 30 %. Bei „Beides“ je zur Hälfte. Bei Tempo und Laufstärke zählen die Attribute stärker, weil die Statistik das kaum misst.', 'Gehört deine Elf dabei zum oberen oder unteren Teil der Liga, schlägt ScoutIQ eine andere Einstellung vor. In der Regel höchstens ' + SW_MAX + ' Änderungen auf einmal, weil zu viele die Taktik schwerer verständlich machen.', 'Hast du eingetragen, was im Spiel steht, bleibt alles stehen, was ordentlich zu deiner Elf passt. Ändern sollst du nur, was klar nicht passt oder klar besser geht.',
    'Wo die Grenzen liegen und was zusammenpasst, sind Annahmen von ScoutIQ, keine Werte aus dem Spiel. Den nächsten Gegner kennt es nicht.', 'Der Hürzeler-Stil ist eine Deutung aus Berichten, keine Vorlage aus dem Spiel.'
  ].filter(Boolean).map(t => h('li', null, t)))));
}
