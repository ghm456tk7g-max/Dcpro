/* Baut die Oberfläche: node web/bauen.js → web/index.html
   Das Bewertungsmodell und die Transfer-Ansichten kommen aus dem Transferbüro (../fm27-transfer/src), alles andere aus web/src. */
const fs = require('fs'), path = require('path');
const HIER = path.join(__dirname, 'src'), DORT = path.join(__dirname, '..', '..', 'fm27-transfer', 'src');
const AUS_DEM_TRANSFERBUERO = ['01-felder', '02-lesen', '02b-scoutiq', '03-daten', '04-modell', '04b-lernen', '04c-plaene', '05-text', '08-bausteine', '09-graphen',
  '11-kaufen', '12-verkaufen', '13-spieler', '14-buch', '15-modell-einst', '16-merkliste', '17-planer', '18-kaderplan', '19-verhandeln'];
/* Im Transferbüro werden Tabellen importiert, ScoutIQ liest das Spiel selbst. Deshalb heißen einige Sätze hier anders. */
const texte = require('./texte.js');

const lies = (o, f) => fs.readFileSync(path.join(o, f), 'utf8');
const teile = AUS_DEM_TRANSFERBUERO.map(n => {
  let s = lies(DORT, n + '.js');
  for (const [von, nach] of texte[n] || []) { if (s.split(von).length !== 2) throw new Error(n + ': Text kommt nicht genau einmal vor: ' + von); s = s.replace(von, () => nach); }
  return s;
});
const eigene = fs.readdirSync(HIER).filter(f => f.endsWith('.js')).sort().map(f => lies(HIER, f));
const js = teile.concat(eigene).join('\n');
const namen = new Set(); for (const [, n] of js.matchAll(/^(?:async )?function\*? (\w+)/gm)) { if (namen.has(n)) throw new Error('Die Funktion ' + n + ' gibt es zweimal'); namen.add(n); }
try { new (require('vm').Script)('"use strict";\n' + js); } catch (e) { throw new Error('Der Code lässt sich nicht lesen: ' + e.message); }
if (/<\/script/i.test(js)) throw new Error('Der Code darf kein schließendes script-Tag enthalten');
const html = lies(HIER, 'seite.html').replace('/*STIL*/', () => lies(HIER, 'stil.css').trim()).replace('/*CODE*/', () => '"use strict";\n' + js.trim());
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('web/index.html', Math.round(html.length / 1024) + ' KB');
