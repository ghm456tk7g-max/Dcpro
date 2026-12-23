# FM27 Transferbüro

Transfer-Programm für den Football Manager 27: Spieler billig kaufen, entwickeln, teuer verkaufen. Alles steckt in einer einzigen Datei: **`FM27-Transfer.html`**. Doppelklick genügt. Es braucht kein Internet und keine Installation.

> **Neu:** [ScoutIQ 2.0](../scoutiq) liest die Spieler selbst aus dem laufenden Spiel und enthält dasselbe Bewertungsmodell. Diese Datei hier bleibt für alle, die Tabellen importieren.

## So startest du

1. `FM27-Transfer.html` per Doppelklick öffnen (Chrome, Edge, Firefox oder Safari).
2. Zum Ausprobieren auf **Testdaten laden** klicken. Alle erfundenen Spieler tragen ein **(T)** im Namen.
3. Für echte Daten: im FM zwei Tabellen exportieren und ins Fenster ziehen.
   - deinen **Kader** als „Mein Verein“
   - eine große **Spielersuche** als „Markt“, am besten 2.000 Spieler oder mehr, 16 bis 32 Jahre alt, aus mehreren Ligen
4. Unter **Einstellungen** Budget, Gehaltsbudget, Formation und Grenzen eintragen.

## Direkt aus dem Spiel laden (Windows)

Mit **`Transferbuero.exe`** holt sich das Programm die Daten selbst, ohne Export und ohne Dateien. Ausgelesen wird das Spiel von **ScoutIQ**, einem eigenen Programm, das hier nicht enthalten ist.

1. `Transferbuero.exe` und `ScoutIQ_FM27.exe` in denselben Ordner legen.
2. Football Manager 27 starten und den Spielstand laden.
3. `Transferbuero.exe` doppelklicken und auf **Aus dem Spiel laden** klicken.

Kader, Markt, Verein, Liga und Spieldatum kommen automatisch. ScoutIQ startet dafür unsichtbar und wird danach wieder beendet. Läuft es schon, wird es mitbenutzt.

- **Umfang:** Im Spiel sind meist über 50.000 Spieler. Übernommen werden die 20.000 besten, aus jedem Jahrgang derselbe Anteil. Unter **Daten** lässt sich das ändern.
- **Mehrmals laden:** Am selben Spieltag ersetzt der neue Stand den alten. Vom Markt bleibt ein Stand je zwei Monate Spielzeit, vom Kader jeder.
- **Bisherige Daten mitnehmen:** In der HTML-Datei **Sicherung speichern**, in Transferbuero.exe **Sicherung laden**. Beide speichern getrennt.
- **Attribute:** ScoutIQ liest die genauen Werte, auch bei Spielern, die du im Spiel noch nicht gescoutet hast.
- **CSV aus ScoutIQ:** Auch die Datei aus ScoutIQ (**World Scout → CSV exportieren**) lässt sich hier importieren. Kader und Markt werden getrennt. Attribute stehen nicht darin.

## Was es kann

| Bereich | Funktionen |
|---|---|
| Kaufen | Rangliste mit Kaufcheck, Einkaufsplaner, Merkliste, Scouting, Bester für die Position, Ablösefrei-Radar, Ligen-Vergleich |
| Verkaufen | Verkaufsstatus mit Mindest- und Wunschpreis, Leih-Check, Kaderplan für drei Jahre |
| Spielerblatt | Urteil mit Gründen, Rechnung zum Durchspielen, Verhandlungshilfe (Raten, Bonus, Weiterverkauf), Wertkurve, Rollenprofil |
| Kader, Handelsbuch, Modell | Graphen, Gewinn je Spieler, Prognose gegen Wirklichkeit, gelernte Werte |

**So lernt das Programm aus deinem Spielstand:** Exportiere dieselbe große Spielersuche etwa ein Jahr später im Spiel noch einmal, mindestens aber fünf Monate später, und importiere sie wieder als „Markt“. Alte Importe nicht löschen. Das Programm vergleicht dann seine Vorhersage mit der Wirklichkeit und passt sich an. Was es gelernt hat, steht unter **Modell**. Filtere die Suche nicht nach Marktwert, das verfälscht das Ergebnis.

Die Daten liegen nur in deinem Browser. Unter **Daten → Sicherung speichern** bekommst du eine Datei als Sicherung.

## Tabellen aus dem FM27 holen

