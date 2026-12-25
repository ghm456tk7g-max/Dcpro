# Match Predictor für FM27

Ein Overlay für Football Manager 27, das du im Spiel mit **F8** ein- und ausblendest. Es zeigt Formation, Anweisungen und Umstellungen des Gegners, vergleicht das Aufbauspiel, bewertet, wie gut jeder Spieler die Taktik umsetzt, und schätzt auf Wunsch das Endergebnis.

Plugin für BepInEx 6 (Unity IL2CPP, x64). Eigener Code, keine Dateien aus dem Spiel.

## Bitte zuerst lesen

- **Die Klassennamen sind Platzhalter.** `MatchEngine`, `TacticsManager` und die anderen Namen sind geraten. Solange in `MatchPredictor.Namen.cfg` nicht `Verbinden = true` steht, hängt sich das Plugin nirgends ein, und du siehst nur das Beispielspiel.
- **Die Spielberechnung von FM27 steckt in `game_plugin.dll`.** Das ist C++ und kein IL2CPP. Il2CppDumper liest nur `GameAssembly.dll`. Eine Klasse wie `MatchEngine` findest du dort deshalb vielleicht gar nicht. Finden kannst du die Klassen der Oberfläche, zum Beispiel in `FM.UI.dll`, `FM.GamePlugin.dll` und `SI.Bindable.dll`. Harmony erreicht auch nur diese.
- **Das Endergebnis steht nicht fertig im Speicher.** Die Prognose wird deshalb gerechnet und ist eine Schätzung.
- **Im echten FM27 ist das Plugin nicht getestet.** Getestet ist es mit einem nachgebauten Mini-Spiel und echtem Harmony (siehe unten).

## Bauen

1. BepInEx 6 für IL2CPP (x64) in den Ordner des Spiels entpacken, neben `fm.exe`. Für FM27 brauchst du einen aktuellen „Bleeding Edge“-Build, die Version 6.0.0-pre.2 reicht nicht.
2. Das Spiel einmal bis ins Hauptmenü starten und schließen. Beim ersten Mal dauert das einige Minuten, denn BepInEx erzeugt den Ordner `BepInEx\interop`.
3. .NET SDK 8 oder neuer installieren.
4. In diesem Ordner:

```
dotnet build -c Release -p:GameDir="C:\Program Files (x86)\Steam\steamapps\common\Football Manager 27"
```

Die fertige DLL liegt danach gleich in `BepInEx\plugins\MatchPredictor`.

## Diese DLLs werden verlinkt

| Ordner | DLL | Wofür |
|---|---|---|
| `BepInEx\core` | `BepInEx.Core.dll` | Plugin-Grundlage, Einstellungen |
| | `BepInEx.Unity.IL2CPP.dll` | `BasePlugin` |
| | `0Harmony.dll` | Hooks |
| | `Il2CppInterop.Runtime.dll`, `Il2CppInterop.Common.dll` | Brücke zu IL2CPP |
| `BepInEx\interop` | `Il2Cppmscorlib.dll` | Grundtypen |
| | `UnityEngine.CoreModule.dll` | `MonoBehaviour`, `Color`, `Texture2D` |
| | `UnityEngine.IMGUIModule.dll` | Zeichnen des Overlays |
| | `UnityEngine.TextRenderingModule.dll` | Schrift |

Die Klassen des Spiels musst du nicht verlinken, das Plugin sucht sie nach Namen. Nur wenn du sie direkt im Code benutzen willst, kommt ihre DLL dazu, zum Beispiel `FM.UI.dll`. Ein Beispiel steht in `MatchPredictor.csproj` und oben in `src/MatchDataHooks.cs`.

## Mit dem Spiel verbinden

1. Das Spiel einmal mit dem Plugin starten. Dabei entsteht `BepInEx\config\MatchPredictor.Klassen.txt` mit allen Klassen, die nach Spiel, Taktik, Kader oder Suche klingen. Dein Il2CppDumper-Output geht genauso. Nach einem Update des Spiels schreibst du die Liste neu: **Umschalt+F8**, dann Optionen → Verbindung zum Spiel.
2. Die passenden Namen in `BepInEx\config\MatchPredictor.Namen.cfg` eintragen und dort `Verbinden = true` setzen. Neu bauen musst du nichts.
3. Das Spiel neu starten. Unter „Verbindung zum Spiel“ siehst du, welche Namen gefunden wurden.

