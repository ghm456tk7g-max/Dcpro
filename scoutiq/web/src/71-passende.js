/* ===================================================================
   71 · PASSENDE SPIELER: Wer verstärkt die Aufstellung, passt zur Spielweise und lohnt sich beim Verkauf?
   Nichts Neues wird gemessen: der Rang kommt aus der Aufstellung, die Stärken aus der Spielweise,
   Preis, Gewinn und Datensicherheit aus dem Kaufcheck. Hier wird es nur zusammengeführt.
   =================================================================== */
/* Was eine Einstellung von den Spielern verlangt und wie stark das zählt (Annahme). Was hier fehlt, verlangt nichts Besonderes */
const PS_BRAUCHT = {
  block: { hoch: { vorne: 3, mitte: 2, abwehr: 3 }, tief: { kette: 2, kopfhinten: 1 } }, linie: { hoch: { abwehr: 3 }, tief: { kopfhinten: 1 } }, verhalten: { raus: { abwehr: 1, kette: 2 } },
  pressing: { mehr: { vorne: 2, mitte: 2, kraft: 2 } }, verlust: { gegen: { vorne: 2, mitte: 2 } }, zweikampf: { hart: { zweikampf: 2 } }, abstoss: { ja: { vorne: 1 } }, falle: { innen: { mitte: 1 } }, gflanken: { zulassen: { kopfhinten: 2 } },
  pass: { kurz: { pass: 2 }, lang: { luft: 2, konter: 1 } }, tempo: { hoch: { kraft: 2, pass: 1 }, tief: { pass: 1 } }, breite: { breit: { flanken: 2 }, eng: { kreativ: 1 } }, gewinn: { konter: { konter: 3 }, halten: { pass: 2 } }, freiheit: { mehr: { kreativ: 2 } },
  geduld: { geduld: { kreativ: 2, pass: 1 }, frueh: { luft: 1 } }, fern: { mehr: { fern: 1 } }, flanken: { hoch: { luft: 3, flanken: 2 }, flach: { flanken: 1 } }, dribbling: { mehr: { dribbling: 2 } },
  laeufe: { beide: { aussen: 2 }, links: { aussen: 2 }, rechts: { aussen: 2 } }, richtung: { links: { links: 1 }, mitte: { zentrum: 1 }, rechts: { rechts: 1 } }, aufnahme: { fuss: { pass: 1 }, raum: { konter: 1 } },
  aufbau: { kurz: { aufbau: 3 }, lang: { luft: 2 } }, abstoesse: { kurz: { aufbau: 1 }, lang: { luft: 1 } }, twziel: { iv: { aufbau: 1 }, st: { luft: 1 } }
};
for (const [k, o] of Object.entries(PS_BRAUCHT)) for (const [w, s] of Object.entries(o)) for (const x in s) if (!SW_ANW[k] || !SW_ANW[k].o[w] || !SW_STAERKEN[x]) throw new Error('Passende Spieler: ' + k + ' ' + w + ' ' + x);
/* Gewichte der drei Teile. PS_BESSER: so viele Punkte muss er vor deinem Spieler liegen. PS_FREMD: unter diesem Wert passt dein eigener Spieler nicht zur Spielweise */
const PS_GEW = { rang: .5, stil: .3, geld: .2 }, PS_BESSER = 5, PS_FREMD = 40, PS_PLAETZE = 5, PS_ZAHL = 5;
const PS_NACH = { rat: 'ScoutIQs Vorschlag', ist: 'Im Spiel eingestellt', huerzeler: 'Hürzeler' };
const PS = App.passend = { nach: null, platz: '', bezahlbar: true, lohnt: true, auf: null };
const psHatIst = () => Object.keys(taktik().ist).length > 0;
const psNach = () => PS.nach && (PS.nach !== 'ist' || psHatIst()) ? PS.nach : taktik().stil === 'huerzeler' ? 'huerzeler' : 'rat';

