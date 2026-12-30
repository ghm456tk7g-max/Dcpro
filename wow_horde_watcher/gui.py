"""Fenster für den Horde-Wächter. Die Abläufe selbst stehen in horde_watcher.py.

Startet mit --online, --calibrate, --check, --notify-only oder --create sofort im
jeweiligen Modus, z. B. für eine Desktop-Verknüpfung.
"""

import queue
import subprocess
import sys
import threading
import traceback
import webbrowser
from datetime import datetime
from tkinter import font as tkfont

import horde_watcher as engine  # vor customtkinter, weil es die Skalierung festlegt

import customtkinter as ctk
from PIL import Image

import art

# Farben: dunkles Holz, Pergament, Gold und Karmesin
GROUND = "#1b1512"
PANEL = "#261e19"
FIELD = "#17110e"
EDGE = "#3f3229"
TEXT = "#f0e6d6"
MUTED = "#ab9b88"
GOLD = "#dba545"
GOLD_HOVER = "#edbd63"
BUTTON = "#3a2e26"
BUTTON_HOVER = "#4b3c32"
DONE = "#6fb56a"

# Hintergrund der großen Anzeige je nach Lage
IDLE = "#2b221c"
HIDDEN = "#33302f"
BLOCKED = "#5a1812"
OPEN = "#1f5233"
ASK = "#1f4257"
MAYBE = "#6e4a0f"

STATES = {
    engine.ACTIVE: ("Die Horde ist frei!", OPEN),
    engine.LOCKED: ("Die Horde ist gesperrt", BLOCKED),
    engine.NOT_VISIBLE: ("Horde-Button nicht zu sehen", HIDDEN),
}
# Meldungen der Statusseite: Überschrift, Hintergrund, wie weit das Tor offen ist
ONLINE_STATES = {
    "locked": ("Die Horde ist gesperrt", BLOCKED, 0.0),
    "maybe": ("Vielleicht frei!", MAYBE, 0.5),
    "open": ("Die Horde ist frei!", OPEN, 1.0),
    engine.OFFLINE: ("Keine Verbindung", HIDDEN, 0.0),
}
SOURCE_PAGE = "https://wowforeverhorde.com"
IMAGES = [
    ("horde_active", "Horde frei", "farbiger Horde-Button"),
    ("horde_locked", "Horde gesperrt", "ausgegrauter Button, optional"),
    ("name_taken", "Name vergeben", "Fehlermeldung, optional"),
    ("created", "Erfolg", "z. B. „Welt betreten“, optional"),
]
START_MODES = {"--online": "online", "--calibrate": "calibrate", "--check": "check", "--notify-only": "notify",
               "--create": "create"}
DONE_TITLES = {
    "calibrate": "Klickpunkte gespeichert",
    "capture": "Bild gespeichert",
    "notify": "Die Horde ist frei!",
    "create": "Charakter fertig",
}
THUMBNAIL = 42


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

    def online(self, state, message):
        self.messages.put(("online", state, message))


class Meter(ctk.CTkFrame):
    """Balken mit Markierung für die Schwelle, ab der ein Wert zählt."""

    def __init__(self, parent, title, fonts):
        super().__init__(parent, fg_color="transparent")
        self.grid_columnconfigure(1, weight=1)
        ctk.CTkLabel(self, text=title, width=44, height=20, anchor="w", font=fonts["small"]).grid(row=0, column=0)
        self.bar = ctk.CTkProgressBar(self, height=8, corner_radius=4, fg_color=FIELD, progress_color=GOLD)
        self.bar.grid(row=0, column=1, sticky="ew")
        self.mark = ctk.CTkFrame(self.bar, width=2, height=8, fg_color=TEXT, corner_radius=0)
        self.value = ctk.CTkLabel(self, text="", width=44, height=20, anchor="e", font=fonts["small"])
        self.value.grid(row=0, column=2)

    def set(self, value, threshold):
        self.bar.set(min(1, max(0, value)))
        self.mark.place(relx=threshold, rely=0.5, anchor="center")
        self.value.configure(text=f"{value:.2f}".replace(".", ","))


