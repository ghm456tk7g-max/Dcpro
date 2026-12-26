/* ===================================================================
   01 · STAMMDATEN: Spalten, Rollen, Ligafaktoren, Startwerte
   =================================================================== */

/* ---------- Positionsgruppen ---------- */
const GRUPPEN = ['TW', 'IV', 'AV', 'DM', 'ZM', 'OM', 'FL', 'ST'];
const GRUPPE_NAME = {
  TW: 'Torwart', IV: 'Innenverteidiger', AV: 'Außenverteidiger', DM: 'Defensives Mittelfeld',
  ZM: 'Zentrales Mittelfeld', OM: 'Offensives Mittelfeld', FL: 'Flügel', ST: 'Sturm'
};
const GRUPPE_PLURAL = {
  TW: 'Torhüter', IV: 'Innenverteidiger', AV: 'Außenverteidiger', DM: 'defensiven Mittelfeldspieler',
  ZM: 'zentralen Mittelfeldspieler', OM: 'offensiven Mittelfeldspieler', FL: 'Flügelspieler', ST: 'Stürmer'
};
/* Ersatzgruppen, falls es zu wenige Vergleichsspieler gibt */
const NACHBARN = {
  TW: [], IV: ['AV', 'DM'], AV: ['IV', 'FL'], DM: ['ZM', 'IV'], ZM: ['DM', 'OM'],
  OM: ['ZM', 'FL'], FL: ['OM', 'AV'], ST: ['FL', 'OM']
};

/* ---------- Spaltenkatalog ----------
   typ: text, pos, ganz, dez, prozent, geld, gehalt, datum, geburt, alter, einsatz, attr, groesse, sterne
   Alle Aliasse werden vor dem Vergleich vereinheitlicht (siehe normKopf). */
const FELDER = [];
const FELD = {};
function feld(key, name, bereich, typ, aliasse, extra) {
  const f = Object.assign({ key, name, bereich, typ, aliasse: aliasse.split('|').map(s => s.trim()).filter(Boolean) }, extra || {});
  f.aliasse.unshift(name);
  FELDER.push(f); FELD[key] = f;
}

/* Stammdaten */
feld('uid', 'Eindeutige ID', 'Stammdaten', 'text', 'UID|Unique ID|ID|Spieler-ID|Einzigartige ID|Eindeutige Kennung');
feld('name', 'Name', 'Stammdaten', 'text', 'Spieler|Player|Spielername|Player Name|Full Name|Vollständiger Name');
feld('alter', 'Alter', 'Stammdaten', 'alter', 'Age|Alt|Jahre');
feld('geb', 'Geburtsdatum', 'Stammdaten', 'geburt', 'DoB|Date of Birth|Geb.|Geboren|Geburtstag|Geb.-Datum');
feld('nation', 'Nationalität', 'Stammdaten', 'text', 'Nat|Nat.|Nation|Nationality|Land|Staatsangehörigkeit|NoB');
feld('pos', 'Position', 'Stammdaten', 'pos', 'Positionen|Positions|Pos|Pos.|Best Pos|Beste Position');
feld('verein', 'Verein', 'Stammdaten', 'text', 'Club|Klub|Team|Mannschaft|Current Club|Aktueller Verein');
feld('liga', 'Liga', 'Stammdaten', 'text', 'Division|Spielklasse|League|Wettbewerb|Liga/Division|Based|Heimatliga|Current Division');
feld('groesse', 'Größe', 'Stammdaten', 'groesse', 'Height|Körpergröße|Gr.');
feld('fuss', 'Bevorzugter Fuß', 'Stammdaten', 'text', 'Preferred Foot|Starker Fuß|Fuß|Schussfuß|Foot');
feld('persoenlichkeit', 'Persönlichkeit', 'Stammdaten', 'text', 'Personality|Charakter');
feld('info', 'Info', 'Stammdaten', 'text', 'Inf|Information|Status Info');

/* Geld und Vertrag */
feld('wert', 'Marktwert', 'Geld und Vertrag', 'geld', 'Transfer Value|Transferwert|Value|Wert|Geschätzter Marktwert|Ablösewert|Est. Value|Geschätzter Wert');
feld('forderung', 'Preisforderung', 'Geld und Vertrag', 'geld', 'Asking Price|AP|Geforderte Ablöse|Verlangte Ablöse|Ablöseforderung|Verkaufspreis|Forderung');
feld('klausel', 'Ausstiegsklausel', 'Geld und Vertrag', 'geld', 'Release Clause|Min Fee Rls|Min Fee Release|Minimum Fee Release Clause|Mindestablöse|Ablöseklausel|Festgeschriebene Ablöse|Freigabeklausel|Rls Clause');
feld('gehalt', 'Gehalt', 'Geld und Vertrag', 'gehalt', 'Wage|Salary|Lohn|Aktuelles Gehalt|Wochengehalt|Monatsgehalt|Jahresgehalt|Wages');
feld('gehaltswunsch', 'Gehaltsforderung', 'Geld und Vertrag', 'gehalt', 'Wage Demand|Gehaltswunsch|Geforderte Gehalt|Wage Demands|Gehaltsvorstellung');
feld('vertrag', 'Vertragsende', 'Geld und Vertrag', 'datum', 'Expires|Contract Expires|Vertrag bis|Läuft ab|Vertrag läuft ab|Ablauf|Vertrag|Contract End|End Date|Vertragsablauf|Ablaufdatum');
feld('leihe', 'Geliehen von', 'Geld und Vertrag', 'text', 'On Loan From|Loan From|Loaned From|Ausgeliehen von|Leihe von|Leihverein|Besitzer|Owner|Loan Club');
feld('transferstatus', 'Transferstatus', 'Geld und Vertrag', 'text', 'Transfer Status|Trans. Status|Tr Status');
feld('spielzeit', 'Vereinbarte Spielzeit', 'Geld und Vertrag', 'text', 'Agreed Playing Time|Playing Time|Spielzeit|Kaderstatus|Squad Status');

