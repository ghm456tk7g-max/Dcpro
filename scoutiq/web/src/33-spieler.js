/* ===================================================================
   33 · SPIELERSEITE: Transfer, Profil, Statistik, Verlauf, Ähnliche
   Jeder Spieler im Spiel lässt sich öffnen, auch wenn er nicht im Bewertungsmodell steckt.
   =================================================================== */
/* id → Spieler im Modell, sonst ein einfacher Eintrag mit der Zeile im Paket */
function spielerZu(id) {
  const q = App.K && !App.K.leer && App.K.spieler.find(p => p.id === id); if (q) return q;
  const p = App.paket; if (!p) return null; const i = p.platz(id); return i < 0 ? null : { id, uid: String(p.uid(i)), name: p.name[i], ohneModell: true, eigen: p.mein(i), verlauf: [] };
}
function schliesse() { App.blatt = null; App.blattDaten = null; for (const i of ['vorhang', 'blatt']) { const e = $id(i); if (e) e.remove(); } document.body.style.overflow = ''; if (schliesse.zurueck && document.contains(schliesse.zurueck)) schliesse.zurueck.focus({ preventScroll: true }); schliesse.zurueck = null; }
addEventListener('keydown', e => { if (e.key === 'Escape' && $id('blatt') && !document.querySelector('dialog[open]')) schliesse(); });

