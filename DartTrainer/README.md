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
3. **Training:** Ziel (z. B. T20, D16, Bull) und Umfang (33/66/99/150 Darts) wählen. Bis die automatische
   Dart-Erkennung fertig ist, trägst du jeden Dart per Klick auf die Stelle im virtuellen Board ein.
   Nach je 33 Darts und am Ende gibt der Coach eine Bilanz.
4. **Analyse & Coach:** Heatmap aller Darts (filterbar nach Zeitraum und Ziel), Zielpunkt, Mittelpunkt
   deines Trefferbilds und Streu-Ellipse, Kennzahlen pro Ziel und konkrete Tipps.
5. **Live-Kameras:** Ins Bild einer Kamera klicken → das Segment wird angezeigt und derselbe Board-Punkt
   in den anderen Kameras markiert. Liegen die türkisen Markierungen überall an derselben Stelle,
   ist die Kalibrierung gut.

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
│     │            database.py (SQLite), paths.py
│     ├─ analysis/ coach.py (Auswertung & Tipps)
│     ├─ vision/   camera.py (3 Kamera-Threads, DirectShow), devices.py (Kameranamen),
│     │            calibration.py (Homographie), autocalib.py (Auto-Kalibrierung), synthetic.py (Testbilder)
│     ├─ ui/       main_window, live_page, training_page, analysis_page, auto_calibration_page,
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
- [ ] **Schritt 2:** Dart-Erkennung (Differenzbild, CLAHE, Spitzen-Analyse, 3-Kamera-Fusion, Ziehen-Erkennung,
      Korrektur per Klick aufs virtuelle Board)
- [ ] **Schritt 3:** Spiele: X01 mit Checkout-Vorschlägen und Bot, Bob's 27, Around the Clock, Catch 40, JDC, Cricket,
      Sektor-Training
- [ ] **Schritt 4:** Statistik: Heatmaps, Averages, Doppelquote, Fortschrittskurven