/* Einsätze und Verletzungen */
feld('min', 'Minuten', 'Einsätze', 'ganz', 'Mins|Min|Minutes|Spielminuten|Gespielte Minuten|Einsatzminuten|Min.');
feld('einsaetze', 'Einsätze', 'Einsätze', 'einsatz', 'Apps|Appearances|Spiele|Einsätze (Einw.)|Eins.|App');
feld('starts', 'Startelf', 'Einsätze', 'ganz', 'Starts|Startelfeinsätze|Von Beginn an');
feld('verl', 'Verletzungsrisiko', 'Einsätze', 'text', 'Injury Risk|Inj Rsk|Injury Proneness|Verletzungsanfälligkeit|Overall Injury Risk|Verletzungsgefahr|Anfälligkeit');
feld('verltage', 'Verletzungstage', 'Einsätze', 'ganz', 'Days Injured|Tage verletzt|Verletzt (Tage)|Inj Days|Ausfalltage|Days Out|Days Lost To Injury');

/* Leistungssterne nur zur Anzeige */
feld('sterne', 'Fähigkeit (Sterne)', 'Nur Anzeige', 'sterne', 'Ability|Current Ability|Aktuelle Fähigkeit|Fähigkeit|Fähigkeiten');
feld('potsterne', 'Potenzial (Sterne)', 'Nur Anzeige', 'sterne', 'Potential|Potential Ability|Potenzielle Fähigkeit|Potenzial');

/* Statistik je 90 Minuten bzw. Quoten.
   lig  = wie stark der Ligafaktor wirkt (1 = voll, 0 = gar nicht)
   neg  = niedriger ist besser */
function stat(key, name, typ, lig, aliasse, neg) { feld(key, name, 'Statistik', typ, aliasse, { stat: true, lig, neg: !!neg }); }
stat('note', 'Durchschnittsnote', 'dez', .12, 'Av Rat|Average Rating|Rating|Note|Ø Note|Schnitt|Bewertung|Avg Rating|Durchschn. Bewertung|Avg. Rating');
stat('tore90', 'Tore/90', 'dez', 1, 'Gls/90|Goals per 90 minutes|Goals/90|Tore pro 90 Minuten');
stat('xg90', 'xG/90', 'dez', 1, 'Expected Goals per 90|Erwartete Tore/90|xG pro 90 Minuten');
stat('npxg90', 'xG ohne Elfmeter/90', 'dez', 1, 'NP-xG/90|npxG/90|Non-penalty xG/90|xG ohne Elfm./90|Erwartete Tore ohne Elfmeter/90');
stat('schuss90', 'Schüsse/90', 'dez', .7, 'Shot/90|Shots/90|Torschüsse/90|Shots per 90|Abschlüsse/90');
stat('stor90', 'Schüsse aufs Tor/90', 'dez', .8, 'ShT/90|Shots on Target/90|SoT/90|Aufs Tor/90');
stat('storq', 'Schussgenauigkeit', 'prozent', .2, 'Shot %|ShT %|Shots on Target %|Schüsse aufs Tor %|Schuss %|SoT %');
stat('konv', 'Chancenverwertung', 'prozent', .3, 'Conv %|Conversion %|Shot Conversion|Verwertung %|Verwertungsquote|Schussverwertung');
stat('vorl90', 'Vorlagen/90', 'dez', 1, 'Asts/90|Ast/90|Assists/90|Assists per 90|Torvorlagen/90');
stat('xa90', 'xA/90', 'dez', 1, 'Expected Assists/90|Erwartete Vorlagen/90|xA pro 90 Minuten|Erwartete Assists/90');
stat('kp90', 'Schlüsselpässe/90', 'dez', .8, 'K Ps/90|KP/90|Key Passes/90|OP-KP/90|Entscheidende Pässe/90|OP-K Ps/90');
stat('chc90', 'Kreierte Chancen/90', 'dez', .8, 'Ch C/90|Chances Created/90|Herausgespielte Chancen/90|Großchancen/90|CCC/90|Chancen/90');
stat('drb90', 'Dribblings/90', 'dez', .6, 'Drb/90|Dribbles/90|Dribbles Made/90|Erfolgreiche Dribblings/90');
stat('prog90', 'Progressive Pässe/90', 'dez', .5, 'Pr Passes/90|Pr Ps/90|Progressive Passes/90|Raumgewinnende Pässe/90|Vertikale Pässe/90');
stat('passq', 'Passquote', 'prozent', .1, 'Pas %|Pass %|Passes Completed %|Pass Completion|Angekommene Pässe %|Pässe %|Ps %|Passgenauigkeit');
stat('fl90', 'Angekommene Flanken/90', 'dez', .5, 'Cr C/90|OP-Crs C/90|Crosses Completed/90|Erfolgreiche Flanken/90|Flanken/90');
stat('flq', 'Flankenquote', 'prozent', .2, 'Cr C/A|OP-Cr %|Cross %|Flanken %|Crosses Completed %|Cr %');
stat('tck90', 'Tacklings/90', 'dez', .4, 'Tck/90|Tackles/90|Gewonnene Tacklings/90|Zweikämpfe/90|K Tck/90');
stat('tckq', 'Tacklingquote', 'prozent', .3, 'Tck R|Tck %|Tackle %|Tackling %|Zweikampfquote|Tackles Won %|Gewonnene Tacklings %|Tck W %');
stat('int90', 'Abgefangene Bälle/90', 'dez', .4, 'Int/90|Interceptions/90|Itc/90|Ballabfangaktionen/90');
stat('blk90', 'Blocks/90', 'dez', .3, 'Blk/90|Geblockte Schüsse/90|Shots Blocked/90|Shts Blckd/90');
stat('klar90', 'Klärungen/90', 'dez', .2, 'Clr/90|Clearances/90|Klärende Aktionen/90|Befreiungsschläge/90');
stat('kopf90', 'Gewonnene Kopfballduelle/90', 'dez', .5, 'Hdrs W/90|Headers Won/90|Kopfballduelle gew./90|Gew. Kopfbälle/90|Kopfbälle gewonnen/90');
stat('kopfq', 'Kopfballquote', 'prozent', .35, 'Hdr %|Headers Won %|Kopfball %|Kopfballduelle %|Gewonnene Kopfballduelle %');
stat('gew90', 'Ballgewinne/90', 'dez', .4, 'Poss Won/90|Possession Won/90|Balleroberungen/90|Ballbesitz gewonnen/90');
stat('verl90', 'Ballverluste/90', 'dez', .3, 'Poss Lost/90|Possession Lost/90|Ballbesitz verloren/90', true);
stat('press90', 'Erfolgreiches Pressing/90', 'dez', .4, 'Pres C/90|Pressures Completed/90|Pressing erfolgreich/90|Pressingaktionen/90');
stat('sprint90', 'Sprints/90', 'dez', .2, 'Sprints pro 90 Minuten|High Intensity Sprints/90');
stat('fehler90', 'Fehler vor Gegentoren/90', 'dez', .5, 'Gl Mst/90|Mistakes/90|MLG/90', true);
stat('xgp90', 'Verhinderte Tore (xG)/90', 'dez', .5, 'xGP/90|xG Prevented/90|Expected Goals Prevented/90|Verhinderte xG/90');
stat('svq', 'Paradenquote', 'prozent', .3, 'Sv %|Save %|Saves %|Paraden %|Gehaltene Schüsse %');
stat('gg90', 'Gegentore/90', 'dez', .7, 'Con/90|Conceded/90|Goals Conceded/90|Conc/90', true);
stat('zn90', 'Zu null/90', 'dez', .7, 'Cln/90|Clean Sheets/90|Ohne Gegentor/90');

