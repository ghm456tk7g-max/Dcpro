# ScoutIQ im Spiel

Ein Fenster von ScoutIQ direkt im Football Manager 27. **F7** öffnet und schließt es. Bleibt die Maus kurz auf einem Spielernamen stehen, zeigt es, was ScoutIQ über ihn weiß: KAUFEN, BEOBACHTEN oder FINGER WEG mit Preis und Gründen, bei eigenen Spielern HALTEN, VERKAUFEN oder NEU BESETZEN.

Plugin für BepInEx 6 (Unity IL2CPP, x64). Es läuft neben einem Skin wie dem WTS Skin und ändert ihn nicht.

## Einbauen

1. [ScoutIQ](../scoutiq) 2.6 starten, im Spiel den Spielstand laden und in ScoutIQ auf **Aus dem Spiel laden** klicken.
2. In ScoutIQ auf **Daten → Ins Spiel einbauen** klicken.
3. Das Spiel neu starten und **F7** drücken.

Von Hand geht es auch: `ScoutIQ.ImSpiel.dll` nach `BepInEx\plugins\ScoutIQ` legen. Zum Entfernen den Ordner löschen.

## Was das Fenster zeigt

| Reiter | Inhalt |
|---|---|
| Spieler | Der Spieler unter der Maus. „Festhalten“ lässt ihn stehen, „Merken“ setzt ihn auf die Merkliste, „Jetzt bewerten“ rechnet ihn nach, „Name kopieren“ ist für die Suche im Spiel |
| Kader | Alle eigenen Spieler mit dem Vorschlag aus dem Saisonabschluss |
| Kaufen | Beste Käufe und Schnäppchen für dein Budget, nach Position |
| Talente | Bezahlbare Talente, nach Position |
| Merkliste | Deine gemerkten Spieler und was sich bei ihnen getan hat |
| Mehr | Neu laden, ScoutIQ starten, Größe, Erkennen an und aus |

## So hängt es zusammen

ScoutIQ rechnet, das Fenster zeigt nur an. Nach jedem Rechnen legt ScoutIQ einen Auszug nach `%LOCALAPPDATA%\ScoutIQ 2\Im Spiel`. Den liest das Plugin im Hintergrund. Ist ScoutIQ aus, siehst du den letzten Stand. Merken, Bewerten und Laden schickt das Plugin an ScoutIQ auf demselben PC (127.0.0.1) mit einem eigenen Schlüssel, der nur diese Befehle erlaubt. Ins Internet geht nichts.

Was ScoutIQ nicht weiß, steht als „–“ da. Das Fenster rechnet und schätzt nichts selbst.

**Der Name unter der Maus:** Das Plugin fragt die Oberfläche des Spiels (Unity UI Toolkit), welches Element unter der Maus liegt, und sucht von dort nach außen, bis genau ein bekannter Name dasteht: Zelle, Zeile, Kasten. Stehen mehrere Namen da, zeigt es keinen. Heißen mehrere Spieler gleich, entscheiden Verein, Alter, Land und Position aus derselben Zeile, und mit „Anderer“ blätterst du weiter.

**Klicks:** Unter dem Fenster liegt eine unsichtbare Fläche in der Oberfläche des Spiels. Sie fängt Klicks ab, damit nicht aus Versehen etwas im Spiel passiert. Das Plugin prüft selbst, ob das klappt. Wenn nicht, sind Klicks im Fenster aus, und es sagt das.

## Grenzen

- **Im echten FM27 und neben dem WTS Skin ist es nicht getestet.** Getestet ist es mit einem Nachbau der Oberfläche, mit einem echten ScoutIQ und unter dem .NET 6.0.7 von BepInEx.
- Wird ein Name nicht erkannt: Maus darauf, **Umschalt+F7**. Das Plugin schreibt nach `BepInEx\config\ScoutIQ.Probe.txt`, was dort steht. Damit lässt sich das Erkennen anpassen.
- Fehler stehen in `BepInEx\LogOutput.log`. Geht etwas Grundlegendes schief, schaltet sich das Fenster ab, das Spiel läuft weiter.

## Einstellungen

`BepInEx\config\scoutiq.imspiel.cfg`: Taste, Wartezeit, Größe, Lage, Erkennen an oder aus, Datenordner.

## Für Entwickler

```
dotnet build -c Release -p:GameDir="C:\Program Files (x86)\Steam\steamapps\common\Football Manager 27"
```

Mit `-p:InScoutIQ=true` landet die DLL auch in `../scoutiq/imspiel`, danach `../scoutiq/bauen.sh`. Nötig sind das .NET SDK 8 und die Ordner `BepInEx\core` und `BepInEx\interop`, die BepInEx beim ersten Start des Spiels anlegt.

| Datei | Inhalt |
|---|---|
| `Plugin.cs`, `Settings.cs` | Einstieg und Einstellungen |
| `Bridge.cs` | Liest den Auszug und spricht mit ScoutIQ, in einem eigenen Thread |
| `Stand.cs` | Spieler, Listen, Zahlenformate |
| `Names.cs`, `Finder.cs` | Schreibweisen und die Suche nach dem Namen unter der Maus |
| `GameUi.cs` | Zugriff auf die Oberfläche des Spiels, Fläche gegen Klicks, Fehlersuche |
| `WindowView.cs`, `ScoutOverlay.cs` | Aufbau des Fensters, Taste, Maus, Zeichnen |

`Painter.cs`, `Input32.cs` und `Log.cs` kommen aus [`../fm27-match-predictor`](../fm27-match-predictor).

Tests ohne FM27: `dotnet run --project tests`. Mit einem echten Auszug: `dotnet run --project tests -- echt <Ordner>`. Den Weg von ScoutIQ bis zum Auszug und zurück prüft `../scoutiq/tests/imspiel.js`.

## Lizenz

GNU General Public License, Version 3 oder neuer, wie [ScoutIQ](../scoutiq/LICENSE).
