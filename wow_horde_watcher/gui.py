"""Fenster für den Horde-Wächter. Die Abläufe selbst stehen in horde_watcher.py.

Startet mit --calibrate, --check, --notify-only oder --create sofort im jeweiligen Modus,
z. B. für eine Desktop-Verknüpfung.
"""

import queue
import subprocess
import sys
import threading
import traceback
from datetime import datetime

import horde_watcher as engine  # vor customtkinter, weil es die Skalierung festlegt

import customtkinter as ctk
from PIL import Image

RED = "#c0392b"
GREEN = "#2fbf71"
GREY = "#8b8d98"
ACCENT = "#e8a33d"
ACCENT_HOVER = "#c9862a"

STATE_COLORS = {engine.ACTIVE: GREEN, engine.LOCKED: RED, engine.NOT_VISIBLE: GREY}
IMAGES = [
    ("horde_active", "Horde frei", "Pflicht: farbiger Horde-Button"),
    ("horde_locked", "Horde gesperrt", "optional: ausgegrauter Button"),
    ("name_taken", "Name vergeben", "optional: Fehlermeldung"),
    ("created", "Erfolg", "optional: z. B. „Welt betreten“"),
]
START_MODES = {"--calibrate": "calibrate", "--check": "check", "--notify-only": "notify", "--create": "create"}
DONE_TITLES = {
    "calibrate": "Klickpunkte gespeichert",
    "capture": "Bild gespeichert",
    "notify": "Horde ist FREI!",
    "create": "Fertig",
}
THUMBNAIL = 40


class QueueOutput:
    """Reicht Meldungen aus dem Arbeits-Thread an das Fenster weiter."""

    def __init__(self, messages):
        self.messages = messages

    def log(self, message):
        self.messages.put(("log", message))

    def prompt(self, message):
        self.messages.put(("prompt", message))

    def status(self, message):
        self.messages.put(("status", message))

    def state(self, state, score, color):
        self.messages.put(("state", state, score, color))