/* ---------- Was die Spielweise auf einem Platz verlangt ---------- */
/* Ergebnis: Stärke → { g Gewicht, von: Namen der Anweisungen } */
function psBedarf(W, s) {
  const B = {}; for (const [k, o] of Object.entries(PS_BRAUCHT)) { const w = swArt(W[k]), b = o[w]; if (!b || k === 'laeufe' && w !== 'beide' && s.s !== (w === 'links' ? 'L' : 'R')) continue; for (const [st, g] of Object.entries(b)) if (SW_STAERKEN[st].pl.includes(s.k)) { const z = B[st] = B[st] || { g: 0, von: [] }; z.g += g; z.von.push(SW_ANW[k].n + ' „' + SW_ANW[k].o[W[k]] + '“'); } } return B;
}
/* Wie gut einer das mitbringt: Rang 0 bis 100 in deiner Liga. w ist null, wenn nichts verlangt wird oder für mehr als die Hälfte Daten fehlen */
function psPassung(i, s, B, basis) {
  let z = 0, n = 0, alle = 0; const l = Object.entries(B).map(([k, b]) => { const r = swSpieler(i, s.g, SW_STAERKEN[k], basis); alle += b.g; if (r) { z += b.g * r.w; n += b.g; } return { k, g: b.g, von: b.von, r }; }).sort((a, b) => b.g - a.g); return { w: alle && 2 * n >= alle ? z / n : null, l, leer: !alle };
}
const psSport = (w, stil) => stil == null ? w : (PS_GEW.rang * w + PS_GEW.stil * stil) / (PS_GEW.rang + PS_GEW.stil);

