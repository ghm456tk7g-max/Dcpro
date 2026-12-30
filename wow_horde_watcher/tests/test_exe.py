"""Bedient die fertige .exe unter Windows gegen ein nachgebautes Charakterfenster.

    python test_exe.py HordeWaechter.exe bilder/

Prüft Erststart, Kalibrierung, die Wache für Forever, reinen Alarm und automatisches
Erstellen und legt Bildschirmfotos des Programms ab.
"""

import ctypes
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import tkinter as tk
import tomllib
from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from PIL import ImageGrab

user32 = ctypes.WinDLL("user32")
user32.SetProcessDPIAware()
user32.FindWindowW.restype = wintypes.HWND
user32.SendMessageTimeoutW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPWSTR,
                                       wintypes.UINT, wintypes.UINT, ctypes.c_void_p]
user32.keybd_event.argtypes = [wintypes.BYTE, wintypes.BYTE, wintypes.DWORD, ctypes.c_size_t]

sys.stdout.reconfigure(encoding="utf-8")

GAME_TITLE = "World of Warcraft"
APP_TITLE = "Horde-Wächter"
GAME_X = 1010  # so nah, dass das Programm „Zurück“ verdeckt und sich minimieren muss
TAKEN = "Vergeben"
# Mittelpunkt, Beschriftung, Bildschirm
BUTTONS = {
    "horde_button": (300, 80, "", "create"),
    "race_button": (300, 180, "Rasse", "create"),
    "class_button": (300, 230, "Klasse", "create"),
    "back_button": (70, 420, "Zurück", "create"),
    "next_button": (330, 420, "Weiter", "create"),
    "name_field": (200, 300, "", "name"),
    "random_name_button": (330, 300, "Zufall", "name"),
    "create_button": (330, 380, "Erstellen", "name"),
    "popup_ok_button": (200, 200, "OK", "popup"),
    "create_new_button": (200, 380, "Neuer Charakter", "select"),
}


class FakeGame:
    """Mini-Nachbau: gesperrte Horde, Neuladen, Name vergeben, Erfolg."""

    def __init__(self, folder, reloads):
        self.folder = Path(folder)
        self.reloads = reloads  # so oft neu laden, bis die Horde frei ist
        self.loads, self.screen, self.name = 0, "create", ""
        self.root = tk.Tk()
        self.root.title(GAME_TITLE)
        self.root.geometry(f"400x460+{GAME_X}+40")
        self.canvas = tk.Canvas(self.root, bg="#1b2230", highlightthickness=0)
        self.canvas.pack(fill="both", expand=True)
        self.canvas.bind("<ButtonRelease-1>", self.click)
        self.root.bind("<Key>", self.key)
        self.root.update()

    def free(self):
        return self.loads >= self.reloads or (self.folder / "frei").exists()

    def draw(self, free=None):
        free = self.free() if free is None else free
        c = self.canvas
        c.delete("all")
        for x, y, text, screen in BUTTONS.values():
            if screen == self.screen and text:
                c.create_rectangle(x - 60, y - 17, x + 60, y + 17, fill="#3c3c5a", outline="")
                c.create_text(x, y, text=text, fill="white")
        if self.screen == "create":
            red, bright, gold = ("#780a0a", "#e6281e", "#fac83c") if free else ("#2b2b2b", "#626262", "#8c8c8c")
            c.create_rectangle(260, 40, 340, 120, fill=red, outline="")
            c.create_oval(266, 46, 334, 114, fill=bright, outline="")
            c.create_polygon(300, 50, 324, 96, 300, 84, 276, 96, fill=gold)
        elif self.screen == "name":
            c.create_rectangle(120, 283, 265, 317, fill="black", outline="gray")
            c.create_text(192, 300, text=self.name, fill="white")
        elif self.screen == "popup":
            c.create_text(200, 150, text="Dieser Name ist nicht verfügbar", fill="#ff8080")
        elif self.screen == "done":
            c.create_rectangle(120, 380, 280, 420, fill="#c8a014", outline="")
            c.create_text(200, 400, text="WELT BETRETEN", fill="black")
        self.root.update()

    def log(self, text):
        with open(self.folder / "events.txt", "a", encoding="utf-8") as file:
            file.write(text + "\n")

    def click(self, event):
        for key, (x, y, _text, screen) in BUTTONS.items():
            if screen == self.screen and abs(event.x - x) <= 45 and abs(event.y - y) <= 17:
                self.log(key)
                if key == "back_button":
                    self.screen = "select"
                elif key == "create_new_button":
                    self.screen, self.loads = "create", self.loads + 1
                elif key == "next_button" and self.free():
                    self.screen = "name"
                elif key == "popup_ok_button":
                    self.screen = "name"
                elif key == "random_name_button":
                    self.name = "Zufallsname"
                elif key == "create_button":
                    self.screen = "popup" if self.name == TAKEN else "done"
                    self.log(f"Name: {self.name}")
                return

    def key(self, event):
        if self.screen == "name":
            self.name = self.name[:-1] if event.keysym == "BackSpace" else self.name + event.char.strip()

    def save_references(self):
        """Nimmt Referenzbilder und Klickpunkte so auf, wie sie auf dem Monitor liegen."""
        left, top = self.canvas.winfo_rootx(), self.canvas.winfo_rooty()
        shots = [("horde_active", "create", True, (260, 40, 340, 120)),
                 ("horde_locked", "create", False, (260, 40, 340, 120)),
                 ("name_taken", "popup", None, (90, 135, 310, 165)),
                 ("created", "done", None, (120, 380, 280, 420))]
        self.root.attributes("-topmost", True)
        for name, self.screen, free, box in shots:
            self.draw(free)
            time.sleep(0.6)
            area = [n + (left, top)[i % 2] for i, n in enumerate(box)]
            ImageGrab.grab(area).save(self.folder / f"{name}.png")
        points = {key: [left + x, top + y] for key, (x, y, *_rest) in BUTTONS.items()}
        (self.folder / "points.json").write_text(json.dumps(points))
        self.root.destroy()

    def play(self):
        self.log("bereit")
        while True:
            self.draw()
            time.sleep(0.03)


