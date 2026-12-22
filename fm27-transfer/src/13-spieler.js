/* ===================================================================
   13 · SPIELERBLATT: Kaufcheck, Verkaufscheck, Aufschlüsselung
   =================================================================== */
/* Achsen fürs Netzdiagramm: wichtigste Statistik und Attribute der Rolle, Spieler a gegen b oder Ligaschnitt */
function achsen(K, g, rolle, a, b) {
  const G = K.M[g], r = ROLLEN[g].find(q => q.n === rolle), i = G.idx.get(a), j = b && b.$ ? G.idx.get(b) : null, liga = a.$.liga.name;
  let gleich = b && b.$ ? null : G.mit.map((p, k) => k).filter(k => !G.mit[k].pseudo && G.mit[k] !== a && G.mit[k].$.haupt === g && G.mit[k].$.liga.name === liga && (G.mit[k].$.min || 0) >= MIN_REFERENZ);
  const zuWenig = gleich && gleich.length < 8; if (zuWenig) gleich = G.mit.map((p, k) => k).filter(k => !G.mit[k].pseudo && G.mit[k].$.haupt === g);
  const zeile = (k, q, wert, n) => {
    if (!q || isNaN(q.pct[i])) return null; let bw, bp;
    if (gleich) { const l = gleich.filter(x => !isNaN(q.pct[x])); if (!l.length) return null; bw = schnitt(l.map(x => wert[x])); bp = schnitt(l.map(x => q.pct[x])); } else { if (j == null || isNaN(q.pct[j])) return null; bw = wert[j]; bp = q.pct[j]; }
    const e = FELD[k].typ === 'prozent' ? ' %' : ''; return { name: FELD[k].name.replace(/\/90$/, '\u00a0/90'), a: q.pct[i], b: bp, aText: komma(wert[i], n) + e, bText: komma(bw, n) + e };
  };
  const nach = o => Object.entries(o).sort((x, y) => y[1] - x[1]).map(e => e[0]);
  const st = nach(r.s).map(k => zeile(k, G.stat[k], G.stat[k] && G.stat[k].roh, FELD[k].typ === 'prozent' ? 0 : 2)).filter(Boolean), at = nach(r.a).map(k => zeile(k, G.attr[k], G.attr[k] && G.attr[k].w, 0)).filter(Boolean);
  const nS = Math.min(st.length, at.length ? 5 : 8), nA = Math.min(at.length, 9 - nS); const l = st.slice(0, nS).concat(at.slice(0, nA)); l.zuWenig = zuWenig; return l;
}
function netzDaten(K, p, g, rolle) {
  const l = achsen(K, g, rolle, p, null), wo = l.zuWenig ? 'Schnitt aller Ligen' : 'Schnitt ' + (p.liga || 'der Liga');
  const s = l.slice().sort((a, b) => (b.a - b.b) - (a.a - a.b)), t = s[0], z = s[s.length - 1];
  return { titel: 'Rollenprofil: ' + rolle, unter: 'Prozentrang gegen alle ' + GRUPPE_PLURAL[g] + ' im Datensatz. Ligafaktor ist in der Statistik eingerechnet.', namen: [p.name, wo], achsen: l,
    fazit: l.length >= 3 ? (t.a > t.b ? 'Seine größte Stärke ist „' + t.name.replace('\u00a0/90', '') + '“: Rang ' + Math.round(t.a) + ', der Vergleichswert liegt bei ' + Math.round(t.b) + '. ' : 'In keinem Merkmal liegt er über dem Schnitt. ') + (z.a < z.b ? 'Am meisten Luft hat er bei „' + z.name.replace('\u00a0/90', '') + '“ (Rang ' + Math.round(z.a) + ').' : 'Eine echte Schwäche ist nicht zu sehen.') : null };
}
function schliesse() { App.blatt = null; for (const i of ['vorhang', 'blatt']) { const e = $id(i); if (e) e.remove(); } document.body.style.overflow = ''; if (schliesse.zurueck && document.contains(schliesse.zurueck)) schliesse.zurueck.focus(); schliesse.zurueck = null; }
addEventListener('keydown', e => { if (e.key === 'Escape' && $id('blatt')) schliesse(); });
function oeffneSpieler(p, bleib, frei) {
  if (App.laeuft || !p.$) return; const alt = $id('blatt'), neu = !(bleib && alt && App.blatt === p.id);
  App.blatt = p.id; if (neu) App.blattFrei = !!frei; const x = p.$;
  const inhalt = () => p.eigen ? verkaufsBlatt(p) : x.k ? kaufBlatt(p) : h('section', { class: 'blatt' }, h('p', null, 'Dieser Spieler gehört laut Import zu deinem Verein, steht aber nicht im letzten Kaderimport.'));
  if (!neu) { const offen = [...alt.querySelectorAll('details')].map(d => d.open), sy = alt.scrollTop, k = alt.querySelector('.lb-inhalt'), teile = inhalt(); leere(k); fuege(k, [teile]); alt.querySelectorAll('details').forEach((d, i) => { if (offen[i]) d.open = true; }); alt.scrollTop = sy; return; }
  const zur = schliesse.zurueck || document.activeElement; if (alt) alt.remove(); else document.body.append(h('div', { class: 'vorhang', id: 'vorhang', onclick: schliesse })); schliesse.zurueck = zur; document.body.style.overflow = 'hidden';
  const meta = [x.gruppen.map(g => GRUPPE_NAME[g]).join(', ') || 'Position unbekannt', x.alter == null ? null : Math.floor(x.alter) + ' Jahre', x.vereinslos ? 'vereinslos' : p.verein, p.liga, p.nation].filter(Boolean).join(' · ');
  const b = h('aside', { class: 'lade-blatt', id: 'blatt', role: 'dialog', 'aria-modal': 'true', 'aria-label': p.name, tabindex: -1 }, h('div', { class: 'lb-kopf' }, h('div', null, h('h2', null, p.name), h('p', { class: 'unter' }, meta)), h('div', { class: 'lb-knoepfe' }, !p.eigen && x.k ? merkKnopf(p) : null, h('button', { type: 'button', class: 'zu', onclick: schliesse }, 'Schließen'))), h('div', { class: 'lb-inhalt' }, inhalt()));
  document.body.append(b); b.scrollTop = 0; b.focus();
}

