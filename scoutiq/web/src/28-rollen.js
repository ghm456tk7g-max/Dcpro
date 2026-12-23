/* ===================================================================
   28 · ROLLEN: weitere Rollen aus dem Spiel, geänderte und eigene Rollen
   ROLLEN (Bewertungsmodell) braucht Attribute und Statistik. Die weiteren Rollen kennen nur Attribute,
   sie gelten im Scout, beim Training und bei der Umschulung.
   =================================================================== */
/* [Kennung, Name, mit oder ohne Ball, Gruppen, Attribute mit Gewicht 3 | 1] */
const MEHR_ROLLEN = [
  ['nngk', 'Kompromissloser Torhüter', 'mit', 'TW', 'abschlag fangen reflexe|hohebaelle strafraum konzentration mut'],
  ['scb', 'Stoppender Innenverteidiger', 'ohne', 'IV', 'tackling kraft entscheidungen|aggressivitaet antizipation mut deckung sprung'],
  ['ccb', 'Absichernder Innenverteidiger', 'ohne', 'IV', 'tempo stellungsspiel entscheidungen|antizipation konzentration deckung antritt tackling'],
  ['acb', 'Aufrückender Innenverteidiger', 'mit', 'IV', 'passen dribbling entscheidungen|technik ballannahme nerven uebersicht ohneball'],
  ['swcb', 'Stoppender Halbraumverteidiger', 'ohne', 'IV', 'tackling kraft entscheidungen|aggressivitaet antizipation tempo deckung mut'],
  ['cwcb', 'Absichernder Halbraumverteidiger', 'ohne', 'IV', 'tempo stellungsspiel entscheidungen|antizipation deckung tackling konzentration antritt'],
  ['ocb', 'Hinterlaufender Halbraumverteidiger', 'mit', 'IV', 'tempo ausdauer flanken|dribbling ohneball einsatz antritt passen'],
  ['hfb', 'Abwartender Außenverteidiger', 'ohne', 'AV', 'stellungsspiel deckung entscheidungen|tackling konzentration antizipation teamwork'],
  ['pfb', 'Pressender Außenverteidiger', 'ohne', 'AV', 'einsatz ausdauer tackling|aggressivitaet antritt antizipation tempo teamwork'],
  ['hwb', 'Abwartender Flügelverteidiger', 'ohne', 'AV', 'stellungsspiel deckung tackling|konzentration antizipation ausdauer entscheidungen'],
  ['pwb', 'Pressender Flügelverteidiger', 'ohne', 'AV', 'einsatz ausdauer tempo|tackling aggressivitaet antritt antizipation'],
  ['iwb', 'Inverser Flügelverteidiger', 'mit', 'AV', 'passen entscheidungen ausdauer|nerven ballannahme technik stellungsspiel teamwork'],
  ['awb', 'Vorgezogener Flügelverteidiger', 'mit', 'AV', 'flanken tempo ausdauer|dribbling antritt ohneball einsatz technik'],
  ['ddm', 'Halbverteidiger', 'ohne', 'DM', 'stellungsspiel deckung tackling|kopfball antizipation nerven sprung kraft'],
  ['pdm', 'Pressender Sechser', 'ohne', 'DM', 'einsatz tackling ausdauer|aggressivitaet antizipation teamwork antritt mut'],
  ['wcdm', 'Flügelsichernder Sechser', 'ohne', 'DM', 'ausdauer einsatz stellungsspiel|tackling deckung antizipation tempo'],
  ['b2bpm', 'Box-to-Box-Spielmacher', 'mit', 'DM ZM', 'passen ausdauer uebersicht|ballannahme technik einsatz entscheidungen ohneball'],
  ['scm', 'Abschirmender Achter', 'ohne', 'ZM', 'stellungsspiel entscheidungen deckung|antizipation konzentration tackling teamwork'],
  ['wccm', 'Flügelsichernder Achter', 'ohne', 'ZM', 'ausdauer einsatz stellungsspiel|tackling deckung antizipation tempo'],
  ['wcm', 'Weiter Achter', 'mit', 'ZM FL', 'passen entscheidungen ballannahme|einsatz ausdauer teamwork technik'],
  ['ap', 'Vorgezogener Spielmacher', 'mit', 'ZM', 'uebersicht passen ballannahme|technik nerven entscheidungen ohneball dribbling'],
  ['tam', 'Mitarbeitender Zehner', 'ohne', 'OM', 'einsatz ausdauer deckung|tackling teamwork antizipation stellungsspiel'],
  ['coam', 'Zentraler Umschaltzehner', 'ohne', 'OM', 'ohneball ballannahme tempo|kraft balance nerven antizipation'],
  ['soam', 'Ausweichender Umschaltzehner', 'ohne', 'OM', 'ohneball tempo ballannahme|antritt antizipation dribbling abschluss'],
  ['fr', 'Freigeist', 'mit', 'OM', 'uebersicht dribbling ohneball|passen ballannahme technik flair nerven'],
  ['chm', 'Halbraumspieler', 'mit', 'OM ZM', 'ohneball dribbling tempo|passen technik antritt einsatz ausdauer'],
  ['ss', 'Zweiter Stürmer', 'mit', 'ST', 'ohneball abschluss ballannahme|antizipation nerven dribbling antritt'],
  ['wm', 'Äußerer Mittelfeldspieler', '', 'FL', 'einsatz flanken ausdauer|passen teamwork entscheidungen tackling technik'],
  ['twm', 'Mitarbeitender Außenspieler', 'ohne', 'FL', 'einsatz ausdauer deckung|tackling teamwork stellungsspiel tempo'],
  ['tw', 'Mitarbeitender Flügelspieler', 'ohne', 'FL', 'einsatz ausdauer deckung|tackling teamwork stellungsspiel antritt'],
  ['wom', 'Äußerer Umschaltspieler', 'ohne', 'FL', 'tempo ohneball ballannahme|antritt dribbling flanken antizipation'],
  ['wow', 'Umschaltflügelspieler', 'ohne', 'FL', 'tempo ohneball ballannahme|antritt dribbling flanken antizipation'],
  ['iow', 'Inverser Umschaltflügelspieler', 'ohne', 'FL', 'tempo ohneball abschluss|antritt dribbling ballannahme nerven'],
  ['iw', 'Inverser Flügelspieler', 'mit', 'FL', 'dribbling passen ohneball|technik ballannahme uebersicht antritt entscheidungen'],
  ['wf', 'Außenstürmer', 'mit', 'FL', 'abschluss ohneball tempo|antritt nerven dribbling ballannahme'],
  ['tcf', 'Mitarbeitender Mittelstürmer', 'ohne', 'ST', 'einsatz ausdauer deckung|aggressivitaet teamwork antizipation antritt tackling'],
  ['cocf', 'Zentraler Umschaltstürmer', 'ohne', 'ST', 'ohneball kraft ballannahme|balance kopfball nerven sprung'],
  ['socf', 'Ausweichender Umschaltstürmer', 'ohne', 'ST', 'tempo ohneball abschluss|antritt antizipation nerven dribbling'],
  ['hsf', 'Half-Space Forward', 'mit', 'ST', 'ohneball passen dribbling|ballannahme technik abschluss nerven entscheidungen']
];
/* Jede Rolle hat einen festen Schlüssel „r_ST3“, „r_ST_tcf“ oder „r_ST_e1“ (eigene). Gespeicherte Suchen verweisen darauf */
const GRUNDROLLEN = {}, WEITERE = {}, HROLLEN = {}, SROLLEN = {}, ROLLEN_START = new Map();
const mischGewichte = o => Object.fromEntries(Object.entries(o || {}).filter(([, w]) => w > 0));
for (const g of GRUPPEN) {
  GRUNDROLLEN[g] = ROLLEN[g].slice(); GRUNDROLLEN[g].forEach((r, j) => { r.k = 'r_' + g + j; });
  WEITERE[g] = MEHR_ROLLEN.filter(m => m[3].split(' ').includes(g)).map(([id, n, ball, , a]) => { const w = {}; a.split('|').forEach((t, i) => t.split(' ').forEach(k => { if (!FELD[k]) throw new Error('Attribut ' + k); w[k] = i ? 1 : 3; })); return { k: 'r_' + g + '_' + id, n, g, id: g + ':' + n, ball, a: w, mehr: 1 }; });
  for (const r of GRUNDROLLEN[g].concat(WEITERE[g])) ROLLEN_START.set(r.k, { a: Object.assign({}, r.a), s: r.s && Object.assign({}, r.s) });
  HROLLEN[g] = GRUNDROLLEN[g]; SROLLEN[g] = GRUNDROLLEN[g].concat(WEITERE[g]);
}
const rollenAblage = () => { const P = App.P; if (!P.rollen || !Array.isArray(P.rollen.eigen)) P.rollen = { nr: 1, eigen: [], anders: {} }; return P.rollen; };
/* Änderungen aus den Einstellungen einsetzen: Grundrollen und weitere Rollen mit neuen Gewichten, eigene Rollen dazu */
function rollenAnwenden() {
  const P = rollenAblage();
  for (const g of GRUPPEN) {
    for (const r of GRUNDROLLEN[g].concat(WEITERE[g])) { const x = P.anders[r.k], q = ROLLEN_START.get(r.k); r.a = mischGewichte(x && x.a || q.a); if (q.s) r.s = mischGewichte(x && x.s || q.s); r.anders = !!x; }
    const eig = P.eigen.filter(e => e.g === g).map(e => ({ k: 'r_' + g + '_e' + e.nr, n: e.n, g, id: g + ':' + e.n, a: mischGewichte(e.a), s: e.s ? mischGewichte(e.s) : undefined, eigen: e.nr }));
    ROLLEN[g] = GRUNDROLLEN[g].concat(eig.filter(r => r.s)); HROLLEN[g] = GRUNDROLLEN[g].concat(eig); SROLLEN[g] = HROLLEN[g].concat(WEITERE[g]);
  }
  Scout.rollenNeu();
}
/* Was am Bewertungsmodell anders ist. Davon hängt ab, ob neu gelernt werden muss */
function rollenKennung() { const P = rollenAblage(), a = Object.keys(P.anders).filter(k => ROLLEN_START.get(k) && ROLLEN_START.get(k).s).sort().map(k => [k, P.anders[k]]), e = P.eigen.filter(r => r.s); return a.length || e.length ? JSON.stringify([a, e]) : ''; }
const rolleZu = k => { for (const g of GRUPPEN) { const r = SROLLEN[g].find(q => q.k === k); if (r) return r; } return null; };
const rolleZusatz = r => r.eigen ? 'eigene' : r.ball === 'mit' ? 'mit Ball' : r.ball === 'ohne' ? 'ohne Ball' : '';
/* Auswahlfeld mit allen Rollen, erst die wichtigen, dann die weiteren */
function rollenWahl(id, gruppen, wert, tun, leer) {
  const o = r => h('option', { value: r.k, selected: r.k === wert }, r.n + (rolleZusatz(r) ? ' (' + rolleZusatz(r) + ')' : ''));
  return h('select', { id, onchange: e => tun(e.target.value) }, leer ? h('option', { value: '' }, leer) : null, gruppen.flatMap(g => [h('optgroup', { label: GRUPPE_NAME[g] }, HROLLEN[g].map(o)), WEITERE[g].length ? h('optgroup', { label: GRUPPE_NAME[g] + ': weitere Rollen' }, WEITERE[g].map(o)) : null]).filter(Boolean));
}