function oeffneSpieler(p, bleib, frei) {
  if (!p) return; const P = App.paket, i = p.uid && P ? P.platz(+p.uid) : -1, alt = $id('blatt'), neu = !(bleib && alt && App.blatt === p.id); App.blatt = p.id; if (neu) App.blattFrei = !!frei;
  if (!p.ohneModell && App.zeitDa) ergaenzeVerlauf(p);
  const tabs = [['transfer', 'Transfer']].concat(i >= 0 ? [experte() ? null : ['profil', 'Attribute und Rollen'], ['statistik', 'Statistik'], ['verlauf', 'Verlauf'], ['aehnlich', 'Ähnliche Spieler']].filter(Boolean) : []); if (!experte() && i >= 0 && P.S.alter[i] >= 0 && P.S.alter[i] <= TALENT_BIS && !isNaN(Talent.wert(i))) tabs.splice(1, 0, ['talent', 'Talent']); if (!experte() && i >= 0 && p.eigen && Scout.besteRolle(i).r) tabs.splice(tabs[1][0] === 'talent' ? 2 : 1, 0, ['training', 'Training']); if (!tabs.some(t => t[0] === App.blattTab)) App.blattTab = App.ansicht === 'scout' && i >= 0 ? experte() ? 'statistik' : 'profil' : 'transfer';
  if (neu && App.ansicht !== 'scout' && App.ansicht !== 'vergleich') App.blattTab = 'transfer'; if (neu && App.blattWunsch && tabs.some(t => t[0] === App.blattWunsch)) App.blattTab = App.blattWunsch; App.blattWunsch = null;
  const inhalt = () => ({ transfer: () => [App.merk[p.id] ? merkBox(p.id) : null, transferTeil(p, i)], talent: () => talentTeil(p, i), training: () => trainingTeil(p, i), profil: () => profilTeil(p, i), statistik: () => statistikTeil(p, i), verlauf: () => verlaufTeil(p, i), aehnlich: () => aehnlichTeil(p, i) }[App.blattTab]()), waehle = v => { App.blattTab = v; const b = $id('blatt'); leere(b.querySelector('.lb-reiter')).append(reiter(tabs, v, waehle, 'Spieler')); fuege(leere(b.querySelector('.lb-inhalt')), [inhalt()]); b.scrollTop = 0; };
  if (!neu) { const offen = [...alt.querySelectorAll('details')].map(d => d.open), sy = alt.scrollTop, k = alt.querySelector('.lb-inhalt'), teile = inhalt(); leere(k); fuege(k, [teile]); alt.querySelectorAll('details').forEach((d, j) => { if (offen[j]) d.open = true; }); alt.scrollTop = sy; return; }
  const zur = schliesse.zurueck || document.activeElement; if (alt) alt.remove(); else document.body.append(h('div', { class: 'vorhang', id: 'vorhang', onclick: schliesse })); schliesse.zurueck = zur; document.body.style.overflow = 'hidden';
  const b = h('aside', { class: 'lade-blatt', id: 'blatt', role: 'dialog', 'aria-modal': 'true', 'aria-label': p.name, tabindex: -1 }, h('div', { class: 'lb-kopf' + (p.eigen ? ' mein' : '') }, kopfTeil(p, i), h('div', { class: 'lb-reiter' }, reiter(tabs, App.blattTab, waehle, 'Spieler'))), h('div', { class: 'lb-inhalt' }, inhalt()));
  document.body.append(b); b.scrollTop = 0; b.focus();
}
function kopfTeil(p, i) {
  const P = App.paket, x = p.$, da = i >= 0, r = da ? Scout.besteRolle(i) : {};
  const meta = da ? [P.alter(i) == null ? null : P.alter(i) + ' Jahre', P.verein(i) || 'vereinslos', P.geliehen(i) ? 'geliehen von ' + P.besitzer(i) : null, P.liga(i), P.nation(i), P.S.groesse[i] ? P.S.groesse[i] + ' cm' : null, P.fuss(i) || null] : [x.alter == null ? null : Math.floor(x.alter) + ' Jahre', p.verein, 'nicht mehr im aktuellen Stand'];
  const vb = h('button', { type: 'button', class: 'merkk', onclick: () => { vergleiche(p.id); mal(); } }), mal = () => { const an = App.vergleich.includes(p.id); vb.setAttribute('aria-pressed', String(an)); vb.textContent = an ? '✓ Im Vergleich' : 'Vergleichen'; }; mal();
  const w = (n, v) => h('div', null, h('span', null, n), h('b', null, v)), mk = !p.eigen && !p.ohneModell && x.k ? merkKnopf(p) : null, psk = da && App.K && !App.K.leer && App.K.eigene.length && (!p.eigen || !p.ohneModell) ? h('button', { type: 'button', class: 'merkk', id: 'planknopf', title: p.eigen ? 'Verkauf im Planspiel ausprobieren' : 'Kauf im Planspiel ausprobieren', onclick: async () => { await insPlanspiel(p); malP(); melde(imPlanspiel(p) ? 'Im Planspiel. Du findest es unter Mein Verein.' : 'Aus dem Planspiel genommen.'); if (App.ansicht === 'verein' && App.verein.sub === 'planspiel') zeichne(); } }) : null, malP = () => { if (psk) { const an = !!imPlanspiel(p); psk.setAttribute('aria-pressed', String(an)); psk.textContent = an ? '✓ Im Planspiel' : 'Planspiel'; } }; malP(); if (mk) mk.addEventListener('click', () => { if (App.blattTab === 'transfer') oeffneSpieler(p, true, App.blattFrei); });
  return [h('div', { class: 'lb-oben' }, da ? spielfeld(j => { const v = P.S.pos[15 * i + j]; return v >= 18 ? 3 : v >= KANN ? 2 : v >= 10 ? 1 : 0; }, null, true) : null,
    h('div', { class: 'lb-name' }, h('h2', null, p.name), h('p', { class: 'unter' }, meta.filter(Boolean).join(' · ')), da ? h('div', { class: 'lb-werte' }, w('Marktwert', P.wert(i) == null ? '–' : geld(P.wert(i))), w('Gehalt', P.gehalt(i) == null ? '–' : gehaltText(P.gehalt(i))), w('Vertrag bis', P.S.vertrag[i] ? datumText(datumAusZahl(P.S.vertrag[i])) : '–'), w('Minuten', zahl(P.S.min[i])), w('Note', P.stat(i, 'note') == null ? '–' : komma(P.stat(i, 'note'), 2)), experte() ? isNaN(saisonWert(i)) ? null : w('Saisonwertung', Math.round(saisonWert(i))) : r.n ? w('Beste Rolle', r.n + ' ' + komma(r.e, 1)) : null) : null),
    h('div', { class: 'lb-knoepfe' }, h('button', { type: 'button', class: 'zu', onclick: schliesse }, 'Schließen'), mk, da ? vb : null, da ? h('button', { type: 'button', class: 'merkk', id: 'karteknopf', onclick: () => spielerKarte(i) }, 'Karte') : null, da ? h('button', { type: 'button', class: 'merkk', id: 'berichtknopf', onclick: () => scoutbericht(i) }, 'Bericht') : null, psk, p.uid ? h('button', { type: 'button', class: 'merkk', title: 'Mit der ID findest du ihn in der Suche im Spiel', onclick: async () => { try { await navigator.clipboard.writeText(p.uid); melde('ID ' + p.uid + ' kopiert. Füge sie im Spiel in die Suche ein.'); } catch (e) { melde('Die ID ist ' + p.uid + '.'); } } }, 'ID kopieren') : null))];
}

