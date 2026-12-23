/* ===================================================================
   37 · HANDELSBUCH: Zu- und Abgänge selbst erkennen
   Welcher Spieler kam oder ging, steht in den Ständen. Die Ablöse steht dort nicht, die trägt der Nutzer ein.
   =================================================================== */
function kaderWechsel() {
  const l = App.kaderAlt, erg = [], weg = App.wechselWeg || {}; if (l.length < 2) return erg;
  for (let j = l.length - 1; j > 0; j--) {
    const a = l[j - 1], b = l[j], vor = new Map(a.saetze.map(d => [String(d.uid), d])), nach = new Map(b.saetze.map(d => [String(d.uid), d])), jugA = new Set((a.jugend || []).map(String)), jugB = new Set((b.jugend || []).map(String));
    for (const [u, d] of nach) if (!d.leihe && !(vor.has(u) && !vor.get(u).leihe) && !jugA.has(u)) erg.push({ art: 'zu', u, d, von: a.datum, bis: b.datum });
    for (const [u, d] of vor) if (!d.leihe && !nach.has(u) && !jugB.has(u)) erg.push({ art: 'ab', u, d, von: a.datum, bis: b.datum });
  }
  const gekauft = u => App.buch.some(b => b.spielerId === 'u' + u && b.kauf.datum), verkauft = u => App.buch.some(b => b.spielerId === 'u' + u && b.verkauf);
  return erg.filter(w => !weg[w.art + w.u + w.bis] && !(w.art === 'zu' ? gekauft(w.u) : verkauft(w.u))).slice(0, 40);
}
function bereichBuch() {
  if (App.buchForm) App.buchSub = 'buch'; const sub = App.buchSub || 'buch', K = App.K, da = K && !K.leer && !App.laeuft;
  return [reiter([['buch', 'Handelsbuch'], ['chronik', 'Chronik'], ['erfolge', 'Erfolge']], sub, v => { App.buchSub = v; zeichne(); }, 'Handelsbuch'), sub === 'buch' || !da ? handelsbuch() : sub === 'chronik' ? chronikAnsicht() : erfolgAnsicht()];
}
function handelsbuch() {
  const w = App.buchForm ? [] : kaderWechsel(), teile = ansichtBuch(), jetzt = App.paket;
  if (!w.length) return teile;
  const weg = q => { App.wechselWeg = Object.assign({}, App.wechselWeg, { [q.art + q.u + q.bis]: 1 }); Speicher.schreib('wechsel', App.wechselWeg); zeichne(); };
  const wo = q => { if (q.art === 'zu') return ', neu in deinem Kader'; if (!jetzt) return ''; const i = jetzt.platz(+q.u); return ', ' + (i < 0 ? 'nicht mehr im Spiel' : jetzt.verein(i) ? 'jetzt bei ' + jetzt.verein(i) : 'jetzt vereinslos'); };
  const auf = q => { const lohn = typeof q.d.gehalt === 'number' ? q.d.gehalt : null, alt = App.buch.find(b => b.spielerId === 'u' + q.u && !b.verkauf);
    App.buchForm = q.art === 'zu' ? { art: 'neu', b: { spielerId: 'u' + q.u, name: q.d.name, kauf: { datum: q.bis, abloese: null, neben: null, gehalt: lohn }, prognose: null, verkauf: null } } : { art: 'verkauf', b: alt || { spielerId: 'u' + q.u, name: q.d.name, kauf: { datum: null, abloese: null, neben: null, gehalt: lohn }, prognose: null, verkauf: null }, preis: null }; zeichne(); scrollTo(0, 0); };
  teile.splice(1, 0, h('section', { class: 'blatt', id: 'wechsel' }, h('h3', null, w.length === 1 ? 'Ein Wechsel ist noch nicht eingetragen' : w.length + ' Wechsel sind noch nicht eingetragen'), h('p', { class: 'leise' }, 'ScoutIQ hat deine Stände verglichen. Die Ablöse steht dort nicht, die trägst du ein.'),
    h('div', null, w.map(q => h('div', { class: 'szeile' }, h('span', { class: 'n' }, q.d.name, h('small', null, (q.art === 'zu' ? 'Zugang' : 'Abgang') + ' zwischen ' + datumText(q.von) + ' und ' + datumText(q.bis) + wo(q))), h('span', { class: 'reihe' }, knopf(q.art === 'zu' ? 'Kauf eintragen' : 'Verkauf eintragen', () => auf(q), 'klein'), h('button', { type: 'button', class: 'textknopf', onclick: () => weg(q) }, 'Weglassen')))))));
  return teile;
}
