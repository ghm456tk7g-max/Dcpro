"""Baut Moneyball-Views für die FM27-Spielersuche als .fmf-Dateien.

Aufruf:  python build_views.py [Zielordner]
Neue Spalten: ID in COLS eintragen (IDs stehen in jeder exportierten View, siehe `python fmf.py datei.fmf`).
"""

import json
import os
import struct
import sys

import fmf

# Spalten-ID -> (Breite, immer sichtbar). Alle IDs stammen aus einer von FM27 exportierten View.
COLS = {
    "portrait-name": (161, True),
    "nation-small-player-search": (80, False),
    "club-player-search": (161, True),
    "scouted-best-position-and-role": (113, True),
    "age": (54, True),
    "world-reputation": (80, False),
    "transfer-value": (114, True),
    "context-contract-weekly-wage": (121, True),
    "contract-expiry-date": (89, False),
    "stats-minutes": (60, False),
    "average-rating": (72, False),
    "stats-goals-per90": (56, False),
    "non-penalty-expected-goals-per90": (60, False),
    "chalkboard-stats-expected-goals-per-shot": (76, False),
    "chalkboard-stats-shots-per90": (60, False),
    "chalkboard-stats-shots-on-target-ratio": (60, False),
    "chalkboard-stats-converstion-rate": (63, False),  # Tippfehler stammt aus FM selbst
    "chalkboard-stats-possession-won-per90": (107, False),
}

BASE = ["portrait-name", "scouted-best-position-and-role", "age", "nation-small-player-search", "club-player-search",
        "transfer-value", "context-contract-weekly-wage", "contract-expiry-date", "stats-minutes", "average-rating"]

VIEWS = {
    "MB Sturm": BASE + ["non-penalty-expected-goals-per90", "stats-goals-per90", "chalkboard-stats-shots-per90",
                        "chalkboard-stats-shots-on-target-ratio", "chalkboard-stats-converstion-rate",
                        "chalkboard-stats-expected-goals-per-shot", "chalkboard-stats-possession-won-per90"],
    "MB Scouting": BASE + ["world-reputation", "non-penalty-expected-goals-per90", "stats-goals-per90",
                           "chalkboard-stats-possession-won-per90"],
    "MB Vertraege": ["portrait-name", "scouted-best-position-and-role", "age", "club-player-search", "contract-expiry-date",
                     "context-contract-weekly-wage", "transfer-value", "world-reputation", "stats-minutes",
                     "average-rating"],
}

# Metadaten-Datei (_data/details.aom) wie in FM27-Exporten; nur Name und Autor werden ersetzt.
AOM_TAIL = bytes.fromhex("02000100" "02c9d666" "04010010" "010b3e5d" "0014d80c" "11be")


def column(cid):
    width, always = COLS[cid]
    return {"m_columnID": cid, "m_columnMetadata": {
        "m_required": False, "m_sortingDisabled": False, "m_widthOverride": float(width), "m_minWidthOverride": 44.0,
        "m_titleTranslationIdOverride": {"GameID": 0}, "m_applicableBreakpoints": -1 if always else 2147483647,
        "m_optionalConfigCondition": {"m_path": ""}}}


def view_file(name, cols):
    inner = {"m_viewName": {"GameID": 0}, "m_requirements": [], "m_optionalConfigCondition": {"m_path": ""},
             "m_tableConfig": [column(c) for c in cols], "m_overwriteFooterSettings": False,
             "m_footerParameters": [], "m_footerColumns": []}
    outer = {"ViewSettingsCollectionName": "PlayerSearchResultsViewCollection", "SerialisedName": name, "Version": 1,
             "ViewData": json.dumps(inner, separators=(",", ":"))}
    return fmf.view_bytes(outer)


def aom(name, author="fm27scout"):
    s = lambda x: struct.pack("<I", len(x.encode())) + x.encode()
    return (b"\x03\x01moa.\x04\x00" + s("VIEW_TYPE_HANDLER") + s(name) + b"\x00" * 10 + b"\xff" * 16 + s(author)
            + AOM_TAIL)


def build(name, cols):
    extra = bytes.fromhex("00096e88f1ffffff00096e88f1ffffff")
    f = lambda n, e: {"name": n, "ext": e, "off": 0, "csize": 0, "size": 0, "extra": extra}
    tree = {"name": name, "files": [f("image", ".img"), f(name, ".view")],
            "dirs": [{"name": "_data", "files": [f("details", ".aom")], "dirs": []}]}
    files = {"image.img": b"\x01" + b"\x00" * 9, name + ".view": view_file(name, cols), "_data/details.aom": aom(name)}
    return fmf.pack(tree, files, order=["_data/details.aom", "image.img", name + ".view"])


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "views"
    os.makedirs(out, exist_ok=True)
    for name, cols in VIEWS.items():
        path = os.path.join(out, name.replace(" ", "_") + ".fmf")
        data = build(name, cols)
        _, files, _ = fmf.unpack(data)  # Selbsttest
        assert len(json.loads(fmf.view_json(files[name + ".view"])["ViewData"])["m_tableConfig"]) == len(cols)
        open(path, "wb").write(data)
        print(path, len(data), "Bytes,", len(cols), "Spalten")
