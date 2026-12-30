"""Meldet, wenn die Horde freigegeben ist, und erstellt auf Wunsch einen Charakter.

    python horde_watcher.py --online                 WoW Forever: Alarm auch ohne laufendes Spiel

Bildschirm-Überwachung für Realms, die den Horde-Button ausgrauen (nicht Forever):

    python horde_watcher.py --calibrate              Klickpunkte aufnehmen
    python horde_watcher.py --capture horde_active   Referenzbild aufnehmen
    python horde_watcher.py --check                  Erkennung testen, ohne zu klicken
    python horde_watcher.py --notify-only            nur Alarm, keine Eingaben im Spiel
    python horde_watcher.py                          warten und Charakter erstellen

Abbruch jederzeit: Maus in die obere linke Ecke, F9 oder Strg+C.
"""

import argparse
import ctypes
import http.client
import importlib
import json
import os
import random
import re
import shutil
import ssl
import sys
import threading
import time
import tomllib
import urllib.request
from ctypes import wintypes
from datetime import datetime
from pathlib import Path

if sys.platform != "win32":
    sys.exit("Dieses Skript läuft nur unter Windows.")

import winsound

user32 = ctypes.WinDLL("user32")
# Vor allem anderen: Sonst passen bei Anzeigeskalierung (125 %, 150 %) Mauskoordinaten
# und Screenshot-Pixel nicht zusammen.
user32.SetProcessDPIAware()
user32.GetAsyncKeyState.restype = ctypes.c_short
user32.GetForegroundWindow.restype = wintypes.HWND
user32.WindowFromPoint.argtypes = [wintypes.POINT]
user32.WindowFromPoint.restype = wintypes.HWND
user32.GetAncestor.argtypes = [wintypes.HWND, wintypes.UINT]
user32.GetAncestor.restype = wintypes.HWND
user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
user32.keybd_event.argtypes = [wintypes.BYTE, wintypes.BYTE, wintypes.DWORD, ctypes.c_size_t]

import certifi
import cv2
import numpy as np
import pyautogui
from PIL import Image, ImageGrab

APP_DIR = Path(__file__).resolve().parent


def data_dir():
    """Ordner für config.toml und Bilder: als .exe neben der Datei, sonst beim Skript."""
    if not getattr(sys, "frozen", False):
        return APP_DIR
    folder = Path(sys.executable).resolve().parent / "HordeWaechter_Daten"
    try:
        folder.mkdir(exist_ok=True)
        probe = folder / ".write_test"
        probe.write_text("ok")
        probe.unlink()
    except OSError:  # z. B. unter "Programme", dort darf nicht geschrieben werden
        folder = Path(os.environ["APPDATA"]) / "HordeWaechter"
        folder.mkdir(exist_ok=True)
    if not (folder / "config.toml").exists():
        shutil.copy(APP_DIR / "config.toml", folder)
    return folder


CONFIG_PATH = data_dir() / "config.toml"

ACTIVE = "FREI"
LOCKED = "gesperrt"
NOT_VISIBLE = "nicht sichtbar"

REQUIRED_POINTS = ["name_field", "create_button"]
OPTIONAL_POINTS = ["random_name_button", "popup_ok_button"]
POINT_LABELS = {
    "horde_button": "Horde-Icon",
    "race_button": "gewünschte Rasse",
    "class_button": "gewünschte Klasse",
    "back_button": "„Zurück“",
    "next_button": "„Weiter“ / „Anpassen“",
    "name_field": "Eingabefeld für den Namen",
    "random_name_button": "„Zufällig“ beim Namen",
    "create_button": "„Fertigstellen“ / „Erstellen“",
    "popup_ok_button": "„OK“ in der Meldung „Name vergeben“",
    "create_new_button": "„Neuen Charakter erstellen“ in der Charakterauswahl",
}
VK_BACKSPACE, VK_SHIFT, VK_END = 0x08, 0x10, 0x23
CORNER_SIZE = 5  # Pixel, die als "obere linke Ecke" zählen
MIN_REFERENCE_CHROMA = 15  # darunter ist ein Referenzbild praktisch grau


class Aborted(Exception):
    """Der Nutzer hat abgebrochen."""


class SetupError(Exception):
    """Konfiguration oder Referenzbilder sind unvollständig."""