/* Summen über die Saison: werden mit den Minuten in Werte je 90 umgerechnet */
function summe(key, name, ziel, aliasse) { feld(key, name, 'Saisonsummen', 'dez', aliasse, { ziel }); }
summe('t_tore', 'Tore', 'tore90', 'Gls|Goals|Gl');
summe('t_vorl', 'Vorlagen', 'vorl90', 'Ast|Assists|Asts|Torvorlagen');
summe('t_xg', 'xG', 'xg90', 'Expected Goals|Erwartete Tore');
summe('t_npxg', 'xG ohne Elfmeter', 'npxg90', 'NP-xG|npxG|Non-penalty xG');
summe('t_xa', 'xA', 'xa90', 'Expected Assists|Erwartete Vorlagen');
summe('t_schuss', 'Schüsse', 'schuss90', 'Shots|Torschüsse|Sht');
summe('t_stor', 'Schüsse aufs Tor', 'stor90', 'ShT|Shots on Target|SoT');
summe('t_kp', 'Schlüsselpässe', 'kp90', 'K Pas|Key Passes|Key Pas|K Ps|Entscheidende Pässe');
summe('t_chc', 'Kreierte Chancen', 'chc90', 'CCC|Chances Created|Ch C|Clear Cut Chances|Großchancen');
summe('t_drb', 'Dribblings (Summe)', 'drb90', 'Drb|Dribbles|Dribbles Made|Dribblings');
summe('t_prog', 'Progressive Pässe', 'prog90', 'Pr Passes|Progressive Passes');
summe('t_tck', 'Tacklings (Summe)', 'tck90', 'Tck C|Tackles|Tackles Won|Tck W|Tacklings');
summe('t_int', 'Abgefangene Bälle', 'int90', 'Itc|Interceptions');
summe('t_blk', 'Blocks', 'blk90', 'Blk|Shots Blocked');
summe('t_klar', 'Klärungen', 'klar90', 'Clear|Clearances|Clr');
summe('t_kopf', 'Gewonnene Kopfballduelle', 'kopf90', 'Hdrs|Headers Won|Hdrs W');
summe('t_fehler', 'Fehler vor Gegentoren', 'fehler90', 'Gl Mst|MLG|Mistakes Leading To Goal|Fehler vor Gegentor');
summe('t_xgp', 'Verhinderte Tore (xG)', 'xgp90', 'xGP|xG Prevented|Expected Goals Prevented');
summe('t_gg', 'Gegentore', 'gg90', 'Conc|Con|Conceded|Goals Conceded');
summe('t_zn', 'Zu null', 'zn90', 'Cln|Clean Sheets|Shutouts|Weiße Weste|Spiele ohne Gegentor');

