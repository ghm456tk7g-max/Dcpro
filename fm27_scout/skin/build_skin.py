"""Baut den Moneyball-Skin für FM27 (Format: Ordner mit skin.json + USS, wird von FM27 aus
Dokumente\\Sports Interactive\\Football Manager 27\\skins geladen).

Der Skin setzt nur FM27-Design-Variablen (Farben, Schriften, Rundungen). Er ersetzt keine Bildschirme.
Aufruf: python build_skin.py <Ordner mit Barlow-TTFs und OFL.txt>
"""

import os
import shutil
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "Moneyball_Skin_FM27")
VIEWS = os.path.join(HERE, "..", "views")

# Palette
G, P, P2, LINE = "#0C1F19", "#132A22", "#183329", "#23443A"
DEEP, PITCH, PITCH2 = "#07130F", "#0F3D2E", "#155240"
INK, INK2, MUTE = "#E8EFE9", "#A9BDB1", "#7F978A"
ACC, ACC2, ACC3, ACCD, ACCL = "#FF5A36", "#FF7A5C", "#FF8A6B", "#C8371E", "#FFB8A3"
OK, OKD, NO, WARN = "#3CCF7F", "#1F9D5C", "#FF6B4A", "#E6A23C"

# Rot -> Grün für Daten (Moneyball-Kern): Werte und Attribute auf einen Blick
RAMP10 = ["#FF4D3A", "#FF6A3D", "#FF8A3D", "#F2A541", "#D9BE4A", "#B9CC55", "#93D35E", "#6BD567", "#46D170", "#22C978"]
RAMP5 = ["#FF4D3A", "#FF8A3D", "#D9BE4A", "#7FD35A", "#22C978"]
RAMP5_SOFT = ["#B8473A", "#B8743A", "#A3954A", "#5E9E55", "#2F9E62"]


def a(hex6, alpha):
    return hex6 + alpha


def attr_colour(v):
    # FM-Attribute 1–20: schwach rot, Mittelmaß hell, stark grün
    return ("#FF5A47" if v <= 5 else "#FF9A57" if v <= 8 else "#E6C34A" if v <= 10 else "#D3DED6" if v <= 12
            else "#A6E07A" if v <= 14 else "#5ED97A" if v <= 16 else "#2FCF6F" if v <= 18 else "#1FE38A")


def ramp(n, colours):
    # n Werte gleichmäßig aus einer Farbliste
    return [colours[round(i * (len(colours) - 1) / (n - 1))] for i in range(n)]


