"""Erzeugt Build_DartTrainer.bat: Build-Skript + eingebetteter Programmcode (ZIP als Base64).

    python tools/make_build_bat.py          # Build_DartTrainer.bat neu erzeugen
    python tools/make_build_bat.py --check  # prüfen, ob die .bat zum Code in app/ passt (CI)
"""
from __future__ import annotations

import base64
import io
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "app"
TEMPLATE = ROOT / "tools" / "build_template.bat"
OUTPUT = ROOT / "Build_DartTrainer.bat"
INCLUDE = {".py", ".txt", ".ico", ".png", ".json"}
TEXT = {".py", ".txt", ".json"}


def build_zip() -> bytes:
    buf = io.BytesIO()
    files = sorted(p for p in APP.rglob("*")
                   if p.is_file() and p.suffix in INCLUDE and "__pycache__" not in p.parts)
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in files:
            info = zipfile.ZipInfo(path.relative_to(APP).as_posix(), date_time=(2020, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            data = path.read_bytes()
            if path.suffix in TEXT:  # Zeilenenden vereinheitlichen (Git unter Windows macht CRLF daraus)
                data = data.replace(b"\r\n", b"\n")
            zf.writestr(info, data)
    return buf.getvalue()


def render() -> bytes:
    version = re.search(r'__version__\s*=\s*"([^"]+)"', (APP / "darttrainer" / "__init__.py").read_text(encoding="utf-8")).group(1)
    template = TEMPLATE.read_text(encoding="utf-8").replace("__APPVERSION__", version)
    b64 = base64.b64encode(build_zip()).decode("ascii")
    lines = template.rstrip("\n").split("\n") + ["::__PAYLOAD__"] + [b64[i:i + 76] for i in range(0, len(b64), 76)]
    text = "\r\n".join(line.rstrip("\r") for line in lines) + "\r\n"
    text.encode("ascii")  # .bat muss reines ASCII sein (keine Umlaute)
    return text.encode("ascii")


def _contents(bat: bytes) -> tuple[str, dict[str, bytes]]:
    """Skript-Teil und entpackte Dateien einer .bat (unabhängig von der zlib-Version vergleichbar)."""
    lines = bat.decode("ascii").split("\r\n")
    i = lines.index("::__PAYLOAD__")
    zf = zipfile.ZipFile(io.BytesIO(base64.b64decode("".join(lines[i + 1:]))))
    return "\r\n".join(lines[:i]), {n: zf.read(n) for n in zf.namelist()}


def main() -> int:
    data = render()
    if "--check" in sys.argv:
        if not OUTPUT.exists() or _contents(OUTPUT.read_bytes()) != _contents(data):
            print("Build_DartTrainer.bat ist veraltet: python tools/make_build_bat.py ausführen")
            return 1
        print("Build_DartTrainer.bat ist aktuell")
        return 0
    OUTPUT.write_bytes(data)
    print(f"{OUTPUT.name} geschrieben ({len(data) / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