/* Attribute 1–20 */
function attr(key, name, gruppe, aliasse) { feld(key, name, 'Attribute: ' + gruppe, 'attr', aliasse, { attr: true }); }
attr('ecken', 'Ecken', 'Technik', 'Cor|Corners|Eckbälle|Eck');
attr('flanken', 'Flanken', 'Technik', 'Cro|Crossing');
attr('dribbling', 'Dribbling', 'Technik', 'Dri');
attr('abschluss', 'Abschluss', 'Technik', 'Fin|Finishing|Torabschluss');
attr('ballannahme', 'Ballannahme', 'Technik', 'Fir|First Touch|Erster Kontakt|Ballan');
attr('freistoesse', 'Freistöße', 'Technik', 'Fre|Free Kick Taking|Free Kicks|Fre.');
attr('kopfball', 'Kopfballtechnik', 'Technik', 'Hea|Heading|Kopfball|Kopfballspiel|Kopf');
attr('weitschuesse', 'Weitschüsse', 'Technik', 'Lon|Long Shots|Fernschüsse');
attr('einwuerfe', 'Weite Einwürfe', 'Technik', 'L Th|Long Throws|Lange Einwürfe|LTh');
attr('deckung', 'Deckung', 'Technik', 'Mar|Marking|Manndeckung');
attr('passen', 'Passen', 'Technik', 'Pas|Passing|Passspiel');
attr('elfmeter', 'Elfmeter', 'Technik', 'Pen|Penalty Taking|Penalties');
attr('tackling', 'Tackling', 'Technik', 'Tck');
attr('technik', 'Technik', 'Technik', 'Tec|Technique');
attr('aggressivitaet', 'Aggressivität', 'Mental', 'Agg|Aggression|Aggr');
attr('antizipation', 'Antizipation', 'Mental', 'Ant|Anticipation|Vorausahnung|Antiz');
attr('mut', 'Mut', 'Mental', 'Bra|Bravery|Tapferkeit');
attr('nerven', 'Nervenstärke', 'Mental', 'Cmp|Composure|Gelassenheit|Ruhe');
attr('konzentration', 'Konzentration', 'Mental', 'Cnt|Concentration|Konz');
attr('entscheidungen', 'Entscheidungen', 'Mental', 'Dec|Decisions|Entscheidungsfindung');
attr('entschlossenheit', 'Zielstrebigkeit', 'Mental', 'Det|Determination|Entschlossenheit');
attr('flair', 'Kreativität', 'Mental', 'Fla|Flair');
attr('fuehrung', 'Führungsqualitäten', 'Mental', 'Ldr|Leadership|Führungsstärke|Führung');
attr('ohneball', 'Ohne Ball', 'Mental', 'OtB|Off The Ball|Bewegung ohne Ball|Spiel ohne Ball|oB');
attr('stellungsspiel', 'Stellungsspiel', 'Mental', 'Pos|Positioning|Stell');
attr('teamwork', 'Teamwork', 'Mental', 'Tea|Zusammenspiel|Teamarbeit');
attr('uebersicht', 'Übersicht', 'Mental', 'Vis|Vision|Spielübersicht');
attr('einsatz', 'Einsatzfreude', 'Mental', 'Wor|Work Rate|Arbeitsrate|Laufbereitschaft|Einsatz');
attr('antritt', 'Antritt', 'Physis', 'Acc|Acceleration|Beschleunigung');
attr('beweglichkeit', 'Beweglichkeit', 'Physis', 'Agi|Agility|Gewandtheit');
attr('balance', 'Balance', 'Physis', 'Bal');
attr('sprung', 'Sprunghöhe', 'Physis', 'Jum|Jumping Reach|Jumping|Sprungkraft');
attr('fitness', 'Grundfitness', 'Physis', 'Nat|Natural Fitness|Natürliche Fitness');
attr('tempo', 'Schnelligkeit', 'Physis', 'Pac|Pace|Grundschnelligkeit|Tempo');
attr('ausdauer', 'Ausdauer', 'Physis', 'Sta|Stamina|Kondition');
attr('kraft', 'Kraft', 'Physis', 'Str|Strength|Stärke');
attr('hohebaelle', 'Hohe Bälle', 'Torwart', 'Aer|Aerial Reach|Aerial Ability|Lufthoheit');
attr('strafraum', 'Strafraumkontrolle', 'Torwart', 'Cmd|Command Of Area|Strafraumbeherrschung');
attr('kommunikation', 'Kommunikation', 'Torwart', 'Com|Communication');
attr('exzentrik', 'Exzentrizität', 'Torwart', 'Ecc|Eccentricity');
attr('fangen', 'Halten', 'Torwart', 'Han|Handling|Fangsicherheit|Ballsicherheit');
attr('abschlag', 'Abschlag', 'Torwart', 'Kic|Kicking|Abschläge');
attr('eins', 'Eins gegen Eins', 'Torwart', '1v1|One On Ones|1 gegen 1|1g1');
attr('fausten', 'Fausten (Tendenz)', 'Torwart', 'Pun|Punching|Punching (Tendency)|Fausten|Fausttendenz|TPun');
attr('reflexe', 'Reflexe', 'Torwart', 'Ref|Reflexes');
attr('herauslaufen', 'Herauslaufen (Tendenz)', 'Torwart', 'TRO|Rushing Out|Rushing Out (Tendency)|Herauslaufen');
attr('abwurf', 'Abwurf', 'Torwart', 'Thr|Throwing|Abwürfe');

