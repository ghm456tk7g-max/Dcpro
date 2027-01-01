# 🎯 DartTrainer – lokales 3-Kamera Dart-Tracking & Training

Reine Trainings-, Analyse- und Statistik-Software für zu Hause. Der Gegner bist immer du selbst: kleine Ziele, Level, Sterne und
Abzeichen statt Terminen und Vorgaben.
Kein Online-Portal, keine Cloud: Alle Daten bleiben auf deinem PC.

## Dein Tag mit DartTrainer

1. **Heute** öffnen: dein Level, der Plan für heute mit je einem **Wert zum Schlagen**, Kalender, Schwerpunkt des Coaches.
2. Beim ersten Block auf **Starten** klicken und werfen. Erledigtes hakt das Programm selbst ab.
3. Neue Sterne, Abzeichen, Rekorde und Level werden groß eingeblendet. Speichern musst du nichts.

## Was dich besser werden lässt

- **Level** nach deinem X01-Average, alle 3 Punkte eins: Starter I–III (ab 26), Bronze (ab 35), Silber (ab 44), Gold
  (ab 53), Platin (ab 62), Diamant (ab 71), Meister (ab 80) und ganz oben Q-School-Niveau (ab 90).
  - Dein Stand ist der Average deiner letzten rund 800 Darts im 501 Double Out (etwa 20 Legs). Ein einzelnes Leg schwankt
    viel zu stark, um etwas auszusagen.
  - Das Startlevel steht nach 120 Darts (etwa 3 Legs). Bis 800 Darts zählt deine eigene Angabe (Voreinstellung Ø 35) mit.
  - Ein neues Level ist geschafft, wenn du es drei Trainingstage hältst. Danach bleibt es dir.
- **Sterne** ⭐ gibt es, wenn du in einer Übung deinen eigenen Schnitt der letzten 10 Ergebnisse schlägst – höchstens einen
  pro Übung und Tag. Der Wert zum Schlagen steht im Plan und beim Werfen auf dem Bildschirm.
- **16 Abzeichen** in zusammen 150 Stufen: Hunderter, höchstes Finish, schnellstes Leg, stärkster besiegter Bot,
  Trainingswochen und mehr. Die ersten Stufen schaffst du am ersten Tag.
- **Gegner auf deinem Niveau:** Im „Kräftemessen“ wartet ein Bot, der etwas stärker ist als der stärkste, den du besiegt
  hast. Im **Turnier** (Viertelfinale bis Finale, Best of 3) geht es um einen Pokal.
- **Tagesplan** nach deinem Average, den schwächsten wichtigen Doppeln und deiner Zeit (Voreinstellung 4 Tage pro Woche,
  45 Minuten; änderbar unter „Level & Erfolge“):
  - unter Ø 45: das ganze 20er- und 19er-Feld, Finish-Leiter, einzelne Doppel, viel X01
  - ab Ø 45: dazu T20, ab etwa Ø 52 Bob's 27, ab Ø 62 T19 und (ab 75 Minuten) Catch 40
  - Mindestens ein Drittel der Zeit wird gespielt. Nach dem Wochenziel ist jeder weitere Tag ein Bonustag.

### So wird dein Fortschritt gesichert

| Was | Wann | Wo |
|---|---|---|
| Jeder Dart | im Training und in den Trainingsspielen sofort, im X01 nach jeder Aufnahme | `DartTrainer.db` neben der `.exe` |
| Tageswerte (Average, First 9, Checkout-Quote, Doppel, T20, Spielergebnisse, Zeit) | nach jeder Einheit, aus den Rohdaten neu berechnet | `DartTrainer.db` |
| Sicherung des Tages | beim Start, nach jeder Einheit, alle 10 Minuten bei neuen Darts und beim Beenden | `Dokumente\DartTrainer\Backups` |
| Tabelle für Excel | zusammen mit der Sicherung | `Dokumente\DartTrainer\Fortschritt.csv` |