T = {}
# Grundflächen und Text
T.update({
    "global-background": G, "background": G, "cards-background": P,
    "global-text-primary": INK, "global-text-secondary": INK2, "global-text-primary-alt": G,
    "global-text-primary-mens": ACCL, "global-text-men-primary": ACCL, "global-text-secondary-mens": INK2,
    "global-text-men-secondary": INK2, "status-mens-normal-text": ACCL, "layout-ui-cell-focus-mens-normal-text": ACCL,
    "modal-text-primary": INK,
    "global-lift-surface-soft": "#FFFFFF0A", "global-lift-surface-base": "#FFFFFF14", "global-lift-surface-strong": "#FFFFFF33",
    "global-sink-surface-soft": "#00000033", "global-sink-surface-base": "#0000004D", "global-sink-surface-strong": "#000000A6",
    "layout-surfaces-color": a(INK, "1F"), "layout-surfaces-modal-surface": P, "layout-surfaces-modules-modal": P,
    "layout-surfaces-report-surface-default": "#10241D", "layout-surfaces-cards-surface": P,
    "layout-surfaces-tools-surface": "#10241D",
    "layout-surfaces-breadcrumb-title-active": INK, "layout-surfaces-breadcrumb-title-inactive": INK2,
    "layout-surfaces-breadcrumb-divider-active": ACC, "layout-surfaces-breadcrumb-divider-inactive": a(INK, "4D"),
    "layout-dividers-surface": a(INK, "29"),
    "layout-ui-cards-light-background": P, "layout-ui-cards-light-border": a(INK, "1F"),
    "layout-ui-cards-dark-background": P, "layout-ui-cards-dark-border": a(INK, "1F"),
    "colours-ui-deep": "#0A1914", "colours-ui-base": "#10241D", "colours-ui-soft": P, "colours-ui-strong": "#1B382D",
    "colours-ui-text-soft": INK2, "colours-ui-text-strong": INK,
})
# Kacheln und Module
T.update({
    "tiles-surface-light-default": "#FFFFFF0A", "tiles-surface-light-hover": "#FFFFFF14", "tiles-surface-light-pressed": "#FFFFFF1F",
    "tiles-surface-dark-default": "#00000059", "tiles-surface-dark-hover": "#00000073", "tiles-surface-dark-pressed": "#0000008C",
    "layout-modules-tiles-background": P, "layout-modules-tiles-surface-default": "#0000004D",
    "layout-modules-tiles-title-color": ACC3, "layout-modules-tiles-heading": ACC, "layout-tiles-heading": ACC,
    "layout-modules-tiles-border-color": a(INK, "1F"), "layout-modules-tiles-interaction-border-color": a(ACC, "24"),
    "layout-modules-tiles-interaction-surface-default": a(G, "D9"), "layout-modules-tiles-interaction-surface-hover": a(G, "BF"),
    "layout-modules-tiles-interaction-surface-pressed": a(G, "AB"),
    "layout-modules-block-surface": "#00000000", "layout-modules-block-border-colour": a(INK, "1F"),
})
# Tabellen: ruhig, Auswahl in Signalorange
T.update({
    "data-tables-background": "#00000000", "data-tables-background-odd": "#FFFFFF08", "data-tables-background-accent": "#FFFFFF0A",
    "data-tables-background-hover": a(ACC, "1F"), "data-tables-background-selected": a(ACC, "47"),
    "data-tables-background-focus-cell": a(ACC, "66"), "data-tables-border": a(INK, "14"), "data-tables-border-selected": ACC,
    "data-tables-accent-blue": "#4FA3FF", "data-tables-accent-red": NO, "data-tables-accent-green": OK,
    "data-tables-accent-orange": "#FF8A3D", "data-tables-accent-purple": "#B98CFF",
})
# Interaktion und Rückmeldungen
T.update({
    "theme-core-base-surface-base-default": "#FFFFFF14", "theme-core-base-surface-base-hover": "#FFFFFF24",
    "theme-core-base-surface-base-pressed": "#FFFFFF14", "theme-core-base-surface-base-disabled": "#00000000",
    "theme-core-base-surface-soft-default": "#FFFFFF0A", "theme-core-base-surface-soft-hover": "#FFFFFF1F",
    "theme-core-base-surface-soft-pressed": "#FFFFFF14", "theme-core-base-surface-soft-disabled": "#00000059",
    "theme-core-primary-surface-default": ACCD, "theme-core-primary-surface-hover": ACC,
    "interaction-global-color-feedback-active": INK, "interaction-global-color-feedback-disabled": a(INK, "59"),
    "interaction-global-color-feedback-negative": NO, "interaction-global-color-feedback-positive": OK,
    "interaction-global-color-feedback-warning": WARN, "interaction-global-color-max-contrast": "#FFFFFF",
    "interaction-global-icon-surface": INK, "interaction-global-color-aa-contrast": a(INK, "A6"),
    "interaction-global-text-base": INK, "interaction-global-text-soft": INK2, "interaction-global-text-disabled": a(INK, "59"),
    "interaction-base-surface-icon-surface-hover": a(ACC, "33"),
    "status-neutral-negative-soft": NO, "status-neutral-negative-strong": ACCD, "status-neutral-neutral-soft": INK2,
    "status-neutral-neutral-strong": INK, "status-neutral-positive-soft": OK, "status-neutral-positive-strong": OKD,
    "status-neutral-thematic-base": ACC, "status-neutral-thematic-soft": ACC3, "status-neutral-thematic-strong": ACCD,
    "communication-feedback-negative": NO, "communication-feedback-positive": OK,
    "communication-feedback-information": ACC3, "communication-feedback-alert": ACC,
    "accessibility-focus": ACC3, "communication-accessibility-focus": ACC, "controller-focus-border-colour": ACC,
    "communication-player-on-loan": ACC3, "data-progress-indicator-foreground": ACC,
    "internal-_text-theme": ACC3, "internal-design-system-surface-variant-frame": ACC,
    "buttons-primary-surface-default": ACCD, "buttons-primary-surface-hover": ACC,
    "buttons-toggle-active-primary-surface": ACCD, "buttons-toggle-active-primary-hover": ACC,
    "calendar-surface-present": a(ACC, "33"), "contract-negotiation-neutral-background": a(ACC, "33"),
    "notificationmessagesstatus-actions-default-gradient-start": a(ACCD, "00"),
    "notificationmessagesstatus-actions-default-gradient-end": a(ACCD, "B2"),
})
# Markenfarben von FM: Blau/Lila -> Rasengrün (Leisten) und Signalorange (Akzente)
T.update({
    "brand-theme-primary": ACC, "brand-theme-primary-soft": ACC2, "brand-theme-primary-accent": ACC,
    "brand-theme-primary-accent-soft": ACC2, "brand-theme-light": ACC3, "brand-theme-accent": ACC3,
    "brand-theme-primary-08": a(ACC, "14"), "brand-theme-primary-16": a(ACC, "29"), "brand-theme-primary-70": a(ACCD, "B2"),
    "brand-theme-primary-0": a(ACCD, "00"), "brand-theme-accent-40": a(ACC3, "66"),
    "brand-theme-ui-base": PITCH, "brand-theme-ui-soft": PITCH2,
    "colours-brand-foundation-twilight": PITCH, "colours-brand-foundation-twilight-soft": PITCH2,
    "colours-brand-foundation-twilight-base": PITCH, "colours-brand-foundation-twilight-strong": PITCH2,
    "colours-brand-foundation-twilight-16": a(PITCH, "29"), "colours-brand-foundation-twilight-base-0": a(PITCH, "00"),
    "colours-brand-foundation-twilight-strong-0": a(PITCH2, "00"), "colours-brand-tints-twilight-120": PITCH2,
    "colours-brand-foundation-horizon": ACC, "colours-brand-foundation-horizon-base": ACC2,
    "colours-brand-foundation-horizon-soft": ACC3, "colours-brand-foundation-horizon-base-soft": "#FFC2B3",
    "colours-brand-foundation-horizon-base-20": a(ACC, "33"), "colours-brand-foundation-horizon-base-8": a(ACC, "14"),
    "colours-brand-foundation-cloud": "#FFC2B3", "colours-brand-tints-horizon-120": ACC3,
    "colours-brand-tints-horizon-alpha-8": a(ACC, "14"), "colours-brand-tints-horizon-alpha-20": a(ACC, "33"),
    "colours-brand-tints-horizon-alpha-30": a(ACC, "4D"),
    "horizon-alpha-8": a(ACC, "14"), "horizon-alpha-16": a(ACC, "29"), "horizon-alpha-35": a(ACC, "59"),
    "colours-brand-fm-purple-dark": DEEP, "colours-brand-fm-purple": G, "colours-brand-fm-purple-light": "#1B382D",
    "colours-brand-fm25-lilac": ACC, "colours-brand-fm25twlight-light": PITCH2, "colours-brand-fm25-twiight": PITCH,
    "colours-brand-highlight-pink": ACC, "colours-brand-highlight-pink-base": ACC3, "colours-brand-highlight-pink-40": a(ACC, "66"),
    "colours-brand-primary-08": a(ACC, "14"),
    "colours-feature-draft-shortlist-base": ACC,
    **{f"colours-feature-draft-shortlist-alpha-{n}": a(ACC, h) for n, h in
       [(8, "14"), (16, "29"), (24, "3D"), (32, "52"), (40, "66"), (48, "7A")]},
    "continue-button-default-background": ACC, "continue-button-default-background-hover": "#FF6A47",
    "continue-button-default-background-secondary": ACC2, "continue-button-default-border": ACC2,
    "continue-button-default-grad-l": ACC, "continue-button-default-grad-r": a(ACC, "00"),
    "continue-button-standard-surface-gradient-l": PITCH, "continue-button-standard-surface-gradient-r": a(PITCH, "00"),
    "continue-button-standard-surface-hover-gradient-l": PITCH2, "continue-button-standard-surface-hover-gradient-r": a(PITCH2, "00"),
})
# Moneyball-Kern: Farbskalen für Attribute, Werte und Bewertungen
T.update({f"colours-linear-scale-{v}": attr_colour(v) for v in range(1, 21)})
T.update({f"colours-data-linear-scale-soft-ondark-{i + 1}": c for i, c in enumerate(RAMP10)})
for n in (4, 5, 6):
    for i, c in enumerate(ramp(n, RAMP5)):
        T[f"linear-ranges-{n}-values-{i + 1}"] = c
        T[f"status-linear-{n}-values-strong-{i + 1}"] = c
    for i, c in enumerate(ramp(n, RAMP5_SOFT)):
        T[f"status-linear-{n}-values-soft-{i + 1}"] = c