class App(ctk.CTk):
    def __init__(self):
        super().__init__()
        ctk.set_appearance_mode("dark")
        self.title("Horde-Wächter")
        self.geometry("980x660")
        self.minsize(900, 640)
        self.protocol("WM_DELETE_WINDOW", self.close)

        self.messages = queue.Queue()
        engine.out = QueueOutput(self.messages)
        self.worker = None
        self.last_log = ""
        self.start_buttons = []

        self.grid_columnconfigure(1, weight=1)
        self.grid_rowconfigure(0, weight=1)
        self.build_setup()
        self.build_monitor()
        cfg = self.refresh_setup()
        if cfg and cfg["character"]["names"]:
            self.names.insert(0, ", ".join(cfg["character"]["names"]))
        self.after(50, self.poll)
        if len(sys.argv) > 1 and sys.argv[1] in START_MODES:
            self.after(500, self.start, START_MODES[sys.argv[1]])

    # --- Aufbau ---

    def action_button(self, parent, text, command, **options):
        """Knopf, der gesperrt ist, solange etwas läuft."""
        button = ctk.CTkButton(parent, text=text, command=command, **options)
        self.start_buttons.append(button)
        return button

    def card(self, parent, title):
        frame = ctk.CTkFrame(parent)
        frame.pack(fill="x", pady=(0, 12))
        frame.grid_columnconfigure(1, weight=1)
        ctk.CTkLabel(frame, text=title, font=ctk.CTkFont(size=15, weight="bold")).grid(
            row=0, column=0, columnspan=3, padx=14, pady=(10, 4), sticky="w")
        return frame

    def build_setup(self):
        side = ctk.CTkFrame(self, fg_color="transparent")
        side.grid(row=0, column=0, padx=(16, 8), pady=16, sticky="nsw")

        card = self.card(side, "1. Referenzbilder")
        self.image_rows = {}
        for row, (key, title, hint) in enumerate(IMAGES, start=1):
            pady = (5, 14) if row == len(IMAGES) else 5
            picture = ctk.CTkLabel(card, text="", width=THUMBNAIL)
            picture.grid(row=row, column=0, padx=(14, 10), pady=pady)
            text = ctk.CTkLabel(card, text=f"{title}\n{hint}", justify="left", anchor="w", width=220,
                                font=ctk.CTkFont(size=12))
            text.grid(row=row, column=1, pady=pady, sticky="w")
            self.action_button(card, "Aufnehmen", lambda k=key: self.start("capture", k), width=96,
                               fg_color="gray30", hover_color="gray40").grid(row=row, column=2, padx=14, pady=pady)
            self.image_rows[key] = picture

        card = self.card(side, "2. Klickpunkte")
        self.points = ctk.CTkLabel(card, text="", justify="left", anchor="w", wraplength=350,
                                   font=ctk.CTkFont(size=12))
        self.points.grid(row=1, column=0, columnspan=3, padx=14, sticky="w")
        self.action_button(card, "Klickpunkte aufnehmen", lambda: self.start("calibrate"), fg_color="gray30",
                           hover_color="gray40").grid(row=2, column=0, columnspan=3, padx=14, pady=(6, 14),
                                                      sticky="ew")

        card = self.card(side, "3. Charakternamen")
        self.names = ctk.CTkEntry(card, placeholder_text="Erstwunsch, Zweitwunsch")
        self.names.grid(row=1, column=0, columnspan=2, padx=(14, 8), pady=(2, 14), sticky="ew")
        self.names.bind("<Return>", lambda _event: self.save_names())
        self.action_button(card, "Speichern", self.save_names, width=96, fg_color="gray30",
                           hover_color="gray40").grid(row=1, column=2, padx=(0, 14), pady=(2, 14))

        ctk.CTkButton(side, text="Weitere Einstellungen öffnen (config.toml)", fg_color="transparent",
                      border_width=1, command=self.open_config).pack(fill="x")

    def build_monitor(self):
        main = ctk.CTkFrame(self, fg_color="transparent")
        main.grid(row=0, column=1, padx=(8, 16), pady=16, sticky="nsew")
        main.grid_columnconfigure((0, 1), weight=1)
        main.grid_rowconfigure(4, weight=1)

        self.banner = ctk.CTkFrame(main, fg_color="gray25", height=130)
        self.banner.grid(row=0, column=0, columnspan=2, sticky="ew")
        self.banner.pack_propagate(False)
        self.headline = ctk.CTkLabel(self.banner, text="Bereit", font=ctk.CTkFont(size=24, weight="bold"),
                                     wraplength=500)
        self.headline.pack(expand=True, padx=16, pady=(14, 0))
        self.detail = ctk.CTkLabel(self.banner, text="", wraplength=500)
        self.detail.pack(padx=16, pady=(0, 14))

        self.action_button(main, "Überwachen, nur Alarm", lambda: self.start("notify"), height=48,
                           font=ctk.CTkFont(size=15, weight="bold"), fg_color=ACCENT,
                           hover_color=ACCENT_HOVER, text_color="#1a1a1a", text_color_disabled="#6b4c1c").grid(
            row=1, column=0, padx=(0, 6), pady=(12, 6), sticky="ew")
        self.action_button(main, "Überwachen und erstellen", lambda: self.start("create"), height=48,
                           fg_color="gray30", hover_color="gray40").grid(
            row=1, column=1, padx=(6, 0), pady=(12, 6), sticky="ew")
        self.action_button(main, "Erkennung testen", lambda: self.start("check"), fg_color="gray30",
                           hover_color="gray40").grid(row=2, column=0, padx=(0, 6), sticky="ew")
        self.stop_button = ctk.CTkButton(main, text="Stopp", command=engine.stop_requested.set,
                                         fg_color=RED, hover_color="#96281b", state="disabled")
        self.stop_button.grid(row=2, column=1, padx=(6, 0), sticky="ew")
        ctk.CTkLabel(main, text_color=GREY, justify="left", wraplength=520, font=ctk.CTkFont(size=12),
                     text="„Überwachen und erstellen“ steuert das Spiel. Blizzards Endbenutzervertrag verbietet "
                          "das, dein Konto kann gesperrt werden. „Nur Alarm“ sendet keine Eingaben.").grid(
            row=3, column=0, columnspan=2, pady=10, sticky="w")
        self.protocol_box = ctk.CTkTextbox(main, state="disabled", wrap="word")
        self.protocol_box.grid(row=4, column=0, columnspan=2, sticky="nsew")

    # --- Einrichtung anzeigen und speichern ---

    def refresh_setup(self):
        try:
            cfg = engine.load_config()
        except engine.SetupError as err:
            self.add_log(str(err))
            return None
        for key, picture in self.image_rows.items():
            image = Image.new("RGB", (THUMBNAIL, THUMBNAIL), "#3a3a3a")
            path = engine.CONFIG_PATH.parent / cfg["images"][key]
            if path.exists():
                try:
                    image = Image.open(path).convert("RGB")
                except OSError:
                    self.add_log(f"{path.name} ist beschädigt, bitte neu aufnehmen.")
            scale = THUMBNAIL / max(image.size)
            size = tuple(max(1, round(side * scale)) for side in image.size)
            picture.configure(image=ctk.CTkImage(image, size=size))
        count = sum(engine.is_set(cfg, point) for point in cfg["points"])
        missing = [engine.POINT_LABELS.get(p, p) for p in engine.missing_points(cfg)]
        text = f"{count} von {len(cfg['points'])} gesetzt."
        text += f" Es fehlen: {', '.join(missing)}." if missing else " Alles Nötige ist da."
        self.points.configure(text=text)
        return cfg

    def save_names(self):
        names = [name.strip() for name in self.names.get().split(",") if name.strip()]
        try:
            engine.check_names(names)
            engine.save_value("names", names)
        except engine.SetupError as err:
            self.show("Name ungültig", str(err), RED)
            return False
        self.add_log("Namen gespeichert: " + (", ".join(names) or "keine"))
        return True

    def open_config(self):
        subprocess.Popen(["notepad.exe", str(engine.CONFIG_PATH)])

    # --- Ablauf ---

    def start(self, mode, image=None):
        if self.worker or (mode == "create" and not self.save_names()):
            return
        for button in self.start_buttons:
            button.configure(state="disabled")
        self.stop_button.configure(state="normal")
        # Die Anweisungen müssen auch dann sichtbar sein, wenn WoW den Fokus hat
        self.attributes("-topmost", mode in ("calibrate", "capture"))
        self.show("Läuft …", "", "gray25")
        self.worker = threading.Thread(target=self.work, args=(mode, image), daemon=True)
        self.worker.start()

    def work(self, mode, image):
        try:
            code = engine.run(mode, image)
        except Exception as err:
            self.messages.put(("log", f"Unerwarteter Fehler: {err}\n{traceback.format_exc()}"))
            code = 1
        self.messages.put(("done", mode, code))

    def poll(self):
        while not self.messages.empty():
            kind, *values = self.messages.get()
            if kind == "log":
                self.add_log(values[0])
            elif kind == "prompt":
                self.add_log(values[0])
                self.show(values[0], "", "#2d5f8b")
            elif kind == "status":
                self.detail.configure(text=values[0])
            elif kind == "state":
                state, score, color = values
                self.show(f"Horde {state}", f"Form {score:.2f}   Farbe {color:.2f}", STATE_COLORS[state])
            else:
                self.finish(*values)
        self.after(50, self.poll)

    def finish(self, mode, code):
        self.worker = None
        self.attributes("-topmost", False)
        for button in self.start_buttons:
            button.configure(state="normal")
        self.stop_button.configure(state="disabled")
        if code == 0:
            detail = "Jetzt in WoW den Charakter erstellen." if mode == "notify" else self.last_log
            self.show(DONE_TITLES[mode], detail, GREEN)
        elif code == 2:
            self.show("Gestoppt", self.last_log, "gray25")
        else:
            self.show("Das hat nicht geklappt", self.last_log, RED)
        self.refresh_setup()

    def show(self, headline, detail, color):
        self.banner.configure(fg_color=color)
        self.headline.configure(text=headline)
        self.detail.configure(text=detail)

    def add_log(self, message):
        self.last_log = message
        self.protocol_box.configure(state="normal")
        self.protocol_box.insert("end", f"{datetime.now():%H:%M:%S}  {message}\n")
        self.protocol_box.configure(state="disabled")
        self.protocol_box.see("end")

    def close(self):
        engine.stop_requested.set()
        if self.worker:
            self.worker.join(timeout=2)  # lässt eine gedrückte Maustaste noch los
        self.destroy()


if __name__ == "__main__":
    App().mainloop()
