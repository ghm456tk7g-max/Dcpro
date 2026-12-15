# 🎯 DartTrainer – lokales 3-Kamera Dart-Tracking & Training

Reine Trainings-, Analyse- und Statistik-Software für zu Hause. Kein Online-Portal, keine Cloud,
alle Daten bleiben in `DartTrainer.db` neben der `.exe`.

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
   Beim ersten Start entsteht `DartTrainer.db` (Einstellungen, Kalibrierung, später alle Würfe)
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
   gegen einen **Bot** mit wählbarem Average (≈ 25 … 95). Rechts stehen Rest, Legs und Schnitt, darunter der
   **Checkout-Weg** (z. B. 100 → T20 · D20) bzw. das beste Ziel ohne Finish (kein Bust, Bogey-Reste vermeiden).
   Mit Kameras: werfen, ziehen – fertig; bei Bust/Checkout reicht es, die Darts zu ziehen. Ohne Erkennung per
   Klick aufs Board, „Miss“ für Darts neben das Board, ⏎ schließt eine Aufnahme ab. Korrektur wie im Training.
   Statistik je Spiel: Average, First 9, Checkout-Quote, höchstes Finish, bestes Leg, 100+/140+/180.
   Deine Darts landen mit Position und angepeiltem Feld in der Datenbank (fließen in Heatmap und Coach ein).
5. **Trainingsspiele:**
   - **Bob's 27** – 3 Darts je Doppel D1 … D20 und Bull, Start 27, Treffer +Doppelwert, keiner −Doppelwert
     (Variante „bis zum Ende“ spielt auch im Minus weiter).
   - **Around the Clock** – 1 bis 20 und Bull, gezählt werden die Darts (jedes Feld, nur Doppel, nur Triple,
     oder Doppel/Triple springen 2/3 Zahlen weiter).
   - **Catch 40** – Finishes 61 bis 100 mit je 6 Darts; Check mit 2 Darts = 3, mit 3 = 2, mit 4–6 = 1 Punkt.
   - **JDC Challenge** – Shanghai 10–15, je 1 Dart auf alle Doppel + Bull (50 je Treffer), Shanghai 15–20.
   Das nächste Ziel wird groß angezeigt und auf dem Board markiert, bei Catch 40 inkl. Checkout-Weg. Bestwert,
   Schnitt und letzte Ergebnisse je Spiel stehen unten. Eingabe/Korrektur wie im Training.
6. **Analyse & Coach:** Heatmap aller Darts (filterbar nach Zeitraum und Ziel), Zielpunkt, Mittelpunkt
   deines Trefferbilds und Streu-Ellipse, Kennzahlen pro Ziel und konkrete Tipps.
7. **Live-Kameras:** Oben der Status der Erkennung (**Bereit – werfen** / **Darts ziehen**) mit den Darts
   der Aufnahme; erkannte Darts werden in allen Kamerabildern markiert. Hängt die Erkennung, setzt
   **„Board leer / Weiter“** sie zurück. Mit Testbild-Kameras wirft **„Demo-Wurf“** virtuelle Darts.
   Ins Bild einer Kamera klicken → das Segment wird angezeigt und derselbe Board-Punkt
   in den anderen Kameras markiert. Liegen die türkisen Markierungen überall an derselben Stelle,
   ist die Kalibrierung gut.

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

- **Trefferquote** pro Ziel mit grober Einordnung (Einsteiger … Profi-Bereich) und „richtige Zahl“-Quote
- **Systematische Verschiebung** (z. B. „8 mm links, 3 mm zu tief“) – nur wenn statistisch gesichert –
  mit typischen Ursachen und Korrektur (Stand statt Arm korrigieren, Loslass-Zeitpunkt …)
- **Form der Streuung:** vor allem in der Höhe (Timing/Tempo) oder seitlich (Richtung/Ellbogen)
- **Dart 1 vs. Dart 3** und **Ermüdung** im Verlauf einer Session (F-Test, keine Zufallsmeldungen)
- **Doppel:** Anteil der Darts außerhalb des Boards → Zielpunkt nach innen legen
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
│     │            database.py (SQLite), paths.py
│     ├─ analysis/ coach.py (Auswertung & Tipps)
│     ├─ vision/   camera.py (3 Kamera-Threads, DirectShow), devices.py (Kameranamen),
│     │            calibration.py (Homographie), autocalib.py (Auto-Kalibrierung), synthetic.py (Testbilder),
│     │            detector.py (Änderung & Dart-Achse pro Kamera), fusion.py (Achsen-Schnitt), engine.py (Ablauf)
│     ├─ ui/       main_window, live_page, training_page, x01_page, drills_page,
│     │            analysis_page, auto_calibration_page,
│     │            calibration_page, settings_page, video_view, board_widget, heatmap, coach_widgets
│     └─ selftest.py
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
- [x] **Schritt 3b:** Trainingsspiele: Bob's 27, Around the Clock, Catch 40, JDC Challenge
- [ ] **Schritt 4:** Statistik: Heatmaps, Averages, Doppelquote, Fortschrittskurven
