# FM27 Transferbüro

Transfer-Programm für den Football Manager 27: Spieler billig kaufen, entwickeln, teuer verkaufen. Alles steckt in einer einzigen Datei: **`FM27-Transfer.html`**. Doppelklick genügt. Es braucht kein Internet und keine Installation.

## So startest du

1. `FM27-Transfer.html` per Doppelklick öffnen (Chrome, Edge, Firefox oder Safari).
2. Zum Ausprobieren auf **Testdaten laden** klicken. Alle erfundenen Spieler tragen ein **(T)** im Namen.
3. Für echte Daten: im FM zwei Tabellen exportieren und ins Fenster ziehen.
   - deinen **Kader** als „Mein Verein“
   - eine große **Spielersuche** als „Markt“, am besten 2.000 Spieler oder mehr, 16 bis 32 Jahre alt, aus mehreren Ligen
4. Unter **Einstellungen** Budget, Gehaltsbudget, Formation und Grenzen eintragen.

Die Daten liegen nur in deinem Browser. Unter **Daten → Sicherung speichern** bekommst du eine Datei als Sicherung.

## Tabellen aus dem FM27 holen

Der FM27 hat keinen eingebauten Export. Dafür gibt es kostenlose Plugins aus der Community, zum Beispiel [FM View Exporter](https://github.com/ElectroHugin/FM-View-Exporter), [FM27 Exporter](https://www.fmscout.com/a-fm27-exporter.html) oder für den Mac [fm27-player-export-macos](https://github.com/oeknudsen/fm27-player-export-macos). Sie speichern die gerade sichtbare Tabelle als CSV oder HTML. Es werden nur eingeblendete Spalten exportiert.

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
- Zu billige und zu teure Spieler nähern sich realistisch um 40 % pro Jahr dem fairen Wert.
- Handgeld, Berater, Weiterverkauf und Aufschläge sind Prozentsätze aus den Einstellungen.
- Die Prognose vergleicht verschiedene Spieler verschiedenen Alters, nicht dieselben Spieler über Jahre.

## Für Entwickler

- `src/` enthält den Quelltext, `node bauen.js` macht daraus `FM27-Transfer.html`.
- `node beispiele.js` erzeugt die erfundenen Dateien in `beispieldaten/`.
- `node tests/rechnen.js` prüft Lesen und Rechnen, `node tests/browser.js` bedient die fertige Datei in Chromium (braucht Playwright).