/* ---------- Ein Platz: Was fehlt, und wer könnte kommen? ---------- */
function psPlatz(e, W, x) {
  const M = tkMangel(e, x), B = psBedarf(W, x.s), ich = x.q ? psPassung(x.q.i, x.s, B, e.basis) : null, g = M.g.slice(); let w = M.w, art = M.art;
  let arm = null; if (ich && ich.w != null && ich.w < PS_FREMD) { arm = ich.l.filter(z => z.r).sort((a, b) => b.g * (50 - b.r.w) - a.g * (50 - a.r.w))[0]; g.push('Für die Spielweise fehlt ihm etwas: ' + SW_STAERKEN[arm.k].n + ', nur Rang ' + zahl(arm.r.w) + '.'); w += (50 - ich.w) * .6; art = 'stamm'; }
  const alt = art === 'ersatz' ? x.ersatz.find(z => z.w != null) || null : x.q && x.q.w != null ? x.q : null; return { x, B, ich, arm: arm && arm.k, g, w, art, alt, altStil: !alt ? null : alt === x.q ? ich : psPassung(alt.i, x.s, B, e.basis) };
}
/* Alle Spieler außerhalb, die den Platz beherrschen. hin: Gründe, die dagegen sprechen */
function psKandidaten(e, o) {
  const K = App.K, P = App.paket, E = App.E, s = o.x.s, muster = s.s === 'L' ? e.L : e.R, grenze = E.transferbudget * E.budgetanteil / 100, z = { unten: 0, ohnePreis: 0, ohneZahl: 0, unsicher: 0 }, l = [], altSport = o.alt ? psSport(o.alt.w, o.altStil.w) : null, neben = o.B && Object.keys(o.B).length > 0;
  for (const p of K.markt) {
    const y = p.$; if (p.pseudo || p.stand !== K.stichtag || !y.k || p.unverkaeuflich) continue; const i = P.platz(p.id); if (i < 0 || P.mein(i) || !tkKannPlatz(i, s)) continue;
    if (e.basis !== 'attribute' && tkUnten(i)) { z.unten++; continue; } if (y.k.preis == null) { z.ohnePreis++; continue; }
    const q = tkSpieler(i, s, muster, e.basis); if (q.w == null) { z.ohneZahl++; continue; } if (o.alt && q.w < o.alt.w - PS_BESSER) continue;
    const stil = psPassung(i, s, o.B, e.basis); if (neben && stil.w == null) { z.ohneZahl++; continue; } const sport = psSport(q.w, stil.w); if (altSport != null && sport < altSport + PS_BESSER) continue;
    if (y.ds.stufe === 'niedrig' || y.k.erwartet == null) { z.unsicher++; continue; }
    const hin = [], er = erreichbar(K, p, y.k); if (y.k.preis > grenze) hin.push('preis'); if (y.k.gehalt == null ? K.gehaltFrei <= 0 : y.k.gehalt > K.gehaltFrei) hin.push('gehalt'); if (er && !er.ok) hin.push('niveau'); const schlecht = y.u.urteil === 'FINGER WEG', geld_ = 50 + 50 * Math.tanh(y.k.erwartet / Math.max(1, E.mindestgewinn * 3));
    const teile = [['rang', q.w], ['stil', stil.w], ['geld', geld_]].filter(t => t[1] != null), summe = teile.reduce((a, t) => a + PS_GEW[t[0]], 0); l.push({ p, i, q, stil, sport, hin, er, schlecht, geld: geld_, teile: teile.map(([k, w]) => ({ k, w, g: PS_GEW[k] / summe })), punkte: teile.reduce((a, t) => a + PS_GEW[t[0]] * t[1], 0) / summe });
  }
  return { l: l.sort((a, b) => b.punkte - a.punkte || a.p.$.k.preis - b.p.$.k.preis), z };
}
/* Alles für die Seite. Die Kandidaten werden einmal gerechnet, die Schalter filtern nur */
function psRechne() {
  const T = taktik(), K = App.K, P = App.paket, nach = psNach(), M = psRechne, k = JSON.stringify([T, nach, App.E, App.deals, experte(), App.P.jugend, App.P.rollen]);
  if (M.k !== k || M.K !== K || M.P !== P) { const R = swRechne(null, nach === 'huerzeler' ? 'huerzeler' : 'kader'), W = Object.fromEntries(R.l.map(z => [z.a.k, nach === 'ist' ? T.ist[z.a.k] || z.a.norm : z.spaeter || z.w])); Object.assign(M, { k, K, P, r: { nach, R, e: R.e, W, orte: R.e.elf.map(x => psPlatz(R.e, W, x)), kand: new Map() } }); }
  const r = M.r, kand = o => { let q = r.kand.get(o.x.s.k); if (!q) r.kand.set(o.x.s.k, q = psKandidaten(r.e, o)); return q; }, vergeben = new Set(), offen = q => (!PS.bezahlbar || !q.hin.length) && (!PS.lohnt || !q.schlecht);
  const waehle = (o, frei) => { const q = kand(o), l = q.l.filter(offen), da = frei ? l.filter(z => !vergeben.has(z.i)) : l, zeigen = da.slice(0, PS_ZAHL); if (frei) for (const z of zeigen) vergeben.add(z.i); return { o, zeigen, n: l.length, schon: l.length - da.length, z: q.z, teuer: q.l.filter(z => z.hin.length && (!PS.lohnt || !z.schlecht)), schlecht: q.l.filter(z => z.schlecht && (!PS.bezahlbar || !z.hin.length)) }; };
  const einer = r.orte.find(o => o.x.s.k === PS.platz), l = einer ? [waehle(einer)] : r.orte.filter(o => o.g.length && o.w >= 12).sort((a, b) => b.w - a.w).slice(0, PS_PLAETZE).map(o => waehle(o, true)); return Object.assign({}, r, { l, einer: !!einer });
}
/* Die Elf mit ihm statt deinem Spieler: Wo steht sie dann in der Liga? */
function psWirkung(r, o, q) {
  const e = Object.assign({}, r.e, { elf: r.e.elf.map(x => x === o.x ? Object.assign({}, x, { q: q.q }) : x) }), neu = swStaerken(e); return Object.keys(o.B).map(k => ({ k, vor: r.R.S[k], nach: neu[k] })).filter(z => z.vor.p != null && z.nach.p != null);
}

