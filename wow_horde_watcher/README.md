# WoW Classic: Horde-Wächter

Wartet im Charakterbildschirm, bis die Fraktionssperre der Horde aufgehoben ist, erstellt dann
einen Charakter und spielt einen Warnton ab. Läuft lokal unter Windows, als fertige
`HordeWaechter.exe` ohne weitere Installation oder als Python-Skript (ab Python 3.11).

> **Bann-Risiko:** Blizzards Endbenutzervertrag verbietet Software, die das Spiel automatisch
> steuert. Das gilt auch für den Charakterbildschirm, und zufällige Pausen ändern daran nichts.
> Mit „Überwachen, nur Alarm“ (`--notify-only`) sendet das Programm keine Klicks oder Tasten an das
> Spiel. Es liest nur den Bildschirm und ruft dich, sobald die Horde frei ist. Den Charakter
> erstellst du dann selbst.

## HordeWaechter.exe

Die `.exe` wird bei jeder Änderung automatisch von GitHub Actions auf Windows gebaut und gegen ein
nachgebautes Spielfenster getestet: **Actions → „Build HordeWaechter EXE“ → neuester Lauf →
Artifact „HordeWaechter“** (ZIP mit der `.exe`).

1. `HordeWaechter.exe` in einen eigenen Ordner legen und starten. Windows SmartScreen: „Weitere
   Informationen“ → „Trotzdem ausführen“ (die EXE ist nicht signiert).
2. Im Fenster links von oben nach unten einrichten, dann rechts starten. Die Hinweise unter
   „Einrichten“ gelten genauso, statt der Befehle klickst du auf die Knöpfe.

Einstellungen und Bilder liegen im Ordner `HordeWaechter_Daten` neben der `.exe`.

Verdeckt das Fenster beim Überwachen den Suchbereich oder einen Klickpunkt, minimiert es sich von
selbst. PC und WoW müssen die ganze Zeit laufen, und der Bildschirm darf nicht gesperrt sein.

| Knopf | Befehl im Skript |
|---|---|
| Aufnehmen (neben einem Bild) | `--capture …` |
| Klickpunkte aufnehmen | `--calibrate` |
| Erkennung testen | `--check` |
| Überwachen, nur Alarm | `--notify-only` |
| Überwachen und erstellen | ohne Zusatz |

## Einrichten

Nur für das Python-Skript:

```
cd wow_horde_watcher
pip install -r requirements.txt
```

1. **WoW einstellen:** Hauptmonitor, Anzeigemodus „Fenster“ oder „Fenster (maximiert)“, HDR aus.
   Auflösung und UI-Größe danach nicht mehr ändern. Läuft WoW als Administrator, muss auch das
   Skript als Administrator laufen.
2. **Referenzbild aufnehmen:** Öffne die Charaktererstellung auf einem Realm, auf dem die Horde
   **frei** ist, und starte `python horde_watcher.py --capture horde_active`. Maus auf die linke
   obere Ecke des Horde-Buttons, `F8`, dann auf die rechte untere Ecke, `F8`. Nimm nur den Button
   selbst, ohne bewegten Hintergrund.
3. **Klickpunkte aufnehmen:** `python horde_watcher.py --calibrate` (siehe unten).
4. **Namen eintragen:** `names` in `config.toml`.
5. **Erkennung testen:** `python horde_watcher.py --check` auf dem gesperrten und auf dem freien
   Realm. Es muss „gesperrt“ und „FREI“ erscheinen.
6. **Probelauf:** Lass das Skript einmal auf einem Realm mit freier Horde komplett durchlaufen und
   lösche den Charakter danach.

## Koordinaten auslesen

`--calibrate` nennt nacheinander jeden Punkt. Stelle die Maus in WoW darauf und drücke `F8`, die
Position landet direkt in `config.toml`. `F7` überspringt einen Punkt, `F9` beendet. Zwischendurch
kannst du normal in WoW klicken, um zum nächsten Bildschirm zu kommen.

Von Hand geht es auch: `python -c "import pyautogui; pyautogui.mouseInfo()"` zeigt die Position
live an. Trage sie unter `[points]` als `[x, y]` ein. Gezählt wird ab der oberen linken Ecke des
Hauptmonitors.

Der Ablauf steht unter `[steps]`. Je nach Client sind Rasse, Klasse und Name auf einem oder auf zwei
Bildschirmen. Was es bei dir nicht gibt, etwa `next_button`, streichst du aus der Liste. Führt das
Neuladen bei dir über die Realmliste, ergänze eigene Punkte und trage sie unter `refresh` ein.

## Starten

| Befehl | Wirkung |
|---|---|
| `python horde_watcher.py --notify-only` | nur Alarm, keine Eingaben im Spiel, kein Neuladen |
| `python horde_watcher.py` | warten, Charakter erstellen, Alarm |

**Abbrechen:** Maus in die obere linke Ecke, `F9` oder Strg+C. Geklickt und getippt wird nur, wenn
an der Stelle wirklich das WoW-Fenster liegt.

## Weitere Referenzbilder (empfohlen)

| Bild | Wozu |
|---|---|
| `--capture name_taken` | Meldung „Name nicht verfügbar“. Ohne dieses Bild probiert das Skript nur den ersten Namen. |
| `--capture created` | Etwas, das nur nach Erfolg zu sehen ist, z. B. „Welt betreten“. Erst damit kann das Skript den Erfolg bestätigen. |
| `--capture horde_locked` | Ausgegrauter Horde-Button, macht die Erkennung sicherer. |

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Immer „nicht sichtbar“ | `horde_active` neu aufnehmen. `match_threshold` senken, wenn „Form“ bei `--check` knapp darunter liegt. |
| Freie Horde gilt als gesperrt oder umgekehrt | `color_threshold` zwischen die beiden „Farbe“-Werte aus `--check` legen. |
| Klicks kommen nicht an | `mouse_backend = "pyautogui"` versuchen, Administratorrechte prüfen. |
| „liegt nicht WoW“ oder „statt in WoW“ | Anderes Fenster verdeckt den Punkt, oder `window_title` passt nicht. |