class OnlineError(Exception):
    """Die Statusseite ist nicht erreichbar oder liefert nichts Brauchbares."""


class StepError(Exception):
    """Ein Schritt im Spiel hat nicht geklappt."""


# --- Konfiguration -----------------------------------------------------------


def load_config():
    """Liest die Einstellungen. Was in einer älteren config.toml fehlt, kommt aus der Vorlage."""
    cfg = {}
    try:
        for path in (APP_DIR / "config.toml", CONFIG_PATH):
            # utf-8-sig, weil der Windows-Editor manchmal eine BOM voranstellt
            for section, values in tomllib.loads(path.read_text(encoding="utf-8-sig")).items():
                cfg.setdefault(section, {}).update(values)
    except FileNotFoundError:
        raise SetupError(f"{CONFIG_PATH} fehlt.")
    except tomllib.TOMLDecodeError as err:
        raise SetupError(f"Schreibfehler in config.toml: {err}")
    return cfg


def save_value(key, values):
    """Ersetzt `key = [...]` in config.toml und lässt Kommentare stehen."""
    text = CONFIG_PATH.read_text(encoding="utf-8-sig")
    pattern = rf"(?m)^({re.escape(key)}\s*=\s*)\[[^\]]*\]"
    text, count = re.subn(pattern, lambda match: match[1] + json.dumps(values), text)
    if count != 1:
        raise SetupError(f"'{key}' steht nicht genau einmal in config.toml.")
    CONFIG_PATH.write_text(text, encoding="utf-8")


def is_set(cfg, point):
    return cfg["points"].get(point, [0, 0]) != [0, 0]


def check_names(names):
    bad = [n for n in names if not re.fullmatch(r"[A-Za-z]{2,12}", n)]
    if bad:
        raise SetupError("Ungültige Namen (2-12 Buchstaben, nur a-z): " + ", ".join(bad))


def missing_points(cfg):
    needed = cfg["steps"]["select"] + cfg["steps"]["refresh"] + REQUIRED_POINTS
    return [p for p in dict.fromkeys(needed) if not is_set(cfg, p)]


def check_setup(cfg):
    """Prüft vor dem Start alles, was sonst erst im entscheidenden Moment auffällt."""
    missing = missing_points(cfg)
    if missing:
        raise SetupError(
            "Diese Punkte sind nicht gesetzt: " + ", ".join(missing)
            + ". Nimm sie auf oder streiche sie in config.toml unter [steps]."
        )
    names = cfg["character"]["names"]
    check_names(names)
    if not names and not is_set(cfg, "random_name_button"):
        raise SetupError("Trage mindestens einen Namen ein oder setze random_name_button.")


# --- Ausgabe und Ton -----------------------------------------------------------


class ConsoleOutput:
    """Ausgabe im Terminal. Das Fenster in gui.py ersetzt sie durch eine eigene."""

    def log(self, message):
        print(f"\r{datetime.now():%H:%M:%S}  {message}".ljust(79), flush=True)

    def prompt(self, message):
        """Anweisung an den Nutzer beim Kalibrieren und Aufnehmen."""
        self.log(message)

    def status(self, message):
        """Überschreibt immer dieselbe Zeile, damit das Fenster nicht vollläuft."""
        print(f"\r{datetime.now():%H:%M:%S}  {message}".ljust(79), end="", flush=True)

    def state(self, state, score, color):
        self.status(f"Horde {state} (Form {score:.2f}, Farbe {color:.2f})")

    def online(self, state, message):
        self.status(message)


out = ConsoleOutput()


def log(message):
    out.log(message)


def play_tones(success=True):
    for frequency, milliseconds in [(880, 150), (1175, 150), (1568, 300)] if success else [(400, 400), (300, 400)]:
        try:
            winsound.Beep(frequency, milliseconds)
        except RuntimeError:  # kein Audiogerät
            print("\a", end="", flush=True)


def alarm(cfg, success=True):
    for _ in range(cfg["control"]["alarm_repeats"]):
        play_tones(success)
        pause(cfg, [0.3, 0.3])


def final_alarm(cfg, success=True):
    """Alarm zum Programmende: Abbrechen schaltet hier nur den Ton ab."""
    try:
        alarm(cfg, success)
    except (Aborted, KeyboardInterrupt):
        pass


