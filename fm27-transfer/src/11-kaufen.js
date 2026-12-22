/* ===================================================================
   11 · KAUFEN: Rangliste, Bester für die Position, Radar, Ligen
   =================================================================== */
const nameMitStern = p => h('div', { class: 'n' }, App.merk[p.id] ? h('span', { class: 'gemerkt', title: 'Auf deiner Merkliste' }, zeichen('stern', 'var(--mittel)', 13, true)) : null, p.name);
const nameZelle = p => [nameMitStern(p), h('div', { class: 'u' }, [p.$.haupt ? p.$.gruppen.join('/') : p.pos || '?', p.$.alter == null ? null : Math.floor(p.$.alter) + ' J.', p.$.vereinslos ? 'vereinslos' : p.verein].filter(Boolean).join(' · '))];
const zweiZeilen = (a, b, art) => [h('div', { class: art || '' }, a), b ? h('div', { class: 'u' }, b) : null];
const nz = x => x == null || isNaN(x) ? -Infinity : x;
function ansichtKaufen() {
  if (!App.K || App.K.leer) return ohneDaten('Noch keine Kaufkandidaten');
  const U = App.kauf, sub = segment([['liste', 'Rangliste'], ['plan', 'Einkaufsplaner'], ['merk', 'Merkliste' + (merkNeu() ? ' (' + merkNeu() + ')' : '')], ['scout', 'Scouting'], ['position', 'Bester für die Position'], ['frei', 'Ablösefrei-Radar'], ['ligen', 'Ligen-Vergleich']], U.sub, v => { U.sub = v; zeichne(); }, 'Kaufbereich');
  if (!App.K.markt.length) return [sub, h('section', { class: 'blatt leer' }, h('h2', null, 'Der Markt fehlt noch'), h('p', null, 'Bisher ist nur dein Kader importiert. Exportiere im FM eine Spielersuche und wähle beim Import „Markt“.'), knopf('Zum Import', () => gehe('daten'), 'stark'))];
  return [h('div', null, sub), { liste: rangliste, plan: planerAnsicht, merk: merkAnsicht, scout: scoutAnsicht, position: besterPosition, frei: freiRadar, ligen: ligenAnsicht }[U.sub]()];
}
function kaufFilter(p) {
  const U = App.kauf, x = p.$, E = App.E;
  if (U.pos && !x.pos[U.pos]) return false; if (U.liga && p.liga !== U.liga) return false; if (U.urteil === 'preis' ? !x.u.nurPreis : U.urteil && x.u.urteil !== U.urteil) return false;
  if (U.aMin != null && !(x.alter >= U.aMin)) return false; if (U.aMax != null && !(x.alter < U.aMax + 1)) return false;
  if (U.pMax != null && !(x.k.preis <= U.pMax)) return false;
  if (U.bezahlbar && !(x.k.preis != null && x.k.preis <= E.transferbudget * E.budgetanteil / 100)) return false;
  if (U.such && !p.such.includes(U.such)) return false; return true;
}
let rangTab = null;
function rangliste() {
  const U = App.kauf, K = App.K, E = App.E;
  for (const p of K.markt) if (!p.such) p.such = normName(p.name + ' ' + (p.verein || ''));
  const ligen = [...new Set(K.markt.map(p => p.liga).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const spalten = [
    { k: 'name', t: 'Spieler', breite: 'minmax(150px,2.1fr)', schmal: 'minmax(0,1fr)', wert: p => p.name, zelle: nameZelle },
    { k: 'liga', t: 'Liga', breite: 'minmax(96px,1.1fr)', hm: 1, wert: p => p.liga || '', zelle: p => h('div', { class: 'u' }, p.liga || '–') },
    { k: 'L', t: 'Leistung', breite: '66px', z: 1, hm: 1, hilfe: 'Prozentrang auf seiner Position', wert: p => nz(p.$.L), zelle: p => [h('div', null, p.$.L == null ? '–' : Math.round(p.$.L)), h('div', { class: 'balken' }, h('i', { style: 'width:' + (p.$.L || 0) + '%' }))] },
    { k: 'preis', t: 'Preis', breite: '118px', schmal: '96px', z: 1, hilfe: 'Voraussichtliche Ablöse', wert: p => nz(p.$.k.preis), zelle: p => zweiZeilen(p.$.k.preis === 0 ? 'frei' : geld(p.$.k.preis), p.$.k.maxGebot && !p.$.k.frei ? 'max ' + geld(p.$.k.maxGebot) : null) },
    { k: 'fair', t: 'Fairer Wert', breite: '92px', z: 1, hm: 1, wert: p => nz(p.$.fair), zelle: p => zweiZeilen(geld(p.$.fair), p.$.wert && p.$.fair ? prozentV(p.$.wert / p.$.fair - 1) : null) },
    { k: 'erw', t: 'Erwarteter Gewinn', breite: '100px', schmal: '90px', z: 1, hilfe: 'Gewichtet aus vorsichtig, realistisch und optimistisch, nach Gehalt', wert: p => nz(p.$.k.erwartet), zelle: p => zweiZeilen(geldV(p.$.k.erwartet), p.$.k.best ? (p.$.k.mitGehalt ? 'in ' + p.$.k.best.h + ' J.' : 'ohne Gehalt') : null, p.$.k.erwartet > 0 ? 'gut' : p.$.k.erwartet < 0 ? 'schlecht' : '') },
    { k: 'rend', t: 'Rendite pro Jahr', breite: '76px', z: 1, hm: 1, wert: p => p.$.k.best ? nz(p.$.k.best.r.rMit != null ? p.$.k.best.r.rMit : p.$.k.best.r.rOhne) : -Infinity, zelle: p => p.$.k.best ? prozentV(p.$.k.best.r.rMit != null ? p.$.k.best.r.rMit : p.$.k.best.r.rOhne) : '–' },
    { k: 'sz', t: 'Spielzeit', breite: '66px', z: 1, hm: 1, hilfe: 'Geschätzter Anteil der Minuten bei dir', wert: p => p.$.sz ? p.$.sz.anteil : -1, zelle: p => p.$.sz ? Math.round(p.$.sz.anteil * 100) + ' %' : '?' },
    { k: 'ds', t: 'Daten', breite: '62px', hm: 1, hilfe: 'Datensicherheit', wert: p => p.$.ds.wert, zelle: p => sicher(p.$.ds.stufe) },
    { k: 'u', t: 'Urteil', breite: '142px', hm: 1, wert: p => ({ 'KAUFEN': 3, 'BEOBACHTEN': 2, 'FINGER WEG': 1 }[p.$.u.urteil] * 1e12 + klemme(nz(p.$.k.erwartet), -4e11, 4e11)), zelle: p => stempel(p.$.u.urteil) }
  ];
  if (matchMedia('(max-width:760px)').matches) { spalten[0].zelle = p => [nameMitStern(p), h('div', { class: 'u' }, [p.$.gruppen.join('/'), p.$.alter == null ? null : Math.floor(p.$.alter) + ' J.', p.verein].filter(Boolean).join(' · ')), h('div', { class: p.$.u.urteil === 'KAUFEN' ? 'gut klein' : p.$.u.urteil === 'BEOBACHTEN' ? 'mittel klein' : 'schlecht klein', style: 'font-weight:600' }, p.$.u.urteil)]; }
  const zaehler = h('p', { class: 'leise', role: 'status' });
  const aktualisiere = oben => {
    const s = spalten.find(q => q.k === U.sort.k), l = K.markt.filter(kaufFilter), r = U.sort.r;
    const w = new Map(l.map(p => [p, s.wert(p)])); l.sort((a, b) => { const x = w.get(a), y = w.get(b); return typeof x === 'string' ? r * x.localeCompare(y, 'de') : x === y ? 0 : r * (x < y ? -1 : 1); });
    rangTab.setze(l, oben); const n = l.filter(p => p.$.u.urteil === 'KAUFEN').length; leere(zaehler).append(zahl(l.length) + ' Spieler, davon ' + n + ' mit Urteil KAUFEN');
  };
  rangTab = grosseTabelle({ spalten, sort: U.sort, klick: p => oeffneSpieler(p), aufSort: k => { if (U.sort.k === k) U.sort.r *= -1; else { U.sort.k = k; U.sort.r = k === 'name' || k === 'liga' || k === 'preis' ? 1 : -1; } aktualisiere(true); } });
  const f = (n, e, b) => h('label', { class: 'feld' + (b ? ' breit' : '') }, h('span', null, n), e);
  const nah = K.markt.filter(p => p.$.u.nurPreis);
  const kaufen = K.markt.filter(p => p.$.u.urteil === 'KAUFEN').sort((a, b) => b.$.k.erwartet - a.$.k.erwartet);
  setTimeout(() => aktualisiere(true));
  return [h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, kaufen.length ? kaufen.length + (kaufen.length === 1 ? ' Spieler erfüllt' : ' Spieler erfüllen') + ' alle Kaufregeln' : 'Zurzeit erfüllt niemand alle Kaufregeln'), zaehler), nah.length ? h('p', null, (nah.length === 1 ? 'Ein weiterer Spieler lohnt' : zahl(nah.length) + ' weitere lohnen') + ' sich, wenn du den Preis drückst. ', h('button', { type: 'button', class: 'textknopf', onclick: () => { U.urteil = 'preis'; zeichne(); } }, 'Nur diese zeigen')) : null,
    !kaufen.length ? h('p', { class: 'leise' }, 'Unter BEOBACHTEN stehen Spieler, die knapp scheitern, oft nur am Preis. Das Maximalgebot zeigt, ab wann sie sich lohnen.') : null,
    h('div', { class: 'filter' },
      f('Name oder Verein', h('input', { type: 'search', id: 'fsuche', value: U.suche, placeholder: 'Suchen', oninput: e => { U.suche = e.target.value; U.such = normName(U.suche); aktualisiere(true); } }), 1),
      f('Position', auswahl('fpos', [['', 'Alle']].concat(GRUPPEN.map(g => [g, GRUPPE_NAME[g]])), U.pos, v => { U.pos = v; aktualisiere(true); })),
      f('Alter', h('div', { class: 'mm' }, zahlEingabe('famin', U.aMin, v => { U.aMin = v; aktualisiere(true); }, { platz: 'von', min: 14, max: 45 }), zahlEingabe('famax', U.aMax, v => { U.aMax = v; aktualisiere(true); }, { platz: 'bis', min: 14, max: 45 }))),
      f('Preis bis', geldEingabe('fpreis', U.pMax, v => { U.pMax = v; aktualisiere(true); }, { platz: 'z. B. 500 Tsd.' })),
      f('Liga', auswahl('fliga', [['', 'Alle']].concat(ligen), U.liga, v => { U.liga = v; aktualisiere(true); })),
      f('Urteil', auswahl('furteil', [['', 'Alle'], 'KAUFEN', 'BEOBACHTEN', 'FINGER WEG', ['preis', 'Preis noch zu hoch']], U.urteil, v => { U.urteil = v; aktualisiere(true); }))),
    h('div', { class: 'reihe' }, h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'fbez', checked: U.bezahlbar, onchange: e => { U.bezahlbar = e.target.checked; aktualisiere(true); } }), 'Nur bezahlbare Spieler (bis ' + geld(E.transferbudget * E.budgetanteil / 100) + ')'),
      h('button', { type: 'button', class: 'textknopf', onclick: () => { Object.assign(U, { suche: '', such: '', pos: '', liga: '', urteil: '', aMin: null, aMax: null, pMax: null, bezahlbar: true }); zeichne(); } }, 'Filter zurücksetzen'))), rangTab.el];
}

