for (const l of LIGEN) $id('ligen').append(h('option', { value: l[0] }));
start().catch(e => { console.error(e); leere($id('haupt')).append(h('section', { class: 'blatt' }, h('h2', null, 'Start fehlgeschlagen'), h('p', null, String(e && e.message || e)))); });