# --- Fail-Safe -------------------------------------------------------------------


def key_code(name):
    match = re.fullmatch(r"F([1-9]|1[0-2])", name.upper())
    if not match:
        raise SetupError(f"Taste '{name}' wird nicht unterstützt, nimm F1 bis F12.")
    return 0x6F + int(match.group(1))


stop_requested = threading.Event()  # setzt der Stopp-Knopf im Fenster


def check_abort(cfg):
    if stop_requested.is_set():
        raise Aborted("Stopp gedrückt")
    x, y = pyautogui.position()
    # Linker Zweitmonitor: Dort liegt die Ecke bei negativen Koordinaten.
    virtual_corner = (user32.GetSystemMetrics(76), user32.GetSystemMetrics(77))
    for corner_x, corner_y in {(0, 0), virtual_corner}:
        if 0 <= x - corner_x <= CORNER_SIZE and 0 <= y - corner_y <= CORNER_SIZE:
            raise Aborted("Maus in der oberen linken Ecke")
    # Bit 15: Taste ist gedrückt, Bit 0: wurde seit der letzten Abfrage gedrückt
    if user32.GetAsyncKeyState(key_code(cfg["control"]["abort_key"])) & 0x8001:
        raise Aborted(f"{cfg['control']['abort_key']} gedrückt")


def pause(cfg, seconds):
    """Wartet zufällig lange zwischen min und max, bleibt dabei aber abbrechbar."""
    end = time.monotonic() + random.uniform(*seconds)
    while True:
        check_abort(cfg)
        remaining = end - time.monotonic()
        if remaining <= 0:
            return
        time.sleep(min(remaining, 0.05))


# --- Bilderkennung -----------------------------------------------------------------


def load_reference(cfg, key):
    path = CONFIG_PATH.parent / cfg["images"][key]
    if not path.exists():
        return None
    image = np.array(Image.open(path).convert("RGB"))
    if image.std() < 3:
        raise SetupError(f"{path.name} ist einfarbig und damit nicht erkennbar.")
    return image


def grab(region=None):
    box = None
    if region and region[2] > 0 and region[3] > 0:
        x, y, width, height = region
        box = (x, y, x + width, y + height)
    return np.array(ImageGrab.grab(box).convert("RGB"))