- Aufbewahrt werden alle Sicherungen der letzten 60 Tage, danach die letzte jedes Monats.
- Eine volle Sicherung wird nie durch eine leere oder beschädigte ersetzt.
- **Neue Version in einem neuen Ordner?** Das Programm findet den bisherigen Stand und fragt, ob es ihn übernehmen soll.
- **Datenbank beschädigt?** Die beste Sicherung wird automatisch eingespielt, die defekte Datei bleibt liegen.
- **Älteren Stand zurückholen:** Einstellungen → „Sicherung einspielen …“.
- Die Sicherungen liegen auf demselben PC. Gegen einen Plattendefekt hilft nur eine Kopie des Ordners
  `Dokumente\DartTrainer` auf einem USB-Stick oder in einem Cloud-Ordner.

## Bauen – ein Doppelklick

1. Nur die Datei **`Build_DartTrainer.bat`** in einen eigenen Ordner legen (z. B. `C:\DartTrainer`).
   Der komplette Programmcode steckt bereits in dieser Datei.
2. Doppelklick. Falls Windows SmartScreen fragt: **„Weitere Informationen“ → „Trotzdem ausführen“**.
3. Das Skript macht alles selbst:
   1. lädt ein portables Python (NuGet-Paket von python.org, keine Installation, kein Registry-Eintrag),
   2. installiert OpenCV, NumPy, PySide6 (Qt) und PyInstaller,
   3. entpackt den eingebetteten Programmcode,
   4. kompiliert `DartTrainer.exe`,
   5. führt einen Selbsttest der neuen EXE aus,
   6. räumt alle temporären Build-Dateien wieder weg.
4. Übrig bleibt im Ordner: `Build_DartTrainer.bat` und **`DartTrainer.exe`**.
   Beim ersten Start entsteht `DartTrainer.db` (Einstellungen, Kalibrierung, alle Würfe)
   und `DartTrainer.log` (Fehlerprotokoll).

Der erste Build dauert ca. 5–10 Minuten (Downloads ~250 MB), weitere Builds 1–3 Minuten.
Das portable Python wird dafür unter `%LOCALAPPDATA%\DartTrainerBuild` zwischengespeichert;
`Build_DartTrainer.bat clean` löscht diesen Cache vollständig. Die Datenbank bleibt bei jedem Neubau erhalten.

## Erster Start

1. **Einstellungen:** Den 3 Kamera-Slots die Board-Kameras zuweisen (eine Laptop-Webcam einfach weglassen),
   jeweils **Übernehmen**. Empfohlen: 1280×720, 30 FPS, MJPG an. Ohne Kameras gibt es „Testbild A/B/C“.
2. **Kalibrierung → „Automatisch (alle 3 Kameras)“:** Board leer räumen, Licht an, bei jeder Kamera die
   **Montageposition** prüfen (Standard: Kamera 1 zwischen 12|5, Kamera 2 bei 6, Kamera 3 zwischen 19|7 –
   120° versetzt) und **„Alle 3 Kameras automatisch kalibrieren“** klicken. Das Programm findet die roten und
   grünen Ringe selbst, legt das Board-Modell mit voller Perspektive darüber und speichert sofort.
   Kontrolle: Die gelben Zahlen müssen im richtigen Segment stehen – sonst mit „⟲/⟳ 36°“ drehen.
   Feinschliff oder Fallback: **„Manuell / Feinjustierung“**: pro Kamera die 4 Punkte auf der **Außenkante des Doppelrings** anklicken –
   jeweils genau auf dem Draht zwischen **20|1** (oben), **6|10** (rechts), **3|19** (unten), **11|14** (links).
   Lupe, Standbild, Ziehen mit der Maus und Pfeiltasten (0,5 px) helfen beim Feinjustieren.
   Das gelbe Raster muss danach exakt auf den Drähten liegen → **Kalibrierung speichern**.
