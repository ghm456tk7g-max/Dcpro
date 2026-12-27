/* ===================================================================
   29 · VIEWS: die acht Moneyball-Ansichten, im Programm und als Datei fürs Spiel
   Spalten und Reihenfolge wie in den .fmf-Dateien im Ordner „views“.
   =================================================================== */
const VIEW_BASIS = ['pos', 'beste', 'alter', 'nation', 'verein', 'wert', 'gehalt', 'rest', 'min', 'note'];
/* n Name, pos Positionen (Vorschlag, wegklickbar), sp Spalten, sort Reihenfolge, ab: erst ab genug Minuten */
const VIEWS = {
  mb_scouting: { n: 'MB Scouting', wo: 'Spielersuche', was: 'Alle Positionen, sortiert nach Note', pos: [], sp: VIEW_BASIS.concat(['npxg90', 'xa90', 'prog90', 'passq', 'tck90', 'int90', 'kopf90', 'gew90']), sort: ['note', -1], ab: 1 },
  mb_sturm: { n: 'MB Sturm', wo: 'Spielersuche', was: 'Stürmer nach xG ohne Elfmeter', pos: [12], sp: VIEW_BASIS.concat(['npxg90', 'tore90', 'schuss90', 'storq', 'konv', 'xgschuss', 'xa90', 'kopf90', 'gew90']), sort: ['npxg90', -1], ab: 1 },
  mb_kreativ: { n: 'MB Kreativ', wo: 'Spielersuche', was: 'Zehner und Flügel nach erwarteten Vorlagen', pos: [6, 8, 9, 10, 11], sp: VIEW_BASIS.concat(['xa90', 'kp90', 'drb90', 'flq', 'prog90', 'npxg90', 'tore90']), sort: ['xa90', -1], ab: 1 },
  mb_mittelfeld: { n: 'MB Mittelfeld', wo: 'Spielersuche', was: 'Sechser und Achter nach progressiven Pässen', pos: [5, 7], sp: VIEW_BASIS.concat(['prog90', 'passq', 'kp90', 'tck90', 'int90', 'gew90', 'xa90']), sort: ['prog90', -1], ab: 1 },
  mb_abwehr: { n: 'MB Abwehr', wo: 'Spielersuche', was: 'Verteidiger nach abgefangenen Bällen', pos: [2, 3, 4, 13, 14], sp: VIEW_BASIS.concat(['kopf90', 'int90', 'tck90', 'klar90', 'gew90', 'passq', 'prog90', 'flq']), sort: ['int90', -1], ab: 1 },
  mb_torwart: { n: 'MB Torwart', wo: 'Spielersuche', was: 'Torhüter nach verhinderten Toren', pos: [0], sp: VIEW_BASIS.concat(['xgp90', 'xgpsum', 'xsvq', 'svq', 'passq']), sort: ['xgp90', -1], ab: 1 },
  mb_vertraege: { n: 'MB Verträge', wo: 'Spielersuche', was: 'Wessen Vertrag in den nächsten zwölf Monaten endet', pos: [], vertrag: '12', sp: ['pos', 'beste', 'alter', 'verein', 'rest', 'gehalt', 'wert', 'min', 'note'], sort: ['wert', -1] },
  mb_kader: { n: 'MB Kader', wo: 'Kader', was: 'Deine Spieler, die schwächste Note zuerst', kader: 1, sp: ['pos', 'alter', 'gehalt', 'wert', 'min', 'note', 'npxg90', 'xa90', 'kp90', 'prog90', 'passq', 'tck90', 'int90', 'kopf90', 'gew90', 'xgp90', 'svq'], sort: ['note', 1] }
};
/* Eine View wählen: Spalten, Reihenfolge und passende Filter. Was du selbst eingestellt hast, bleibt */
function waehleView(k) {
  const v = VIEWS[k], F = SU.F, alt = SU.view || {}; if (v.kader) { App.verein.sub = 'mb'; gehe('verein'); return; }
  const P = App.paket; let da = 0; if (v.ab) for (let i = 0; i < P.n && da < 200; i++) if (P.S.min[i] >= REF_MINUTEN) da++;
  const setze = (f, neu, leer, vorher) => { const w = JSON.stringify(F[f]); if (w === JSON.stringify(leer) || w === JSON.stringify(vorher)) { F[f] = neu; return neu; } return undefined; };
  SU.view = { pos: setze('pos', v.pos.slice(), [], alt.pos), vertrag: setze('vertrag', v.vertrag || '', '', alt.vertrag), minMin: setze('minMin', da >= 200 ? REF_MINUTEN : null, null, alt.minMin) };
  if (F.rolle && F.pos.length && !F.pos.some(j => F.rolle.startsWith('r_' + GRUPPEN[POS_GRUPPE[j]]))) F.rolle = '';
  SU.satz = k; SU.sicht = 'tabelle'; SU.auf = false; SU.sort = { k: v.sort[0], r: v.sort[1] }; Scout.alles = true; if (App.ansicht === 'scout') zeichne(); else gehe('scout');
}
function viewLeiste() {
  const e = h('div', { class: 'views', role: 'group', 'aria-label': 'Moneyball-Views' }, h('span', null, 'Moneyball'), Object.entries(VIEWS).map(([k, v]) => h('button', { type: 'button', 'data-view': k, 'aria-pressed': String(SU.satz === k && SU.sicht === 'tabelle'), title: v.was, onclick: () => waehleView(k) }, v.n.replace('MB ', ''))));
  requestAnimationFrame(() => { const a = e.querySelector('[aria-pressed=true]'); if (a && e.scrollWidth > e.clientWidth) e.scrollLeft = a.offsetLeft - e.offsetLeft - 60; }); return e;
}
/* Auswahl der Spalten: Views zuerst, dann die übrigen Sätze */
function satzWahl(tun) {
  const o = ([k, v]) => h('option', { value: k, selected: k === SU.satz }, v[0]), l = Object.entries(SPALTEN).filter(([k]) => !experte() || !ATTR_SAETZE.has(k));
  return h('select', { id: 'ssatz', onchange: e => tun(e.target.value) }, h('optgroup', { label: 'Spalten' }, l.filter(e => !VIEWS[e[0]]).map(o)), h('optgroup', { label: 'Moneyball-Views' }, l.filter(e => VIEWS[e[0]]).map(o)), h('option', { value: 'eigen', selected: SU.satz === 'eigen' }, 'Eigene Auswahl'));
}

