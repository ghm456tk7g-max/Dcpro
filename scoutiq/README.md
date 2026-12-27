# ScoutIQ 2.13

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
| Start | Beste Käufe, dringende Verkäufe, auslaufende Verträge, neue Treffer, junge Aufsteiger, rund ums Saisonende der Saisonabschluss |
| Fahrplan | Alles, was ansteht, mit Datum im Spiel: Verträge, Verkäufe, Leihen, ablösefreie Spieler von der Merkliste. Abhaken, ausblenden, eigene Aufgaben dazuschreiben |
| Nachrichten | Was sich seit dem letzten Laden getan hat: Vereinswechsel, Marktwerte und Verträge, für deine Leute, deine Liga oder die ganze Welt |
| Scout | Alle Spieler im Spiel. Filter nach Position auf dem Spielfeld, Rolle, Alter, Geld, Vertrag, Liga, Nation und eigenen Regeln für jede Statistik und jedes Attribut. Tabelle, Karten, Grafik, Bestenlisten, CSV |
| Leistungsrad | Ein buntes Kreisbild zeigt, worin ein Spieler gut ist: je größer das Stück, desto besser sein Rang auf der Position. Beim Spieler, im Vergleich, auf der Spielerkarte und als Karten im Scout und in der Merkliste. Ähnliche Spieler findest du auch nach Statistik |
| Views | Die acht Moneyball-Ansichten (Scouting, Sturm, Kreativ, Mittelfeld, Abwehr, Torwart, Verträge, Kader) mit einem Klick. Dieselben acht kopiert ScoutIQ auf Wunsch auch in den Ordner des Spiels |
| Diagramme | Zwei Werte gegeneinander oder die besten 20 bei einem Wert. Merken, wieder öffnen, jede Grafik als Bild speichern |
| Talente | Wunderkind-Finder für alle bis 21, neue Gesichter seit dem letzten Laden, wann die eigenen Talente so weit sind, Talentschmieden (Vereine, Ligen, Nationen) und die Traumelf für dein Budget |
| Suche in Worten | Oben ins Suchfeld schreiben, zum Beispiel „schneller Linksaußen unter 21 bis 2 Mio.“. Was ScoutIQ nicht versteht, sagt es dazu |
| Suchen | Suche speichern. Nach jedem Laden zeigt ScoutIQ, wer neu dazugekommen ist |
| Kaufen | Kaufcheck (KAUFEN, BEOBACHTEN, FINGER WEG) mit Maximalgebot, Schnäppchen mit Verkaufsgründen, Einkaufsplaner, Bester für die Position, Ablösefrei-Radar, Ligen-Vergleich |
| Marktpreise | Was gleiche Leistung je Alter und Position kostet, und in welchem Alter sich Einstieg und Verkauf lohnen |
| Merkliste | Ordner, Status, Notiz und Zielpreis. Nach jedem Laden steht da, was sich geändert hat |
| Verkaufen | JETZT VERKAUFEN, HALTEN oder ERST VERLÄNGERN mit Mindest- und Wunschpreis, Nachfolger, Leih-Check |
| Käufer finden | Welche Vereine einen deiner Spieler brauchen und bezahlen können, und warum |
| Mein Verein | Kader, Entwicklung seit dem letzten Jahr, Kaderplan für drei Jahre |
| Kader-Export | **Mein Verein → Kader → Kader als CSV**: eine Zeile je Spieler mit Saisondaten und allen sichtbaren Attributen, passend für Excel. Die Datei landet im Ordner `exports` neben der EXE |
| Taktik | **Mein Verein → Taktik**: die beste 4-2-3-1 aus dem eigenen Kader, mit Rollen mit und ohne Ball. Die Statistik entscheidet, wer spielt, die Attribute entscheiden die Rolle, umschaltbar auf „Beides“ oder nur Attribute. Spieler festsetzen oder ausfallen lassen, Rollen ändern, jeden Rang aufschlüsseln, Schwachstellen direkt im Scout suchen |
| Spielweise | **Mein Verein → Taktik → Spielweise**: alle 27 Teamanweisungen aus FM27 und die Grundausrichtung, mit den Namen und Gruppen aus dem Spiel. Einmal eintragen, was dort eingestellt ist (Vorlage „Vertikales Tiki-Taka“), dann nennt ScoutIQ nur noch die Änderungen, höchstens sechs auf einmal, jede mit Grund. Grundlage sind die Stärken der Elf im Vergleich mit den Vereinen der eigenen Liga, die Statistik führt. Umschaltbar auf den Hürzeler-Stil mit der Liste, wer dafür noch nicht passt. Warnt, wenn sich Anweisungen beißen |
| Passende Spieler | **Mein Verein → Taktik → Passende Spieler**: für die schwächsten Plätze der Elf je bis zu fünf Spieler, die besser sind, zur Spielweise passen und ins Budget passen. Es zählen der Rang auf dem Platz (50 %), was die Spielweise dort verlangt (30 %) und der erwartete Gewinn beim Verkauf (20 %). Ein Klick zeigt den Rechenweg, den Vergleich mit dem eigenen Spieler und wo die Elf mit ihm in der Liga stünde. Zahlen aus schwächeren Ligen zählen weniger. Die Gewichte sind Annahmen von ScoutIQ |
| Moneyball | **Kaufen → Moneyball**: Wer spielt stark und kostet wenig? Nur die Statistik der Saison, keine Attribute. Verglichen werden alle Spieler im Spielstand ab 450 Minuten auf ihrer stärksten Position, auch die, die in der Rangliste fehlen. Sortiert nach dem Abstand zwischen Leistung und Marktwert, mit Filtern für Position, Alter, Marktwert, Liga und Merkliste. Ein Klick zeigt die Zahlen und was Spieler mit ähnlicher Leistung kosten |
| Kader-Info | Bestenlisten im Kader, Alter und Leistung gegen Minuten, alle Verträge Saison für Saison mit Gehaltssumme, Nationen |
| Saisonabschluss | Ein Zeugnis für jeden Spieler: Statistiken der Saison, Rang in der Liga und ein Vorschlag: HALTEN, VERKAUFEN oder NEU BESETZEN, dann gleich mit Nachfolgern. Deine eigene Entscheidung geht vor |
| Gehalts-Check | Wer mehr oder weniger verdient als ähnliche Spieler, und wie viel du bei einer Verlängerung bieten solltest |
| Planspiel | Zu- und Abgänge ausprobieren: Was machen sie mit Geld, Gehältern und erster Elf? |
| Training | Mannschaft: elf Bereiche im Vergleich mit der Liga. Einzeln: welche drei Attribute jedem Spieler in seiner Rolle am meisten bringen. Standards: wer schießt |
| Umschulung | Wer aus dem Kader oder vom Markt eine andere Position lernen könnte |
| Rollen | 70 Rollen mit änderbaren Gewichten, dazu eigene |
| Vergleich | Bis zu vier Spieler nebeneinander. Blind-Scouting: zwei Spieler ohne Namen, du wählst, danach löst ScoutIQ auf. Tippspiel: Steigt oder fällt der Marktwert? Du gegen ScoutIQ |
| Scoutbericht | Ein Spieler in ganzen Sätzen, zum Kopieren oder Drucken |
| Spielerkarte | Das Wichtigste zu einem Spieler auf einem Bild, zum Speichern und Teilen |
| Handelsbuch | Gewinn je Spieler, Prognose gegen Wirklichkeit. Zu- und Abgänge erkennt ScoutIQ selbst, nur die Ablöse trägst du ein. Dazu die Chronik deines Vereins und 19 Erfolge |
| Modell | Wie gerechnet wird, welche Annahmen darin stecken und was das Modell aus deinem Spielstand gelernt hat |
| Vereinsfarbe | Dunkel oder hell, dazu die Farbe deines Vereins, für jeden Spielstand eine eigene |
| Experten-Modus | Blendet Attribute aus und alles, was aus ihnen gerechnet ist. Du scoutest nur mit Statistik. Auf Wunsch rechnet auch das Modell ohne Attribute |
| Im Spiel | Ein eigenes Fenster direkt im Football Manager (**F7**): Zeig mit der Maus auf einen Spieler, und du siehst seine Bewertung. Dazu Kader, Käufe, Talente und Merkliste. Braucht BepInEx, das kommt zum Beispiel mit dem WTS Skin |
| Rückblick | ScoutIQ versetzt sich auf einen alten Stand zurück und zeigt, was aus seinen Empfehlungen geworden wäre, auch die Fehler |

