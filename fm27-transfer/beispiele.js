/* Erzeugt die Beispieldateien mit ERFUNDENEN Spielern: node beispiele.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), src = path.join(__dirname, 'src'), aus = path.join(__dirname, 'beispieldaten');
const code = ['01-felder.js', '02-lesen.js', '02b-scoutiq.js', '03-daten.js', '04-modell.js', '05-text.js', '06-testdaten.js'].map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
const T = vm.runInThisContext(code + '\n;Testdaten'), d = T.alles(1500, 11, 'Telstar');
const schreib = (n, t) => { fs.writeFileSync(path.join(aus, n), t); console.log(n, Math.round(t.length / 1024) + ' KB'); };
fs.mkdirSync(aus, { recursive: true });
schreib('TESTDATEN_Kader_Telstar_2026-07-01.csv', T.alsCSV(T.tabelle(d.kader1, T.D1, true)));
schreib('TESTDATEN_Kader_Telstar_2027-07-01.csv', T.alsCSV(T.tabelle(d.kader3, T.D3, true)));
/* derselbe Markt ein Jahr früher: damit kann das Programm lernen */
schreib('TESTDATEN_Markt_2026-07-01.csv', T.alsCSV(T.tabelle(d.markt1, T.D1, true)));
schreib('TESTDATEN_Markt_Statistik_deutsch_2027-07-01.csv', T.alsCSV(T.tabelle(d.markt, T.D3, true, 'statistik')));
schreib('TESTDATEN_Markt_Attribute_englisch_2027-07-01.html', T.alsHTML(T.tabelle(d.markt, T.D3, false, 'attribute')));