/* ---------- MB Kader: die eigene Mannschaft als Tabelle ---------- */
const meineZeilen = () => { const P = App.paket, l = []; for (let i = 0; i < P.n; i++) if (P.mein(i) && (App.P.jugend || !JUGEND.test(P.team(i)) || P.verliehen(i))) l.push(i); return l; };
function mbKader() {
  const v = VIEWS.mb_kader, S = App.verein.mbSort || (App.verein.mbSort = { k: v.sort[0], r: v.sort[1] }), l = meineZeilen(), P = App.paket, mit = l.filter(i => P.S.min[i] >= REF_MINUTEN && P.stat(i, 'note') != null).sort((a, b) => P.stat(a, 'note') - P.stat(b, 'note')), g = l.reduce((a, i) => a + (P.gehalt(i) || 0), 0);
  const t = datenTabelle({ klick: i => oeffneSpieler(spielerZu(P.id(i))), sort: k => { if (S.k === k) S.r = -S.r; else { S.k = k; const f = Scout.feld(k); S.r = f.text || f.neg || f.jung ? 1 : -1; } mal(); } }), mal = () => t.setze(Scout.sortiere(l, S.k, S.r), v.sp, S);
  const box = h('div', { class: 'kadertabelle', style: '--zeilen:' + l.length }, t.el); requestAnimationFrame(mal);
  return [h('section', { class: 'blatt' }, h('div', { class: 'kopfzeile' }, h('h2', null, mit.length ? 'Die schwächste Note hat ' + P.name[mit[0]] : 'MB Kader'), knopf('Als Tabelle speichern', () => alsCsv(l, v.sp, S), 'klein')),
    h('p', { class: 'leise' }, l.length + ' Spieler, zusammen ' + gehaltText(g) + '. ' + (mit.length ? 'Gezählt sind für die Überschrift nur Spieler ab ' + REF_MINUTEN + ' Minuten. Der blaue Strich zeigt den Rang gegen alle auf seiner Position.' : 'Noch hat niemand genug Minuten für einen Vergleich.'))), box];
}

/* ---------- Views ins Spiel bringen ---------- */
function viewsBlatt() {
  const w = h('div', { class: 'teile' }); let st = null;
  const mal = () => {
    const da = st && st.dateien ? st.dateien.filter(d => d.stand === 'da').length : 0, anders = st ? st.dateien.filter(d => d.stand === 'anders') : []; leere(w);
    fuege(w, [h('p', null, 'Dieselben acht Views gibt es auch für die Tabellen im Football Manager. Sieben gehören in die Spielersuche, „MB Kader“ gehört in deinen Kader.'),
      h('div', { class: 'reihe' }, st && !st.ordner || da === 8 ? null : knopf('Views ins Spiel kopieren', () => los('spiel'), 'stark'), knopf('Als Dateien öffnen', () => los('ordner'), st && !st.ordner ? 'stark' : '')),
      st ? h('p', { id: 'viewstand', class: 'klein' + (da === 8 ? ' gut' : ' leise') }, !st.ordner ? 'Den Ordner des Football Managers habe ich in deinen Dokumenten nicht gefunden. Nimm „Als Dateien öffnen“ und kopiere sie selbst in den Ordner „views“.' : da === 8 ? 'Alle acht liegen schon im Spielordner: ' + st.ordner : 'Ziel: ' + st.ordner) : null,
      anders.length ? h('p', { class: 'warn' }, zeichen('warn', 'var(--mittel)'), h('span', null, 'Nicht überschrieben, weil dort schon eine andere Datei liegt: ' + liste(anders.map(d => d.name)) + '.')) : null,
      klappe('So holst du sie im Spiel', '', () => h('ol', { class: 'schrittliste' }, ['Öffne die Spielersuche (für „MB Kader“ deinen Kader).', 'Klicke über der Tabelle auf den Namen der jetzigen Ansicht, nicht auf den Filter.', 'Wähle „Ansicht laden“ und dann eine „MB“-Datei.', 'Tauchen sie nicht auf, starte das Spiel einmal neu.'].map(t => h('li', null, t))))]);
  };
  const los = async ziel => { try { st = await dienstJson('POST', 'views', { ziel }); mal(); melde(ziel === 'ordner' ? 'Der Ordner mit den Views ist offen.' : st.neu ? (st.neu === 1 ? 'Eine View' : st.neu + ' Views') + ' ins Spiel kopiert.' : st.ordner ? 'Alles war schon da.' : 'Den Spielordner habe ich nicht gefunden.'); } catch (e) { melde(e.message); } };
  mal(); dienstJson('GET', 'views').then(x => { st = x; if (w.isConnected) mal(); }).catch(() => {});
  return h('section', { class: 'blatt', id: 'viewsblatt' }, h('h2', null, 'Views für das Spiel'), w);
}