Eine Gegneranalyse gibt es bewusst nicht.

## Gut zu wissen

- **ScoutIQ lädt von selbst.** Ist im Spiel eine Woche vergangen, liest es neu, sobald du kurz nichts anklickst. Den Abstand änderst du in den Einstellungen, dort lässt es sich auch abschalten. Bei einem anderen Spielstand lädt es nie von selbst.
- **Öfter laden lohnt sich.** Jeder Stand bleibt gespeichert, daraus entstehen Verlauf und Entwicklung. Liegen zwei Stände mindestens fünf Monate auseinander, prüft das Modell seine Vorhersage und passt sich an. Zu dichte Stände räumt ScoutIQ selbst weg.
- **Mehrere Spielstände** haben getrennte Daten. ScoutIQ erkennt den Wechsel und fragt im Zweifel nach.
- **Nichts ist erfunden.** Was das Spiel nicht hergibt, steht als „–“ da und senkt die Datensicherheit. CA und PA liest ScoutIQ nicht.
- **Attribute** sind die genauen Werte, auch bei Spielern, die du im Spiel noch nicht gescoutet hast.
- **Beträge** rechnet das Spiel in Pfund. ScoutIQ nimmt 1,15 € je Pfund, änderbar in den Einstellungen.
- **Deine Daten** liegen in `%LOCALAPPDATA%\ScoutIQ 2`. Liegt neben der EXE ein Ordner `ScoutIQ-Daten`, nimmt ScoutIQ diesen, zum Beispiel auf einem USB-Stick. Von allem außer den Spielern entsteht jeden Tag eine Kopie.
- **Neue Version:** Einfach die neue `ScoutIQ.exe` starten. Läuft im Hintergrund noch eine ältere, beendet die neue sie und übernimmt. Nur während die alte gerade lädt, wartet sie nicht: Dann ScoutIQ danach noch einmal starten.
- **Umzug von ScoutIQ 1:** ScoutIQ findet die alten Daten meist selbst und bietet die Übernahme an. Sonst unter **Daten → Aus dem alten ScoutIQ übernehmen**. Es kommen Shortlist, Ordner, Notizen, Suchen, Diagramme und geänderte Rollen mit. Die alten Dateien bleiben unverändert.
- **Umzug aus dem Transferbüro:** Die Sicherung lädst du unter **Daten → Sicherung laden**.
- **ScoutIQ im Spiel:** **Daten → Ins Spiel einbauen**, das Spiel neu starten, dann öffnet **F7** das Fenster. ScoutIQ legt dafür eine einzige Datei nach `BepInEx\plugins\ScoutIQ` und fasst den Skin und den Spielstand nicht an. „Wieder ausbauen“ nimmt sie weg. Mehr dazu in [`scoutiq-im-spiel`](../scoutiq-im-spiel).
- **Kader-Export:** UTF-8 mit BOM, Semikolon, Komma als Dezimalzeichen. Es zählt der zuletzt geladene Stand. Einsätze sind Startelf plus Einwechslungen in den Spielen, die in den Einstellungen gewählt sind. Verliehene sind dabei, die Jugend nicht. Die zweite Mannschaft lässt sich mit einem Haken weglassen. 0 heißt: Das Spiel zählt noch keinen Einsatz. Leer heißt: ScoutIQ findet keinen Wert. Die Attribute heißen wie im deutschen FM27. Torwart-Werte stehen nur bei Torhütern, dafür fehlen dort die Technik-Werte, die das Spiel bei ihnen nicht zeigt. Jeder Export ist eine neue Datei.
- **Fitness und Verletzung** sind im Export noch leer, weil nicht bekannt ist, wo das Spiel sie ablegt. Unter **Daten → Fitness und Verletzung finden** trägst du die Verletzten ein, alle anderen gelten als gesund. ScoutIQ sucht dann passende Stellen, liest dabei nur und speichert eine Messdatei in `exports`. Übernommen wird davon nichts von selbst.
- **Views im Spiel:** **Daten → Views ins Spiel kopieren**, dann im Spiel in der Spielersuche über der Tabelle auf den Namen der Ansicht klicken und **Ansicht laden** wählen. „MB Kader“ gehört in den Kader. Vorhandene Dateien überschreibt ScoutIQ nie.