3. **Training:** Ziel (z. B. T20, D16, Bull) und Umfang (33/66/99/150 Darts) wählen, „Automatische
   Erkennung“ ist an. Einfach werfen – jeder Dart erscheint sofort; nach 3 Darts ziehen, die nächste
   Aufnahme beginnt automatisch. **Falsch erkannt?** Den Dart oben in der Aufnahme anklicken, dann die
   richtige Stelle im Board. **Nicht erkannt?** Direkt auf die Stelle im Board klicken (neben das Board =
   Miss). Ohne Kameras funktioniert die Eingabe komplett per Klick. Nach je 33 Darts und am Ende gibt der
   Coach eine Bilanz.
4. **X01:** 301/501/701, Double/Single/Master Out, optional Double In, 1 Leg bis „First to 7“, solo oder
   gegen einen **Bot** mit wählbarem Average (≈ 20 … 100, vorausgewählt ist einer auf deinem Niveau). Rechts stehen Rest, Legs und Schnitt, darunter der
   **Checkout-Weg** (z. B. 100 → T20 · D20) bzw. das beste Ziel ohne Finish (kein Bust, Bogey-Reste vermeiden).
   Mit Kameras: werfen, ziehen – fertig; bei Bust/Checkout reicht es, die Darts zu ziehen. Wirfst du, während der
   Bot noch dran ist, merkt sich das Programm deine Darts. **Rückgängig** geht über Aufnahmen und Legs hinweg, auch
   nach dem Spielende. Ohne Erkennung per
   Klick aufs Board, „Miss“ für Darts neben das Board, ⏎ schließt eine Aufnahme ab. Korrektur wie im Training.
   Statistik je Spiel: Average, First 9, Checkout-Quote, höchstes Finish, bestes Leg, 100+/140+/180.
   Deine Darts landen mit Position und angepeiltem Feld in der Datenbank (fließen in Heatmap und Coach ein).
5. **Trainingsspiele:**
   - **Finish-Leiter** – 10 Runden mit je 6 Darts, Start bei 32. Geschafft: das nächste Finish ist 10 höher. Nicht
     geschafft: 5 niedriger. Es zählt das höchste gecheckte Finish. So bleibt es auf jedem Niveau schaffbar.
   - **Bob's 27** – 3 Darts je Doppel D1 … D20 und Bull, Start 27, Treffer +Doppelwert, keiner −Doppelwert
     (Variante „bis zum Ende“ spielt auch im Minus weiter).
   - **Around the Clock** – 1 bis 20 und Bull, gezählt werden die Darts (jedes Feld, nur Doppel, nur Triple,
     oder Doppel/Triple springen 2/3 Zahlen weiter).
   - **Catch 40** – Finishes 61 bis 100 mit je 6 Darts; Check mit 2 Darts = 3, mit 3 = 2, mit 4–6 = 1 Punkt
     (Ausnahme 99: geht nicht mit 2 Darts, deshalb 3 Punkte mit 3 Darts). Höchstwert 120.
   - **JDC Challenge** – Shanghai 10–15, je 1 Dart auf alle Doppel (50 je Treffer) und Bull (100), Shanghai 15–20.
     Höchstwert 3380. Das Ergebnis nennt auch die Stufe (Weiß bis Schwarz).
   Das nächste Ziel wird groß angezeigt und auf dem Board markiert, bei Finish-Leiter und Catch 40 inkl. Checkout-Weg. Bestwert,
   Schnitt und letzte Ergebnisse je Spiel stehen unten. Eingabe/Korrektur wie im Training.
6. **Analyse & Coach:** Heatmap aller Darts (filterbar nach Zeitraum und Ziel), Zielpunkt, Mittelpunkt
   deines Trefferbilds und Streu-Ellipse, Kennzahlen pro Ziel und konkrete Tipps.
7. **Live-Kameras:** Oben der Status der Erkennung (**Bereit – werfen** / **Darts ziehen**) mit den Darts
   der Aufnahme; erkannte Darts werden in allen Kamerabildern markiert. Hängt die Erkennung, setzt
   **„Board leer / Weiter“** sie zurück. Mit Testbild-Kameras wirft **„Demo-Wurf“** virtuelle Darts.
   Ins Bild einer Kamera klicken → das Segment wird angezeigt und derselbe Board-Punkt
   in den anderen Kameras markiert. Liegen die türkisen Markierungen überall an derselben Stelle,
   ist die Kalibrierung gut.