/* ---------- Kaufcheck ---------- */
const DEAL_FELDER = [['preis', 'Ablöse'], ['gehalt', 'Gehalt'], ['handgeld', 'Handgeld'], ['berater', 'Berater'], ['weiterverkauf', 'Weiterverkauf']];
function kaufBlatt(p) {
  const K = App.K, E = App.E, x = p.$, frei = App.blattFrei; const k = frei ? rechneKauf(K, p, p.deal, true) : x.k, u = frei ? urteile(K, p, k) : x.u, g = x.haupt, gr = gruende(K, p, k, u), b = k.best, l = [];
  const rs = x.g[g] ? risiko(K, p, g, b ? b.h : 2) : null;
  const seite = u.urteil === 'KAUFEN' ? 'var(--gut)' : u.urteil === 'BEOBACHTEN' ? 'var(--mittel)' : 'var(--schlecht)';
  l.push(h('section', { class: 'blatt' }, frei ? h('p', { class: 'klein mittel' }, 'Gerechnet mit ablösefreiem Wechsel nach Vertragsende. ', h('button', { type: 'button', class: 'textknopf', onclick: () => { App.blattFrei = false; oeffneSpieler(p, true); } }, 'Mit Ablöse rechnen')) : null,
    h('div', { class: 'urteil' }, stempel(u.urteil, true), h('p', null, urteilSatz(p, k, u))),
    h('div', { class: 'gitter3' }, k.frei ? kachel('Höchstes Gehalt', k.maxGehalt > 0 ? gehaltText(k.maxGehalt) : '–', k.maxGehalt > 0 ? 'damit der Mindestgewinn bleibt' : 'Mindestgewinn nicht erreichbar') : kachel('Maximalgebot', k.maxGebot ? geld(k.maxGebot) : k.best ? 'kein Gebot' : '–', !k.best ? 'nicht berechenbar' : k.maxGebot ? { budget: 'begrenzt durch deinen Budgetanteil', gewinn: 'darüber fehlt der Mindestgewinn', verlust: 'darüber ist das Verlustrisiko zu hoch' }[k.maxGrund] : 'Mindestgewinn oder Verlustgrenze nicht erreichbar'),
      kachel('Bester Verkauf', b ? fensterText(K.stichtag, b.h) : '–', b ? 'in ' + jahrText(b.h) + ', mit ' + Math.floor(x.alter + b.h) + ' Jahren' : null), kachel('Erwarteter Gewinn', k.erwartet == null ? '–' : geldV(k.erwartet), k.mitGehalt ? 'nach Gehalt, alle drei Fälle gewichtet' : 'ohne Gehalt (fehlt im Import)'), kachel('Datensicherheit', sicher(x.ds.stufe), x.ds.wert + ' von 100 Punkten')),
    h('ul', { class: 'gruende' }, gr.map(q => h('li', null, zeichen(q.gut ? 'ja' : 'nein', q.gut ? 'var(--gut)' : 'var(--schlecht)', 18), h('span', null, q.text)))),
    rs ? h('p', { class: 'warn' }, zeichen('warn', 'var(--mittel)'), h('span', null, h('strong', null, 'Größtes Risiko: ' + RISIKO_NAME[rs.groesstes] + '. '), punkt(rs.teile[rs.groesstes].text + '.'))) : null));
  l.push(h('section', { class: 'blatt' }, h('h3', null, 'Kaufregeln'), h('div', { class: 'regeln' }, u.regeln.map(r => h('div', null, zeichen(r.ok ? 'ja' : 'nein', r.ok ? 'var(--gut)' : 'var(--schlecht)', 18), h('span', { style: 'font-weight:600' }, r.name), h('span', null, r.text))))));
  /* Rechner */
  const deal = p.deal || {}, setze = (n, w) => { const d = App.deals[p.id] = Object.assign({}, App.deals[p.id]); if (w == null) delete d[n]; else d[n] = w; if (!Object.keys(d).length) delete App.deals[p.id]; p.deal = App.deals[p.id] || null; Speicher.schreib('deals', App.deals); x.k = rechneKauf(K, p, p.deal); x.u = urteile(K, p, x.k); nachEingabe(() => { if (App.blatt === p.id) oeffneSpieler(p, true); }); };
  const f1 = PRO_JAHR[anzeigeEinheit];
  l.push(h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h3', null, 'Rechne dein Angebot durch'), p.deal ? h('button', { type: 'button', class: 'textknopf klein', onclick: () => { delete App.deals[p.id]; p.deal = null; Speicher.schreib('deals', App.deals); x.k = rechneKauf(K, p, null); x.u = urteile(K, p, x.k); oeffneSpieler(p, true); } }, 'Eigene Eingaben löschen') : null),
    h('div', { class: 'filter' }, feldBox('Ablöse', geldEingabe('dpreis', k.preis, w => setze('preis', w), { platz: 'fehlt' }), k.preisQuelle), feldBox('Gehalt ' + EINHEIT_KURZ[anzeigeEinheit], geldEingabe('dgehalt', k.gehalt, w => setze('gehalt', w), { faktor: f1, platz: 'fehlt' }), k.gehaltQuelle), feldBox('Handgeld', geldEingabe('dhand', k.handgeld, w => setze('handgeld', w), { platz: 'fehlt' })), feldBox('Berater', geldEingabe('dberat', k.berater, w => setze('berater', w), { platz: 'fehlt' })), feldBox('Weiterverkauf in %', zahlEingabe('dweiter', Math.round(k.wv * 1000) / 10, w => setze('weiterverkauf', w), { min: 0, max: 60 }))),
    b ? gewinnTabelle(k) : h('p', { class: 'leise' }, k.preis == null ? 'Trage eine Ablöse ein, dann rechne ich den Gewinn aus.' : 'Für eine Prognose fehlen Leistungsdaten oder Vergleichsspieler.'),
    h('div', { class: 'reihe' }, knopf('Kauf ins Handelsbuch eintragen', () => { const k = App.blattFrei ? rechneKauf(K, p, p.deal, true) : x.k; const w = { pos: g, spielerId: p.id, name: p.name, test: p.name.endsWith('(T)'), kauf: { datum: K.stichtag, abloese: k.preis, neben: k.neben != null ? k.neben : null, gehalt: k.gehalt }, prognose: k.proj ? { datum: K.stichtag, start: x.wert || x.fair, werte: k.proj.map(q => ({ h: q.h, v: q.v, r: q.r, o: q.o })) } : null, verkauf: null }; schliesse(); App.buchForm = { art: 'neu', b: w }; gehe('buch'); }))));
  if (b && !k.frei) l.push(verhandlungKauf(p, k));
  if (x.proj || p.verlauf.some(v => v.w)) l.push(h('section', { class: 'blatt' }, wertkurve({ verlauf: p.verlauf, heute: K.stichtag, wertHeute: x.wert || x.fair, prognose: k.proj || x.proj, verkauf: b ? b.h : null, unter: k.warte ? 'Annahme: Er kommt nach Vertragsende ablösefrei und unterschreibt für ' + E.vertragsjahre + ' Jahre.' : x.vereinslos ? 'Start ist der faire Wert, weil vereinslose Spieler keinen Marktwert haben.' : 'Annahme: Er wechselt zu dir und unterschreibt für ' + E.vertragsjahre + ' Jahre.', fazit: b ? kurveFazit(p, x.wert || x.fair, b, k.proj) : null })));
  if (x.g[g]) l.push(profil(p, g));
  l.push(aufschluesselung(p, k, rs));
  return l;
}
function urteilSatz(p, k, u) {
  const aus = u.regeln.filter(r => !r.ok), E = App.E;
  if (u.unbewertet) return 'Noch nicht bewertbar. Lass ihn scouten und importiere ihn dann noch einmal.';
  if (u.urteil === 'KAUFEN') return punkt(k.frei ? 'Alle Regeln sind erfüllt. Zahle höchstens ' + gehaltText(k.maxGehalt) + ' Gehalt.' : 'Alle Regeln sind erfüllt. Biete höchstens ' + geld(k.maxGebot) + '.');
  if (u.urteil === 'BEOBACHTEN') { if (u.nurPreis) return punkt('Nur der Preis passt noch nicht. Bis ' + geld(k.maxGebot) + ' lohnt sich ein Gebot.'); return 'Noch nicht kaufen. Nicht erfüllt: ' + liste(aus.map(r => r.name)) + '.'; }
  return 'Dieser Kauf rechnet sich nicht.';
}
function kurveFazit(p, heute, b, proj) {
  const r = proj.find(q => q.h === b.h).r, d = r / heute - 1;
  return (Math.abs(d) < .05 ? 'Sein Wert bleibt realistisch etwa gleich. ' : 'Realistisch ' + (d > 0 ? 'steigt' : 'fällt') + ' sein Wert von ' + geld(heute) + ' auf ' + geld(r) + '. ') + 'Der beste Verkaufszeitpunkt ist ' + fensterText(App.K.stichtag, b.h) + ', danach bringt Warten zu wenig.';
}
function gewinnTabelle(k) {
  const z = []; for (const f of k.faelle) for (const [s, n] of [['v', 'vorsichtig'], ['r', 'realistisch'], ['o', 'optimistisch']]) z.push({ art: '', z: [h('span', null, f === k.best && s === 'r' ? h('strong', null, 'In ' + jahrText(f.h) + ', ' + n) : 'In ' + jahrText(f.h) + ', ' + n), geld(f[s].erloes), farbig(f[s].ohne), prozentV(f[s].rOhne), f[s].mit == null ? 'Gehalt fehlt' : farbig(f[s].mit), prozentV(f[s].rMit)] });
  return tabelle(['Fall', { t: 'Verkaufspreis', z: 1 }, { t: 'Gewinn ohne Gehalt', z: 1 }, { t: 'pro Jahr', z: 1 }, { t: 'Gewinn mit Gehalt', z: 1 }, { t: 'pro Jahr', z: 1 }], z);
}
const farbig = w => h('span', { class: w > 0 ? 'gut' : w < 0 ? 'schlecht' : '' }, geldV(w));
function profil(p, g) {
  const s = h('section', { class: 'blatt' }); let rolle = p.$.g[g].rolle, gr = g;
  const mal = () => { leere(s); s.append(h('div', { class: 'filter' }, p.$.gruppen.filter(q => p.$.g[q]).length > 1 ? feldBox('Position', auswahl('pgruppe', p.$.gruppen.filter(q => p.$.g[q]).map(q => [q, GRUPPE_NAME[q]]), gr, v => { gr = v; rolle = p.$.g[v].rolle; mal(); })) : null, h('div', { class: 'breit' }, feldBox('Rolle', auswahl('prolle', ROLLEN[gr].map(r => [r.n, r.n + ' (Rang ' + zahl(rollenRang(App.K.M, p, gr, r.n)) + ')']), rolle, v => { rolle = v; mal(); })))), netzdiagramm(netzDaten(App.K, p, gr, rolle))); };
  mal(); return s;
}

