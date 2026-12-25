/* ===================================================================
   65 · EXPERTEN-MODUS: ohne Attribute, nur mit Statistik
   Ausgeblendet wird alles, was Attribute zeigt oder aus ihnen gerechnet ist: Werte, Eignung, Talente, Training und Umschulung.
   Ob auch das Bewertungsmodell ohne sie auskommen soll, entscheidet der Trainer mit einem zweiten Schalter.
   =================================================================== */
const experte = () => !!(App.E && App.E.experte), AUS_ATTRIBUTEN = new Set(['mittel', 'beste', 'dAttr', 'talent', 'tplatz', 'mit24']), ATTR_SAETZE = new Set(['technik', 'mental', 'physis', 'torattr', 'talente']);
const attrFeld = f => !!f && !!(f.attr || f.rolle || AUS_ATTRIBUTEN.has(f.k)), zeigbar = k => !experte() || !attrFeld(Scout.feld(k));
/* Spalten im Experten-Modus: statt der besten Rolle steht dort die Saisonwertung */
const ohneAttribute = l => experte() ? [...new Set(l.map(k => k === 'beste' ? 'swert' : k))].filter(zeigbar) : l;
/* Filter, Sortierung und Achsen, die auf Attributen beruhen, würden unsichtbar weiterwirken. Deshalb fallen sie weg. Ergebnis: Wurde etwas weggelassen? */
function expertenSuche() {
  if (!experte()) return false; const F = SU.F, n = F.regeln.length; F.regeln = F.regeln.filter(r => zeigbar(r.k)); let weg = F.regeln.length !== n; if (F.rolle) { F.rolle = ''; weg = true; }
  if (!zeigbar(SU.sort.k)) SU.sort = { k: 'swert', r: -1 }; if (ATTR_SAETZE.has(SU.satz)) SU.satz = 'ueberblick'; if (!zeigbar(SU.x)) SU.x = 'npxg90'; if (!zeigbar(SU.y)) SU.y = 'xa90'; if (KT.sort === 'talent') KT.sort = 'swert'; return weg;
}
function setzeExperte(an) {
  App.E.experte = !!an; sichereEinst(); isNeu(true); expertenSuche(); if (an) { if (['training', 'umschulung'].includes(App.verein.sub)) App.verein.sub = 'kader'; } Scout.alles = true; zeichneKopf(); zeichne(); melde(an ? 'Experten-Modus an. Attribute sind ausgeblendet.' : 'Attribute sind wieder da.');
}
/* Gewicht der Attribute auf null, das alte Gewicht wird für später gemerkt */
function modellOhneAttribute(an) { const E = App.E; if (an) { if (E.gewAttr > 0) E.gewAttrVor = E.gewAttr; E.gewAttr = 0; } else { E.gewAttr = E.gewAttrVor || STANDARD.gewAttr; E.gewAttrVor = 0; } sichereEinst(); rechne(false).then(() => { if (App.ansicht === 'einst') zeichne(); }); }
function expertenBlatt() {
  const E = App.E, an = experte(), s = (id, wert, t, tun) => h('label', { class: 'schalter' }, h('input', { type: 'checkbox', id, checked: wert, onchange: e => tun(e.target.checked) }), h('span', null, t));
  return h('section', { class: 'blatt', id: 'expertenblatt' }, h('h2', null, 'Experten-Modus'), h('p', { class: 'leise' }, 'Scouten wie im echten Leben: Du siehst keine Attribute, nur Statistik. Ausgeblendet sind auch Eignung, Talente, Training und Umschulung, denn sie werden aus Attributen gerechnet. Der Modus gilt nur für diesen Spielstand, und du kannst ihn jederzeit wieder ausschalten.'),
    s('e_experte', an, 'Attribute ausblenden', setzeExperte), an || E.gewAttr === 0 ? s('e_ohneattr', E.gewAttr === 0, 'Auch das Bewertungsmodell rechnet ohne Attribute', modellOhneAttribute) : null,
    an ? h('p', { class: 'klein leise' }, E.gewAttr === 0 ? 'Leistung, Preise und Urteile kommen jetzt nur aus der Statistik. Wer kaum gespielt hat, bekommt deshalb kein Urteil.' : 'Leistung, Preise und Urteile rechnen im Hintergrund weiter mit Attributen, zu ' + Math.round(100 * E.gewAttr / (E.gewAttr + E.gewStat || 1)) + ' %. So bleiben auch Spieler mit wenig Einsätzen bewertet.') : null);
}
