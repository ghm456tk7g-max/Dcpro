/* Fügt alle Teile aus src/ zu einer einzigen HTML-Datei zusammen: node bauen.js */
const fs = require('fs'), path = require('path'), src = path.join(__dirname, 'src');
const js = fs.readdirSync(src).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
if (/<\/script/i.test(js)) throw new Error('Der Code darf kein schließendes script-Tag enthalten');
const css = fs.readFileSync(path.join(src, 'stil.css'), 'utf8');
const html = fs.readFileSync(path.join(src, 'seite.html'), 'utf8').replace('/*STIL*/', () => css.trim()).replace('/*CODE*/', () => '"use strict";\n' + js.trim());
fs.writeFileSync(path.join(__dirname, 'FM27-Transfer.html'), html);
console.log('FM27-Transfer.html', Math.round(html.length / 1024) + ' KB');