## So rechnet der Wunderkind-Finder

Das verborgene Potenzial liest ScoutIQ nicht. Der Talentwert ist eine Schätzung aus dem, was zu sehen ist.

- **Platz im Jahrgang (60 %):** Eignung in der besten Rolle, verglichen mit allen Gleichaltrigen auf derselben Position. Wunderkind heißt Platz 1 bis 5 und höchstens 5 % des Jahrgangs, großes Talent Platz 1 bis 25 und höchstens 15 %, Talent Platz 1 bis 100 und höchstens 40 %.
- **Fortschritt (15 %)** seit einem Stand, der mindestens 60 Tage alt ist, **Spielpraxis (15 %)** und **Zielstrebigkeit (10 %)**. Fehlt etwas, zählt der Rest mehr und die Datensicherheit sinkt. Alle Gewichte sind änderbar.
- **Prognose bis 24:** Was können heute die 23- bis 25-Jährigen auf seinem Platz? Annahme: Sein Platz verdoppelt sich im vorsichtigen Fall jedes Jahr, im realistischen alle drei Jahre, im optimistischen hält er ihn. Liegt ein Stand rund ein Jahr zurück, misst ScoutIQ das im eigenen Spielstand nach.
- **Schnäppchen** brauchen mindestens zwei Gründe: Vertrag endet in zwölf Monaten, weniger als 35 % der Minuten des Meistgespielten, bessere Attribute als der Stammspieler, hohes Gehalt auf der Bank, voller Kader auf der Position, Marktwert mindestens 20 % unter dem fairen Wert.