/* ---------- Rollen ----------
   Namen der FM26/27-Rollen mit Ball nach deutscher Rollenliste.
   a: Attribute mit Gewicht 3 | 2 | 1,  s: Statistik mit Gewicht */
const ROLLEN = {
  TW: [
    { n: 'Torwart', a: ['reflexe fangen eins stellungsspiel|strafraum hohebaelle antizipation konzentration nerven|beweglichkeit kommunikation entscheidungen'], s: { xgp90: 4, svq: 3, gg90: 2, zn90: 1, note: 3, fehler90: 1 } },
    { n: 'Linientorhüter', a: ['reflexe fangen stellungsspiel beweglichkeit|eins hohebaelle konzentration|strafraum nerven antizipation'], s: { xgp90: 4, svq: 4, gg90: 2, zn90: 1, note: 3, fehler90: 1 } },
    { n: 'Ballspielender Torhüter', a: ['reflexe passen ballannahme nerven|fangen eins abschlag entscheidungen uebersicht|abwurf technik antizipation konzentration'], s: { xgp90: 4, svq: 2, passq: 3, gg90: 1, note: 3, fehler90: 2 } },
    { n: 'Libero-Torhüter', a: ['herauslaufen eins antizipation antritt|reflexe nerven entscheidungen passen|fangen strafraum tempo ballannahme'], s: { xgp90: 4, svq: 2, passq: 2, gg90: 2, note: 3, fehler90: 1 } }
  ],
  IV: [
    { n: 'Innenverteidiger', a: ['deckung tackling stellungsspiel kopfball|sprung kraft antizipation konzentration entscheidungen|tempo mut nerven'], s: { kopfq: 3, kopf90: 2, tckq: 2, tck90: 1, int90: 2, blk90: 1, klar90: 1, passq: 1, fehler90: 2, note: 3 } },
    { n: 'Ballspielender Innenverteidiger', a: ['passen nerven deckung stellungsspiel|tackling ballannahme technik entscheidungen antizipation uebersicht|kopfball sprung tempo'], s: { passq: 3, prog90: 4, kopfq: 2, tckq: 1, int90: 2, verl90: 1, fehler90: 2, note: 3 } },
    { n: 'Kompromissloser Innenverteidiger', a: ['kopfball sprung kraft deckung tackling|stellungsspiel mut aggressivitaet konzentration|antizipation entscheidungen'], s: { kopfq: 4, kopf90: 3, klar90: 3, blk90: 2, tckq: 2, fehler90: 2, note: 3 } },
    { n: 'Halbraumverteidiger', a: ['tackling deckung tempo passen|stellungsspiel antritt ausdauer einsatz ballannahme|flanken dribbling antizipation'], s: { tckq: 2, int90: 2, prog90: 3, passq: 2, gew90: 2, drb90: 1, fehler90: 1, note: 3 } }
  ],
  AV: [
    { n: 'Außenverteidiger', a: ['tackling deckung stellungsspiel tempo|antritt ausdauer einsatz antizipation konzentration|flanken passen teamwork'], s: { tckq: 3, tck90: 2, int90: 3, gew90: 2, passq: 2, fl90: 1, fehler90: 1, note: 3 } },
    { n: 'Flügelverteidiger', a: ['flanken tempo ausdauer einsatz|antritt dribbling tackling ohneball|technik stellungsspiel teamwork passen'], s: { fl90: 3, flq: 1, xa90: 3, kp90: 2, drb90: 2, tck90: 1, int90: 1, sprint90: 2, note: 3 } },
    { n: 'Inverser Außenverteidiger', a: ['passen entscheidungen stellungsspiel tackling|ballannahme nerven antizipation teamwork|technik uebersicht tempo deckung'], s: { passq: 3, prog90: 4, int90: 2, tckq: 2, gew90: 2, verl90: 1, note: 3 } },
    { n: 'Spielmachender Flügelverteidiger', a: ['passen uebersicht technik ballannahme|entscheidungen flanken ausdauer nerven|dribbling tempo einsatz flair'], s: { prog90: 4, kp90: 3, xa90: 3, passq: 2, chc90: 1, drb90: 1, note: 3 } }
  ],
  DM: [
    { n: 'Defensiver Mittelfeldspieler', a: ['tackling stellungsspiel antizipation entscheidungen|passen einsatz teamwork konzentration|kraft ausdauer deckung'], s: { tckq: 2, int90: 3, gew90: 3, passq: 3, prog90: 2, press90: 1, note: 3 } },
    { n: 'Abschirmender Sechser', a: ['stellungsspiel tackling konzentration antizipation|deckung kraft entscheidungen teamwork|nerven passen mut'], s: { int90: 4, tckq: 3, gew90: 3, kopfq: 1, blk90: 1, passq: 2, fehler90: 2, note: 3 } },
    { n: 'Abkippender Sechser', a: ['stellungsspiel passen deckung nerven|tackling entscheidungen antizipation konzentration|ballannahme kopfball kraft'], s: { passq: 3, prog90: 3, int90: 3, kopfq: 2, tckq: 1, verl90: 1, note: 3 } },
    { n: 'Tiefer Spielmacher', a: ['passen uebersicht technik ballannahme|entscheidungen nerven teamwork antizipation|flair stellungsspiel'], s: { prog90: 4, passq: 3, kp90: 2, xa90: 1, verl90: 1, chc90: 1, note: 3 } },
    { n: 'Box-to-Box-Spieler', a: ['ausdauer einsatz passen tackling|ohneball teamwork entscheidungen kraft|abschluss tempo antizipation'], s: { gew90: 3, tck90: 2, press90: 2, xg90: 1, prog90: 2, sprint90: 1, passq: 1, note: 3 } }
  ],
  ZM: [
    { n: 'Zentraler Mittelfeldspieler', a: ['passen entscheidungen teamwork ballannahme|technik tackling ausdauer einsatz antizipation|uebersicht nerven ohneball'], s: { passq: 3, prog90: 3, gew90: 2, tckq: 1, kp90: 2, press90: 1, note: 3 } },
    { n: 'Box-to-Box-Spieler', a: ['ausdauer einsatz passen ohneball|tackling teamwork entscheidungen kraft|abschluss tempo weitschuesse antizipation'], s: { gew90: 2, tck90: 2, press90: 2, xg90: 2, xa90: 1, prog90: 2, sprint90: 1, note: 3 } },
    { n: 'Spielmacher', a: ['passen uebersicht technik ballannahme|entscheidungen nerven teamwork flair|antizipation ohneball dribbling'], s: { prog90: 3, kp90: 3, xa90: 3, passq: 3, chc90: 2, verl90: 1, note: 3 } },
    { n: 'Pressender Achter', a: ['einsatz ausdauer aggressivitaet tackling|teamwork antizipation mut entscheidungen|tempo passen kraft'], s: { press90: 4, gew90: 4, tck90: 3, int90: 2, sprint90: 1, passq: 1, note: 3 } }
  ],
  OM: [
    { n: 'Offensiver Mittelfeldspieler', a: ['passen technik ballannahme ohneball|entscheidungen uebersicht weitschuesse dribbling|flair nerven abschluss antizipation'], s: { xa90: 3, kp90: 3, xg90: 2, chc90: 2, drb90: 1, passq: 1, note: 3 } },
    { n: 'Vorgeschobener Spielmacher', a: ['passen uebersicht technik ballannahme|entscheidungen nerven flair ohneball|dribbling teamwork beweglichkeit'], s: { xa90: 4, kp90: 4, chc90: 3, prog90: 2, passq: 2, verl90: 1, note: 3 } },
    { n: 'Zweiter Stürmer', a: ['abschluss ohneball antizipation antritt|nerven ballannahme tempo entscheidungen|dribbling technik beweglichkeit'], s: { xg90: 4, tore90: 3, stor90: 2, konv: 1, xa90: 1, drb90: 1, note: 3 } }
  ],
  FL: [
    { n: 'Flügelspieler', a: ['flanken dribbling tempo antritt|technik beweglichkeit ohneball einsatz|ballannahme flair ausdauer passen'], s: { drb90: 3, fl90: 3, flq: 1, xa90: 3, kp90: 2, sprint90: 1, verl90: 1, note: 3 } },
    { n: 'Halbraumflügel', a: ['dribbling technik antritt passen|tempo ballannahme beweglichkeit ohneball|flair entscheidungen weitschuesse uebersicht'], s: { drb90: 3, xa90: 3, kp90: 3, xg90: 2, chc90: 2, prog90: 1, note: 3 } },
    { n: 'Inverser Außenstürmer', a: ['abschluss ohneball antritt dribbling|tempo ballannahme technik nerven antizipation|beweglichkeit weitschuesse flair'], s: { xg90: 4, tore90: 3, stor90: 2, drb90: 2, xa90: 1, konv: 1, note: 3 } },
    { n: 'Äußerer Spielmacher', a: ['passen uebersicht technik ballannahme|entscheidungen dribbling nerven flair|teamwork ohneball beweglichkeit'], s: { xa90: 4, kp90: 4, prog90: 3, chc90: 2, passq: 2, drb90: 1, note: 3 } }
  ],
  ST: [
    { n: 'Mittelstürmer', a: ['abschluss ohneball ballannahme nerven|kopfball antizipation kraft antritt entscheidungen|technik tempo sprung'], s: { npxg90: 3, xg90: 2, tore90: 3, stor90: 2, konv: 1, xa90: 1, kopfq: 1, note: 3 } },
    { n: 'Knipser', a: ['abschluss ohneball antizipation nerven|antritt ballannahme kopfball entscheidungen|tempo technik'], s: { npxg90: 4, xg90: 2, tore90: 4, konv: 2, stor90: 2, storq: 1, note: 2 } },
    { n: 'Zielspieler', a: ['kopfball kraft sprung mut|abschluss balance ballannahme ohneball nerven|teamwork aggressivitaet entscheidungen'], s: { kopfq: 3, kopf90: 3, npxg90: 3, tore90: 2, kp90: 1, xa90: 1, note: 3 } },
    { n: 'Hängende Spitze', a: ['ballannahme passen technik nerven|entscheidungen ohneball teamwork abschluss|uebersicht kraft balance flair'], s: { xa90: 3, kp90: 3, npxg90: 3, passq: 2, tore90: 2, chc90: 1, note: 3 } },
    { n: 'Halbraumstürmer', a: ['antritt tempo ohneball abschluss|dribbling ballannahme einsatz ausdauer|technik antizipation nerven beweglichkeit'], s: { npxg90: 3, tore90: 2, drb90: 3, stor90: 1, xa90: 2, sprint90: 2, note: 3 } },
    { n: 'Falsche Neun', a: ['passen dribbling technik ballannahme|uebersicht ohneball nerven entscheidungen|abschluss flair antritt beweglichkeit'], s: { xa90: 3, kp90: 3, chc90: 2, npxg90: 2, tore90: 2, drb90: 2, note: 3 } }
  ]
};
for (const g of GRUPPEN) for (const r of ROLLEN[g]) {
  const gew = {};
  r.a[0].split('|').forEach((teil, i) => teil.split(' ').forEach(k => { if (!FELD[k]) throw new Error('Attribut ' + k); gew[k] = 3 - i; }));
  r.a = gew; r.g = g; r.id = g + ':' + r.n;
  for (const k in r.s) if (!FELD[k]) throw new Error('Statistik ' + k);
}