8. **Level & Erfolge:** alle Level, was dir zum nächsten noch fehlt, Abzeichen, Turnier, Trainingsumfang.
9. **Fortschritt:** Bis zu 13 Kennzahlen mit Verlauf. Kachel anklicken → großer Verlauf mit Tageswerten, 14-Tage-Schnitt und
   dem typischen Wert fürs **nächste Level** als Linie. Darunter Tagestabelle (mit Sternen) und Bestleistungen.

### Was gemessen ist und was Annahme

| Angabe | Grundlage |
|---|---|
| Average, Quoten, Sterne, Abzeichen | deine gespeicherten Darts, jederzeit neu berechenbar |
| Level-Grenzen und -Namen | frei gewählt, 3 Punkte Abstand |
| „Typisch für Ø …“ (20er-Feld, First 9, Doppel, Checkout, Trainingsspiele) | **simuliert** für einen gleichmäßig streuenden Spieler mit diesem Average. Echte Spieler weichen ab |
| Gegner im Turnier: 6 und 3 Punkte unter deinem Stand, im Finale gleich stark, jeweils mit etwas Zufall | **Annahme** |
| Optionale Q-School-Turniere: First Stage Best of 9 über 5 Runden, Final Stage Best of 11 über 6 Runden | Format 2027 laut [PDC Europe](https://www.pdc-europe.tv/news/startschuss-fur-die-q-school-2027-anmeldung-ab-sofort-moglich) und [Dartsnews](https://dartsnews.com/pdc/pdc-uk-and-european-q-school-2027-format-tv-guide-and-participants), gelesen über die Zusammenfassung einer Websuche; Gegnerstärke (Ø 73–84 bzw. 81–91) ist **Annahme** |

## So funktioniert die automatische Erkennung

1. Jede Kamera vergleicht laufend ihr Bild mit dem letzten ruhigen Bild. Bewegung (Wurf, Hand) wird
   abgewartet; erst wenn alle Kameras 0,35 s ruhig sind, wird ausgewertet.
2. **Differenzbild** in Farbe mit Helligkeits-Ausgleich; **Schatten** werden entfernt (ein Schatten macht das
   Board nur dunkler, die Farbe bleibt gleich).
3. Der neue Dart wird als längliches Objekt gefunden (auch wenn Board-Farben ihn in Teile zerlegen), seine
   **Mittelachse** wird präzise vermessen; das schmale Ende ist die Spitze.
4. **3-Kamera-Fusion:** Die Achse jedes Darts läuft – auf die Board-Ebene umgerechnet – genau durch die
   Einstichstelle. Wo sich die Achsen der Kameras schneiden, steckt die Spitze. Eine Kamera, deren Achse
   nicht passt (Dart verdeckt), wird verworfen. Im Simulator: Median ≈ 1,5 mm Abweichung.
5. Nach dem Ziehen wird das Bild mit dem **leeren Board** verglichen → nächste Aufnahme. Das Referenzbild wird
   nach jedem Dart nachgeführt, Lichtänderungen werden so mitgenommen.

## Der Coach – was er auswertet

Alles lokal, auf Basis der exakten X/Y-Position jedes Darts:

- **Trefferquote** pro Ziel (ab Liga-Niveau mit Einordnung) und „richtige Zahl“-Quote
- **Systematische Verschiebung** (z. B. „8 mm links, 3 mm zu tief“) – nur wenn statistisch gesichert –
  mit typischen Ursachen und Korrektur (Stand statt Arm korrigieren, Loslass-Zeitpunkt …)
- **Form der Streuung:** vor allem in der Höhe (Timing/Tempo) oder seitlich (Richtung/Ellbogen)
- **Dart 1 vs. Dart 3** und **Ermüdung** im Verlauf einer Session (F-Test, keine Zufallsmeldungen)
- **Doppel:** Anteil der Darts außerhalb des Boards → Zielpunkt nach innen legen
- **Größter Hebel:** bringt dir gerade mehr Scoring oder mehr Checkout-Quote den größeren Sprung?
- **Häufigstes Nachbarfeld**, **Trend über Sessions**, passende **Übungsvorschläge**

## Projektstruktur (für Entwicklung)

```
DartTrainer/
├─ Build_DartTrainer.bat        ← generiert: Build-Skript + eingebetteter Code (nur das brauchst du)
├─ app/                         ← Quellcode
│  ├─ main.py                   Start, Logging, Fehlerdialog, --selftest
│  ├─ requirements.txt          feste Versionen
│  ├─ assets/darttrainer.ico
│  └─ darttrainer/
│     ├─ core/     board.py (Geometrie & Segment-Zuordnung), targets.py (Zielfelder), throws.py (Würfe),
│     │            x01.py (Regeln, Checkout-Wege, Bot, Statistik), drills.py (Trainingsspiele),
│     │            database.py (SQLite), paths.py,
│     │            progress.py (Tageswerte, Trends), levels.py (Level, Sterne, Abzeichen),
│     │            training.py (Tagesplan, Turniere),
│     │            backup.py (tägliche Sicherung), startup.py (Stand finden/reparieren)
│     ├─ analysis/ coach.py (Auswertung & Tipps)
│     ├─ vision/   camera.py (3 Kamera-Threads, DirectShow), devices.py (Kameranamen),
│     │            calibration.py (Homographie), autocalib.py (Auto-Kalibrierung), synthetic.py (Testbilder),
│     │            detector.py (Änderung & Dart-Achse pro Kamera), fusion.py (Achsen-Schnitt), engine.py (Ablauf)
│     ├─ ui/       main_window, today_page, progress_page, level_page, banner, hub, charts, tiles,
│     │            live_page, training_page, x01_page, drills_page,
│     │            analysis_page, auto_calibration_page,
│     │            calibration_page, settings_page, video_view, board_widget, heatmap, coach_widgets
│     └─ selftest.py, selftest_progress.py, sample_data.py (künstliche Tage, nur für den Test)
└─ tools/
   ├─ build_template.bat        Vorlage des Build-Skripts
   └─ make_build_bat.py         erzeugt Build_DartTrainer.bat aus app/ + Vorlage
```

Jede Code-Änderung → `python tools/make_build_bat.py` → neue `Build_DartTrainer.bat`.
GitHub Actions (`.github/workflows/darttrainer.yml`) führt die `.bat` bei jedem Push auf einem echten
Windows-Rechner aus und stellt die fertige `DartTrainer.exe` als Artifact bereit.

## Fahrplan

- [x] **Schritt 1:** Build-System, 3 Kameras, Kamera-Auswahl, 4-Punkt-Kalibrierung, Klick-Test
- [x] **Schritt 1b:** Zentrale Auto-Kalibrierung aller 3 Kameras (Board als Kalibrierobjekt)
- [x] **Schritt 1c:** Sektor-Training (Eingabe per Klick), Analyse mit Heatmap, lokaler Coach mit Tipps
- [x] **Schritt 2:** Automatische Dart-Erkennung (Differenzbild, Schattenfilter, Achsen-Analyse, 3-Kamera-Fusion,
      Ziehen-Erkennung, Korrektur per Klick aufs virtuelle Board)
- [ ] **Schritt 2b:** Feintuning mit echten Kameras (Log-Datei auswerten, Schwellen anpassen)
- [x] **Schritt 3:** X01 mit Checkout-Vorschlägen, Bot und Match-Statistik
- [x] **Schritt 3b:** Trainingsspiele: Finish-Leiter, Bob's 27, Around the Clock, Catch 40, JDC Challenge
- [x] **Schritt 4:** Tägliche Fortschrittswerte mit Kurven, Tagesplan, Turniere, Sicherungen
- [x] **Schritt 5:** Level, Sterne, Abzeichen und Gegner auf deinem Niveau
