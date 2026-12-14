# FM27 Scout

Scouting- und Analyse-Tool für den Fußball Manager 27. Es besteht aus einer einzigen Datei (`index.html`),
braucht keine Installation und läuft offline im Browser. Einfach doppelklicken.

## Was es macht

- **Import** von FM27-Spielerlisten: HTML-Export (Spielersuche → Strg+A → Strg+P → „Webseite“) oder CSV.
  Spalten werden automatisch erkannt (FM-Kürzel, englisch und deutsch). Was nicht erkannt wird, ordnest du von Hand zu.
  Attribut- und Statistik-Ansichten lassen sich zusammenführen.
- **Leistung pro 90 Minuten**, nach **Liga-Stärke gewichtet** (die Ligawerte lassen sich ändern).
- **Perzentile** innerhalb der Positionsgruppe (TW, IV, AV, DM, ZM, OM, Flügel, ST).
- **Rollen-Scores (0–100)** für 17 Rollen aus Statistik und Attributen. Die Statistik zählt umso mehr, je mehr Minuten ein Spieler hat.
- **Altersprognose** über 1 bis 3 Jahre, angepasst an die Entschlossenheit.
- **Fairer Marktwert** über eine Regression auf Score, Alter und Liga. Zeigt unter- und überbewertete Spieler.
- **Spielerprofil** mit Perzentil-Radar, Rollen-Scores, automatischem Scout-Bericht, Attributen und ähnlichen Spielern.
- **Vergleich** von bis zu 3 Spielern, **Shortlist** mit Notizen und CSV-Export.

Alle Daten bleiben im Browser (localStorage). Ohne eigenen Import zeigt das Tool erfundene Beispieldaten.

Hinweis: Jamestown Analytics nutzt eigene, nicht öffentliche Daten. Dieses Tool arbeitet mit deinen FM27-Exporten
und orientiert sich an deren Ansatz (Liga-Gewichtung, Leistungsprognose, Preis-Leistung).