T.update({
    "data-average-rating-surface-0-6": "#C8371E", "data-average-rating-surface-6-7": "#5E7468",
    "data-average-rating-surface-7-8": "#3C9A4F", "data-average-rating-surface-8-9": "#1F9D5C",
    "data-average-rating-surface-9-10": "#12B86A", "data-average-rating-surface-not-available": "#4A5E54",
    "data-average-rating-border-default": "#00000059",
    **{f"colours-heat-maps-arrow-{k}": c for k, c in zip(["1-low", "2", "3", "4", "5", "6-high"], ramp(6, RAMP10))},
    "colours-chart-attribute-fill": a(ACC, "55"), "colours-chart-ability-fill": a(OK, "40"), "colours-chart-ability-line": OK,
})
# Form: leicht gerundet, Schriften Barlow
T.update({
    "global-radius-small": "3px", "global-radius-regular": "4px", "global-radius-large": "6px",
    "layout-surfaces-border-radius": "4px", "layout-modules-tiles-border-radius": "4px", "layout-modules-block-radius": "4px",
    "interaction-global-radius-md": "3px", "interaction-global-radius-lg": "4px",
    "buttons-global-radius-small": "3px", "buttons-global-radius-regular": "3px",
    "typography-family-primary": 'url("Barlow-Medium.ttf")',
    "typography-family-condensed": 'url("BarlowCondensed-SemiBold.ttf")',
    "typography-family-thematic": 'url("BarlowCondensed-Bold.ttf")',
})