/* ---------- Ansicht ---------- */
function psZeige(k, nach) { PS.platz = k || ''; if (nach) PS.nach = nach; TK.teil = 'neu'; zeichne(); scrollTo(0, 0); }
const psNeu = f => v => { PS[f] = v; zeichne(); }, psPreis = p => p.$.k.preis === 0 ? 'frei' : geld(p.$.k.preis), PS_HIN = { preis: 'zu teuer', gehalt: 'Gehalt nicht frei', niveau: 'kommt wohl nicht' }, PS_EINER = { preis: 'er ist zu teuer', gehalt: 'sein Gehalt ist nicht frei', niveau: 'er kommt wohl nicht zu dir' };
/* Ohne Budget kommt niemand durch: sagen, woran es liegt */
function psGeldHinweis() { const K = App.K; return h('div', { class: 'hinweis', id: 'psgeld' }, h('p', null, K.gehaltFrei <= 0 ? 'Nach deinen Einstellungen ist kein Gehalt frei. Deshalb passt hier niemand. Stimmt das Budget nicht, trag es ein.' : 'Dein Transferbudget steht auf 0. Deshalb kommen nur ablösefreie Spieler in Frage. Stimmt das nicht, trag es ein.'), knopf('Budget eintragen', zumBudget, 'klein')); }
function passendeAnsicht() {
  const K = App.K, T = taktik(), ex = experte(); if (!K || K.leer || !K.markt.length) return [h('section', { class: 'blatt leer' }, h('h2', null, 'Dafür fehlen die Spieler der anderen Vereine'), h('p', null, 'Lade zuerst aus dem Spiel.'))];
  const r = psRechne(), da = r.l.filter(z => z.zeigen.length), erste = da.map(z => z.zeigen[0]), summe = erste.reduce((a, z) => a + z.p.$.k.preis, 0), lohn = erste.reduce((a, z) => a + (z.p.$.k.gehalt || 0), 0), E = App.E, haken = (id, f, text) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id, checked: PS[f], onchange: x => psNeu(f)(x.target.checked) }), h('span', null, text));
  const titel = r.einer ? (da.length ? 'Diese Spieler passen auf den Platz' : 'Für diesen Platz finde ich niemanden') : !r.l.length ? 'Kein Platz braucht dringend jemanden' : da.length ? 'Diese Spieler passen zu deiner Taktik' : 'Zurzeit passt niemand';
  return [h('section', { class: 'blatt', id: 'pskopf' }, h('h2', null, titel), h('p', { class: 'leise' }, 'Verstärkung für deine schwächsten Plätze in der 4-2-3-1. Es zählen der Rang aus der Aufstellung, was deine Spielweise verlangt und der erwartete Gewinn beim Verkauf.'),
    h('div', { class: 'filter breiter' }, feldBox('Spielweise', auswahl('psnach', Object.entries(PS_NACH).filter(([k]) => k !== 'ist' || psHatIst()), r.nach, psNeu('nach'))), feldBox('Platz', auswahl('psplatz', [['', 'Wo du schwach bist']].concat(TK_PLAETZE.map(s => [s.k, s.n])), PS.platz, psNeu('platz'))), ex ? null : feldBox('Was zählt', auswahl('psbasis', Object.entries(TK_BASIS), T.basis, v => tkAendern(T => { T.basis = v; })))),
    h('div', { class: 'schalterliste' }, haken('psbez', 'bezahlbar', 'Nur Spieler, die ich mir leisten kann: höchstens ' + geld(E.transferbudget * E.budgetanteil / 100) + ' Ablöse und ' + gehaltText(Math.max(0, K.gehaltFrei)) + ' Gehalt'), haken('pslohnt', 'lohnt', 'Ohne Spieler mit dem Urteil FINGER WEG')),
    PS.bezahlbar && (K.gehaltFrei <= 0 || !(E.transferbudget > 0)) ? psGeldHinweis() : null,
    da.length > 1 ? h('p', { id: 'pssumme' }, 'Jeder ist einzeln gerechnet. Die ersten Vorschläge aller Plätze kosten zusammen ' + geld(summe) + ' Ablöse und ' + gehaltText(lohn) + ' Gehalt' + (erste.some(z => z.p.$.k.gehalt == null) ? ', bei manchen fehlt das Gehalt' : '') + '. ' + (summe > E.transferbudget || lohn > K.gehaltFrei ? 'Das reicht nicht für alle. Fang oben an, dort fehlt am meisten.' : 'Das passt in dein Budget.')) : null),
  r.l.length ? r.l.map(z => psOrt(r, z)) : h('section', { class: 'blatt leer' }, h('p', null, 'Kein Platz fällt deutlich ab, und deine Leute passen zur Spielweise. Willst du trotzdem suchen, wähl oben einen Platz.')), psErklaerung(ex)];
}
function psOrt(r, z) {
  const P = App.paket, o = z.o, x = o.x, wen = o.alt ? P.name[o.alt.i] : null, id = q => x.s.k + P.id(q.i), verlangt = Object.entries(o.B).sort((a, b) => b[1].g - a[1].g).map(([k]) => SW_STAERKEN[k].n), was = !x.q ? 'niemand da' : o.art === 'ersatz' ? 'Ersatz für ' + P.name[x.q.i] : P.name[x.q.i];
  const rest = [z.teuer.length && PS.bezahlbar ? z.teuer.length === 1 ? '1 weiterer wäre gut genug, aber ' + PS_EINER[z.teuer[0].hin[0]] : zahl(z.teuer.length) + ' weitere wären gut genug, aber ' + psWarum(z.teuer) : null, z.schlecht.length && PS.lohnt ? mehrzahl(z.schlecht.length, 'weiterer hat', 'weitere haben') + ' das Urteil FINGER WEG' : null, z.z.unsicher ? 'bei ' + zahl(z.z.unsicher) + ' sind die Daten zu unsicher' : null].filter(Boolean);
  return h('section', { class: 'blatt psort', 'data-k': x.s.k }, h('div', { class: 'kopfzeile' }, h('h3', null, x.s.n + ': ' + was), h('button', { type: 'button', class: 'textknopf', onclick: () => o.arm ? swSuche({ k: o.arm, x }) : tkSuche(x) }, 'Im Scout suchen')),
    h('p', { class: 'leise' }, (o.g.length ? o.g.join(' ') : 'Hier bist du gut besetzt.') + (verlangt.length ? ' Deine Spielweise verlangt hier: ' + verlangt.slice(0, 4).join(', ') + '.' : ' Deine Spielweise verlangt hier nichts Besonderes, deshalb zählen nur Rang und Gewinn.')),
    z.zeigen.length ? h('div', { class: 'psliste' }, z.zeigen.map(q => psZeile(r, z, q, id(q)))) : h('p', { class: 'psnix' }, z.schon ? 'Wer hier passt, steht schon bei einem anderen Platz.' : wen ? 'Niemand ist klar besser als ' + wen + (PS.bezahlbar ? ' und für dich bezahlbar.' : '.') : 'Dafür finde ich niemanden' + (PS.bezahlbar ? ', den du dir leisten kannst.' : '.')),
    rest.length ? h('p', { class: 'klein leise' }, rest.join(', ').replace(/^./, c => c.toUpperCase()) + '.') : null);
}
/* Woran es bei den meisten scheitert */
function psWarum(l) { const n = {}; for (const q of l) n[q.hin[0]] = (n[q.hin[0]] || 0) + 1; const k = Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]; return { preis: 'die meisten sind zu teuer', gehalt: 'bei den meisten ist das Gehalt nicht frei', niveau: 'die meisten kommen wohl nicht zu dir' }[k]; }
function psZeile(r, z, q, id) {
  const P = App.paket, o = z.o, p = q.p, y = p.$, k = y.k, alt = o.alt, wert = (n, w, u) => h('span', { class: 'psw' }, h('small', null, n), h('b', null, w), u ? h('em', null, u) : null);
  const d = klappe('', '', () => psDetail(r, z, q), PS.auf === id), s = leere(d.querySelector('summary'));
  fuege(s, [h('span', { class: 'psn' }, h('b', null, p.name), h('small', null, [P.alter(q.i) == null ? null : P.alter(q.i) + ' J.', P.verein(q.i) || 'vereinslos', P.liga(q.i)].filter(Boolean).join(' · ')), q.hin.length ? h('small', { class: 'pshin' }, q.hin.map(x => PS_HIN[x]).join(', ')) : null, tkBasis() !== 'attribute' && q.q.st && q.q.st.cov < .5 ? h('small', { class: 'pshin' }, 'Nur wenig Statistik bekannt') : null),
    wert('Rang', zahl(q.q.w), alt ? 'statt ' + zahl(alt.w) : null), wert('Spielweise', q.stil.w == null ? '–' : zahl(q.stil.w), alt && o.altStil.w != null && q.stil.w != null ? 'statt ' + zahl(o.altStil.w) : null), wert('Preis', psPreis(p), k.gehalt == null ? 'Gehalt fehlt' : gehaltText(k.gehalt)), wert('Gewinn', farbig(k.erwartet), k.best ? 'in ' + k.best.h + (k.best.h === 1 ? ' Jahr' : ' Jahren') : null)]);
  d.classList.add('psz'); d.dataset.id = P.id(q.i); d.addEventListener('toggle', () => { if (d.open) PS.auf = id; else if (PS.auf === id) PS.auf = null; }); return d;
}
function psDetail(r, z, q) {
  const P = App.paket, o = z.o, p = q.p, y = p.$, k = y.k, g = t => ' × ' + zahl(t.g * 100) + ' %', name = { rang: 'Rang auf diesem Platz', stil: 'Passt zur Spielweise', geld: 'Lohnt sich beim Verkauf' }, wen = o.alt ? P.name[o.alt.i] : null, G = App.E, fall = f => k.best[f][k.mitGehalt ? 'mit' : 'ohne'], nicht = y.u.regeln.filter(x => !x.ok).map(x => x.name);
  const gut = q.stil.l.filter(x => x.r && x.r.w >= 60).sort((a, b) => b.g * b.r.w - a.g * a.r.w).slice(0, 3), arm = q.stil.l.filter(x => x.r && x.r.w < 40).sort((a, b) => a.r.w - b.r.w).slice(0, 2), auch = r.orte.filter(x => x !== o && x.x.s.g !== o.x.s.g && tkKannPlatz(q.i, x.x.s)).map(x => x.x.s.n), wirkt = o.art === 'ersatz' ? [] : psWirkung(r, o, q).filter(w => swPlatz(w.vor) !== swPlatz(w.nach));
  const saetze = [wen ? 'Beim Rang liegt er ' + mehrzahl(Math.round(Math.abs(q.q.w - o.alt.w)), 'Punkt', 'Punkte') + (q.q.w >= o.alt.w ? ' vor ' : ' hinter ') + wen + '.' : o.x.q && o.art === 'stamm' ? 'Mit ' + P.name[o.x.q.i] + ' lässt er sich nicht vergleichen, dort fehlen die Zahlen.' : null, gut.length ? 'Zur Spielweise bringt er mit: ' + liste(gut.map(x => SW_STAERKEN[x.k].n)) + '.' : null, arm.length ? 'Schwach ist er hier: ' + liste(arm.map(x => SW_STAERKEN[x.k].n)) + '.' : null, k.frei ? 'Er kostet keine Ablöse.' : k.maxGebot >= k.preis ? 'Biete höchstens ' + geld(k.maxGebot) + '.' : k.maxGebot > 0 ? 'Für ' + geld(k.preis) + ' ist er nach deinen Kaufregeln zu teuer. Biete höchstens ' + geld(k.maxGebot) + '.' : 'Nach deinen Kaufregeln lohnt sich bei ihm kein Gebot.', q.er && !q.er.ok ? 'Dass er kommt, ist ' + q.er.text + '.' : null, auch.length ? 'Er kann auch spielen: ' + liste(auch) + '.' : null].filter(Boolean);
  return [h('p', null, saetze.join(' ')), schritte(q.teile.map(t => [name[t.k], zahl(t.w) + g(t)]).concat([['Ergebnis', zahl(q.punkte), 'erg']])),
    wirkt.length ? h('div', null, h('h4', null, 'Mit ihm in der Elf'), schritte(wirkt.map(w => [w.vor.n, swPlatz(w.vor) + ' → ' + swPlatz(w.nach)]))) : null,
    klappe('Rang auf diesem Platz', zahl(q.q.w), () => h('div', null, tkRechnung(q.q), q.q.st && tkBasis() !== 'attribute' ? tkStatTabelle(q.q) : null, q.q.at && tkBasis() !== 'statistik' ? tkAttrTabelle(q.q) : null)),
    q.stil.leer ? null : klappe('Passt zur Spielweise', zahl(q.stil.w), () => h('div', null, tabelle(['Verlangt', { t: 'Sein Rang', z: 1 }].concat(wen ? [{ t: wen, z: 1 }] : [], [{ t: 'Gewicht', z: 1 }, 'Wegen']), q.stil.l.map((x, n) => { const a = wen && o.altStil.l.find(v => v.k === x.k); return [SW_STAERKEN[x.k].n, x.r ? zahl(x.r.w) : 'keine Daten'].concat(wen ? [a && a.r ? zahl(a.r.w) : 'keine Daten'] : [], [x.g, x.von.join(', ')]); })), h('p', { class: 'klein leise' }, 'Rang 0 bis 100 in deiner Liga auf dieser Position. 50 ist die Mitte.' + (P.S.liga[q.i] !== meineLigaNr() ? ' Seine Zahlen sind auf die Stärke deiner Liga umgerechnet.' : '')))),
    klappe('Geld', farbig(k.erwartet), () => h('div', null, schritte([[['Voraussichtliche Ablöse (' + k.preisQuelle + ')', psPreis(p)], ['Gehalt (' + k.gehaltQuelle + ')', k.gehalt == null ? 'fehlt' : gehaltText(k.gehalt)], ['Handgeld und Berater', geld(k.neben)]], [['v', 'vorsichtig'], ['r', 'realistisch'], ['o', 'optimistisch']].map(([f, t]) => ['Gewinn in ' + jahrText(k.best.h) + ', ' + t, geldV(fall(f))]), [['Erwarteter Gewinn' + (k.mitGehalt ? ' nach Gehalt' : ', Gehalt fehlt'), geldV(k.erwartet), 'erg']]].flat()), h('p', { class: 'klein leise' }, 'Das ist die Rechnung aus dem Kaufcheck. Erwartet heißt: aus den drei Fällen gewichtet, ' + G.gewV + ' zu ' + G.gewR + ' zu ' + G.gewO + '. Daraus wird beim Verkauf ' + zahl(q.geld) + ' von 100. 50 heißt: weder Gewinn noch Verlust.'))),
    h('div', { class: 'reihe psende' }, stempel(y.u.urteil), h('span', { class: 'klein' }, 'Datensicherheit: ', sicher(y.ds.stufe), y.ds.fehlt.length ? h('span', { class: 'leise' }, ' (fehlt: ' + y.ds.fehlt.slice(0, 3).join(', ') + ')') : null)), nicht.length ? h('p', { class: 'klein leise' }, 'Kaufregeln, die er nicht erfüllt: ' + nicht.join(', ') + '.') : null, h('div', { class: 'reihe' }, knopf('Spieler öffnen', () => oeffneSpieler(p), 'klein'), merkKnopf(p))];
}
function psErklaerung(ex) {
  const G = PS_GEW, p = x => zahl(x * 100) + ' %'; return h('section', { class: 'blatt' }, klappe('So wählt ScoutIQ aus', '', () => h('ul', { class: 'faust' }, [
    'Zuerst sucht es die Plätze, auf denen dir jemand fehlt: dein Spieler ist deutlich schwächer als der Rest, es gibt keinen Ersatz, oder er passt nicht zur Spielweise. Höchstens ' + PS_PLAETZE + ' Plätze, der dringendste zuerst.',
    'Ergebnis: Rang auf dem Platz ' + p(G.rang) + ', Spielweise ' + p(G.stil) + ', erwarteter Gewinn ' + p(G.geld) + '. ' + (ex ? '' : 'Bei „Statistik“ besteht der Rang nur aus den Zahlen dieser Saison, bei der Spielweise zählen sie meist 70 %.'),
    'Auf der Liste steht nur, wer bei Rang und Spielweise zusammen mindestens ' + PS_BESSER + ' Punkte besser ist als dein Spieler.', 'Zahlen aus schwächeren Ligen zählen weniger. Zweite Mannschaften und Jugend sind nicht dabei, weil das Spiel für sie nur die Liga des Vereins nennt.', 'Wer zu wenig gespielt hat, keinen Marktwert hat oder zu unsichere Daten, steht nicht auf der Liste. Steht dabei „Nur wenig Statistik bekannt“, fehlt im Spiel mehr als die Hälfte der wichtigen Werte. Dann ist sein Rang unsicher.',
    'Was eine Anweisung von einem Spieler verlangt, sind Annahmen von ScoutIQ, keine Werte aus dem Spiel. Ob er verletzt ist oder wirklich zu dir will, weiß ScoutIQ nicht.'
  ].map(t => h('li', null, t)))));
}