## So entscheidet der Saisonabschluss

- **Wann laden?** Nach dem letzten Spieltag, bevor die neue Saison beginnt. Danach fängt die Statistik im Spiel wieder bei 0 an. ScoutIQ merkt das und nimmt dann den letzten Stand der alten Saison.
- **Saisonwertung:** Mittel seiner Ränge in den wichtigen Statistiken seiner Position, bei wenig Spielzeit zur Mitte gezogen, dann verglichen mit allen auf dieser Position in seiner Liga. Sie gilt ab 450 Minuten und nur, wenn mindestens die Hälfte dieser Statistiken bekannt ist.
- **Wer gehen soll:** Wer im Verkaufsstatus auf JETZT VERKAUFEN steht. Dazu kommt, wer ab 23 Jahren unter 20 % der Minuten bleibt, nicht zur ersten Elf gehört und kaum noch wertvoller wird.
- **VERKAUFEN oder NEU BESETZEN:** ScoutIQ stellt die erste Elf ohne ihn und ohne alle anderen Abgänge auf. Fehlt jemand oder verliert sie mindestens 10 Leistungspunkte, muss der Platz neu besetzt werden. Das gilt auch, wenn ein Stammspieler ab 22 Jahren zu den schwächsten 25 % gehört und jemand bezahlbar ist, der mindestens 8 Punkte besser ist.

