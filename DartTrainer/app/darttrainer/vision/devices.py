"""Auflisten der angeschlossenen Kameras unter Windows (DirectShow).

Die Reihenfolge entspricht exakt den Indizes von cv2.VideoCapture(i, cv2.CAP_DSHOW),
weil OpenCV intern denselben DirectShow-Enumerator benutzt. Die COM-Interfaces sind
hier von Hand definiert (kein comtypes.GetModule), damit das in der .exe zuverlässig läuft.
"""
from __future__ import annotations

import logging
import sys
from dataclasses import dataclass

log = logging.getLogger(__name__)


@dataclass
class CameraDevice:
    index: int
    name: str

    def __str__(self) -> str:
        return f"[{self.index}] {self.name}"


def _list_dshow_names() -> list[str]:
    from ctypes import POINTER, byref, c_int, c_ulong, c_ulonglong, c_void_p

    import comtypes
    from comtypes import COMMETHOD, GUID, HRESULT, IUnknown
    from comtypes.persist import IPropertyBag

    class IMoniker(IUnknown):
        _iid_ = GUID("{0000000f-0000-0000-C000-000000000046}")
        _methods_ = [
            # IPersist
            COMMETHOD([], HRESULT, "GetClassID", (["out"], POINTER(GUID), "pClassID")),
            # IPersistStream
            COMMETHOD([], HRESULT, "IsDirty"),
            COMMETHOD([], HRESULT, "Load", (["in"], c_void_p, "pStm")),
            COMMETHOD([], HRESULT, "Save", (["in"], c_void_p, "pStm"), (["in"], c_int, "fClearDirty")),
            COMMETHOD([], HRESULT, "GetSizeMax", (["out"], POINTER(c_ulonglong), "pcbSize")),
            # IMoniker (nur die ersten zwei Methoden werden benötigt)
            COMMETHOD([], HRESULT, "BindToObject",
                      (["in"], c_void_p, "pbc"), (["in"], c_void_p, "pmkToLeft"),
                      (["in"], POINTER(GUID), "riidResult"), (["out"], POINTER(c_void_p), "ppvResult")),
            COMMETHOD([], HRESULT, "BindToStorage",
                      (["in"], c_void_p, "pbc"), (["in"], c_void_p, "pmkToLeft"),
                      (["in"], POINTER(GUID), "riid"), (["out"], POINTER(POINTER(IUnknown)), "ppvObj")),
        ]

    class IEnumMoniker(IUnknown):
        _iid_ = GUID("{00000102-0000-0000-C000-000000000046}")
        _methods_ = [
            COMMETHOD([], HRESULT, "Next",
                      (["in"], c_ulong, "celt"),
                      (["out"], POINTER(POINTER(IMoniker)), "rgelt"),
                      (["out"], POINTER(c_ulong), "pceltFetched")),
            COMMETHOD([], HRESULT, "Skip", (["in"], c_ulong, "celt")),
            COMMETHOD([], HRESULT, "Reset"),
            COMMETHOD([], HRESULT, "Clone", (["out"], POINTER(c_void_p), "ppenum")),
        ]

    class ICreateDevEnum(IUnknown):
        _iid_ = GUID("{29840822-5B84-11D0-BD3B-00A0C911CE86}")
        _methods_ = [
            COMMETHOD([], HRESULT, "CreateClassEnumerator",
                      (["in"], POINTER(GUID), "clsidDeviceClass"),
                      (["out"], POINTER(POINTER(IEnumMoniker)), "ppEnumMoniker"),
                      (["in"], c_ulong, "dwFlags")),
        ]

    clsid_dev_enum = GUID("{62BE5D10-60EB-11d0-BD3B-00A0C911CE86}")
    video_category = GUID("{860BB310-5D01-11d0-BD3B-00A0C911CE86}")

    dev_enum = comtypes.CoCreateInstance(clsid_dev_enum, interface=ICreateDevEnum)
    enum = dev_enum.CreateClassEnumerator(byref(video_category), 0)
    names: list[str] = []
    if not enum:  # S_FALSE: keine Geräte
        return names
    while True:
        moniker, fetched = enum.Next(1)
        if not fetched or not moniker:
            break
        name = f"Kamera {len(names)}"
        try:
            unk = moniker.BindToStorage(None, None, byref(IPropertyBag._iid_))
            bag = unk.QueryInterface(IPropertyBag)
            value = bag.Read("FriendlyName", pErrorLog=None)
            if value:
                name = str(value)
        except Exception as exc:  # Name ist nur Komfort
            log.debug("FriendlyName nicht lesbar: %s", exc)
        names.append(name)
    return names


def list_cameras(probe_max: int = 6) -> list[CameraDevice]:
    """Liste aller Kameras. Unter Windows per DirectShow, sonst durch Ausprobieren."""
    if sys.platform == "win32":
        try:
            return [CameraDevice(i, n) for i, n in enumerate(_list_dshow_names())]
        except Exception:
            log.exception("DirectShow-Auflistung fehlgeschlagen, probiere Indizes durch")
    import cv2

    found = []
    for i in range(probe_max):
        cap = cv2.VideoCapture(i)
        if cap.isOpened():
            found.append(CameraDevice(i, f"Kamera {i}"))
        cap.release()
    return found