/* ---------- Bester für die Position ---------- */
function rolleFuer(typ) { return App.E.rollen[typ] || STANDARDROLLE[typ.split(':')[0]]; }
function besterPosition() {
  const U = App.kauf, K = App.K, E = App.E, typen = Object.keys(K.elf.typen); if (!typen.includes(U.platz)) U.platz = typen.find(t => t !== 'TW:Z') || typen[0];
  const t = K.elf.typen[U.platz], g = t.g, rolle = rolleFuer(U.platz), stamm = t.stamm[t.stamm.length - 1] || null, sR = stamm ? rollenRang(K.M, stamm, g, rolle) : null;
  const grenze = U.bezahlbar ? E.transferbudget * E.budgetanteil / 100 : Infinity;
  const l = K.markt.filter(p => p.$.g[g] && p.$.pos[g].includes(t.s) && p.$.k.preis != null && p.$.k.preis <= grenze && p.$.alter < E.altersgrenze + 1 && !p.unverkaeuflich).map(p => ({ p, R: rollenRang(K.M, p, g, rolle) })).filter(q => q.R != null).sort((a, b) => b.R - a.R).slice(0, 12);
  let w = l.find(q => q.p.id === U.wahl) || l[0];
  const steuer = h('section', { class: 'blatt' }, h('h2', null, 'Bester für die Position'), h('div', { class: 'filter' }, h('div', { class: 'breit' }, feldBox('Platz im ' + E.formation, auswahl('bplatz', typen.map(x => [x, platzName(x)]), U.platz, v => { U.platz = v; U.wahl = null; zeichne(); }))), h('div', { class: 'breit' }, feldBox('Rolle', auswahl('brolle', ROLLEN[g].map(r => r.n), rolle, v => { E.rollen[U.platz] = v; sichereEinst(); U.wahl = null; zeichne(); })))),
    h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'bbez', checked: U.bezahlbar, onchange: e => { U.bezahlbar = e.target.checked; zeichne(); } }), 'Nur bezahlbare Spieler (bis ' + geld(E.transferbudget * E.budgetanteil / 100) + ')'),
    h('p', null, stamm ? ['Dein Stammspieler: ', h('button', { type: 'button', class: 'textknopf', onclick: () => oeffneSpieler(stamm) }, stamm.name), punkt(', Rang ' + zahl(sR) + ' als ' + rolle + ', ' + Math.floor(stamm.$.alter) + ' Jahre, Marktwert ' + geld(stamm.$.wert) + '.' + (t.n > 1 ? ' Verglichen wird mit dem schwächeren der ' + t.n + ' Stammplätze.' : ''))] : K.eigene.length ? 'Auf diesem Platz hast du keinen passenden Spieler.' : 'Dein Kader ist noch nicht importiert. Der Vergleich mit dem Stammspieler fehlt deshalb.'));
  if (!l.length) return [steuer, h('section', { class: 'blatt leer' }, h('p', null, 'Kein passender Spieler im Budget. Schalte die Budgetgrenze aus oder ändere die Rolle.'))];
  const besser = sR == null ? null : l.filter(q => q.R > sR).length;
  const tab = h('section', { class: 'blatt' }, h('h3', null, besser == null ? 'Die Stärksten als ' + rolle : besser ? (besser === l.length ? 'Alle ' + l.length : besser + ' von ' + l.length) + ' Kandidaten sind stärker als dein Stammspieler' : 'Kein Kandidat ist stärker als dein Stammspieler'),
    tabelle(['Spieler', { t: 'Rang', z: 1 }, { t: 'Unterschied', z: 1 }, { t: 'Preis', z: 1 }, { t: 'Erw. Gewinn', z: 1 }, 'Urteil', ''], l.map(q => [h('button', { type: 'button', class: 'textknopf', onclick: () => oeffneSpieler(q.p) }, q.p.name), zahl(q.R), sR == null ? '–' : h('span', { class: q.R >= sR ? 'gut' : 'schlecht' }, (q.R >= sR ? '+' : '−') + Math.abs(Math.round(q.R - sR))), q.p.$.k.preis === 0 ? 'frei' : geld(q.p.$.k.preis), geldV(q.p.$.k.erwartet), stempel(q.p.$.u.urteil), q === w ? h('span', { class: 'leise klein' }, 'unten verglichen') : h('button', { type: 'button', class: 'textknopf', onclick: () => { U.wahl = q.p.id; zeichneTeil(); } }, 'Vergleichen')])));
  const teil = h('div', { style: 'display:grid;gap:20px;grid-template-columns:minmax(0,1fr)' });
  const zeichneTeil = () => { const y = scrollY; zeichne(); scrollTo(0, y); };
  const billig = guenstigerAehnlich(K, w.p, g, rolle, 5);
  const vergl = stamm ? netzdiagramm({ titel: w.p.name + ' gegen ' + stamm.name, unter: 'Prozentrang gegen alle ' + GRUPPE_PLURAL[g] + ' im Datensatz, Rolle ' + rolle, namen: [w.p.name, stamm.name], achsen: achsen(K, g, rolle, w.p, stamm), fazit: vergleichFazit(w.p, stamm, w.R, sR, rolle) }) : netzdiagramm(Object.assign(netzDaten(K, w.p, g, rolle), { titel: w.p.name }));
  teil.append(h('div', { class: 'gitter2' }, h('section', { class: 'blatt' }, vergl), h('section', { class: 'blatt' }, h('h3', null, 'Ähnlich wie ' + w.p.name + ', aber günstiger'), h('p', { class: 'leise klein' }, 'Gleiches Rollenprofil, mindestens 10 % billiger, höchstens 12 Leistungspunkte schwächer.'), billig.length ? tabelle(['Spieler', { t: 'Ähnlichkeit', z: 1 }, { t: 'Leistung', z: 1 }, { t: 'Preis', z: 1 }], billig.map(q => [h('button', { type: 'button', class: 'textknopf', onclick: () => oeffneSpieler(q.p) }, q.p.name + ', ' + Math.floor(q.p.$.alter)), Math.round(q.aehnlich) + ' %', zahl(q.p.$.g[g].L), q.p.$.k.preis === 0 ? 'frei' : geld(q.p.$.k.preis)])) : h('p', null, 'Niemand mit ähnlichem Profil ist günstiger.'))));
  return [steuer, tab, teil];
}
function vergleichFazit(a, b, ra, rb, rolle) {
  const d = Math.round(ra - rb), p = a.$.k.preis;
  return (Math.abs(d) < 4 ? a.name + ' und ' + b.name + ' sind als ' + rolle + ' etwa gleich gut. ' : a.name + ' ist als ' + rolle + ' ' + (d > 0 ? 'stärker' : 'schwächer') + ' als ' + b.name + ' (Rang ' + Math.round(ra) + ' gegen ' + Math.round(rb) + '). ') + punkt('Er kostet ' + (p === 0 ? 'keine Ablöse' : 'etwa ' + geld(p)) + ', und du kannst ' + (a.$.k.erwartet > 0 ? 'mit ihm Gewinn machen' : 'mit ihm keinen Gewinn erwarten') + '.');
}