/* ---------- Transfer: das Bewertungsmodell ---------- */
function transferTeil(p, i) {
  if (App.laeuft) return h('section', { class: 'blatt leer' }, h('h3', null, 'Ich bewerte gerade alle Spieler'), h('p', null, 'Das dauert ein paar Sekunden.'));
  if (!p.ohneModell) { if (p.eigen) { const t = verkaufsBlatt(p); if (i >= 0) t.splice(1, 0, kaeuferTeil(p), gehaltsTeil(p)); return t; } if (p.$.k) return kaufBlatt(p); return h('section', { class: 'blatt leer' }, h('p', null, 'Dieser Spieler gehört nicht mehr zu deinem Verein.')); }
  if (p.eigen) return h('section', { class: 'blatt leer' }, h('h3', null, 'Er spielt in deiner Jugend'), h('p', null, 'Jugendspieler lässt das Bewertungsmodell weg. Du kannst sie in den Einstellungen dazunehmen.'), knopf('Zu den Einstellungen', () => gehe('einst')));
  return h('section', { class: 'blatt leer' }, h('h3', null, 'Noch kein Kaufcheck für ihn'), h('p', null, 'Das Bewertungsmodell rechnet mit den ' + zahl(App.P.marktzahl) + ' besten Spielern je Jahrgang. Er gehört nicht dazu, du kannst ihn aber dazunehmen.'), knopf('Jetzt bewerten', async () => { App.extra.add(+p.uid); await rechne(true); }, 'stark'));
}