/* ---------- Ligafaktoren (Annahmen, in den Einstellungen änderbar) ---------- */
const LIGEN = [
  ['Premier League', 1, 'English Premier Division|Englische Premier Division|Premier Division'],
  ['LaLiga', .9, 'La Liga|Spanish First Division|Primera División|LALIGA EA SPORTS|Spanische erste Liga'],
  ['Serie A', .9, 'Serie A Enilive|Italian Serie A|Italienische Serie A|Serie A TIM'],
  ['Bundesliga', .88, 'German First Division|Deutsche Bundesliga|1. Bundesliga'],
  ['Ligue 1', .82, "Ligue 1 McDonald's|French First Division|Ligue 1 Uber Eats"],
  ['Liga Portugal', .68, 'Liga Portugal Betclic|Portuguese Premier League|Primeira Liga|Liga Portugal bwin'],
  ['Eredivisie', .66, 'VriendenLoterij Eredivisie|Dutch Premier Division'],
  ['Championship', .66, 'Sky Bet Championship|English Championship|EFL Championship'],
  ['Jupiler Pro League', .64, 'Belgian Pro League|Belgische Pro League|Pro League|Jupiler League'],
  ['Süper Lig', .62, 'Trendyol Süper Lig|Turkish Super League|Super Lig'],
  ['Brasileirão Série A', .66, 'Brazilian National First Division|Brasileirão|Brasileirao Assaí Série A'],
  ['Saudi Pro League', .6, 'Roshn Saudi League|Saudi Professional League'],
  ['Liga Profesional', .6, 'Argentine Premier Division|Liga Profesional de Fútbol|Primera División Argentina'],
  ['Major League Soccer', .58, 'MLS'],
  ['Liga MX', .58, 'Mexican First Division|Liga BBVA MX'],
  ['2. Bundesliga', .58, 'German Second Division|Zweite Bundesliga'],
  ['ADMIRAL Bundesliga', .56, 'Austrian Premier Division|Österreichische Bundesliga|Bundesliga Österreich'],
  ['Super League Schweiz', .56, 'Swiss Super League|Brack Super League|Credit Suisse Super League|Schweizer Super League'],
  ['3F Superliga', .56, 'Danish Superliga|Superligaen|Superliga Dänemark|Danish Premier Division'],
  ['Super League Griechenland', .56, 'Greek Super League|Stoiximan Super League|Super League 1'],
  ['Serie B', .56, 'Serie BKT|Italian Serie B'],
  ['LaLiga 2', .56, 'LALIGA HYPERMOTION|Spanish Second Division|Segunda División|LaLiga SmartBank'],
  ['Scottish Premiership', .55, 'cinch Premiership|William Hill Premiership|Scottish Premier Division'],
  ['Ekstraklasa', .54, 'PKO BP Ekstraklasa|Polish Premier Division|PKO Bank Polski Ekstraklasa'],
  ['Chance Liga', .54, 'Fortuna Liga Tschechien|Czech First League|Czech First Division'],
  ['Ligue 2', .53, 'Ligue 2 BKT|French Second Division'],
  ['SuperSport HNL', .53, 'Croatian First League|HNL|Croatian First Division'],
  ['Premjer-Liha', .52, 'Ukrainian Premier League|Ukrainian Premier Division'],
  ['J1 League', .52, 'Meiji Yasuda J1 League|Japanese J1 League'],
  ['Eliteserien', .5, 'Norwegian Premier Division|Norwegian Eliteserien'],
  ['Allsvenskan', .5, 'Swedish Premier Division|Swedish Allsvenskan'],
  ['Mozzart Bet Superliga', .5, 'Serbian Superliga|Serbian SuperLiga|Serbian First League'],
  ['K League 1', .48, 'South Korean K League 1|Hana Bank K League 1'],
  ['Brasileirão Série B', .48, 'Brazilian National Second Division'],
  ['League One', .46, 'Sky Bet League One|English League One|EFL League One'],
  ['OTP Bank Liga', .46, 'NB I|Hungarian First Division|Nemzeti Bajnokság I'],
  ['SuperLiga Rumänien', .46, 'Romanian SuperLiga|Superbet SuperLiga|Romanian First Division'],
  ['Keuken Kampioen Divisie', .44, 'Eerste Divisie|Dutch First Division|Dutch Second Division|KKD'],
  ['3. Liga', .44, 'German Third Division|Dritte Liga'],
  ['Liga Portugal 2', .44, 'Portuguese Second League|Liga Portugal 2 Meu Super'],
  ['Challenger Pro League', .42, 'Belgian Second Division|Belgian Challenger Pro League'],
  ['Niké Liga', .42, 'Slovak First League|Slovak First Division'],
  ['PrvaLiga', .42, 'Slovenian First Division|Slovenian PrvaLiga|Prva liga Telemach'],
  ['A-League', .42, 'Isuzu UTE A-League|A-League Men|Australian A-League'],
  ['Primera Federación', .4, 'Spanish Federation First Division|Primera RFEF'],
  ['League Two', .38, 'Sky Bet League Two|English League Two|EFL League Two'],
  ['Serie C', .38, 'Italian Serie C|Serie C NOW|Serie C/A|Serie C/B|Serie C/C'],
  ['Championnat National', .38, 'National|French National'],
  ['1. Liga Polen', .38, 'Betclic 1. Liga|Polish First Division|Fortuna 1 Liga'],
  ['2. Liga Österreich', .37, 'Austrian First Division|Admiral 2. Liga|2. Liga'],
  ['Challenge League', .37, 'Swiss Challenge League|dieci Challenge League'],
  ['OBOS-ligaen', .36, 'Norwegian First Division'],
  ['Superettan', .36, 'Swedish First Division'],
  ['Veikkausliiga', .36, 'Finnish Premier Division|Finnish Premier League'],
  ['Betinia Liga', .36, 'NordicBet Liga|Danish First Division'],
  ['Premier Division Irland', .33, 'SSE Airtricity Premier Division|Irish Premier Division'],
  ['Besta deild', .32, 'Icelandic Premier Division'],
  ['Regionalliga', .3, 'Regionalliga Nord|Regionalliga Nordost|Regionalliga West|Regionalliga Südwest|Regionalliga Bayern'],
  ['National League', .3, 'Vanarama National League|English National League|Enterprise National League'],
  ['Betnation Divisie', .28, 'Tweede Divisie|Jack\'s League|Dutch Third Division']
];
const LIGA_UNBEKANNT = .4;

