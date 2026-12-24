/* Sätze aus dem Transferbüro, die in ScoutIQ anders heißen: [vorher, nachher]. Jeder muss genau einmal vorkommen. */
module.exports = {
  '01-felder': [["n: 'Vorgeschobener Spielmacher'", "n: 'Vorgezogener Spielmacher'"]],
  '04-modell': [
    ["const pause = () => new Promise(r => setTimeout(r));", "const pause = () => warteMs(0);"],
    ["'Laut Import nicht zu verkaufen'", "'Nicht zu verkaufen'"],
    ["Verletzungsrisiko laut Import: ", "Verletzungsrisiko: "],
    ["Dein Kader ist noch nicht importiert, die Spielzeit lässt sich nicht prüfen.", "Dein Kader fehlt, die Spielzeit lässt sich nicht prüfen."],
    ["Vertragsende fehlt im Import.", "Vertragsende fehlt."],
    [" im Datensatz (beste Rolle: ", " im Vergleich (beste Rolle: "]
  ],
  '04c-plaene': [
    ["Im Datensatz nicht mehr gefunden.", "Im Spiel nicht mehr gefunden."],
    ["Im letzten Import nicht dabei. Die Daten sind vom ", "Im neuesten Stand nicht dabei. Die Daten sind vom "]
  ],
  '09-graphen': [
    [": null), schalter), h('div', { style: 'margin-top:10px' }", ": null), h('div', { class: 'gknoepfe' }, schalter, bildKnopf(svg, o, inhalt))), h('div', { style: 'margin-top:10px' }"],
    ["' (Import)'", "''"],
    ["zu wenige Werte bekannt. Importiere Statistik je 90 Minuten oder Attribute.", "zu wenige Werte bekannt."]
  ],
  '11-kaufen': [
    ["'Dein Kader ist noch nicht importiert. Der Vergleich mit dem Stammspieler fehlt deshalb.'", "'Dein Verein wurde im Spiel nicht erkannt. Der Vergleich mit dem Stammspieler fehlt deshalb.'"],
    ["' im Datensatz, Rolle '", "' im Vergleich, Rolle '"],
    ["Keine auslaufenden Verträge gefunden. Dafür braucht der Import die Spalte „Vertragsende“.", "Keine auslaufenden Verträge gefunden."],
    ["100 % ist der Durchschnitt aller Ligen im Datensatz.", "100 % ist der Durchschnitt aller Ligen."],
    [" und die Spalte „Liga“.", "."]
  ],
  '12-verkaufen': [
    ["Für diese Grafik fehlt die Spalte „Gehalt“ in deinem Kaderimport.", "Für diese Grafik fehlen die Gehälter."],
    ["Für den fairen Wert fehlt der Markt. Importiere eine Spielersuche.", "Für den fairen Wert fehlen Vergleichsspieler."]
  ],
  '13-spieler': [
    ["h('p', null, 'Beste Rolle: ' + q.rolle", "h('p', null, (experte() ? 'Rolle im Modell: ' : 'Beste Rolle: ') + q.rolle"],
    ["' im Datensatz. Ligafaktor ist in der Statistik eingerechnet.'", "' im Vergleich. Ligafaktor ist in der Statistik eingerechnet.'"],
    ["ohne Gehalt (fehlt im Import)", "ohne Gehalt (fehlt)"],
    ["Noch nicht bewertbar. Lass ihn scouten und importiere ihn dann noch einmal.", "Noch nicht bewertbar, es fehlen Leistungsdaten."],
    ["klappe('Alle importierten Werte'", "klappe('Alle Werte aus dem Spiel'"],
    ["FELDER.filter(f => p[f.key] != null).map(f => [f.name, rohText", "FELDER.filter(f => p[f.key] != null && !(experte() && f.attr)).map(f => [f.name, rohText"],
    ["at = nach(r.a).map(k => zeile(k, G.attr[k]", "at = (experte() ? [] : nach(r.a)).map(k => zeile(k, G.attr[k]"],
    ["  teile.push(h('h4', null, 'Attribute'), tabelle(['Attribut'", "  if (experte()) teile.push(h('p', { class: 'klein leise' }, 'Experten-Modus: Die einzelnen Attribute sind ausgeblendet.')); else teile.push(h('h4', null, 'Attribute'), tabelle(['Attribut'"],
    ["Es gibt weniger als acht Vergleichsspieler mit Marktwert. Importiere eine größere Spielersuche.", "Es gibt weniger als acht Vergleichsspieler mit Marktwert."],
    ["aus deinen früheren Importen gelernt hat", "aus deinen früheren Ständen gelernt hat"],
    ["Ohne Kaderimport nehme ich halbe Entwicklung an.", "Ohne deinen Kader nehme ich halbe Entwicklung an."],
    ["Für dieses Alter gibt es im Datensatz kaum Vergleichsspieler.", "Für dieses Alter gibt es kaum Vergleichsspieler."],
    ["Importiere deinen Kader, dann vergleiche ich ihn mit deinem Stammspieler.", "Dein Verein wurde im Spiel nicht erkannt."],
    ["'Seit dem ersten Import ist sein Wert stabil. '", "'Seit dem ersten geladenen Stand ist sein Wert stabil. '"],
    ["'Seit dem ersten Import ist sein Wert um '", "'Seit dem ersten geladenen Stand ist sein Wert um '"],
    ["Im Datensatz ist niemand Passendes bezahlbar.", "Niemand Passendes ist bezahlbar."],
    ["Importiere den Markt, dann schlage ich Nachfolger vor.", "Es fehlen Spieler anderer Vereine."]
  ],
  '14-buch': [["* Marktwert aus dem letzten Kaderimport, noch kein echter Erlös.", "* Heutiger Marktwert, noch kein echter Erlös."]],
  '15-modell-einst': [
    ["const sp = E.spalten; App.E = mitStandard(); App.E.spalten = sp;", "const sp = E.spalten, fa = E.farbe; App.E = mitStandard(); App.E.spalten = sp; App.E.farbe = fa;"],
    ["wenn du zwei Marktimporte mit mindestens fünf Monaten Abstand hast.", "wenn zwei geladene Stände mindestens fünf Monate auseinanderliegen."],
    ["Diese Preisregeln hat das Programm aus deinem Import gelernt.", "Diese Preisregeln hat ScoutIQ aus deinem Spielstand gelernt."],
    ["Durchschnittliche Leistung nach Alter in deinem Datensatz", "Durchschnittliche Leistung nach Alter in deinem Spielstand"],
    ["Feldspieler sind in deinem Datensatz mit etwa ", "Feldspieler sind in deinem Spielstand mit etwa "],
    ["'Gilt auch für importierte Gehälter ohne Angabe'", "null"],
    ["(braucht zwei Marktimporte mit mindestens fünf Monaten Abstand)", "(braucht zwei geladene Stände mit mindestens fünf Monaten Abstand)"],
    ["{ t: 'Spieler im Datensatz', z: 1 }", "{ t: 'Spieler', z: 1 }"],
    ["Nur Ligen im Datensatz zeigen", "Nur Ligen aus deinem Spielstand zeigen"],
    ["  teile.push(h('section', { class: 'blatt' }, h('h3', null, 'Welche FM-Spalten du brauchst')", "  if (0) teile.push(h('section', { class: 'blatt' }, h('h3', null, 'Welche FM-Spalten du brauchst')"],
    ["Trage die Zahlen aus deinem Spielstand ein.", "ScoutIQ kann sie nicht aus dem Spiel lesen. Trage die Zahlen aus deinem Spielstand ein."]
  ],
  '16-merkliste': [
    ["Nach jedem neuen Import siehst du hier", "Nach jedem neuen Laden siehst du hier"],
    ["Meldungen gibt es ab dem nächsten Import.", "Meldungen gibt es, sobald du nach ein paar Wochen im Spiel neu lädst."],
    [" Danach exportierst du sie noch einmal.", " Danach lädst du neu."]
  ],
  '17-planer': [
    ["Der Planer prüft, wer bei dir auf genug Einsätze kommt. Importiere dafür deinen Kader.", "Der Planer prüft, wer bei dir auf genug Einsätze kommt. Dein Verein wurde im Spiel aber nicht erkannt."],
    ["knopf('Zum Import'", "knopf('Zu den Daten'"]
  ],
  '18-kaderplan': [
    ["tiefer als alle importierten Ligen", "tiefer als alle Ligen im Vergleich"],
    ["Für die Vertragsübersicht fehlt die Spalte „Vertragsende“ in deinem Kaderimport.", "Für die Vertragsübersicht fehlen die Vertragsenden."]
  ],
  '19-verhandeln': [
    ["Dafür brauche ich zwei Marktimporte mit mindestens fünf Monaten Abstand im Spiel, am besten einem Jahr. ' + (BRUECKE ? 'Klicke dann einfach wieder auf „Aus dem Spiel laden“.' : 'Exportiere einfach dieselbe Spielersuche später noch einmal.') + '", "Dafür brauche ich zwei geladene Stände mit mindestens fünf Monaten Abstand im Spiel, am besten einem Jahr. Lade also einfach ab und zu neu."],
    ["' bewertbare Spieler stehen in beiden Marktimporten, nötig sind '", "' bewertbare Spieler gibt es in beiden Ständen, nötig sind '"],
    [". Verwende im FM jedes Mal dieselbe große Spielersuche.", "."],
    ["Ich habe deine Importe verglichen, aber", "Ich habe deine Stände verglichen, aber"],
    ["Ich habe mich auf den alten Import zurückversetzt, die Marktwerte vorhergesagt und mit dem späteren Import verglichen.", "Ich habe mich auf den alten Stand zurückversetzt, die Marktwerte vorhergesagt und mit dem späteren Stand verglichen."],
    ["Spieler, die im zweiten Import fehlen, zählen nicht mit. Filtert deine Suche nach Marktwert, verfälscht das das Ergebnis.", "Spieler, die im zweiten Stand fehlen, zählen nicht mit."]
  ]
};