Der FM27 hat keinen eingebauten Export. Dafür gibt es kostenlose Plugins aus der Community, zum Beispiel [FM View Exporter](https://github.com/ElectroHugin/FM-View-Exporter), [FM27 Exporter](https://www.fmscout.com/a-fm27-exporter.html) oder für den Mac [fm27-player-export-macos](https://github.com/oeknudsen/fm27-player-export-macos). Sie speichern die gerade sichtbare Tabelle als CSV oder HTML. Es werden nur eingeblendete Spalten exportiert.

**Import mit einem Klick:** Der Knopf **Import** steht oben auf jeder Seite. In Chrome und Edge am PC kannst du unter **Daten → Export-Ordner verbinden** einmal den Ordner wählen, in dem deine Exporte landen (Unterordner eine Ebene tief zählen mit). Danach zeigt der Knopf, wie viele neue Dateien da sind, und lädt sie. Kader und Markt trennt er anhand der Vereinsspalte. Jedes andere Programm, das CSV- oder HTML-Tabellen in diesen Ordner schreibt, funktioniert genauso. Direkt ins laufende Spiel greifen kann eine Browser-Datei nicht.

Deutsche und englische Spaltennamen werden automatisch erkannt. Unbekannte Spalten ordnest du beim Import von Hand zu, das Programm merkt sich das.

## Welche Spalten du brauchst

| Wichtigkeit | Spalten |
|---|---|
| Unverzichtbar | Name, Alter oder Geburtsdatum, Position, Verein, Liga, Marktwert, Minuten oder Einsätze |
| Sehr wichtig | Eindeutige ID, Gehalt, Vertragsende |
| Statistik Feldspieler (je 90 Minuten) | Durchschnittsnote, Tore, xG, Vorlagen, xA, Schlüsselpässe, kreierte Chancen, Dribblings, progressive Pässe, Passquote, Flanken, Tacklings, Tacklingquote, abgefangene Bälle, Ballgewinne, Ballverluste, Kopfballquote, Pressing |
| Statistik Torhüter | Verhinderte Tore (xG), Paradenquote, Gegentore, zu null, Passquote |
| Attribute | alle sichtbaren, auch als Spanne wie 9-11 |
| Hilfreich | Preisforderung, Ausstiegsklausel, Gehaltsforderung, Verletzungsrisiko, Geliehen von |
| Nicht nötig | CA und PA |

## Annahmen im Modell

Der echte Marktalgorithmus des FM ist nicht öffentlich. Die vollständige Liste der Annahmen steht im Programm unter **Modell**. Die wichtigsten:

- Ligafaktoren sind geschätzt und änderbar (Premier League = 1,00).
- Der Marktwert aus dem FM gilt als Maßstab für echte Preise.
- Rollengewichte sind nach Fußballverstand festgelegt, nicht aus dem Spielcode.
- Ein Spieler hält seinen Rang im Jahrgang fast und entwickelt sich nur mit Spielzeit.
- Zu billige und zu teure Spieler nähern sich realistisch um 40 % pro Jahr dem fairen Wert. Nach dem zweiten Marktimport gilt der Wert aus deinem Spielstand.
- Handgeld, Berater, Weiterverkauf und Aufschläge sind Prozentsätze aus den Einstellungen.
- Der Einkaufsplaner rechnet geplante Verkäufe mit dem Mindestpreis. Verliehene Spieler kommen auf 80 % der Minuten. Im Kaderplan gilt ein Spieler mit 31 als zu alt.
- Die Prognose vergleicht verschiedene Spieler verschiedenen Alters, nicht dieselben Spieler über Jahre.

## Für Entwickler

- `src/` enthält den Quelltext, `node bauen.js` macht daraus `FM27-Transfer.html`.
- `node beispiele.js` erzeugt die erfundenen Dateien in `beispieldaten/`.
- `node tests/rechnen.js` prüft Lesen und Rechnen, `node tests/plaene.js` Lernen, Planer und Merkliste, `node tests/browser.js` bedient die fertige Datei in Chromium (braucht Playwright).
- `sh bruecke/bauen.sh` baut `Transferbuero.exe` (braucht Go). `node tests/spiel.js` prüft sie mit einer ScoutIQ-Attrappe und erfundenen Spielern.
- `Transferbuero.exe` ist nur auf dem eigenen PC erreichbar (127.0.0.1, fester Port 8747) und liest selbst nichts aus dem Spiel. Der Port muss gleich bleiben, sonst findet der Browser die gespeicherten Daten nicht wieder.