README = """MONEYBALL-SKIN FUER FOOTBALL MANAGER 27
=======================================

Inhalt
  skins/moneyball/   der Skin (Farben, Schriften)
  views/             8 Moneyball-Ansichten (.fmf)

Installation
  1. FM27 schliessen.
  2. Den Ordner "skins/moneyball" kopieren nach
       Dokumente\\Sports Interactive\\Football Manager 27\\skins\\
     (den Ordner "skins" dort anlegen, falls es ihn nicht gibt).
     Ergebnis: ...\\Football Manager 27\\skins\\moneyball\\skin.json
  3. Die Dateien aus "views" kopieren nach
       Dokumente\\Sports Interactive\\Football Manager 27\\views\\
  4. FM27 starten und in den Einstellungen unter Oberflaeche/Skin "Moneyball" waehlen.
  5. Views: in der Spielersuche (MB_Kader im Kader) Rechtsklick auf einen Spaltenkopf,
     Ansicht -> Importieren.

Entfernen
  Den Ordner "moneyball" wieder loeschen und in FM27 den Standard-Skin waehlen.
  Der Skin aendert keine Spieldateien.

Hinweise
  Version 0.1, noch nicht im Spiel getestet. Rueckmeldungen mit Screenshots helfen beim Feinschliff.
  Schriften: Barlow und Barlow Condensed, SIL Open Font License (siehe OFL.txt).
"""


def build(fonts):
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    skin = os.path.join(OUT, "skins", "moneyball")
    os.makedirs(skin)
    with open(os.path.join(skin, "skin.json"), "w", encoding="utf-8") as f:
        f.write('{\n  "Name": "Moneyball",\n  "Sheets": ["moneyball.uss"]\n}\n')
    lines = ["/* Moneyball-Skin fuer FM27, v0.1. Setzt nur FM27-Design-Variablen. */", ":root {"]
    lines += [f"    --{k}: {v};" for k, v in T.items()]
    lines.append("}")
    with open(os.path.join(skin, "moneyball.uss"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    for n in ["Barlow-Medium.ttf", "BarlowCondensed-SemiBold.ttf", "BarlowCondensed-Bold.ttf", "OFL.txt"]:
        shutil.copy(os.path.join(fonts, n), skin)
    os.makedirs(os.path.join(OUT, "views"))
    for n in sorted(os.listdir(VIEWS)):
        if n.endswith(".fmf"):
            shutil.copy(os.path.join(VIEWS, n), os.path.join(OUT, "views"))
    with open(os.path.join(OUT, "LIESMICH.txt"), "w", encoding="utf-8", newline="\r\n") as f:
        f.write(README)
    z = OUT + ".zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
        for root, _, files in os.walk(OUT):
            for n in files:
                p = os.path.join(root, n)
                zf.write(p, os.path.relpath(p, os.path.dirname(OUT)))
    print(len(T), "Variablen;", z, os.path.getsize(z), "Bytes")


if __name__ == "__main__":
    build(sys.argv[1])
