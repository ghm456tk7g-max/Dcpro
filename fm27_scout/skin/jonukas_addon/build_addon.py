"""Moneyball-Aufsatz fuer den Jonukas Skin "Paper" (FM27), nur fuer den Eigengebrauch.

Erzeugt im Ordner Moneyball_Jonukas_Paper/:
  moneyball-paper.uss            Farb-Tokens (Attribute, Statistik-Skalen, Bewertungen)
  Moneyball-Paper-einrichten.bat kopiert den installierten Jonukas-Paper-Look nach skins/moneyball-paper
                                 und haengt die Moneyball-Farben an (das Original bleibt unveraendert)
  Moneyball-Paper-entfernen.bat  loescht skins/moneyball-paper wieder
  views/*.fmf                    die Moneyball-Views
  LIESMICH.txt

Es werden keine Dateien von Jonukas mitgeliefert; das Skript arbeitet nur mit der Kopie auf dem eigenen PC.
Aufruf: python build_addon.py
"""
from __future__ import annotations

import shutil
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "Moneyball_Jonukas_Paper"
VIEWS = HERE.parent.parent / "views"

# "Moneyball-Tinte" fuer helles Papier: klare Stufen von Rot (schwach) ueber Ocker und Tinte (Mittelmass) zu Gruen.
ATTR = {  # Attributwert -> Schriftfarbe
    1: "#C8102E", 2: "#C8102E", 3: "#C8102E", 4: "#D23A0C", 5: "#D23A0C",
    6: "#C45A00", 7: "#C45A00", 8: "#A87300", 9: "#8F7400", 10: "#8F7400",
    11: "#34322B", 12: "#34322B", 13: "#4F7A12", 14: "#4F7A12",
    15: "#21802E", 16: "#21802E", 17: "#0C7340", 18: "#0C7340", 19: "#006B4F", 20: "#006B4F",
}
STRONG = ["#C8102E", "#D23A0C", "#C45A00", "#A87300", "#6E6A22",
          "#56701C", "#3E7D16", "#24852C", "#0F7A3E", "#006B4F"]
SOFT = ["#F2A3A3", "#F5B38E", "#F3C46E", "#E7CF5C", "#D4D466",
        "#B7D36A", "#98CE6B", "#76C56B", "#52BA6C", "#2FAE6C"]
RATING = {"0-6": "#E5484D", "6-7": "#A39A85", "7-8": "#7AA81C", "8-9": "#2E9F3A", "9-10": "#00915A"}


def pick(scale: list[str], n: int) -> list[str]:
    """n gleichmaessig verteilte Farben aus einer 10er-Skala (erste und letzte immer dabei)."""
    return [scale[round(i * (len(scale) - 1) / (n - 1))] for i in range(n)]


def tokens() -> dict[str, str]:
    t: dict[str, str] = {}
    for v, c in ATTR.items():
        t[f"--colours-linear-scale-{v}"] = c
    for i in range(10):
        t[f"--colours-linear-scale-strong-{i + 1}"] = STRONG[i]
        t[f"--colours-linear-scale-soft-{i + 1}"] = SOFT[i]
    for n in range(4, 8):
        for i, c in enumerate(pick(STRONG, n), 1):
            t[f"--linear-ranges-{n}-values-{i}"] = c
    for n in range(4, 9):
        for i, c in enumerate(pick(STRONG, n), 1):
            t[f"--status-linear-{n}-values-strong-{i}"] = c
        for i, c in enumerate(pick(SOFT, n), 1):
            t[f"--status-linear-{n}-values-soft-{i}"] = c
    for k, c in RATING.items():
        t[f"--data-average-rating-surface-{k}"] = c
    return t


def uss() -> str:
    lines = ["/* Moneyball-Aufsatz fuer Jonukas Paper: Attribute und Statistiken in klaren Rot-bis-Gruen-Stufen. */",
             ":root {"]
    lines += [f"    {k}: {v};" for k, v in tokens().items()]
    lines.append("}")
    return "\n".join(lines) + "\n"