def find(image, reference):
    """Sucht reference in image. Liefert (Ähnlichkeit, Ausschnitt, Mittelpunkt)."""
    height, width = reference.shape[:2]
    if image.shape[0] < height or image.shape[1] < width:
        raise SetupError("Der Suchbereich ist kleiner als das Referenzbild.")
    gray = [cv2.cvtColor(i, cv2.COLOR_RGB2GRAY) for i in (image, reference)]
    scores = np.nan_to_num(cv2.matchTemplate(*gray, cv2.TM_CCOEFF_NORMED), posinf=0, neginf=0)
    _, score, _, (x, y) = cv2.minMaxLoc(scores)
    return score, image[y:y + height, x:x + width], (x + width // 2, y + height // 2)


def chroma(image):
    """Mittlere Farbigkeit: 0 bei Grau, höher bei kräftigen und hellen Farben."""
    return float((image.max(axis=2) - image.min(axis=2)).mean())


class HordeDetector:
    """Erkennt, ob der Horde-Button farbig, ausgegraut oder gar nicht zu sehen ist.

    Die Formsuche allein reicht nicht: Ein ausgegrauter Button hat dieselbe Form und
    erreicht fast dieselbe Ähnlichkeit. Deshalb entscheidet danach die Farbigkeit.
    """

    def __init__(self, cfg):
        self.settings = cfg["detection"]
        self.title = cfg["control"]["window_title"]
        self.wrong_window = None
        self.active = load_reference(cfg, "horde_active")
        self.locked = load_reference(cfg, "horde_locked")
        if self.active is None:
            raise SetupError("Das Referenzbild horde_active.png fehlt. Nimm es zuerst auf.")
        if chroma(self.active) < MIN_REFERENCE_CHROMA:
            raise SetupError("horde_active.png ist fast grau. Ist darauf der gesperrte Button?")

    def check(self):
        """Liefert (Zustand, Ähnlichkeit der Form, Farbigkeit)."""
        try:
            screen = grab(self.settings["search_region"])
        except OSError:  # z. B. Sperrbildschirm oder UAC-Abfrage
            return NOT_VISIBLE, 0.0, 0.0
        threshold = self.settings["match_threshold"]
        score, patch, center = find(screen, self.active)
        color = chroma(patch) / chroma(self.active)

        locked_score = 0.0
        if self.locked is not None:
            locked_score, locked_patch, locked_center = find(screen, self.locked)
            if locked_score > score:
                center = locked_center
        if max(score, locked_score) < threshold or not self.is_wow_at(center):
            return NOT_VISIBLE, score, color
        if score < threshold or color < self.settings["color_threshold"]:
            return LOCKED, score, color
        if locked_score >= threshold:
            to_active = cv2.absdiff(patch, self.active).mean()
            to_locked = cv2.absdiff(locked_patch, self.locked).mean()
            if to_locked < to_active:
                return LOCKED, score, color
        return ACTIVE, score, color

    def is_wow_at(self, center):
        """Verhindert Fehlalarme, z. B. durch das Vorschaubild im eigenen Fenster."""
        left, top = self.settings["search_region"][:2]
        title = title_at(center[0] + left, center[1] + top)
        if title != self.title and title != self.wrong_window:
            log(f"Button gefunden, aber im Fenster '{title}' statt in WoW")
            self.wrong_window = title
        return title == self.title


# --- Eingaben im Spiel ---------------------------------------------------------------


def window_title(handle):
    buffer = ctypes.create_unicode_buffer(256)
    user32.GetWindowTextW(handle, buffer, 256)
    return buffer.value


def title_at(x, y):
    return window_title(user32.GetAncestor(user32.WindowFromPoint(wintypes.POINT(x, y)), 2))


def send_key(vk, up=False):
    """Sendet Tastencode und Scancode zusammen.

    pyautogui lässt den Scancode weg, dann reagiert z. B. die Rücktaste nicht in jedem
    Spiel. pydirectinput tippt nach US-Layout und vertauscht auf einer deutschen Tastatur
    y und z.
    """
    flags = (0x1 if vk == VK_END else 0) | (0x2 if up else 0)  # erweiterte Taste, loslassen
    user32.keybd_event(vk, user32.MapVirtualKeyW(vk, 0), flags, 0)


class GameInput:
    """Klickt und tippt, aber nur, wenn das Ziel wirklich das WoW-Fenster ist."""

    def __init__(self, cfg):
        self.cfg = cfg
        self.title = cfg["control"]["window_title"]
        self.mouse = importlib.import_module(cfg["control"]["mouse_backend"])
        self.mouse.PAUSE = 0  # Pausen macht pause()
        # Das Fail-Safe übernimmt check_abort(). Das eingebaute könnte zwischen
        # mouseDown und mouseUp auslösen, dann bliebe die Maustaste gedrückt.
        self.mouse.FAILSAFE = False

    def click(self, point, delay=None):
        check_abort(self.cfg)
        x, y = self.cfg["points"][point]
        title = title_at(x, y)
        if title != self.title:
            raise StepError(f"Bei {point} liegt nicht WoW, sondern '{title}'.")
        log(f"Klick: {POINT_LABELS.get(point, point)}")
        self.mouse.moveTo(x, y)
        pause(self.cfg, [0.1, 0.25])
        self.mouse.mouseDown()
        try:
            time.sleep(random.uniform(0.05, 0.12))
        finally:
            self.mouse.mouseUp()
        pause(self.cfg, delay or self.cfg["timing"]["click_delay"])

    def type_name(self, name):
        self.click("name_field")
        self._press(VK_END)
        for _ in range(12):  # so lang kann ein Name höchstens sein
            self._press(VK_BACKSPACE)
        log(f"Name: {name}")
        for letter in name:
            # Für a-z ist der Tastencode der Großbuchstabe
            self._press(ord(letter.upper()), shift=letter.isupper())

    def _press(self, vk, shift=False):
        if window_title(user32.GetForegroundWindow()) != self.title:
            raise StepError("WoW hat beim Tippen den Fokus verloren.")
        keys = [VK_SHIFT, vk] if shift else [vk]
        for key in keys:
            send_key(key)
        time.sleep(0.03)
        for key in reversed(keys):
            send_key(key, up=True)
        pause(self.cfg, self.cfg["timing"]["key_delay"])


# --- Ablauf -----------------------------------------------------------------------------


def wait_until_active(cfg, detector, game=None):
    """Kehrt zurück, sobald die Horde frei ist. Ohne game wird nie geklickt."""
    timing = cfg["timing"]
    next_refresh = time.monotonic() + random.uniform(*timing["refresh_interval"])
    missing_since = None
    alarmed = False
    while True:
        state, score, color = detector.check()
        out.state(state, score, color)

        if state == ACTIVE:
            pause(cfg, [0.3, 0.6])
            if detector.check()[0] == ACTIVE:  # kein kurzes Flackern
                log("Horde ist FREI!")
                return
        elif state == NOT_VISIBLE:
            missing_since = missing_since or time.monotonic()
            if not alarmed and time.monotonic() - missing_since >= timing["not_visible_alarm"]:
                log("Horde-Button nicht zu sehen. Verbindung getrennt oder Fenster verdeckt?")
                alarm(cfg, success=False)
                alarmed = True
        else:
            missing_since = None
            alarmed = False
            if game and cfg["steps"]["refresh"] and time.monotonic() >= next_refresh:
                log("Status wird neu geladen")
                try:
                    for point in cfg["steps"]["refresh"]:
                        game.click(point, timing["refresh_delay"])
                except StepError as err:
                    log(f"Neuladen übersprungen: {err}")
                next_refresh = time.monotonic() + random.uniform(*timing["refresh_interval"])
                continue
        pause(cfg, timing["check_interval"])


def wait_for_result(cfg, created, name_taken):
    """Liefert "created", "taken" oder "unknown"."""
    threshold = cfg["detection"]["match_threshold"]
    end = time.monotonic() + cfg["timing"]["result_timeout"]
    while time.monotonic() < end:
        screen = grab()
        if created is not None and find(screen, created)[0] >= threshold:
            return "created"
        if name_taken is not None and find(screen, name_taken)[0] >= threshold:
            return "taken"
        if created is None and name_taken is None:
            break
        pause(cfg, [0.4, 0.6])
    return "unknown"


def create_character(cfg, game):
    """Klickt sich durch die Erstellung. Liefert den Abschlusstext."""
    created = load_reference(cfg, "created")
    name_taken = load_reference(cfg, "name_taken")
    for point in cfg["steps"]["select"]:
        game.click(point)

    attempts = list(cfg["character"]["names"])
    if is_set(cfg, "random_name_button"):
        attempts += [None] * cfg["character"]["random_name_attempts"]
    for name in attempts:
        if name:
            game.type_name(name)
        else:
            game.click("random_name_button")
        game.click("create_button")
        result = wait_for_result(cfg, created, name_taken)
        label = name or "mit Zufallsnamen"
        if result == "created":
            return f"Charakter {label} wurde erstellt."
        if result == "unknown":
            if created is not None:
                raise StepError("Kein Erfolg erkannt nach 'Erstellen'. Bitte im Spiel nachsehen.")
            return f"'Erstellen' wurde geklickt ({label}). Bitte im Spiel nachsehen."
        log(f"Name vergeben: {label}")
        if is_set(cfg, "popup_ok_button"):
            game.click("popup_ok_button")
    raise StepError("Alle Namen sind vergeben. Bitte selbst einen Namen eingeben.")


# --- Statusseite für WoW Forever ---------------------------------------------------------

RULESETS = {"eu-pvp": "EU PvP", "eu-rppvp": "EU RP-PvP", "us-pvp": "US PvP", "us-rppvp": "US RP-PvP"}
OFFLINE = "offline"
OFFLINE_ALARM = 300  # Sekunden ohne Verbindung, bis ein Fehlerton kommt


def fetch_lock(settings):
    """Holt den Stand für das eingestellte Regelwerk. Liefert (Zustand, zuletzt offen oder None)."""
    context = ssl.create_default_context()
    # Python kennt nur Zertifikate, die Windows schon einmal gebraucht hat
    context.load_verify_locations(certifi.where())
    request = urllib.request.Request(settings["url"], headers={"User-Agent": "HordeWaechter/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=10, context=context) as response:
            data = json.load(response)
        states = {}
        for ruleset in data["rulesets"]:
            last_open = ruleset.get("lastOpen")
            states[ruleset["key"]] = (ruleset["state"],
                                      datetime.fromisoformat(last_open).astimezone() if last_open else None)
        stale = data.get("stale")
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError) as err:
        raise OnlineError(f"Statusseite nicht erreichbar ({err})")
    if stale:
        raise OnlineError("Die Statusseite liefert gerade nur veraltete Daten")
    if settings["ruleset"] not in states:
        raise SetupError(f"ruleset '{settings['ruleset']}' gibt es nicht. Möglich: {', '.join(states)}")
    return states[settings["ruleset"]]


def describe_lock(state, last_open):
    if state == "open":
        return "Mehrere Spieler kommen rein. Erstelle jetzt in WoW deinen Charakter."
    if state == "maybe":
        return "Ein Spieler meldet Erfolg. Erstelle jetzt in WoW deinen Charakter."
    if last_open:
        day = "" if last_open.date() == datetime.now().date() else f"am {last_open:%d.%m.} "
        return f"Zuletzt offen {day}um {last_open:%H:%M}."
    return "Bisher nicht offen."


def wait_for_stop(seconds):
    """Wartet, bis die Zeit um ist oder Stopp gedrückt wird.

    F9 und die Mausecke gelten hier nicht: Es wird nichts gesteuert, und beides kann beim
    normalen Spielen vorkommen und würde die Wache unbemerkt beenden.
    """
    if stop_requested.wait(seconds):
        raise Aborted("Stopp gedrückt")


def watch_online(cfg):
    """Fragt die Statusseite ab und schlägt Alarm, solange die Horde offen ist."""
    settings = cfg["online"]
    interval = max(5, settings["interval"])
    name = RULESETS.get(settings["ruleset"], settings["ruleset"])
    # PC wach halten, der Bildschirm darf ausgehen
    ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)
    log(f"Ich warte auf die Horde-Freigabe für {name}. WoW muss dafür nicht laufen.")
    last_state = None
    offline_since = None
    warned = False
    while True:
        try:
            state, last_open = fetch_lock(settings)
        except OnlineError as err:
            if last_state != OFFLINE:
                log(str(err))
                offline_since = time.monotonic()
                warned = False
            last_state = OFFLINE
            out.online(OFFLINE, "Ich versuche es weiter.")
            if not warned and time.monotonic() - offline_since >= OFFLINE_ALARM:
                log("Seit fünf Minuten keine Daten. Internet prüfen.")
                play_tones(success=False)
                warned = True
            wait_for_stop(interval)
            continue
        if state != last_state:
            log({"open": f"Die Horde ist frei auf {name}!", "maybe": f"Die Horde ist vielleicht frei auf {name}!",
                 "locked": f"Die Horde ist gesperrt auf {name}."}.get(state, f"{name}: {state}"))
        last_state = state
        out.online(state, describe_lock(state, last_open))
        next_check = time.monotonic() + interval
        while state in settings["alert_on"] and time.monotonic() < next_check:
            play_tones()
            wait_for_stop(0.3)
        wait_for_stop(max(0, next_check - time.monotonic()))


# --- Einrichtung ----------------------------------------------------------------------------


def wait_for_key(cfg, *names):
    """Wartet auf einen neuen Tastendruck und liefert den Namen der Taste."""
    codes = {name: key_code(name) for name in names}
    was_down = dict.fromkeys(names, True)
    shown = None
    while True:
        check_abort(cfg)
        for name, code in codes.items():
            down = bool(user32.GetAsyncKeyState(code) & 0x8000)
            if down and not was_down[name]:
                return name
            was_down[name] = down
        position = tuple(pyautogui.position())
        if position != shown:
            out.status(f"Maus bei [{position[0]}, {position[1]}]")
            shown = position
        time.sleep(0.02)


def calibrate(cfg):
    control = cfg["control"]
    log(f"Maus auf den genannten Punkt stellen und {control['record_key']} drücken.")
    log(f"{control['skip_key']} überspringt (alter Wert bleibt), {control['abort_key']} beendet.")
    log("Zwischendurch kannst du in WoW normal weiterklicken.")
    for point in cfg["points"]:
        optional = " (optional)" if point in OPTIONAL_POINTS else ""
        out.prompt(f"Nächster Punkt: {POINT_LABELS.get(point, point)}{optional}")
        if wait_for_key(cfg, control["record_key"], control["skip_key"]) == control["skip_key"]:
            log("  übersprungen")
            continue
        x, y = pyautogui.position()
        save_value(point, [x, y])
        log(f"  gespeichert: [{x}, {y}]")
        if title_at(x, y) != control["window_title"]:
            log(f"  Achtung, Fenster dort heißt '{title_at(x, y)}'")


def capture(cfg, key):
    record_key = cfg["control"]["record_key"]
    out.prompt(f"Maus auf die linke obere Ecke des Ausschnitts, dann {record_key}")
    wait_for_key(cfg, record_key)
    x1, y1 = pyautogui.position()
    out.prompt(f"Maus auf die rechte untere Ecke, dann {record_key}")
    wait_for_key(cfg, record_key)
    x2, y2 = pyautogui.position()
    if x2 - x1 < 10 or y2 - y1 < 10:
        raise SetupError("Der Ausschnitt ist zu klein oder die Ecken sind vertauscht.")
    out.prompt("Maus wegbewegen, Aufnahme in 3 Sekunden")
    pause(cfg, [3, 3])
    path = CONFIG_PATH.parent / cfg["images"][key]
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(grab([x1, y1, x2 - x1, y2 - y1])).save(path)
    log(f"Gespeichert: {path}")
    if key == "horde_active":
        margin = 40
        left, top = max(0, x1 - margin), max(0, y1 - margin)
        save_value("search_region", [left, top, x2 + margin - left, y2 + margin - top])
        log("search_region wurde passend eingetragen")
        HordeDetector(load_config())  # meldet sofort, wenn das Bild unbrauchbar ist


def check_loop(cfg):
    detector = HordeDetector(cfg)
    log("Test der Erkennung, es wird nichts geklickt")
    while True:
        state, score, color = detector.check()
        out.state(state, score, color)
        pause(cfg, [1, 1])


def watch(cfg, notify_only):
    detector = HordeDetector(cfg)
    if not notify_only:
        check_setup(cfg)
    game = None if notify_only else GameInput(cfg)
    # Bildschirm und PC wach halten, bis das Skript endet
    ctypes.windll.kernel32.SetThreadExecutionState(0x80000003)
    log(f"Überwachung läuft, Abbruch mit {cfg['control']['abort_key']}")
    wait_until_active(cfg, detector, game)
    if game:
        log(create_character(cfg, game))
    final_alarm(cfg)


def run(mode, image=None):
    """Führt einen Modus aus. Liefert 0 bei Erfolg, 1 bei Fehlern und 2 bei Abbruch."""
    stop_requested.clear()
    try:
        cfg = load_config()
        user32.GetAsyncKeyState(key_code(cfg["control"]["abort_key"]))  # alten Druck verwerfen
        if mode == "online":
            watch_online(cfg)
        elif mode == "calibrate":
            calibrate(cfg)
        elif mode == "capture":
            capture(cfg, image)
        elif mode == "check":
            check_loop(cfg)
        else:
            watch(cfg, notify_only=mode == "notify")
    except (Aborted, KeyboardInterrupt) as err:
        log(f"Abgebrochen: {err or 'Strg+C'}")
        return 2
    except SetupError as err:
        log(f"Einrichtung unvollständig: {err}")
        return 1
    except StepError as err:
        log(f"Fehler: {err}")
        final_alarm(cfg, success=False)
        return 1
    return 0


def main():
    parser = argparse.ArgumentParser(description="Meldet, wenn die Horde freigegeben ist.")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--online", action="store_true", help="WoW Forever: Alarm auch ohne laufendes Spiel")
    group.add_argument("--calibrate", action="store_true", help="Klickpunkte aufnehmen")
    group.add_argument("--capture", metavar="BILD", help="Referenzbild aufnehmen",
                       choices=["horde_active", "horde_locked", "name_taken", "created"])
    group.add_argument("--check", action="store_true", help="Erkennung testen, ohne zu klicken")
    group.add_argument("--notify-only", action="store_true", help="nur Alarm, keine Eingaben")
    args = parser.parse_args()
    if args.online:
        return run("online")
    if args.calibrate:
        return run("calibrate")
    if args.capture:
        return run("capture", args.capture)
    if args.check:
        return run("check")
    return run("notify" if args.notify_only else "create")


if __name__ == "__main__":
    sys.exit(main())
