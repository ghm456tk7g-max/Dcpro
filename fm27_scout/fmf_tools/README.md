# fmf_tools

Lesen und Bauen von FM27-View-Dateien (.fmf).

- `python fmf.py datei.fmf` zeigt den Inhalt einer exportierten View samt Spalten-IDs.
- `python build_views.py ../views` baut die Moneyball-Views neu.

Benötigt: `pip install zstandard pycryptodome`

Neue Spalten: In FM27 eine View mit den gewünschten Spalten exportieren, mit `fmf.py` die IDs ablesen
und in `COLS` und `VIEWS` in `build_views.py` eintragen.