SETUP_BAT = r"""@echo off
chcp 65001 >nul
rem Moneyball-Aufsatz fuer Jonukas Paper einrichten. FM27 vorher schliessen.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "$ErrorActionPreference='Stop';" ^
 "$here = '%~dp0';" ^
 "$docs = [Environment]::GetFolderPath('MyDocuments');" ^
 "$skins = Join-Path $docs 'Sports Interactive\Football Manager 27\skins';" ^
 "$src = Join-Path $skins 'jonukas-paper';" ^
 "$dst = Join-Path $skins 'moneyball-paper';" ^
 "if (-not (Test-Path (Join-Path $src 'skin.json'))) { Write-Host ('Jonukas Paper nicht gefunden unter ' + $src + '. Bitte zuerst den Jonukas Skin installieren.'); exit 1 };" ^
 "if (Test-Path $dst) { Remove-Item -LiteralPath $dst -Recurse -Force };" ^
 "Copy-Item -LiteralPath $src -Destination $dst -Recurse;" ^
 "$meta = Get-Content -LiteralPath (Join-Path $dst 'skin.json') -Raw -Encoding UTF8 | ConvertFrom-Json;" ^
 "$sheet = Join-Path $dst @($meta.Sheets)[0];" ^
 "$add = Get-Content -LiteralPath (Join-Path $here 'moneyball-paper.uss') -Raw -Encoding UTF8;" ^
 "$enc = New-Object System.Text.UTF8Encoding $false;" ^
 "[IO.File]::AppendAllText($sheet, [Environment]::NewLine + $add, $enc);" ^
 "$meta.Name = 'Jonukas Paper + Moneyball';" ^
 "[IO.File]::WriteAllText((Join-Path $dst 'skin.json'), ($meta | ConvertTo-Json), $enc);" ^
 "Write-Host ('Fertig: ' + $dst); Write-Host 'In FM27 unter Einstellungen den Skin Jonukas Paper + Moneyball waehlen.'"
pause
"""

REMOVE_BAT = r"""@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "$docs = [Environment]::GetFolderPath('MyDocuments');" ^
 "$dst = Join-Path $docs 'Sports Interactive\Football Manager 27\skins\moneyball-paper';" ^
 "if (Test-Path $dst) { Remove-Item -LiteralPath $dst -Recurse -Force; Write-Host 'moneyball-paper entfernt.' } else { Write-Host 'Nichts zu entfernen.' }"
pause
"""

README = """MONEYBALL-AUFSATZ FUER JONUKAS PAPER (FM27)
==========================================

Was das ist
- Der Look bleibt Jonukas Paper. Dazu kommen Moneyball-Farben: Attribute 1-20 und
  Statistik-Skalen in klaren Stufen von Rot (schwach) ueber Ocker/Tinte (Mittelmass) zu Gruen (stark),
  Bewertungen ebenfalls.
- Jonukas' Dateien werden NICHT veraendert. Das Skript legt eine Kopie "moneyball-paper" an.
- Nur fuer den Eigengebrauch. Bitte den fertigen Ordner nicht weitergeben (Jonukas' Grafiken sind darin).

Einrichten (Windows)
1. Jonukas Skin normal mit seinem Install.bat installieren (Look Paper muss dabei sein).
2. FM27 schliessen.
3. Diesen Ordner irgendwohin entpacken und "Moneyball-Paper-einrichten.bat" doppelklicken.
4. FM27 starten, in den Einstellungen den Skin "Jonukas Paper + Moneyball" waehlen.
5. Die Views aus dem Ordner "views" laden: Spielersuche bzw. Kader -> Ansicht -> Ansicht importieren.

Nach einem Update von Jonukas einfach Schritt 3 wiederholen.
Entfernen: "Moneyball-Paper-entfernen.bat".

Hinweis: Mit Jonukas' Uninstall.bat bleibt moneyball-paper stehen; dann ebenfalls entfernen.
"""


def build() -> Path:
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "views").mkdir(parents=True)
    (OUT / "moneyball-paper.uss").write_text(uss(), encoding="utf-8")
    for name, text in (("Moneyball-Paper-einrichten.bat", SETUP_BAT), ("Moneyball-Paper-entfernen.bat", REMOVE_BAT)):
        (OUT / name).write_bytes(text.replace("\n", "\r\n").encode("utf-8"))
    (OUT / "LIESMICH.txt").write_bytes(README.replace("\n", "\r\n").encode("utf-8"))
    for f in sorted(VIEWS.glob("*.fmf")):
        shutil.copy2(f, OUT / "views" / f.name)
    z = HERE / "Moneyball_Jonukas_Paper.zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in sorted(OUT.rglob("*")):
            if f.is_file():
                zf.write(f, f.relative_to(HERE))
    return z


if __name__ == "__main__":
    z = build()
    print(z, z.stat().st_size, "bytes,", len(tokens()), "tokens")