/* ---------- Attribute und Rollen ---------- */
const attrStufe = v => v >= 16 ? 4 : v >= 13 ? 3 : v >= 10 ? 2 : v >= 7 ? 1 : 0;
function profilTeil(p, i) {
  const P = App.paket, tw = P.istTW(i), w = h('div', { class: 'lb-teile' }), gr = []; for (let g = 0; g < 8; g++) if (P.gruppen[i] >> g & 1) gr.push(GRUPPEN[g]);
  const rollen = gr.flatMap(g => SROLLEN[g].map(r => ({ g, r, n: r.n, e: Scout.eignung(i, r), k: r.k, mehr: r.mehr }))).filter(r => !isNaN(r.e)).sort((a, b) => b.e - a.e); let haupt = rollen.filter(r => !r.mehr), weitere = rollen.filter(r => r.mehr), wahl = SU.F.rolle && rollen.some(r => r.k === SU.F.rolle) ? SU.F.rolle : haupt.length ? haupt[0].k : null, offen = !!wahl && weitere.some(r => r.k === wahl);
  const z = vergleichsStand(365), zj = z ? zeitPlatz(z, P.uid(i)) : -1;
  const mal = () => {
    leere(w); const r = rollen.find(q => q.k === wahl), gewicht = r ? r.r.a : {}, knoepfe = l => h('div', { class: 'rollenliste' }, l.map(q => { const s = Scout.vergleich(q.k, GRUPPEN.indexOf(q.g)), m = s.length >= 8 ? s[s.length >> 1] : null; return h('button', { type: 'button', 'aria-pressed': String(q.k === wahl), onclick: () => { wahl = q.k; mal(); } }, h('span', null, q.n, h('small', null, [gr.length > 1 ? q.g : '', rolleZusatz(q.r), q.r.anders ? 'geändert' : ''].filter(Boolean).join(', '))), streifen(q.e * 5, m == null ? null : m * 5), h('b', null, komma(q.e, 1))); }));
    const spalte = (name, b) => { const l = FELDER.filter(f => f.attr && f.bereich === b).map(f => { const v = P.attr(i, f.key), a = zj >= 0 ? zeitAttr(z, zj, f.key) : null, d = v != null && a != null ? v - a : 0; return h('div', { class: 'attr1' + (gewicht[f.key] ? ' g' + gewicht[f.key] : '') }, h('span', null, f.name), d ? h('small', { class: d > 0 ? 'gut' : 'schlecht', title: 'seit ' + datumText(z.datum) }, (d > 0 ? '▲' : '▼') + Math.abs(d)) : null, h('b', { class: v == null ? '' : 'a' + attrStufe(v) }, v == null ? '–' : v)); }); return h('div', null, h('h4', null, name), l); };
    w.append(h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h3', null, 'Attribute'), r ? h('p', { class: 'klein leise' }, 'Hervorgehoben: wichtig als ' + r.n) : null), h('div', { class: 'attrs' }, tw ? spalte('Torwart', 'Attribute: Torwart') : spalte('Technik', 'Attribute: Technik'), spalte('Mental', 'Attribute: Mental'), spalte('Physis', 'Attribute: Physis')), z && zj >= 0 ? h('p', { class: 'klein leise' }, '▲ und ▼ zeigen die Veränderung seit dem ' + datumText(z.datum) + '.') : null, tw ? klappe('Technik', '', () => h('div', { class: 'attrs' }, spalte('', 'Attribute: Technik'))) : null));
    w.append(h('section', { class: 'blatt' }, h('h3', null, 'Welche Rolle passt?'), h('p', { class: 'klein leise' }, 'Eignung von 1 bis 20: seine Attribute, gewichtet nach dem, was die Rolle braucht. Der Strich ist der mittlere Spieler auf seiner Position. Klick auf eine Rolle zeigt oben, was dafür zählt.'), rollen.length ? [knoepfe(haupt), klappe('Weitere Rollen aus dem Spiel', weitere.length, () => knoepfe(weitere), offen), h('button', { type: 'button', class: 'textknopf', onclick: () => rollenDialog(wahl) }, 'Gewichte von „' + (r ? r.n : '') + '“ ansehen oder ändern')] : h('p', { class: 'leise' }, 'Für ihn sind keine Attribute lesbar.')));
    const d = w.querySelector('.rollenliste + details'); if (d) d.addEventListener('toggle', () => { offen = d.open; }); const um = umschulTeil(i); if (um) w.append(um);
  };
  mal(); return w;
}
/* Streifen von 0 bis 100 mit Strich in der Mitte des Vergleichs. Das Erkennungszeichen von ScoutIQ */
function streifen(r, mitte, art) { return h('span', { class: 'streif' + (art ? ' ' + art : '') }, h('i', { style: 'width:' + klemme(r, 1, 100) + '%' }), mitte == null ? null : h('em', { style: 'left:' + klemme(mitte, 0, 100) + '%' })); }

/* ---------- Statistik ---------- */
function statistikTeil(p, i) {
  const P = App.paket, S = P.S, w = h('div', { class: 'lb-teile' }), tw = P.istTW(i); let liga = !!statistikTeil.liga;
  const zeile = f => { const v = Scout.werte(f.k)[i]; if (isNaN(v)) return null; const r = Scout.rang(f.k, i, liga); return h('div', { class: 'stat1' }, h('span', null, f.name), h('b', null, f.fmt(v)), r == null ? h('span', { class: 'klein leise' }, 'kein Vergleich') : streifen(r, 50, S.min[i] < REF_MINUTEN ? 'wenig' : ''), h('span', { class: 'rz' }, r == null ? '' : Math.round(r))); };
  const mal = () => {
    leere(w); const kk = (n, v) => h('div', { class: 'kachel' }, h('span', null, n), h('b', null, v));
    w.append(h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h3', null, 'Diese Saison'), h('p', { class: 'klein leise' }, (UMFANG.find(u => u[0] === P.kopf.umfang) || [])[1] || '')), h('div', { class: 'gitter3 schmal' }, kk('Startelf', zahl(S.starts[i])), kk('Einwechslungen', zahl(S.einw[i])), kk('Minuten', zahl(S.min[i])), tw ? kk('Gegentore', zahl(S.gegentore[i])) : kk('Tore', zahl(S.tore[i])), tw ? kk('Zu null', zahl(S.zuNull[i])) : kk('Vorlagen', zahl(S.vorlagen[i])), kk('Gelb / Rot', S.gelb[i] + ' / ' + S.rot[i]))));
    if (!S.min[i]) { w.append(h('section', { class: 'blatt leer' }, h('p', null, 'Er hat in dieser Saison noch nicht gespielt.'))); return; }
    if (S.min[i] < REF_MINUTEN) w.append(h('p', { class: 'warn' }, zeichen('warn', 'var(--mittel)'), h('span', null, 'Erst ' + zahl(S.min[i]) + ' Minuten. Die Werte pro 90 Minuten können noch stark schwanken.')));
    w.append(radTeil(i, liga));
    const g = STAT_GRUPPEN.filter(n => tw || n !== 'Torwart').sort((a, b) => tw ? (b === 'Torwart') - (a === 'Torwart') : 0).map(n => { const l = KENNZAHLEN.filter(k => k[3] === n).map(k => zeile(Scout.feld(k[0]))).filter(Boolean); return l.length ? h('div', null, h('h4', null, n), l) : null; });
    w.append(h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h3', null, 'Pro 90 Minuten'), segment([[false, 'Alle Ligen'], [true, 'Nur seine Liga']], liga, v => { liga = statistikTeil.liga = v; mal(); }, 'Vergleich')), h('p', { class: 'klein leise' }, 'Rang 0 bis 100 gegen ' + (GRUPPE_PLURAL[GRUPPEN[P.haupt[i]]] || 'Spieler') + ' ab ' + REF_MINUTEN + ' Minuten. 80 heißt: besser als 80 % von ihnen. Die Ligastärke ist hier nicht eingerechnet.'), h('div', { class: 'stats' }, g)));
  };
  mal(); return w;
}

/* ---------- Verlauf ---------- */
function verlaufTeil(p, i) {
  const P = App.paket, l = zeitreihe(P.uid(i)), t = [];
  if (!App.zeitDa && App.staende.length > 1) t.push(h('p', { class: 'leise klein' }, 'Frühere Stände werden noch geladen.'));
  if (l.length < 2) return [t, h('section', { class: 'blatt leer' }, h('h3', null, 'Noch kein Verlauf'), h('p', null, 'ScoutIQ hebt jeden geladenen Stand auf. Lade in ein paar Wochen im Spiel neu, dann siehst du hier, wie sich Marktwert ' + (experte() ? 'und Note' : 'und Attribute') + ' entwickeln.'))];
  const a = l[0], b = l[l.length - 1]; if (l.filter(e => e.w != null).length > 1) t.push(h('section', { class: 'blatt' }, linienbild({ titel: 'Marktwert', punkte: l.filter(e => e.w != null).map(e => ({ d: e.d, v: e.w })), fmt: geld, fazit: a.w && b.w ? 'Seit dem ' + datumText(a.d) + ' ist sein Marktwert ' + (b.w === a.w ? 'gleich geblieben.' : 'um ' + prozent(Math.abs(b.w / a.w - 1)) + (b.w > a.w ? ' gestiegen.' : ' gefallen.')) : null })));
  if (!experte() && l.filter(e => e.g != null).length > 1) t.push(h('section', { class: 'blatt' }, linienbild({ titel: 'Schnitt aller Attribute', punkte: l.filter(e => e.g != null).map(e => ({ d: e.d, v: e.g })), fmt: v => komma(v, 1), klein: true })));
  const wahl = l.filter(e => !e.heute).slice().sort((x, y) => Math.abs(tage(x.d, P.datum) - 365) - Math.abs(tage(y.d, P.datum) - 365))[0];
  if (wahl && !experte()) { const d = []; for (const f of FELDER) if (f.attr) { const v = P.attr(i, f.key), u = zeitAttr(wahl.z, wahl.j, f.key); if (v != null && u != null && v !== u && (P.istTW(i) || f.bereich !== 'Attribute: Torwart')) d.push([f.name, u, v]); } d.sort((x, y) => (y[2] - y[1]) - (x[2] - x[1])); const auf = d.filter(e => e[2] > e[1]), ab = d.filter(e => e[2] < e[1]);
    t.push(h('section', { class: 'blatt' }, h('h3', null, 'Was hat sich seit dem ' + datumText(wahl.d) + ' verändert?'), d.length ? h('div', { class: 'gitter2' }, [['Besser', auf, 'gut'], ['Schlechter', ab, 'schlecht']].map(([n, q, art]) => h('div', null, h('h4', null, n + ' (' + q.length + ')'), q.length ? schritte(q.map(e => [e[0], h('span', { class: art }, e[1] + ' → ' + e[2])])) : h('p', { class: 'leise klein' }, 'Nichts.')))) : h('p', { class: 'leise' }, 'Kein Attribut hat sich um einen ganzen Punkt verändert.'))); }
  t.push(h('section', { class: 'blatt' }, klappe('Alle geladenen Stände', l.length, () => tabelle(['Stand', { t: 'Marktwert', z: 1 }].concat(experte() ? [] : [{ t: 'Attribut-Schnitt', z: 1 }], [{ t: 'Note', z: 1 }, { t: 'Minuten', z: 1 }]), l.slice().reverse().map(e => [datumText(e.d), e.w == null ? '–' : geld(e.w)].concat(experte() ? [] : [e.g == null ? '–' : komma(e.g, 1)], [e.n == null ? '–' : komma(e.n, 2), zahl(e.m)]))))));
  return t;
}
/* Linie über die Zeit, ein Wert, mit Punkten und Tipp */
function linienbild(o) {
  const pk = o.punkte.map(e => ({ t: Date.parse(e.d), v: e.v, d: e.d }));
  return grafik({ titel: o.titel, fazit: o.fazit, hoehe: () => o.klein ? 190 : 260, tabelle: () => tabelle(['Datum', { t: o.titel, z: 1 }], pk.slice().reverse().map(e => [datumText(e.d), o.fmt(e.v)])), male(svg, b, ho) {
    const l = 82, r = 16, t = 12, u = 28, x0 = pk[0].t, x1 = pk[pk.length - 1].t, vs = pk.map(e => e.v); let a = Math.min(...vs), z = Math.max(...vs); const q = (z - a || Math.abs(z) * .1 || 1) * .12; a = Math.max(0, a - q); z += q; const fx = v => l + (v - x0) / (x1 - x0 || 1) * (b - l - r), fy = v => ho - u - (v - a) / (z - a) * (ho - t - u);
    for (const v of schoeneTeilung(a, z, o.klein ? 3 : 4)) svg.append(sv('line', { x1: l, x2: b - r, y1: fy(v), y2: fy(v), stroke: 'var(--gitter)' }), sv('text', { x: l - 8, y: fy(v) + 4, 'text-anchor': 'end' }, o.fmt(v)));
    [pk[0], pk[pk.length - 1]].forEach((e, i) => svg.append(sv('text', { x: fx(e.t), y: ho - 8, 'text-anchor': i ? 'end' : 'start' }, datumText(e.d)))); svg.append(sv('polyline', { points: pk.map(e => fx(e.t) + ',' + fy(e.v)).join(' '), fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    for (const e of pk) { e.px = fx(e.t); e.py = fy(e.v); e.titel = datumText(e.d); e.tip = [[o.titel, o.fmt(e.v)]]; if (pk.length < 26) svg.append(sv('circle', { cx: e.px, cy: e.py, r: 4.500, fill: 'var(--s1)', stroke: 'var(--chart)', 'stroke-width': 2 })); } naheSchicht(svg, b, ho, pk);
  } });
}

/* ---------- Ähnliche Spieler: mittlerer Abstand der Attribute, wichtige zählen mehr ---------- */
function aehnlicheSpieler(i, o) {
  const P = App.paket, S = P.S, r = Scout.besteRolle(i); if (!r.g) return []; const tw = P.istTW(i), g = r.r.a, nr = [], w = []; for (const [k, j] of P.attrNr) { if (FELD[k].bereich === 'Attribute: Torwart' && !tw || tw && FELD[k].bereich === 'Attribute: Technik' && !g[k]) continue; nr.push(j); w.push(1 + (g[k] || 0)); }
  const sum = w.reduce((a, b) => a + b, 0), A = S.attr, n = P.nAttr, m = nr.map(j => A[i * n + j]), gb = 1 << GRUPPEN.indexOf(r.g), wert = P.S.wert[i], l = [];
  for (let k = 0; k < P.n; k++) { if (k === i || !(P.gruppen[k] & gb) || P.mein(k) && !o.eigene) continue; if (o.juenger && !(S.alter[k] >= 0 && S.alter[k] < S.alter[i])) continue; if (o.billiger && !(S.verein[k] === 0 || S.wert[k] >= 0 && S.wert[k] < wert)) continue; let d = 0; for (let q = 0; q < nr.length; q++) { const e = A[k * n + nr[q]]; if (!e) { d = Infinity; break; } d += w[q] * (e - m[q]) * (e - m[q]); } if (d < Infinity) l.push([Math.sqrt(d / sum) / 5, k]); }
  l.sort((a, b) => a[0] - b[0]); return l.slice(0, 20);
}
function aehnlichTeil(p, i) {
  const P = App.paket, w = h('div', { class: 'lb-teile' }), o = aehnlichTeil.o || (aehnlichTeil.o = { juenger: false, billiger: true, eigene: false, art: 'attribute' }), r = Scout.besteRolle(i);
  const mal = () => {
    const st = experte() || o.art === 'statistik', l = st ? aehnlichStatistik(i, o) : aehnlicheSpieler(i, o); leere(w);
    const text = !st ? r.n ? 'Verglichen werden alle Attribute, die wichtigen für ' + r.n + ' zählen mehr. „Abstand“ ist die mittlere Abweichung in Attributpunkten: Je kleiner, desto ähnlicher.' : 'Für ihn sind keine Attribute lesbar.' : P.S.min[i] < REF_MINUTEN ? 'Er hat erst ' + zahl(P.S.min[i]) + ' Minuten gespielt. Verglichen wird ab ' + REF_MINUTEN + ' Minuten.' : 'Verglichen werden die Stücke des Leistungsrads auf derselben Position, aus allen Ligen. 100 heißt: genau gleiches Rad. Die Stärke der Liga steckt nicht darin.';
    w.append(h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h3', null, 'Wer spielt ähnlich?'), experte() ? null : segment([['attribute', 'Nach Attributen'], ['statistik', 'Nach Statistik']], o.art, v => { o.art = v; mal(); }, 'Womit vergleichen?')), h('p', { class: 'klein leise' }, text), h('div', { class: 'reihe' }, [['billiger', 'Nur billigere'], ['juenger', 'Nur jüngere'], ['eigene', 'Auch meine Spieler']].map(([k, t]) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', checked: o[k], onchange: e => { o[k] = e.target.checked; mal(); } }), h('span', null, t)))),
      l.length ? tabelle(['Spieler', { t: st ? 'Ähnlich' : 'Abstand', z: 1 }, { t: 'Alter', z: 1 }, { t: 'Marktwert', z: 1 }, { t: 'Vertrag bis', z: 1 }, { t: 'Note', z: 1 }], l.map(([d, k]) => ({ klick: () => oeffneSpieler(spielerZu(P.id(k))), z: [[h('strong', null, P.name[k]), h('div', { class: 'u klein leise' }, (P.verein(k) || 'vereinslos') + (P.liga(k) ? ' · ' + P.liga(k) : ''))], st ? Math.round(d) : komma(d, 1), zahl(P.alter(k)), P.wert(k) == null ? '–' : geld(P.wert(k)), P.S.vertrag[k] ? datumText(datumAusZahl(P.S.vertrag[k])) : '–', P.stat(k, 'note') == null ? '–' : komma(P.stat(k, 'note'), 2)] }))) : h('p', { class: 'leise' }, 'Niemand gefunden.')));
  };
  mal(); return w;
}