/* ---------- Aufschlüsselung ---------- */
function aufschluesselung(p, k, rs) {
  const K = App.K, x = p.$, g = x.haupt, q = x.g[g], E = App.E, l = [];
  l.push(klappe('Leistung', x.L == null ? 'unbekannt' : 'Rang ' + Math.round(x.L), () => leistungInnen(p, g)));
  l.push(klappe('Fairer Wert heute', geld(x.fair), () => fairInnen(p, g)));
  const proj = (k && k.proj) || x.proj || (x.verkauf && (x.verkauf.status === 'ERST VERLÄNGERN' ? x.verkauf.neu : x.verkauf.halten));
  if (proj && !proj.some(z => !z)) l.push(klappe('Verkaufspreis später', geld((proj.find(z => z.h === (k && k.best ? k.best.h : x.verkauf && x.verkauf.zeitpunkt || 1)) || proj[0]).r), () => projInnen(p, g, proj)));
  if (k && k.best) l.push(klappe('Gewinnrechnung', geldV(k.best.r.mit != null ? k.best.r.mit : k.best.r.ohne), () => { const f = k.best; return h('div', null, h('p', { class: 'klein leise' }, 'Realistischer Fall, Verkauf in ' + jahrText(f.h) + '.'), schritte([['Verkaufspreis', geld(f.r.erloes)], f.r.beteiligung ? ['− Weiterverkaufsbeteiligung ' + komma(k.wv * 100, 0) + ' % vom Verkaufspreis', geld(-f.r.beteiligung)] : null, ['− Ablöse (' + k.preisQuelle + ')', geld(-k.preis)], ['− Handgeld', k.handgeld == null ? 'unbekannt, Gehalt fehlt' : geld(-k.handgeld)], ['− Berater', geld(-k.berater)], ['Gewinn ohne Gehalt', geldV(f.r.ohne), 'erg'], ['− Gehalt für ' + komma(f.j, f.j % 1 > .04 && f.j % 1 < .96 ? 1 : 0) + (Math.round(f.j) === 1 ? ' Jahr' : ' Jahre'), k.gehalt == null ? 'unbekannt' : geld(-k.gehalt * f.j)], ['Gewinn mit Gehalt', f.r.mit == null ? '–' : geldV(f.r.mit), 'erg'], ['Rendite pro Jahr ohne / mit Gehalt', prozentV(f.r.rOhne) + ' / ' + prozentV(f.r.rMit)]]), h('p', { class: 'klein leise', style: 'margin-top:8px' }, punkt('Erwarteter Gewinn = ' + E.gewV + ' % vorsichtig (' + geldV(f.v.mit != null ? f.v.mit : f.v.ohne) + ') + ' + E.gewR + ' % realistisch (' + geldV(f.r.mit != null ? f.r.mit : f.r.ohne) + ') + ' + E.gewO + ' % optimistisch (' + geldV(f.o.mit != null ? f.o.mit : f.o.ohne) + '). Maximalgebot = kleinster Wert aus: Mindestgewinn-Grenze ' + geld(k.grenzen.gewinn) + ', Verlustgrenze ' + (isFinite(k.grenzen.verlust) ? geld(k.grenzen.verlust) : 'keine') + ', Budgetgrenze ' + geld(k.grenzen.budget) + '.'))); }));
  l.push(klappe('Spielzeit', x.sz ? 'etwa ' + Math.round(x.sz.anteil * 100) + ' %' : 'unbekannt', () => spielzeitInnen(p)));
  if (rs) l.push(klappe('Risiko', rs.stufe + ' (' + Math.round(rs.wert) + ' von 100)', () => tabelle(['Risiko', { t: 'Wert', z: 1 }, { t: 'Gewicht', z: 1 }, 'Begründung'], Object.entries(rs.teile).sort((a, b) => b[1].w * (E.risiko[b[0]] || 0) - a[1].w * (E.risiko[a[0]] || 0)).map(([n, t]) => [RISIKO_NAME[n], Math.round(t.w), (E.risiko[n] || 0) + ' %', t.text]))));
  l.push(klappe('Datensicherheit', x.ds.stufe + ' (' + x.ds.wert + ' von 100)', () => h('div', null, tabelle(['Baustein', { t: 'Punkte', z: 1 }, 'Stand'], x.ds.teile.map(t => [t.name, t.max ? komma(t.punkte, t.punkte % 1 ? 1 : 0) + ' von ' + t.max : komma(t.punkte, 0), t.text])), h('p', { class: 'klein', style: 'margin-top:8px' }, x.ds.fehlt.length ? 'Es fehlen: ' + liste(x.ds.fehlt) + '. ' : 'Es fehlt nichts. ', x.ds.grenzen.map(t => t + '. ').join(''), 'Hoch ab 70, mittel ab 45 Punkten.'))));
  l.push(klappe('Alle importierten Werte', 'Stand ' + datumText(p.stand), () => tabelle(['Feld', 'Wert'], FELDER.filter(f => p[f.key] != null).map(f => [f.name, rohText(f, p[f.key])]), { stapel: false })));
  return h('section', { class: 'blatt' }, h('h3', null, 'So kommt die Bewertung zustande'), h('div', { class: 'k' }, l));
}
function rohText(f, w) { return f.typ === 'geld' ? (Array.isArray(w) ? geld(w[0]) + ' bis ' + geld(w[1]) : geld(w)) : f.typ === 'gehalt' ? (Array.isArray(w) ? gehaltText(w[0]) + ' bis ' + gehaltText(w[1]) : gehaltText(w)) : f.typ === 'datum' || f.typ === 'geburt' ? datumText(w) : f.typ === 'attr' ? wertText(w) : f.typ === 'prozent' ? komma(w, 0) + ' %' : f.typ === 'dez' ? komma(w, 2) : f.typ === 'ganz' ? zahl(w) : f.typ === 'groesse' ? w + ' cm' : String(w); }
function leistungInnen(p, g) {
  const K = App.K, x = p.$, q = x.g[g], E = App.E; if (!q) return h('p', null, 'Weder genug Statistik noch genug Attribute für eine Rolle vorhanden. Nötig sind mindestens 35 % der Statistik oder 50 % der Attribute einer Rolle.');
  const G = K.M[g], i = q.i, r = ROLLEN[g].find(z => z.n === q.rolle), k = E.glaettung, n90 = x.n90 == null ? k : x.n90, r90 = n90 / (n90 + k || 1), gS = isNaN(q.S) ? 0 : E.gewStat * r90 * q.covS, gA = isNaN(q.A) ? 0 : E.gewAttr * q.covA, sum = gS + gA;
  const teile = [h('p', null, 'Beste Rolle: ' + q.rolle + '. ' + (x.gruppen.length > 1 ? 'Beste Position: ' + GRUPPE_NAME[g] + '. ' : '') + 'Er liegt vor ' + Math.round(q.L) + ' % von ' + zahl(G.bewertet) + ' ' + GRUPPE_PLURAL[g] + '.'),
    schritte([['Statistik-Wert', isNaN(q.S) ? 'fehlt' : komma(q.S, 0) + ' × ' + Math.round(gS / sum * 100) + ' %'], ['Attribut-Wert', isNaN(q.A) ? 'fehlt' : komma(q.A, 0) + ' × ' + Math.round(gA / sum * 100) + ' %'], ['Rollenwert', komma(((gS ? gS * q.S : 0) + (gA ? gA * q.A : 0)) / sum, 1), 'erg'], ['als Prozentrang', Math.round(q.L), 'erg']]),
    h('p', { class: 'klein leise' }, 'Spielzeit: ' + (x.min == null ? 'Minuten fehlen, die Statistik zählt nur halb.' : zahl(x.min) + ' Minuten' + (x.minGeschaetzt ? ' (aus Einsätzen geschätzt)' : '') + '. Seine Statistik zählt deshalb zu ' + Math.round(r90 * 100) + ' %, der Rest wird mit dem Durchschnitt seiner Position aufgefüllt.') + ' Ligafaktor ' + komma(x.liga.f, 2) + (x.liga.bekannt ? '.' : ' (unbekannte Liga, Standardwert).'))];
  const st = Object.entries(r.s).sort((a, b) => b[1] - a[1]).map(([key, w]) => { const z = G.stat[key], n = FELD[key].typ === 'prozent' ? 0 : 2, e = n ? '' : ' %'; if (!z || isNaN(z.roh[i])) return [FELD[key].name, 'fehlt', '', '', '', w]; return [FELD[key].name + (FELD[key].neg ? ' (weniger ist besser)' : ''), komma(z.roh[i], n) + e, komma(z.glatt[i], n) + e, komma(z.adj[i], n) + e, Math.round(z.pct[i]), w]; });
  teile.push(h('h4', null, 'Statistik'), tabelle(['Wert', { t: 'gemessen', z: 1 }, { t: 'geglättet', z: 1 }, { t: 'mit Ligafaktor', z: 1 }, { t: 'Rang', z: 1 }, { t: 'Gewicht', z: 1 }], st));
  teile.push(h('h4', null, 'Attribute'), tabelle(['Attribut', { t: 'Wert', z: 1 }, { t: 'Rang', z: 1 }, { t: 'Gewicht', z: 1 }], Object.entries(r.a).sort((a, b) => b[1] - a[1]).map(([key, w]) => [FELD[key].name, p[key] == null ? 'fehlt' : wertText(p[key]), G.attr[key] && !isNaN(G.attr[key].pct[i]) ? Math.round(G.attr[key].pct[i]) : '', w])));
  return h('div', { style: 'display:grid;gap:12px;grid-template-columns:minmax(0,1fr)' }, teile);
}
function fairInnen(p, g) {
  const K = App.K, x = p.$, Q = K.P[g]; if (x.fair == null) return h('p', null, x.L == null ? 'Ohne Leistungsdaten gibt es keinen fairen Wert.' : 'Es gibt weniger als acht Vergleichsspieler mit Marktwert. Importiere eine größere Spielersuche.');
  const v = vergleichswert(Q, x.z, x.alter, Math.log(x.liga.f), x.vereinslos || x.rest == null ? Q.cMed : x.rest, p, true);
  return h('div', { style: 'display:grid;gap:12px;grid-template-columns:minmax(0,1fr)' }, h('p', null, 'Gesucht werden die ' + v.n + ' ähnlichsten Spieler nach Leistung, Alter, Liga und Restvertrag. Ihre Marktwerte rechne ich auf ihn um: Ist einer zum Beispiel zwei Jahre älter, wird sein Preis entsprechend angepasst.' + (Q.geliehen ? ' Weil auf seiner Position zu wenige Spieler vorliegen, zählen auch Nachbarpositionen mit.' : '')),
    schritte([['Gewichtetes Mittel der angepassten Preise', geld(Math.exp(v.roh))], Q.b ? ['Preisformel für seine Position', geld(Math.exp(v.formel))] : null, Q.b ? ['Mischung', Math.round(v.ant * 100) + ' % Vergleichsspieler, ' + Math.round((1 - v.ant) * 100) + ' % Formel'] : null, ['Fairer Wert', geld(x.fair), 'erg'], ['Marktwert laut FM', p.wert == null ? 'fehlt' : rohText(FELD.wert, p.wert)], x.wert ? ['Marktwert gegen fairen Wert', prozentV(x.wert / x.fair - 1)] : null]),
    tabelle(['Vergleichsspieler', { t: 'Alter', z: 1 }, { t: 'Leistung', z: 1 }, 'Liga', { t: 'Marktwert', z: 1 }, { t: 'auf ihn umgerechnet', z: 1 }, { t: 'Gewicht', z: 1 }], v.liste.map(c => [c.p.name, Math.floor(c.alter), Math.round(c.p.$.g[g] ? c.p.$.g[g].L : c.p.$.L), c.p.liga || '–', geld(c.wert), geld(c.angepasst), Math.round(c.gewicht * 100) + ' %'])));
}
function projInnen(p, g, proj) {
  const K = App.K, x = p.$, E = App.E, Q = K.P[g], z = proj[0], rho = x.wert != null && x.fair ? x.wert / x.fair : null;
  return h('div', { style: 'display:grid;gap:12px;grid-template-columns:minmax(0,1fr)' }, h('p', null, 'Ich bewerte ihn so, als wäre er schon älter: mit den Marktwerten ähnlicher Spieler in diesem Alter. Heute steht er in seinem Jahrgang auf Rang ' + Math.round((z.q0 == null ? .5 : z.q0) * 100) + ' von 100.'),
    tabelle(['Zeitpunkt', { t: 'Alter', z: 1 }, { t: 'Restvertrag', z: 1 }, { t: 'vorsichtig', z: 1 }, { t: 'realistisch', z: 1 }, { t: 'optimistisch', z: 1 }], proj.map(q => ['in ' + jahrText(q.h), Math.floor(x.alter + q.h), q.frei ? 'abgelaufen' : komma(q.rest, 1) + ' J.', geld(q.v), geld(q.r), geld(q.o)])),
    h('ul', { style: 'margin:0;padding-left:20px;display:grid;gap:5px' }, K.L ? h('li', null, 'Eingerechnet ist, was das Programm aus deinen früheren Importen gelernt hat: Spieler ' + LERN_ALTER[lernGruppe(x.alter)] + ' entwickelten sich ' + prozentV(Math.exp(K.L.korrektur[lernGruppe(x.alter)]) - 1) + ' pro Jahr gegenüber der Grundrechnung.') : null, h('li', null, 'Realistisch hält er seinen Rang im Jahrgang fast, ' + E.rueckfall + ' % pro Jahr rutscht er zur Mitte. Vorsichtig und optimistisch liegen etwa 12 Ränge darunter und darüber.'), h('li', null, 'Fortschritte zählen nur mit Spielzeit' + (x.sz ? ': erwartet sind etwa ' + Math.round(x.sz.anteil * 100) + ' % der Minuten.' : '. Ohne Kaderimport nehme ich halbe Entwicklung an.')), rho != null ? h('li', null, 'Sein Marktwert liegt heute ' + (rho < 1 ? Math.round((1 - rho) * 100) + ' % unter' : Math.round((rho - 1) * 100) + ' % über') + ' dem fairen Wert. Dieser Abstand schrumpft realistisch um ' + Math.round((K.L ? K.L.aufholen.r : AUFHOLEN.r) * 100) + ' % pro Jahr.') : null, !p.eigen && Math.abs(x.liga.f - K.ligaF) > .02 ? h('li', null, 'Der Wechsel von Ligafaktor ' + komma(x.liga.f, 2) + ' zu ' + komma(K.ligaF, 2) + ' wirkt erst nach und nach auf den Preis.') : null, proj.some(q => q.fern) ? h('li', { class: 'mittel' }, 'Für dieses Alter gibt es im Datensatz kaum Vergleichsspieler. Die Prognose ist deshalb unsicher.') : null));
}
function spielzeitInnen(p) {
  const x = p.$, s = x.sz; if (!s) return h('p', null, App.K.eigene.length ? 'Ohne Leistungswert nicht berechenbar.' : 'Importiere deinen Kader, dann vergleiche ich ihn mit deinem Stammspieler.');
  const t = { frei: 'Auf ' + (s.typ ? platzName(s.typ) : '') + ' ist ein Stammplatz unbesetzt.', stamm: 'Er ist Stammspieler.' + (s.gegner ? ' Sein stärkster Konkurrent ist ' + s.gegner.name + '.' : ' Er hat keinen Konkurrenten.'), duell: s.gegner ? 'Sein Konkurrent um den Stammplatz ist ' + s.gegner.name + '.' : '', keinPlatz: 'In der Formation ' + App.E.formation + ' gibt es keinen Platz für seine Position und Seite.' }[s.art];
  return h('div', null, h('p', null, t), schritte([s.typ ? ['Platz', platzName(s.typ)] : null, s.eigen != null ? ['Seine Leistung', Math.round(s.eigen)] : null, s.gegner ? ['Leistung ' + s.gegner.name, Math.round(s.gegnerL)] : null, ['Geschätzter Anteil der Minuten', Math.round(s.anteil * 100) + ' %', 'erg'], ['Nötig für Wertzuwachs', App.E.minSpielzeit + ' %']]));
}