class Badge(ctk.CTkFrame):
    """Runde Schrittnummer, die nach dem Erledigen zum Haken wird."""

    def __init__(self, parent, number, font):
        super().__init__(parent, width=26, height=26, corner_radius=13, fg_color=BUTTON)
        self.number = str(number)
        self.done = False
        self.label = ctk.CTkLabel(self, text=self.number, width=16, height=16, text_color=GOLD, font=font)
        self.label.place(relx=0.5, rely=0.5, anchor="center")

    def set_done(self, done):
        self.done = done
        self.configure(fg_color=DONE if done else BUTTON)
        self.label.configure(text="✓" if done else self.number, text_color="#10240f" if done else GOLD)


class App(ctk.CTk):
    def __init__(self):
        super().__init__(fg_color=GROUND)
        ctk.set_appearance_mode("dark")
        self.title("Horde-Wächter")
        self.iconbitmap(str(engine.APP_DIR / "icon.ico"))
        self.geometry("1080x700")
        self.minsize(1000, 660)
        self.protocol("WM_DELETE_WINDOW", self.close)

        serif = next((f for f in ("Palatino Linotype", "Constantia", "Georgia") if f in tkfont.families()), "serif")
        self.fonts = {
            "headline": ctk.CTkFont(serif, 30, "bold"),
            "prompt": ctk.CTkFont(serif, 23, "bold"),
            "title": ctk.CTkFont(serif, 18, "bold"),
            "strong": ctk.CTkFont("Segoe UI", 15, "bold"),
            "body": ctk.CTkFont("Segoe UI", 13),
            "label": ctk.CTkFont("Segoe UI", 13, "bold"),
            "small": ctk.CTkFont("Segoe UI", 12),
        }
        self.messages = queue.Queue()
        engine.out = QueueOutput(self.messages)
        self.worker = None
        self.last_log = ""
        self.setup_buttons = []
        self.opening = 0.0
        self.opening_goal = 0.0
        self.flame = 0
        self.cfg = None

        self.grid_columnconfigure(1, weight=1)
        self.grid_rowconfigure(0, weight=1)
        self.build_setup()
        self.build_monitor()
        self.refresh_setup()
        if self.cfg and self.cfg["character"]["names"]:
            self.names.insert(0, ", ".join(self.cfg["character"]["names"]))
        self.show("Bereit", "Für WoW Forever musst du nichts einrichten. Starte einfach die Wache.", IDLE)
        self.show_controls(None)
        self.after(50, self.poll)
        if len(sys.argv) > 1 and sys.argv[1] in START_MODES:
            self.after(500, self.start, START_MODES[sys.argv[1]])

    # --- Aufbau: Einrichtung ---

    def small_button(self, parent, text, command, **options):
        """Knopf der Einrichtung, gesperrt solange etwas läuft."""
        button = ctk.CTkButton(parent, text=text, command=command, height=30, corner_radius=6, fg_color=BUTTON,
                               hover_color=BUTTON_HOVER, text_color=TEXT, text_color_disabled="#75685b",
                               font=self.fonts["body"], **options)
        self.setup_buttons.append(button)
        return button

    def step(self, parent, number, title, hint):
        """Überschrift eines Schritts. Liefert (Rahmen für den Inhalt, Nummer)."""
        if number > 1:
            ctk.CTkFrame(parent, height=2, corner_radius=0, fg_color=EDGE).pack(fill="x", padx=18, pady=(16, 0))
        frame = ctk.CTkFrame(parent, fg_color="transparent")
        frame.pack(fill="x", padx=18, pady=(14, 0))
        frame.grid_columnconfigure(1, weight=1)
        badge = Badge(frame, number, self.fonts["label"])
        badge.grid(row=0, column=0, sticky="w")
        ctk.CTkLabel(frame, text=title, text_color=TEXT, font=self.fonts["title"]).grid(
            row=0, column=1, padx=10, sticky="w")
        ctk.CTkLabel(frame, text=hint, text_color=MUTED, font=self.fonts["small"]).grid(row=0, column=2, sticky="e")
        body = ctk.CTkFrame(parent, fg_color="transparent")
        body.pack(fill="x", padx=18, pady=(8, 0))
        body.grid_columnconfigure(1, weight=1)
        return body, badge

    def build_setup(self):
        side = ctk.CTkFrame(self, fg_color=PANEL, corner_radius=12, width=400)
        side.grid(row=0, column=0, padx=(16, 8), pady=16, sticky="ns")
        side.pack_propagate(False)

        ctk.CTkLabel(side, text="Nur für die Bildschirm-Überwachung nötig, nicht für Forever", text_color=MUTED,
                     font=self.fonts["small"]).pack(anchor="w", padx=18, pady=(12, 0))
        body, self.images_badge = self.step(side, 1, "Referenzbilder", "")
        self.image_rows = {}
        for row, (key, title, hint) in enumerate(IMAGES):
            picture = ctk.CTkLabel(body, text="", width=THUMBNAIL, height=THUMBNAIL)
            picture.grid(row=row, column=0, padx=(0, 12), pady=3)
            words = ctk.CTkFrame(body, fg_color="transparent")
            words.grid(row=row, column=1, sticky="w")
            ctk.CTkLabel(words, text=title, height=18, text_color=TEXT, font=self.fonts["label"]).pack(anchor="w")
            ctk.CTkLabel(words, text=hint, height=16, text_color=MUTED, font=self.fonts["small"]).pack(anchor="w")
            button = self.small_button(body, "Aufnehmen", lambda k=key: self.start("capture", k), width=96)
            button.grid(row=row, column=2, padx=(12, 0))
            self.image_rows[key] = picture, button

        body, self.points_badge = self.step(side, 2, "Klickpunkte", "nur zum Erstellen")
        self.dots = ctk.CTkFrame(body, fg_color="transparent")
        self.dots.grid(row=0, column=0, columnspan=2, sticky="w")
        self.small_button(body, "Aufnehmen", lambda: self.start("calibrate"), width=96).grid(row=0, column=2)
        self.points = ctk.CTkLabel(body, text="", justify="left", anchor="w", wraplength=345, text_color=MUTED,
                                   font=self.fonts["small"])
        self.points.grid(row=1, column=0, columnspan=3, pady=(6, 0), sticky="w")

        body, self.names_badge = self.step(side, 3, "Charakternamen", "nur zum Erstellen")
        self.names = ctk.CTkEntry(body, placeholder_text="Erstwunsch, Zweitwunsch", height=32, corner_radius=6,
                                  fg_color=FIELD, border_color=EDGE, border_width=1, text_color=TEXT,
                                  placeholder_text_color="#8a7b6b", font=self.fonts["body"])
        self.names.grid(row=0, column=0, columnspan=2, sticky="ew")
        self.names.bind("<Return>", lambda _event: self.save_names())
        self.small_button(body, "Speichern", self.save_names, width=96).grid(row=0, column=2, padx=(12, 0))

        ctk.CTkButton(side, text="Weitere Einstellungen öffnen", height=26, fg_color="transparent",
                      hover_color=BUTTON, text_color=MUTED, font=self.fonts["small"],
                      command=self.open_config).pack(side="bottom", pady=12)

    # --- Aufbau: Überwachung ---

    def build_monitor(self):
        main = ctk.CTkFrame(self, fg_color="transparent")
        main.grid(row=0, column=1, padx=(8, 16), pady=16, sticky="nsew")
        main.grid_columnconfigure(0, weight=1)
        main.grid_rowconfigure(2, weight=1)

        self.banner = ctk.CTkFrame(main, corner_radius=12, height=230)
        self.banner.grid(row=0, column=0, sticky="ew")
        self.banner.grid_propagate(False)
        self.banner.grid_columnconfigure(1, weight=1)
        self.banner.grid_rowconfigure(0, weight=1)
        self.gate = ctk.CTkLabel(self.banner, text="")
        self.gate.grid(row=0, column=0, padx=(22, 20))
        words = ctk.CTkFrame(self.banner, fg_color="transparent")
        words.grid(row=0, column=1, padx=(0, 22), sticky="ew")
        self.headline = ctk.CTkLabel(words, text="", justify="left", anchor="w", wraplength=310, text_color=TEXT)
        self.headline.pack(fill="x")
        self.detail = ctk.CTkLabel(words, text="", justify="left", anchor="w", wraplength=310, text_color="#dccdb8",
                                   font=self.fonts["body"])
        self.detail.pack(fill="x", pady=(6, 0))
        self.meters = ctk.CTkFrame(words, fg_color="transparent")
        self.shape_meter = Meter(self.meters, "Form", self.fonts)
        self.color_meter = Meter(self.meters, "Farbe", self.fonts)
        for meter in (self.shape_meter, self.color_meter):
            meter.pack(fill="x")

        controls = ctk.CTkFrame(main, fg_color="transparent")
        controls.grid(row=1, column=0, pady=14, sticky="ew")
        controls.grid_columnconfigure(0, weight=1)
        self.build_start_controls(controls)
        self.build_running_controls(controls)

        self.protocol_box = ctk.CTkTextbox(main, state="disabled", wrap="word", corner_radius=12, fg_color=PANEL,
                                           text_color=TEXT, font=self.fonts["body"], border_spacing=10,
                                           scrollbar_button_color=BUTTON, scrollbar_button_hover_color=BUTTON_HOVER)
        self.protocol_box.grid(row=2, column=0, sticky="nsew")
        self.protocol_box.tag_config("time", foreground="#8a7b6b")

    def build_start_controls(self, parent):
        self.start_controls = ctk.CTkFrame(parent, fg_color="transparent")
        self.start_controls.grid_columnconfigure((0, 1, 2), weight=1, uniform="start")
        self.online_button = ctk.CTkButton(self.start_controls, text="", command=lambda: self.start("online"),
                                           height=50, corner_radius=8, fg_color=GOLD, hover_color=GOLD_HOVER,
                                           text_color="#24170a", font=self.fonts["strong"])
        self.online_button.grid(row=0, column=0, columnspan=2, sticky="ew")
        source = ctk.CTkFrame(self.start_controls, fg_color="transparent")
        source.grid(row=1, column=0, columnspan=3, padx=6, pady=(4, 0), sticky="w")
        ctk.CTkLabel(source, text="WoW muss nicht laufen, es gehen keine Eingaben an das Spiel. Daten von",
                     text_color=MUTED, font=self.fonts["small"]).pack(side="left")
        ctk.CTkButton(source, text="wowforeverhorde.com", width=10, height=20, fg_color="transparent",
                      hover_color=BUTTON, text_color=GOLD, font=self.fonts["small"],
                      command=lambda: webbrowser.open(SOURCE_PAGE)).pack(side="left")
        ctk.CTkButton(self.start_controls, text="Warnton probehören", height=32, corner_radius=6, fg_color=BUTTON,
                      hover_color=BUTTON_HOVER, text_color=TEXT, font=self.fonts["body"],
                      command=self.test_sound).grid(row=0, column=2, padx=(10, 0), sticky="nsew")

        ctk.CTkLabel(self.start_controls, text="Bildschirm überwachen", text_color=TEXT,
                     font=self.fonts["label"]).grid(row=2, column=0, columnspan=3, padx=6, pady=(12, 4), sticky="w")
        for column, (text, mode) in enumerate((("Erkennung testen", "check"), ("Nur Alarm", "notify"),
                                               ("Alarm und erstellen", "create"))):
            ctk.CTkButton(self.start_controls, text=text, command=lambda m=mode: self.start(m), height=32,
                          corner_radius=6, fg_color="transparent", hover_color=BUTTON, border_width=1,
                          border_color="#7d6342", text_color=TEXT, font=self.fonts["body"]).grid(
                row=3, column=column, padx=(0 if column == 0 else 5, 0 if column == 2 else 5), sticky="ew")
        ctk.CTkLabel(self.start_controls, justify="left", wraplength=600, text_color=MUTED, font=self.fonts["small"],
                     text="Nur für Realms, die den Horde-Button ausgrauen. Forever zeigt die Sperre erst als "
                          "Meldung und würde hier als frei gelten. „Alarm und erstellen“ steuert das Spiel. Blizzards Endbenutzervertrag "
                          "verbietet das, dein Konto kann gesperrt werden.").grid(
            row=4, column=0, columnspan=3, padx=6, pady=(6, 0), sticky="w")

    def build_running_controls(self, parent):
        self.running_controls = ctk.CTkFrame(parent, fg_color="transparent")
        self.running_controls.grid_columnconfigure(0, weight=1)
        self.key_hints = ctk.CTkFrame(self.running_controls, fg_color="transparent")
        self.key_hints.grid(row=0, column=0, sticky="w")
        ctk.CTkButton(self.running_controls, text="Stopp", command=engine.stop_requested.set, width=150, height=50,
                      corner_radius=8, fg_color=art.CRIMSON, hover_color="#c23a2f", text_color=TEXT,
                      font=self.fonts["strong"]).grid(row=0, column=1)

    def show_controls(self, mode):
        """Zeigt nur, was gerade geht: Startknöpfe oder Tasten und Stopp."""
        self.start_controls.grid_forget()
        self.running_controls.grid_forget()
        for child in self.key_hints.winfo_children():
            child.destroy()
        if mode is None:
            self.start_controls.grid(row=0, column=0, sticky="ew")
            return
        control = self.cfg["control"] if self.cfg else {}
        hints = []
        if mode in ("calibrate", "capture"):
            hints.append((control.get("record_key"), "Position speichern"))
        if mode == "calibrate":
            hints.append((control.get("skip_key"), "überspringen"))
        if mode == "online":
            ctk.CTkLabel(self.key_hints, text="Du kannst WoW schließen oder normal spielen.", text_color=MUTED,
                         font=self.fonts["body"]).pack(side="left")
        else:
            hints.append((control.get("abort_key"), "abbrechen"))
        for key, meaning in hints:
            if key:
                ctk.CTkLabel(self.key_hints, text=key, width=36, height=28, corner_radius=5, fg_color=TEXT,
                             text_color="#24170a", font=self.fonts["label"]).pack(side="left")
                ctk.CTkLabel(self.key_hints, text=meaning, text_color=MUTED, font=self.fonts["body"]).pack(
                    side="left", padx=(8, 18))
        self.running_controls.grid(row=0, column=0, sticky="ew")

    # --- Einrichtung anzeigen und speichern ---

    def refresh_setup(self):
        try:
            self.cfg = cfg = engine.load_config()
        except engine.SetupError as err:
            self.add_log(str(err))
            return
        for key, (picture, button) in self.image_rows.items():
            image = None
            path = engine.CONFIG_PATH.parent / cfg["images"][key]
            if path.exists():
                try:
                    image = Image.open(path).convert("RGB")
                except OSError:
                    self.add_log(f"{path.name} ist beschädigt, bitte neu aufnehmen.")
            picture.configure(image=ctk.CTkImage(art.thumbnail(image, THUMBNAIL, FIELD, "#5a4838"),
                                                 size=(THUMBNAIL, THUMBNAIL)))
            button.configure(text="Ersetzen" if image else "Aufnehmen")
            if key == "horde_active":  # nur dieses Bild ist Pflicht
                self.images_badge.set_done(image is not None)

        for child in self.dots.winfo_children():
            child.destroy()
        for point in cfg["points"]:
            done = engine.is_set(cfg, point)
            ctk.CTkFrame(self.dots, width=14, height=14, corner_radius=7, border_width=0 if done else 2,
                         border_color="#6b5846", fg_color=GOLD if done else FIELD).pack(side="left", padx=(0, 6))
        missing = [engine.POINT_LABELS.get(p, p) for p in engine.missing_points(cfg)]
        self.points.configure(text="Fehlt noch: " + ", ".join(missing) if missing else "Alles Nötige ist gesetzt.")
        self.points_badge.set_done(not missing)
        self.names_badge.set_done(bool(cfg["character"]["names"]))
        self.online_button.configure(text=f"Bescheid geben, wenn die Horde frei ist ({self.ruleset_name()})")

    def save_names(self):
        names = [name.strip() for name in self.names.get().split(",") if name.strip()]
        try:
            engine.check_names(names)
            engine.save_value("names", names)
        except engine.SetupError as err:
            self.show("Name ungültig", str(err), BLOCKED)
            return False
        self.add_log("Namen gespeichert: " + (", ".join(names) or "keine"))
        self.refresh_setup()
        return True

    def test_sound(self):
        threading.Thread(target=engine.play_tones, daemon=True).start()

    def open_config(self):
        subprocess.Popen(["notepad.exe", str(engine.CONFIG_PATH)])

    # --- Ablauf ---

    def start(self, mode, image=None):
        if self.worker or (mode == "create" and not self.save_names()):
            return
        self.refresh_setup()  # config.toml kann im Editor geändert worden sein
        if not self.cfg:
            return
        for button in self.setup_buttons:
            button.configure(state="disabled")
        self.show_controls(mode)
        # Die Anweisungen müssen auch dann sichtbar sein, wenn WoW den Fokus hat
        self.attributes("-topmost", mode in ("calibrate", "capture"))
        self.show("Einen Moment …", "", IDLE)
        if mode in ("notify", "create") and self.covers_game(mode):
            self.add_log("Das Fenster verdeckt WoW und wird solange minimiert.")
            self.iconify()
        self.worker = threading.Thread(target=self.work, args=(mode, image), daemon=True)
        self.worker.start()

    def covers_game(self, mode):
        """Liegt dieses Fenster über dem Suchbereich oder über einem Klickpunkt?"""
        left, top = self.winfo_x(), self.winfo_y()
        right = self.winfo_rootx() + self.winfo_width() + 10
        bottom = self.winfo_rooty() + self.winfo_height() + 10
        x, y, width, height = self.cfg["detection"]["search_region"]
        areas = [(x, y, x + width, y + height)] if width and height else []
        if mode == "create":
            areas += [(x, y, x, y) for x, y in self.cfg["points"].values() if (x, y) != (0, 0)]
        return any(a[0] <= right and a[2] >= left and a[1] <= bottom and a[3] >= top for a in areas)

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
                self.show(values[0].replace(": ", ":\n"), "", ASK, font="prompt")
            elif kind == "status":
                self.detail.configure(text=values[0])
            elif kind == "state":
                self.show_state(*values)
            elif kind == "online":
                self.show_online(*values)
            else:
                self.finish(*values)
        self.after(50, self.poll)

    def show_state(self, state, score, color):
        title, background = STATES[state]
        self.flame = 1 - self.flame  # die Fackeln zeigen, dass weiter geprüft wird
        self.show(title, f"Zuletzt geprüft um {datetime.now():%H:%M:%S}", background,
                  opening=1.0 if state == engine.ACTIVE else 0.0)
        detection = self.cfg["detection"]
        self.shape_meter.set(score, detection["match_threshold"])
        self.color_meter.set(color, detection["color_threshold"])
        self.meters.pack(fill="x", pady=(12, 0))

    def show_online(self, state, message):
        title, background, opening = ONLINE_STATES.get(state, (state, HIDDEN, 0.0))
        self.flame = 1 - self.flame
        self.show(title, f"{message}\n{self.ruleset_name()}, geprüft um {datetime.now():%H:%M:%S}", background,
                  opening=opening)
        if state in self.cfg["online"]["alert_on"]:
            engine.user32.FlashWindow(int(self.wm_frame(), 16), True)  # Symbol in der Taskleiste blinkt

    def ruleset_name(self):
        ruleset = self.cfg["online"]["ruleset"] if self.cfg else "eu-pvp"
        return engine.RULESETS.get(ruleset, ruleset)

    def finish(self, mode, code):
        self.worker = None
        self.attributes("-topmost", False)
        if self.state() == "iconic" and not (mode == "notify" and code == 0):
            self.deiconify()  # bei freier Horde bleibt WoW im Vordergrund
        for button in self.setup_buttons:
            button.configure(state="normal")
        self.show_controls(None)
        if code == 0:
            detail = "Jetzt in WoW den Charakter erstellen." if mode == "notify" else self.last_log
            self.show(DONE_TITLES[mode], detail, OPEN, opening=1.0 if mode in ("notify", "create") else 0.0)
        elif code == 2:
            self.show("Überwachung beendet" if mode in ("online", "notify", "create") else "Beendet", self.last_log, IDLE)
        else:
            self.show("Das hat nicht geklappt", self.last_log, BLOCKED)
        self.refresh_setup()
        self.update_idletasks()  # das Protokoll ist jetzt niedriger
        self.protocol_box.see("end")

    def show(self, headline, detail, background, font="headline", opening=0.0):
        self.banner.configure(fg_color=background)
        self.headline.configure(text=headline, font=self.fonts[font])
        self.detail.configure(text=detail)
        self.meters.pack_forget()
        moving = self.opening != self.opening_goal
        self.opening_goal = opening
        if not moving:
            self.move_gate()

    def move_gate(self):
        """Zeichnet das Tor und hebt oder senkt das Gitter Stück für Stück bis zum Ziel."""
        step = 0.1 if self.opening_goal > self.opening else -0.2
        if abs(self.opening_goal - self.opening) <= abs(step):
            self.opening = self.opening_goal
        else:
            self.opening = round(self.opening + step, 2)
        self.gate.configure(image=ctk.CTkImage(art.gate(self.opening, self.flame), size=art.GATE_SIZE))
        if self.opening != self.opening_goal:
            self.after(40, self.move_gate)

    def add_log(self, message):
        self.last_log = message
        self.protocol_box.configure(state="normal")
        self.protocol_box.insert("end", f"{datetime.now():%H:%M:%S}   ", "time")
        self.protocol_box.insert("end", message.strip() + "\n")
        self.protocol_box.configure(state="disabled")
        self.protocol_box.see("end")

    def close(self):
        engine.stop_requested.set()
        if self.worker:
            self.worker.join(timeout=2)  # lässt eine gedrückte Maustaste noch los
        self.destroy()


if __name__ == "__main__":
    App().mainloop()