class FakeStatusPage:
    """Nachbau der Statusseite, Zustand umschaltbar."""

    def __init__(self):
        page = self
        self.state = "locked"
        self.answered = []  # Zustände, die das Programm schon bekommen hat

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if page.state != "kaputt" else 503)
                self.end_headers()
                rulesets = [{"key": key, "state": state, "lastOpen": "2026-12-30T01:47:37.398Z"}
                            for key, state in (("us-pvp", "locked"), ("eu-pvp", page.state))]
                self.wfile.write(json.dumps({"stale": False, "rulesets": rulesets}).encode())
                page.answered.append(page.state)

            def log_message(self, *_args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{server.server_port}/"
        threading.Thread(target=server.serve_forever, daemon=True).start()


# --- Testablauf ---


def window_texts():
    """Titel und Inhalt aller sichtbaren Fenster, damit Absturzmeldungen im Protokoll stehen."""
    texts = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def collect(handle, is_child):
        buffer = ctypes.create_unicode_buffer(4000)
        if is_child or user32.IsWindowVisible(handle):
            user32.SendMessageTimeoutW(handle, 0x0D, 4000, buffer, 2, 500, None)  # WM_GETTEXT
            if buffer.value.strip():
                texts.append(("    " if is_child else "Fenster: ") + buffer.value)
            if not is_child:
                user32.EnumChildWindows(handle, collect, 1)
        return True

    user32.EnumWindows(collect, 0)
    return "\n".join(texts)


class Test:
    def __init__(self, exe, shots):
        self.exe, self.shots = Path(exe).resolve(), Path(shots).resolve()
        self.shots.mkdir(parents=True, exist_ok=True)
        self.work = self.exe.parent / "exe_test"
        shutil.rmtree(self.work, ignore_errors=True)
        self.work.mkdir()
        self.data = self.work / "HordeWaechter_Daten"
        self.processes = []

    def launch_app(self, *args):
        shutil.copy(self.exe, self.work)
        app = subprocess.Popen([self.work / self.exe.name, *args])
        self.processes.append(app)
        self.wait(lambda: user32.FindWindowW(None, APP_TITLE), "Programmfenster", 60)
        time.sleep(1)
        user32.SetWindowPos(wintypes.HWND(user32.FindWindowW(None, APP_TITLE)), None, 5, 5, 0, 0, 0x15)
        return app

    def close_app(self, app):
        user32.PostMessageW(wintypes.HWND(user32.FindWindowW(None, APP_TITLE)), 0x10, 0, 0)
        app.wait(15)

    def launch_game(self, *args):
        (self.work / "events.txt").unlink(missing_ok=True)
        game = subprocess.Popen([sys.executable, __file__, "--game", str(self.work), *args])
        self.processes.append(game)
        return game

    def events(self):
        path = self.work / "events.txt"
        return path.read_text(encoding="utf-8").splitlines() if path.exists() else []

    def wait(self, condition, what, seconds=30):
        end = time.time() + seconds
        while not condition():
            if time.time() > end:
                self.shoot("fehler", whole_screen=True)
                print(window_texts())
                sys.exit(f"FEHLER: {what} nicht eingetreten. Ereignisse: {self.events()}")
            time.sleep(0.1)
        print(f"ok: {what}", flush=True)

    def shoot(self, name, whole_screen=False):
        area = None
        if not whole_screen:
            rect = wintypes.RECT()
            handle = wintypes.HWND(user32.FindWindowW(None, APP_TITLE))
            if ctypes.WinDLL("dwmapi").DwmGetWindowAttribute(handle, 9, ctypes.byref(rect), 16):
                user32.GetWindowRect(handle, ctypes.byref(rect))
            area = (rect.left, rect.top, rect.right, rect.bottom)
        ImageGrab.grab(area).save(self.shots / f"{name}.png")

    def press(self, vk):
        scan = user32.MapVirtualKeyW(vk, 0)
        user32.keybd_event(vk, scan, 0, 0)
        time.sleep(0.15)
        user32.keybd_event(vk, scan, 2, 0)
        time.sleep(0.5)

    def config(self):
        return tomllib.loads((self.data / "config.toml").read_text(encoding="utf-8"))

    def set_config(self, **values):
        path = self.data / "config.toml"
        text = path.read_text(encoding="utf-8")
        for key, value in values.items():
            text, count = re.subn(rf"(?m)^{key}\s*=\s*(\[[^\]]*\]|\d+|\"[^\"]*\")", f"{key} = {json.dumps(value)}", text)
            assert count == 1, key
        path.write_text(text, encoding="utf-8")

    def watch_status_page(self):
        """Die Wache läuft ohne Spiel und folgt der Statusseite."""
        page = FakeStatusPage()
        original = self.config()["online"]
        self.set_config(url=page.url, interval=5)
        app = self.launch_app("--online")
        for state, shot in (("locked", "2_forever_gesperrt"), ("maybe", "3_forever_vielleicht"),
                            ("open", "4_forever_offen"), ("kaputt", "8_keine_verbindung")):
            page.state = state
            self.wait(lambda: state in page.answered, f"Statusseite abgefragt: {state}")
            time.sleep(1.5)
            self.shoot(shot)
        self.close_app(app)

        # Einmal die echte Seite, nur als Bild: Ihr Ausfall soll den Build nicht aufhalten
        self.set_config(url=original["url"], interval=original["interval"])
        app = self.launch_app("--online")
        time.sleep(5)
        self.shoot("9_echte_statusseite")
        self.close_app(app)

    def run(self):
        app = self.launch_app()
        self.wait(lambda: (self.data / "config.toml").exists(), "config.toml beim Erststart angelegt")
        self.shoot("1_erster_start")
        self.close_app(app)
        self.watch_status_page()

        self.launch_game("refs").wait(30)
        (self.data / "images").mkdir(exist_ok=True)
        for picture in self.work.glob("*.png"):
            shutil.move(picture, self.data / "images" / picture.name)
        points = json.loads((self.work / "points.json").read_text())

        app = self.launch_app("--calibrate")
        x, y = points["horde_button"]
        user32.SetCursorPos(x, y)
        time.sleep(0.5)
        self.press(0x77)  # F8
        self.wait(lambda: self.config()["points"]["horde_button"] == [x, y], "Klickpunkt mit F8 gespeichert")
        self.shoot("5_klickpunkte_aufnehmen")
        self.press(0x78)  # F9
        self.close_app(app)

        self.set_config(names=[TAKEN, "Yazzy"], check_interval=[0.5, 0.8], refresh_interval=[3, 4],
                        refresh_delay=[0.5, 0.8], alarm_repeats=1, **points)
        user32.SetCursorPos(600, 740)

        game = self.launch_game("99")
        self.wait(lambda: "bereit" in self.events(), "Spiel gestartet")
        app = self.launch_app("--notify-only")
        time.sleep(2)
        self.shoot("6_bildschirm_gesperrt")
        (self.work / "frei").touch()
        time.sleep(4)
        self.shoot("7_bildschirm_frei")
        assert self.events() == ["bereit"], f"Nur Alarm darf nichts klicken: {self.events()}"
        print("ok: reiner Alarm ohne Eingaben", flush=True)
        self.close_app(app)
        game.kill()
        (self.work / "frei").unlink()

        self.launch_game("1")
        self.wait(lambda: "bereit" in self.events(), "Spiel gestartet")
        app = self.launch_app("--create")
        self.wait(lambda: "Name: Yazzy" in self.events(), "Charakter mit Ersatznamen erstellt", 60)
        time.sleep(4)
        self.shoot("10_charakter_erstellt")
        self.shoot("11_ganzer_bildschirm", whole_screen=True)
        assert self.events()[1:3] == ["back_button", "create_new_button"], self.events()
        assert f"Name: {TAKEN}" in self.events()
        self.close_app(app)
        print("TEST OK")


def main():
    if sys.argv[1] == "--game":
        folder, reloads = sys.argv[2:]
        if reloads == "refs":
            FakeGame(folder, 0).save_references()
        else:
            FakeGame(folder, int(reloads)).play()
        return
    test = Test(sys.argv[1], sys.argv[2])
    try:
        test.run()
    finally:
        for process in test.processes:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)


if __name__ == "__main__":
    main()
