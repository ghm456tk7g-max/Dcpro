# ScoutIQ 2.0

Scouting und Transfers für den **Football Manager 27** unter Windows. ScoutIQ liest alle Spieler direkt aus dem laufenden Spiel, findet die passenden und rechnet aus, welcher Kauf und welcher Verkauf sich lohnt. Es ist eine einzige Datei: **`ScoutIQ.exe`**. Keine Installation, kein Internet, kein Export.

## So startest du

1. Football Manager 27 starten und den Spielstand laden.
2. `ScoutIQ.exe` doppelklicken. Es öffnet sich ein eigenes Fenster.
3. Auf **Aus dem Spiel laden** klicken.
4. Unter **Einstellungen** Transferbudget, Gehaltsbudget und Formation eintragen. Diese drei liest ScoutIQ nicht aus.

Windows warnt beim ersten Start, weil die Datei nicht signiert ist: **Weitere Informationen → Trotzdem ausführen**.

## Was es kann

| Bereich | Inhalt |
|---|---|
| Start | Beste Käufe, dringende Verkäufe, auslaufende Verträge, neue Treffer, junge Aufsteiger |
| Scout | Alle Spieler im Spiel. Filter nach Position auf dem Spielfeld, Rolle, Alter, Geld, Vertrag, Liga, Nation und eigenen Regeln für jede Statistik und jedes Attribut. Tabelle, Grafik, Bestenlisten, CSV |
| Suchen | Suche speichern. Nach jedem Laden zeigt ScoutIQ, wer neu dazugekommen ist |
| Kaufen | Kaufcheck (KAUFEN, BEOBACHTEN, FINGER WEG) mit Maximalgebot, Einkaufsplaner, Bester für die Position, Ablösefrei-Radar, Ligen-Vergleich, Merkliste |
| Verkaufen | JETZT VERKAUFEN, HALTEN oder ERST VERLÄNGERN mit Mindest- und Wunschpreis, Nachfolger, Leih-Check |
| Mein Verein | Kader, Entwicklung seit dem letzten Jahr, Kaderplan für drei Jahre |
| Vergleich | Bis zu vier Spieler nebeneinander |
| Handelsbuch | Gewinn je Spieler, Prognose gegen Wirklichkeit. Zu- und Abgänge erkennt ScoutIQ selbst, nur die Ablöse trägst du ein |
| Modell | Wie gerechnet wird, welche Annahmen darin stecken und was das Modell aus deinem Spielstand gelernt hat |

Eine Gegneranalyse oder Taktik gibt es bewusst nicht.

## Gut zu wissen

- **Öfter laden lohnt sich.** Jeder Stand bleibt gespeichert, daraus entstehen Verlauf und Entwicklung. Liegen zwei Stände mindestens fünf Monate auseinander, prüft das Modell seine Vorhersage und passt sich an. Zu dichte Stände räumt ScoutIQ selbst weg.
- **Mehrere Spielstände** haben getrennte Daten. ScoutIQ erkennt den Wechsel und fragt im Zweifel nach.
- **Nichts ist erfunden.** Was das Spiel nicht hergibt, steht als „–“ da und senkt die Datensicherheit. CA und PA liest ScoutIQ nicht.
- **Attribute** sind die genauen Werte, auch bei Spielern, die du im Spiel noch nicht gescoutet hast.
- **Beträge** rechnet das Spiel in Pfund. ScoutIQ nimmt 1,15 € je Pfund, änderbar in den Einstellungen.
- **Deine Daten** liegen in `%LOCALAPPDATA%\ScoutIQ 2`. Liegt neben der EXE ein Ordner `ScoutIQ-Daten`, nimmt ScoutIQ diesen, zum Beispiel auf einem USB-Stick. Von allem außer den Spielern entsteht jeden Tag eine Kopie.
- **Umzug:** Eine Sicherung aus dem Transferbüro lädst du unter **Daten → Sicherung laden**.

## Grenzen

- Nur Windows und nur Football Manager 27, kein FM26. Wer Tabellen importieren möchte, nimmt [`FM27-Transfer.html`](../fm27-transfer).
- Ändert ein Update das Spiel, können die gelesenen Werte falsch sein. Deshalb prüft ScoutIQ nach jedem Lesen, ob alles zusammenpasst, und zeigt unstimmige Daten gar nicht erst an.
- Der Transfermarkt des Spiels ist nicht öffentlich. Alle Preise und Prognosen sind Schätzungen aus vergleichbaren Spielern.

## Für Entwickler

`sh bauen.sh` baut `ScoutIQ.exe` (Go 1.25 oder neuer und Node, keine weiteren Pakete).

| Ordner | Inhalt |
|---|---|
| `spiel/` | Liest den Arbeitsspeicher. Alle Adressen stehen in `aufbau.go` |
| `*.go` | Lokaler Dienst auf 127.0.0.1 mit Schlüssel, Ablage, Fenster |
| `web/` | Oberfläche. `bauen.js` fügt sie mit dem Bewertungsmodell aus `../fm27-transfer/src` zusammen |
| `attrappe/` | Künstliches Spiel für Tests, auch als Windows-Programm |
| `symbol/` | Programmsymbol und Versionsangaben |
| `tests/` | `node tests/alle.js` prüft die Oberfläche in Chromium (braucht Playwright), `go test ./...` den Rest |

## Lizenz

GNU General Public License, Version 3 oder neuer, ohne Gewähr. Siehe [LICENSE](LICENSE). Der Quelltext ist neu geschrieben. Wo die Werte im Speicher stehen, ist aus **ScoutIQ 1.6** und **FMMT 27** bekannt, beide ebenfalls unter der GPL. ScoutIQ ist kein Produkt von Sports Interactive oder SEGA.