## So rechnen Marktpreise, Rückblick und Tippspiel

- **Marktpreise:** Die Linie kommt aus demselben Modell wie der faire Wert, für deine Liga und drei Jahre Vertrag. Sie vergleicht heutige Spieler verschiedenen Alters und ist keine Vorhersage für einen einzelnen Spieler.
- **Rückblick:** ScoutIQ bewertet alle Spieler noch einmal, nur mit dem Wissen von damals. Was das Modell seitdem gelernt hat, bleibt draußen. Es gelten Budget und Regeln von heute. Gewinn heißt: gekauft zum voraussichtlichen Preis von damals mit allen Nebenkosten, verkauft zum Marktwert von heute. Wer heute keinen Marktwert hat, zählt nicht mit und wird genannt.
- **Tippspiel:** Zehn Spieler je Stand. Aufgelöst wird mit dem ersten Stand, der mindestens 90 Tage später liegt. Unter 1 % Veränderung zählt der Tipp nicht. ScoutIQ tippt nach seiner realistischen Prognose für ein Jahr.

## So rechnen Leistungsrad und Kader-Info

- **Leistungsrad:** Jedes Stück ist der Prozentrang in einer Statistik, verglichen mit allen auf derselben Position ab 450 Minuten. Blau ab 90, Grün ab 65, Gelb ab 35, sonst Rot. Verglichen wird mit allen Ligen oder nur mit der eigenen. Die Stärke der Liga ist nicht eingerechnet: Ein Rang von 90 in einer schwachen Liga ist weniger wert.
- **Beste Jahre:** Angenommen sind 24 bis 29 Jahre.
- **Verträge Saison für Saison:** Eine Saison geht hier von Juli bis Juni. Gezählt wird das heutige Gehalt, solange der Vertrag läuft. Verlängerungen und Zugänge sind nicht eingeplant.
- **Vereinsfarbe:** ScoutIQ liest sie nicht aus dem Spiel, du wählst sie selbst. Ist sie zu hell oder zu dunkel für Schrift und Knöpfe, nimmt ScoutIQ dort einen lesbaren Ton davon.
- **Experten-Modus:** Er blendet nur aus. Das Modell rechnet weiter mit Attributen, bis du auch das abschaltest.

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
| `views/` | Die acht Views als Dateien für das Spiel |
| `imspiel/` | Das fertige Plugin, gebaut aus [`../scoutiq-im-spiel`](../scoutiq-im-spiel). `imspiel.go` ist die Brücke dorthin |
| `export.go`, `spiel/messung.go` | Export-Ordner und die Suche nach Fitness und Verletzung. Die Kader-Daten selbst liefert `kaderDaten()` in `web/src/68-export.js`, auch für spätere Auswertungen |
| `web/` | Oberfläche. `bauen.js` fügt sie mit dem Bewertungsmodell aus `../fm27-transfer/src` zusammen |
| `attrappe/` | Künstliches Spiel für Tests, auch als Windows-Programm |
| `symbol/` | Programmsymbol und Versionsangaben |
| `tests/` | `node tests/alle.js` prüft die Oberfläche in Chromium (braucht Playwright), `go test ./...` den Rest |

## Lizenz

GNU General Public License, Version 3 oder neuer, ohne Gewähr. Siehe [LICENSE](LICENSE). Der Quelltext ist neu geschrieben. Wo die Werte im Speicher stehen, ist aus **ScoutIQ 1.6** und **FMMT 27** bekannt, beide ebenfalls unter der GPL. ScoutIQ ist kein Produkt von Sports Interactive oder SEGA.
