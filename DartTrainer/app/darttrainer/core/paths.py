"""Dateipfade. Die Datenbank liegt direkt neben der DartTrainer.exe.

Ausnahmen (sonst ginge der Trainingsstand verloren): Die exe wurde direkt aus der ZIP-Datei gestartet
(Windows entpackt dann in einen Temp-Ordner, der wieder gelöscht wird) oder ihr Ordner ist schreibgeschützt.
Dann liegt die Datenbank in „Dokumente\\DartTrainer“.
"""
from __future__ import annotations

import os
import sys
import tempfile
from functools import lru_cache


def app_dir() -> str:
    """Ordner der .exe (gebaut) bzw. Projektordner (beim Entwickeln)."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(os.path.abspath(sys.executable))
    return os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _windows_documents() -> str | None:
    """Echter Dokumente-Ordner (auch wenn er umgezogen wurde, z. B. nach D: oder OneDrive)."""
    import ctypes
    from ctypes import wintypes

    class GUID(ctypes.Structure):
        _fields_ = [("a", wintypes.DWORD), ("b", wintypes.WORD), ("c", wintypes.WORD), ("d", ctypes.c_ubyte * 8)]

    fid = GUID(0xFDD39AD0, 0x238F, 0x46AF, (ctypes.c_ubyte * 8)(0xAD, 0xB4, 0x6C, 0x85, 0x48, 0x03, 0x69, 0xC7))
    out = ctypes.c_wchar_p()
    fn = ctypes.windll.shell32.SHGetKnownFolderPath
    fn.argtypes = [ctypes.POINTER(GUID), wintypes.DWORD, wintypes.HANDLE, ctypes.POINTER(ctypes.c_wchar_p)]
    fn.restype = ctypes.c_long
    if fn(ctypes.byref(fid), 0, None, ctypes.byref(out)) != 0:
        return None
    path = out.value
    ctypes.windll.ole32.CoTaskMemFree(ctypes.cast(out, ctypes.c_void_p))
    return path


def documents_dir() -> str:
    # für Tests; bewusst nicht zwischengespeichert, sonst landen Testdaten in den echten Dokumenten
    return os.environ.get("DARTTRAINER_DOCS") or _real_documents_dir()


@lru_cache(maxsize=1)
def _real_documents_dir() -> str:
    if sys.platform == "win32":
        try:
            path = _windows_documents()
            if path:
                return path
        except Exception:
            pass
    return os.path.join(os.path.expanduser("~"), "Documents")


def user_dir() -> str:
    """Dokumente\\DartTrainer: Sicherungen und Fortschritts-Tabelle."""
    return os.path.join(documents_dir(), "DartTrainer")


def state_dir() -> str:
    """Merkzettel, wo die Datenbank zuletzt lag (unabhängig vom Ort der exe)."""
    if os.environ.get("DARTTRAINER_DOCS"):
        return os.path.join(os.environ["DARTTRAINER_DOCS"], "state")
    base = os.environ.get("LOCALAPPDATA") or os.path.join(os.path.expanduser("~"), ".local", "share")
    return os.path.join(base, "DartTrainer")


def _inside(path: str, parent: str) -> bool:
    try:
        return os.path.commonpath([os.path.realpath(path), os.path.realpath(parent)]) == os.path.realpath(parent)
    except ValueError:          # verschiedene Laufwerke
        return False


def writable(folder: str) -> bool:
    try:
        with tempfile.NamedTemporaryFile(dir=folder, prefix="_dt_test"):
            return True
    except OSError:
        return False


def data_location() -> tuple[str, str]:
    """(Ordner für Datenbank und Log, Grund falls nicht der exe-Ordner: "" | "temp" | "readonly")."""
    base = app_dir()
    if not getattr(sys, "frozen", False) or "--selftest" in sys.argv:
        return base, ""
    reason = "temp" if _inside(base, tempfile.gettempdir()) else "" if writable(base) else "readonly"
    if not reason:
        return base, ""
    os.makedirs(user_dir(), exist_ok=True)
    return user_dir(), reason


def db_path() -> str:
    return os.environ.get("DARTTRAINER_DB") or os.path.join(data_location()[0], "DartTrainer.db")


def log_path() -> str:
    return os.path.join(data_location()[0], "DartTrainer.log")