/* ---------- Ablösefrei-Radar ---------- */
function freiRadar() {
  const U = App.kauf, K = App.K; let l = abloesefrei(K, 12);
  const alle = l.length; if (U.pos) l = l.filter(q => q.p.$.pos[U.pos]); if (U.freiBezahlbar) l = l.filter(q => q.frei.gehalt == null || q.frei.gehalt <= K.gehaltFrei); if (U.freiJung !== false) l = l.filter(q => q.p.$.alter < App.E.altersgrenze + 1); if (U.freiNah !== false) l = l.filter(q => { const e = erreichbar(K, q.p, q.frei); return !e || e.ok; });
  const n = a => l.filter(q => q.art === a).length, st = App.db.stichtag;
  const ab = q => q.art === 'vereinslos' ? 'sofort' : q.art === 'vorvertrag' ? 'Vorvertrag jetzt möglich' : 'Vorvertrag ab ' + datumText(plusJahre(q.p.vertrag, -.5));
  return [h('section', { class: 'blatt' }, h('h2', null, 'Ablösefrei-Radar'), h('p', { class: 'leise' }, 'Vereinslose Spieler und Verträge, die bis ' + datumText(plusJahre(st, 1)) + ' auslaufen. In vielen Ligen darfst du sechs Monate vor Vertragsende verhandeln. Manche Verträge werden bis dahin noch verlängert, prüfe das im FM.'),
    h('div', { class: 'gitter3' }, kachel('Vereinslos', zahl(n('vereinslos'))), kachel('Vorvertrag jetzt möglich', zahl(n('vorvertrag'))), kachel('Später im Jahr', zahl(n('spaeter')))),
    h('div', { class: 'filter' }, feldBox('Position', auswahl('frpos', [['', 'Alle']].concat(GRUPPEN.map(g => [g, GRUPPE_NAME[g]])), U.pos, v => { U.pos = v; zeichne(); }))),
    h('div', { class: 'reihe' }, h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'frgeh', checked: U.freiBezahlbar, onchange: e => { U.freiBezahlbar = e.target.checked; zeichne(); } }), 'Gehalt passt ins Budget'), h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'fralt', checked: U.freiJung !== false, onchange: e => { U.freiJung = e.target.checked; zeichne(); } }), 'Bis Altersgrenze ' + App.E.altersgrenze), K.eigene.length ? h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id: 'frnah', checked: U.freiNah !== false, onchange: e => { U.freiNah = e.target.checked; zeichne(); } }), 'Nur erreichbare Spieler') : null)),
  h('section', { class: 'blatt' }, l.length ? tabelle(['Spieler', 'Vertragsende', 'Verfügbar', { t: 'Leistung', z: 1 }, { t: 'Gehalt bei dir', z: 1 }, { t: 'Gewinn ablösefrei', z: 1 }, { t: 'Preis heute', z: 1 }, 'Urteil ablösefrei'], l.slice(0, 60).map(q => ({ klick: () => oeffneSpieler(q.p, false, q.art !== 'vereinslos'), z: [h('div', null, h('strong', null, q.p.name), h('div', { class: 'klein leise' }, q.p.$.gruppen.join('/') + ' · ' + Math.floor(q.p.$.alter) + ' J. · ' + (q.p.$.vereinslos ? 'vereinslos' : q.p.verein))), q.p.vertrag ? datumText(q.p.vertrag) : '–', ab(q), zahl(q.p.$.L), gehaltText(q.frei.gehalt), h('span', { class: q.frei.erwartet > 0 ? 'gut' : 'schlecht' }, geldV(q.frei.erwartet)), q.p.$.k.preis === 0 ? 'frei' : geld(q.p.$.k.preis), stempel(q.u.urteil)] }))) : h('div', { class: 'leer' }, h('p', null, alle ? 'Mit diesen Filtern bleibt niemand übrig. ' + alle + ' Spieler ohne Filter.' : 'Keine auslaufenden Verträge gefunden. Dafür braucht der Import die Spalte „Vertragsende“.')), l.length > 60 ? h('p', { class: 'leise klein' }, 'Gezeigt werden die 60 mit dem höchsten erwarteten Gewinn von ' + l.length + '.') : null)];
}