/* ---------- Verkaufscheck ---------- */
function verkaufsBlatt(p) {
  const K = App.K, E = App.E, x = p.$, s = x.verkauf, g = x.haupt, l = [];
  const text = s.leihe ? 'Leihspieler.' : s.unbewertet ? 'Noch nicht bewertbar.' : s.status === 'JETZT VERKAUFEN' ? 'Ab ' + geld(s.mindest) + ' ist ein Verkauf besser als Behalten.' : s.status === 'ERST VERLÄNGERN' ? 'Erst verlängern, dann in ' + jahrText(s.zeitpunkt) + ' verkaufen.' : 'Behalten. Unter ' + geld(s.mindest) + ' solltest du nicht verkaufen.';
  l.push(h('section', { class: 'blatt' }, h('div', { class: 'urteil' }, stempel(s.status, true), h('p', null, text)),
    h('div', { class: 'gitter3' }, kachel('Mindestpreis', geld(s.mindest), 'darunter ist Behalten besser'), kachel('Wunschpreis', geld(s.wunsch), 'damit in die Verhandlung gehen'), kachel('Marktwert', geld(x.wert), 'fairer Wert ' + geld(x.fair)), kachel('Bester Verkauf', s.zeitpunkt == null ? '–' : fensterText(K.stichtag, s.zeitpunkt), s.zeitpunkt ? 'in ' + jahrText(s.zeitpunkt) : null), kachel('Datensicherheit', sicher(x.ds.stufe), x.ds.wert + ' von 100 Punkten')),
    h('ul', { class: 'gruende' }, s.gruende.map(t => h('li', null, zeichen('pfeil', 'var(--tinte2)', 16), h('span', null, t)))),
    s.warnungen.map(w => h('p', { class: 'warn' }, zeichen('warn', w.stufe === 2 ? 'var(--schlecht)' : 'var(--mittel)'), h('span', null, h('strong', null, w.titel + ': '), w.text)))));
  if (s.halten) l.push(h('section', { class: 'blatt' }, h('h3', null, 'Verkaufen, warten oder verlängern?'), h('p', { class: 'leise klein' }, 'Realistischer Verkaufspreis. In Klammern der heutige Gegenwert: Geld in der Zukunft zählt ' + E.zins + ' % pro Jahr weniger.'), tabelle(['Weg', { t: 'heute', z: 1 }, { t: 'in einem Jahr', z: 1 }, { t: 'in zwei Jahren', z: 1 }, { t: 'in drei Jahren', z: 1 }], [['Jetzt verkaufen', geld(x.wert), '', '', ''], ['Warten ohne neuen Vertrag', ''].concat(s.halten.map(q => q.frei ? 'geht ablösefrei' : geld(q.r) + ' (' + geld(q.heute) + ')')), ['Verlängern auf ' + E.vertragsjahre + ' Jahre', ''].concat(s.neu.map(q => geld(q.r) + ' (' + geld(q.heute) + ')'))])));
  const neu = s.status === 'ERST VERLÄNGERN' || (s.halteWeg && s.halteWeg === s.bestNeu), haupt = s.halten ? (neu ? s.neu : s.halten) : null;
  l.push(h('section', { class: 'blatt' }, wertkurve({ verlauf: p.verlauf, heute: K.stichtag, wertHeute: x.wert, prognose: haupt, zweite: s.halten ? { name: neu ? 'realistisch ohne Verlängerung' : 'realistisch mit neuem Vertrag', werte: neu ? s.halten : s.neu } : null, verkauf: s.zeitpunkt, unter: s.halten ? (neu ? 'Prognose mit neuem Vertrag über ' + E.vertragsjahre + ' Jahre.' : 'Prognose mit dem jetzigen Vertrag.') : null, fazit: s.halten ? sellFazit(p, s) : null })));
  if (x.g[g]) l.push(profil(p, g));
  if (s.halten && !s.leihe) l.push(verhandlungVerkauf(p, s));
  l.push(nachfolgerTeil(p, s)); l.push(aufschluesselung(p, null, x.g[g] ? risiko(K, p, g, s.zeitpunkt || 1) : null));
  if (!s.leihe) l.push(h('div', { class: 'reihe' }, knopf('Verkauf ins Handelsbuch eintragen', () => { const alt = App.buch.find(b => b.spielerId === p.id && !b.verkauf); schliesse(); App.buchForm = { art: 'verkauf', b: alt || { pos: g, spielerId: p.id, name: p.name, test: p.name.endsWith('(T)'), kauf: { datum: null, abloese: null, neben: null, gehalt: p.gehalt == null ? null : mitte(p.gehalt) }, prognose: null, verkauf: null }, preis: s.wunsch ? Math.round(x.wert) : null }; gehe('buch'); }, 'stark')));
  return l;
}
function sellFazit(p, s) {
  const x = p.$, n = s.halten[0];
  const v = p.verlauf.filter(q => q.w), e = v.length > 1 ? x.wert / v[0].w - 1 : null;
  const a = e == null ? '' : Math.abs(e) < .05 ? 'Seit dem ersten Import ist sein Wert stabil. ' : 'Seit dem ersten Import ist sein Wert um ' + prozent(Math.abs(e)) + (e > 0 ? ' gestiegen. ' : ' gefallen. ');
  const b = s.status === 'JETZT VERKAUFEN' ? 'Warten kostet dich voraussichtlich Geld, verkaufe im nächsten Fenster.' : s.status === 'ERST VERLÄNGERN' ? 'Ohne neuen Vertrag bricht der Wert ein, mit ihm lohnt sich ein Verkauf ' + fensterText(App.K.stichtag, s.zeitpunkt) + '.' : 'Behalte ihn und plane den Verkauf für ' + fensterText(App.K.stichtag, s.zeitpunkt) + '.';
  return a ? a + b : 'Heute ist er ' + geld(x.wert) + ' wert. ' + b;
}
function nachfolgerTeil(p, s) {
  const K = App.K, erl = s.mindest || p.$.wert || 0, l = nachfolger(K, p, 3, erl), g = p.$.sz && p.$.sz.g || p.$.haupt;
  return h('section', { class: 'blatt' }, h('h3', null, 'Drei bezahlbare Nachfolger'), h('p', { class: 'leise klein' }, 'Bezahlbar mit Transferbudget plus Mindestpreis (' + geld(K.E.transferbudget + erl) + ') und freiem Gehalt. Sortiert nach Leistung, ähnlichem Profil und erwartetem Gewinn.'),
    l.length ? tabelle(['Spieler', { t: 'Leistung', z: 1 }, { t: 'Ähnlichkeit', z: 1 }, { t: 'Preis', z: 1 }, { t: 'Erw. Gewinn', z: 1 }, 'Urteil'], l.map(q => ({ klick: () => oeffneSpieler(q.p), z: [h('div', null, h('strong', null, q.p.name), h('div', { class: 'klein leise' }, Math.floor(q.p.$.alter) + ' J. · ' + (q.p.$.vereinslos ? 'vereinslos' : q.p.verein) + (q.p.liga ? ' · ' + q.p.liga : ''))), h('span', null, zahl(q.p.$.g[g].L), h('span', { class: 'leise' }, ' (er: ' + zahl(p.$.g[g] ? p.$.g[g].L : null) + ')')), Math.round(q.aehnlich) + ' %', q.p.$.k.preis === 0 ? 'frei' : geld(q.p.$.k.preis), farbig(q.p.$.k.erwartet), stempel(q.p.$.u.urteil)] }))) : h('p', null, K.markt.length ? 'Im Datensatz ist niemand Passendes bezahlbar. Verkaufe erst, wenn der Ersatz feststeht.' : 'Importiere den Markt, dann schlage ich Nachfolger vor.'));
}
