/* ===================================================================
   13a · SEITENBLATT: öffnet das Spielerblatt über der Seite
   =================================================================== */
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
