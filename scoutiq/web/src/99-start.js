/* ---------- Los geht's ---------- */
start().catch(e => { console.error(e); leere($id('haupt')).append(h('section', { class: 'blatt leer' }, h('h2', null, 'ScoutIQ konnte nicht starten'), h('p', null, e.message), e.hinweis ? h('p', null, e.hinweis) : null)); });