/* ---------- Formationen: Plätze je Gruppe und Seite (Z = zentral, L/R = außen) ---------- */
const FORMATIONEN = {
  '4-3-3': 'TW:Z AV:L IV:Z IV:Z AV:R DM:Z ZM:Z ZM:Z FL:L FL:R ST:Z',
  '4-2-3-1': 'TW:Z AV:L IV:Z IV:Z AV:R DM:Z DM:Z OM:Z FL:L FL:R ST:Z',
  '4-4-2': 'TW:Z AV:L IV:Z IV:Z AV:R ZM:Z ZM:Z FL:L FL:R ST:Z ST:Z',
  '4-1-4-1': 'TW:Z AV:L IV:Z IV:Z AV:R DM:Z ZM:Z ZM:Z FL:L FL:R ST:Z',
  '4-3-1-2': 'TW:Z AV:L IV:Z IV:Z AV:R ZM:Z ZM:Z ZM:Z OM:Z ST:Z ST:Z',
  '4-2-4': 'TW:Z AV:L IV:Z IV:Z AV:R DM:Z ZM:Z FL:L FL:R ST:Z ST:Z',
  '3-4-3': 'TW:Z IV:Z IV:Z IV:Z AV:L AV:R ZM:Z ZM:Z FL:L FL:R ST:Z',
  '3-5-2': 'TW:Z IV:Z IV:Z IV:Z AV:L AV:R DM:Z ZM:Z ZM:Z ST:Z ST:Z',
  '3-4-2-1': 'TW:Z IV:Z IV:Z IV:Z AV:L AV:R DM:Z ZM:Z OM:Z OM:Z ST:Z',
  '5-3-2': 'TW:Z AV:L IV:Z IV:Z IV:Z AV:R ZM:Z ZM:Z ZM:Z ST:Z ST:Z',
  '5-4-1': 'TW:Z AV:L IV:Z IV:Z IV:Z AV:R ZM:Z ZM:Z FL:L FL:R ST:Z'
};
const STANDARDROLLE = { TW: 'Torwart', IV: 'Innenverteidiger', AV: 'Außenverteidiger', DM: 'Defensiver Mittelfeldspieler', ZM: 'Zentraler Mittelfeldspieler', OM: 'Offensiver Mittelfeldspieler', FL: 'Flügelspieler', ST: 'Mittelstürmer' };
function plaetze(formation) {
  return (FORMATIONEN[formation] || FORMATIONEN['4-3-3']).split(' ').map((t, i) => { const [g, s] = t.split(':'); return { nr: i, g, s, typ: t }; });
}
function platzName(typ) {
  const [g, s] = typ.split(':');
  return GRUPPE_NAME[g] + (s === 'L' ? ' links' : s === 'R' ? ' rechts' : '');
}

/* ---------- Startwerte der Einstellungen ---------- */
const STANDARD = {
  verein: 'Telstar', liga: 'Eredivisie', transferbudget: 1000000, gehaltsbudget: 6000000,
  formation: '4-3-3', rollen: {}, altersgrenze: 26, mindestgewinn: 150000, budgetanteil: 40,
  maxVerlust: 20, minSpielzeit: 50, regelMitGehalt: true, verlustMitGehalt: false, niveau: 2, vertragsjahre: 4,
  gewStat: 50, gewAttr: 50, glaettung: 10,
  gewV: 25, gewR: 50, gewO: 25, lernen: true,
  kaufaufschlag: 15, gehaltsaufschlag: 10, handgeld: 15, handgeldFrei: 40, berater: 5, weiterverkauf: 5, verkaufsabschlag: 0,
  zins: 8, rueckfall: 5, verlaengernAb: 18,
  risiko: { verletzung: 20, minuten: 20, attribute: 15, ligasprung: 15, alter: 15, streuung: 15 },
  plan: { anzahl: 4, reserve: 0, druecken: false }, gehaltEinheit: 'woche', spielUmfang: 20000, spielJugend: false, ligen: {}, spalten: {}
};
