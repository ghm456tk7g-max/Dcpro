"""Lesen und Schreiben von Football-Manager-.fmf-Archiven (Views, Filter).

Aufbau, ermittelt aus einer von FM27 exportierten View:
  Kopf:     02 01 "afe." 08 00 00 | u64 Trailer-Offset (ab Byte 9) | u64 Daten-Offset (ab Byte 9) | 03
  Daten:    je Datei: u32 16 | u32 16 | AES-Schlüssel (16) | IV (16) | AES-128-CTR( zstd(Inhalt) )
  Trailer:  02 01 "fmf." 08 00 00 | zstd(Verzeichnis)
  Verzeichnis (rekursiv): str Ordnername | u32 Anzahl Dateien | Dateien | u32 Anzahl Unterordner | Unterordner
  Datei:    str Name | str Endung | u64 Offset | u64 gepackte Größe | u64 Originalgröße | 16 Bytes Zusatz
  str = u32 Länge + UTF-8
Die View-Datei (.view) enthält: 03 01 "eiv." 00 00 | u32 Länge | JSON.
"""

import json
import os
import struct
import sys

import zstandard
from Crypto.Cipher import AES

HDR_MAGIC = b"\x02\x01afe.\x08\x00\x00"
TRL_MAGIC = b"\x02\x01fmf.\x08\x00\x00"
VIEW_MAGIC = b"\x03\x01eiv.\x00\x00"


class R:
    def __init__(self, b):
        self.b, self.p = b, 0

    def take(self, n):
        v = self.b[self.p:self.p + n]
        self.p += n
        return v

    def u32(self):
        return struct.unpack("<I", self.take(4))[0]

    def u64(self):
        return struct.unpack("<Q", self.take(8))[0]

    def s(self):
        return self.take(self.u32()).decode("utf-8")


def _s(x):
    b = x.encode("utf-8")
    return struct.pack("<I", len(b)) + b


def _read_dir(r):
    d = {"name": r.s(), "files": [], "dirs": []}
    for _ in range(r.u32()):
        d["files"].append({"name": r.s(), "ext": r.s(), "off": r.u64(), "csize": r.u64(), "size": r.u64(),
                           "extra": r.take(16)})
    for _ in range(r.u32()):
        d["dirs"].append(_read_dir(r))
    return d


def _walk(d, path=""):
    for f in d["files"]:
        yield path, f
    for sub in d["dirs"]:
        yield from _walk(sub, path + sub["name"] + "/")


def unpack(data):
    """Gibt (Verzeichnisbaum, {Pfad: Inhalt}, {Pfad: (key, iv)}) zurück."""
    assert data[:9] == HDR_MAGIC, "kein .fmf-Archiv"
    r = R(data)
    r.p = 9
    trl, dat = 9 + r.u64(), 9 + r.u64()
    assert data[trl:trl + 9] == TRL_MAGIC
    tree = _read_dir(R(zstandard.ZstdDecompressor().decompress(data[trl + 9:], max_output_size=1 << 24)))
    files, keys = {}, {}
    for path, f in _walk(tree):
        c = data[dat + f["off"]:dat + f["off"] + f["csize"]]
        assert struct.unpack("<II", c[:8]) == (16, 16)
        key, iv = c[8:24], c[24:40]
        z = AES.new(key, AES.MODE_CTR, initial_value=iv, nonce=b"").decrypt(c[40:])
        name = path + f["name"] + f["ext"]
        files[name] = zstandard.ZstdDecompressor().decompress(z, max_output_size=1 << 24)
        keys[name] = (key, iv)
    return tree, files, keys


def _write_dir(d):
    out = _s(d["name"]) + struct.pack("<I", len(d["files"]))
    for f in d["files"]:
        out += _s(f["name"]) + _s(f["ext"]) + struct.pack("<QQQ", f["off"], f["csize"], f["size"]) + f["extra"]
    out += struct.pack("<I", len(d["dirs"]))
    for sub in d["dirs"]:
        out += _write_dir(sub)
    return out


def _zstd(raw, level=2):
    # Wie FM: Streaming-Frame ohne Inhaltsgröße, mit Prüfsumme, Fenster 2^20
    c = zstandard.ZstdCompressor(level=level, write_checksum=True, write_content_size=False).compressobj()
    return c.compress(raw) + c.flush()


def pack(tree, files, keys=None, level=2, order=None):
    """Baut ein .fmf-Archiv. tree wie von unpack, files = {Pfad: Inhalt}."""
    keys = keys or {}
    entries = {path + f["name"] + f["ext"]: f for path, f in _walk(tree)}
    order = order or list(entries)
    blob = b""
    for name in order:
        f, raw = entries[name], files[name]
        key, iv = keys.get(name) or (os.urandom(16), os.urandom(16))
        enc = AES.new(key, AES.MODE_CTR, initial_value=iv, nonce=b"").encrypt(_zstd(raw, level))
        chunk = struct.pack("<II", 16, 16) + key + iv + enc
        f.update(off=len(blob), csize=len(chunk), size=len(raw))
        blob += chunk
    head_len = 9 + 16 + 1
    head = HDR_MAGIC + struct.pack("<QQ", head_len - 9 + len(blob), head_len - 9) + b"\x03"
    return head + blob + TRL_MAGIC + _zstd(_write_dir(tree), level)


def view_json(raw):
    assert raw[:8] == VIEW_MAGIC
    n = struct.unpack("<I", raw[8:12])[0]
    return json.loads(raw[12:12 + n].decode("utf-8"))


def view_bytes(obj):
    b = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return VIEW_MAGIC + struct.pack("<I", len(b)) + b


if __name__ == "__main__":
    tree, files, _ = unpack(open(sys.argv[1], "rb").read())
    for name, raw in files.items():
        print(name, len(raw))
        if name.endswith(".view"):
            v = view_json(raw)
            inner = json.loads(v["ViewData"])
            print(json.dumps({k: v[k] for k in v if k != "ViewData"}, ensure_ascii=False))
            for c in inner["m_tableConfig"]:
                print("  ", c["m_columnID"], c["m_columnMetadata"]["m_widthOverride"])