/* ---------- Ligen-Vergleich ---------- */
function ligenAnsicht() {
  const U = App.kauf, K = App.K, l = ligenVergleich(K, U.ligaPos || null);
  const kopf = h('section', { class: 'blatt' }, h('h2', null, 'Wo gibt es die meiste Leistung pro Euro?'), h('p', { class: 'leise' }, 'Verglichen wird der Preis für gleiche Leistung bei gleichem Alter, gleicher Position und gleicher Vertragsdauer. 100 % ist der Durchschnitt aller Ligen im Datensatz.'), h('div', { class: 'filter' }, feldBox('Position', auswahl('lpos', [['', 'Alle']].concat(GRUPPEN.map(g => [g, GRUPPE_NAME[g]])), U.ligaPos, v => { U.ligaPos = v; zeichne(); }))));
  if (l.length < 2) return [kopf, h('section', { class: 'blatt leer' }, h('p', null, 'Für den Vergleich brauche ich mindestens zwei Ligen mit je acht bewerteten Spielern und die Spalte „Liga“.'))];
  const a = l[0], z = l[l.length - 1];
  return [kopf, h('section', { class: 'blatt' }, balken({ titel: 'Preisniveau für gleiche Leistung', werte: l.map(q => ({ name: q.name, w: q.index, tip: [['Preisniveau', prozent(q.index)], ['Leistung (Mitte)', zahl(q.L)], ['Marktwert (Mitte)', geld(q.wert)], ['Spieler', zahl(q.n)]], klick: () => { U.sub = 'liste'; U.liga = q.name; U.pos = U.ligaPos; zeichne(); } })), fmt: w => prozent(w), ref: { w: 1, name: 'Durchschnitt 100 %' }, nameTitel: 'Liga', wertTitel: 'Preisniveau', fazit: 'Am günstigsten kaufst du in ' + a.name + ': Gleiche Leistung kostet dort nur ' + prozent(a.index) + ' des Durchschnitts. Am teuersten ist ' + z.name + ' mit ' + prozent(z.index) + '.' })),
    h('section', { class: 'blatt' }, h('h3', null, 'Ligen im Einzelnen'), tabelle(['Liga', { t: 'Ligafaktor', z: 1 }, { t: 'Spieler', z: 1 }, { t: 'Preisniveau', z: 1 }, { t: 'Leistung (Mitte)', z: 1 }, { t: 'Marktwert (Mitte)', z: 1 }, { t: 'Punkte je €100 Tsd.', z: 1 }, { t: 'KAUFEN', z: 1 }], l.map(q => ({ klick: () => { U.sub = 'liste'; U.liga = q.name; U.pos = U.ligaPos; zeichne(); }, z: [h('strong', null, q.name), komma(q.f, 2) + (q.bekannt ? '' : ' ?'), zahl(q.n), prozent(q.index), zahl(q.L), geld(q.wert), komma(q.punkte, q.punkte < 10 ? 1 : 0), zahl(q.kauf)] }))), h('p', { class: 'leise klein' }, 'Der Ligafaktor ist eine Annahme und in den Einstellungen änderbar. Ein ? heißt: Liga unbekannt, Standardfaktor ' + komma(LIGA_UNBEKANNT, 2) + '.'))];
}