| Schreibweise | Bedeutung |
|---|---|
| `MatchEngine::Update` | Methode `Update` der Klasse `MatchEngine` |
| `MatchEngine::Update(1)` | die Fassung mit einem Parameter |
| `Tactics.Mentality` | erst `Tactics`, dann darin `Mentality` |
| `CurrentMinute\|Minute` | gibt es das erste nicht, nimm das zweite |
| leer | gibt es nicht, das Overlay zeigt „–“ |

Am wichtigsten ist **Takt**: eine Methode, die während des Spiels regelmäßig läuft und deren Objekt beide Mannschaften kennt. Nimm keine leeren oder winzigen Methoden. IL2CPP legt gleiche Methoden oft zusammen, und der Hook träfe dann auch fremde.

Kommen die Daten aus einer anderen Quelle, etwa aus der Oberfläche oder aus `game_plugin.dll`, schreibst du eine Klasse mit `IMatchSource` (`src/MatchData.cs`) und setzt sie in `Overlay.Start` ein. Der Rest bleibt gleich.

## Die Dateien

| Datei | Inhalt |
|---|---|
| `Plugin.cs` | Einstieg |
| `PredictorSettings.cs` | Einstellungen, Prognose ist ab Werk aus |
| `GameNames.cs` | alle Namen des Spiels und die Suche danach |
| `MatchDataHooks.cs` | die sechs Harmony-Hooks |
| `GameWrappers.cs` | Hüllen um Match-Engine, Mannschaft und Spieler |
| `MatchMonitor.cs` | der Takt: wann gelesen und gerechnet wird |
| `ChangeTracker.cs` | erkennt Umstellungen |
| `TacticFit.cs` | Umsetzung je Spieler und Vergleich des Aufbauspiels |
| `ScoreForecast.cs` | Ergebnisprognose |
| `OverlayView.cs`, `MatchOverlayUI.cs`, `Painter.cs`, `Input32.cs` | Aufbau, Zeichnen, Taste und Maus. `Painter.cs` und `Input32.cs` nutzt auch [`../scoutiq-im-spiel`](../scoutiq-im-spiel) |

## So rechnet die Prognose

Aus einer Vorannahme und den bisherigen Chancen (xG, sonst Schüsse) entsteht für jede Mannschaft eine Torrate. Mentalität und Rote Karten verändern sie. Für die Restzeit folgt daraus nach Poisson die Wahrscheinlichkeit jedes Endstands. Neu gerechnet wird nach Anpfiff, Taktikänderung, Auswechslung, Zuruf, Tor, Roter Karte und in jeder neuen Minute.

Diese Zahlen sind meine Annahmen und nicht aus FM27. Sie stehen gesammelt oben in `ScoreForecast.cs`:

- Heim 1,5 und auswärts 1,2 Tore je 90 Minuten als Start. Das zählt so viel wie 60 gespielte Minuten.
- Nach einer neuen Taktik zählen die alten Chancen halb, nach einem Wechsel zu 80 %.
- Ein Zuruf löst nur eine neue Rechnung aus. Eine Wirkung dazu wäre erfunden.

Auch die Richtwerte für die Umsetzung (0 bis 100) sind Annahmen. Sie stehen in `TacticFit.cs`.

## Bildrate

Gelesen wird einmal je Sekunde, verteilt auf vier Bilder. Dauert das Lesen lange, vergrößert das Plugin den Abstand selbst. Das Overlay wird nur bei neuen Zahlen neu aufgebaut. Ist es zu, zeichnet es nichts. Im Test brauchte eine Messung 0,25 ms. Im echten Spiel kostet jeder Zugriff mehr; den gemessenen Wert zeigt das Overlay unter Optionen.

## Tests

```
dotnet run --project tests
```

Das läuft ohne FM27 und ohne BepInEx. Geprüft werden Hooks, Lesen, Umstellungen, Bewertung, Prognose (auch gegen 300.000 gewürfelte Spiele), Taste, Maus und jede Seite des Overlays.
