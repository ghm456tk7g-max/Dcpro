# 🎯 Darts & Durstig Liga

Liga-, K.O.-Turnier- und Statistik-Plattform (Web-App + PWA) für 12 Spieltage mit
Jeder-gegen-Jeden-Ligaphase und anschließender K.O.-Phase als Double Elimination (Winners & Losers Bracket, Finale Sieger gegen Sieger) an jedem Spieltag.
Die Darts selbst zählt Scolia. Hier werden nur die fertigen Leg-Ergebnisse (z. B. 2:1 bei Best of 3) eingetragen.

## Schnellstart (lokal, ohne Supabase)

```bash
cd liga-app
npm install
npm run dev        # http://localhost:5173 (im WLAN auch über die angezeigte Netzwerk-IP)
```

Ohne Supabase-Keys speichert die App alles im **LocalStorage** des Browsers.
Zum Ausprobieren: **Admin → PIN `1800` → „Demo-Daten laden“** (8 Spieler, 2 gespielte Spieltage).

## Online stellen: eigene Website mit Login

Ziel: `https://deine-domain.de` → Login-Seite → nur Liga-Mitglieder sehen Tabellen & Co.,
Ergebnisse eintragen zusätzlich nur mit Admin-PIN.

### Einrichtung auf Knopfdruck (empfohlen)

Ein Programm richtet alles selbst ein: Supabase-Projekt (Frankfurt), Datenbank, Sicherheitsregeln, Admin-PIN,
Logins für alle Spieler, Spielerliste der Liga, Netlify-Website, Upload der App und auf Wunsch die eigene Domain.

1. **Node.js** (LTS) von <https://nodejs.org> installieren (einmalig).
2. Kostenlose Konten bei <https://supabase.com> und <https://netlify.com> anlegen (Anmeldung z. B. mit GitHub).
3. Im Ordner `liga-app` doppelklicken: **`EINRICHTEN-Windows.bat`** bzw. **`EINRICHTEN-Mac.command`**
   (Mac: beim ersten Mal Rechtsklick → „Öffnen“) – oder im Terminal `npm run setup`.
4. Das Programm fragt nach zwei Zugangsschlüsseln und zeigt, wo man sie bekommt:
   - Supabase: <https://supabase.com/dashboard/account/tokens> → „Generate new token“
   - Netlify: <https://app.netlify.com/user/applications#personal-access-tokens> → „New access token“
5. Danach nur noch: Projektname, Admin-PIN, Spielerliste, Wunsch-Adresse und optional die Domain bestätigen.

Am Ende stehen Adresse, Benutzernamen und Passwörter in **`zugangsdaten.txt`**, fertig zum Weiterschicken.
Die Schlüssel werden nicht gespeichert. Das Programm kann gefahrlos erneut gestartet werden.

- Neue Version der App hochladen: `npm run deploy` (bzw. die Startdatei mit `deploy` starten)
- Weitere Logins anlegen: `npm run spieler`

Die Schritte unten sind die Handarbeit-Variante, falls man es lieber selbst klickt.

### 1. Supabase (Datenbank + Logins, kostenlos)

1. Auf <https://supabase.com> ein Projekt anlegen (Region z. B. Frankfurt).
2. **SQL Editor** → Inhalt von [`supabase/schema.sql`](supabase/schema.sql) einfügen → **Run**.
3. **Authentication → Sign In / Providers**: „Allow new users to sign up“ **ausschalten**
   (sonst könnte sich jeder selbst ein Konto anlegen).
4. **Authentication → Users → Add user → Create new user** für jeden Teilnehmer:
   - E-Mail: `benutzername@ddliga.local` (z. B. `max@ddliga.local`) – angemeldet wird später nur mit `max`
   - Passwort vergeben, **„Auto Confirm User“ anhaken**
   - Wer lieber eine echte E-Mail-Adresse nutzt, meldet sich einfach mit dieser an.
   - Alternativ ein einziges gemeinsames Konto, z. B. `liga@ddliga.local`.
5. **Project Settings → API**: `Project URL` und `anon public` Key kopieren.

Jeder kann sein Passwort danach in der App selbst ändern (Personen-Symbol oben rechts).
Passwort vergessen? Im Supabase-Dashboard beim Nutzer ein neues setzen.

### 2. Netlify (Hosting, kostenlos)

1. Auf <https://netlify.com> mit GitHub anmelden → **Add new site → Import an existing project** → dieses Repo.
2. **Base directory:** `liga-app` (Build-Befehl und Ordner kommen aus `netlify.toml`), Branch auswählen.
3. **Environment variables:** `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` eintragen → **Deploy**.

### 3. Eigene Domain

1. Domain bei einem beliebigen Anbieter mieten (z. B. IONOS, Strato, INWX, Namecheap).
2. Netlify → **Domain management → Add a domain** → Domain eingeben.
3. Beim Domain-Anbieter die DNS-Einträge setzen, die Netlify anzeigt
   (typisch: `A`-Record `@` → `75.2.60.5` und `CNAME` `www` → `deine-seite.netlify.app`).
4. HTTPS-Zertifikat erstellt Netlify automatisch (kann bis zu einer Stunde dauern).

### Lokal mit Supabase testen

`.env.example` nach `.env.local` kopieren, URL und Key eintragen, `npm run dev` neu starten.
Ohne diese Werte läuft die App im lokalen Testmodus **ohne Login** (Daten nur im Browser).

### Sicherheit

- Der anon-Key im Website-Code ist öffentlich, das ist so vorgesehen. Die Datenbank gibt Daten aber nur an
  angemeldete Konten heraus; Schreiben geht nur über eine Funktion, die zusätzlich den Admin-PIN prüft.
- Der 4-stellige Admin-PIN ist eine Bedienungs-Sperre für angemeldete Mitglieder, kein starker Schutz.

## Bedienung

| Reiter | Inhalt |
|---|---|
| **Übersicht / Spieltag** | Saison-Fortschritt, Spieltag 1–12, Anwesenheit, Ergebnis-Eingabe per Antippen, Tages-Tabelle, automatischer Tagessieg (+2) mit Override fürs Stechen |
| **Rangliste** | Gesamt- oder Tages-Tabelle, Klick auf einen Spieler öffnet das Oche-Profil |
| **K.O.-Phase** | Double Elimination, entsteht automatisch, sobald alle Ligaspiele des Spieltags eingetragen sind: obere Hälfte der Tages-Tabelle startet im Winners Bracket (2 Leben, wer verliert, fällt ins Losers Bracket), untere Hälfte im Losers Bracket (1 Leben). Im Finale spielt der Sieger des Winners Brackets gegen den Sieger des Losers Brackets, ein Spiel entscheidet (kein Reset-Finale). Der K.O.-Sieger bekommt **+1 Bonuspunkt** in der Gesamttabelle. Freilose an die Bestplatzierten, „Jetzt am Board“ schlägt die nächste Partie vor. Spieltage aus dem alten Modus bleiben unverändert erhalten. Die Tages-Tabelle (und damit die Setzliste) bleibt davon unberührt |
| **Turnier** | Eigenständiges Steeldart-Turnier: Teilnehmer & Kasse (Gebühr, Bezahlt Ja/Nein, aktueller Pot), 2 Gruppen gesetzt nach Liga-Tabelle mit optimierter Board-Reihenfolge, Gruppenphase (Jeder gegen Jeden), danach Double Elimination |
| **Hall of Fame** | Titelverteidiger groß (mit Siegerfoto), Chronik aller Sieger mit Pot; Turniersieger per Klick übernehmen. Fotos lädt der Admin beim Bearbeiten eines Eintrags hoch (werden automatisch verkleinert) |
| **Specials** | Zähler für 180er, High-Finishes (100+) und das höchste Finish pro Spieltag |
| **Admin** | PIN-Login, Spieler, Leg-Distanzen, PIN ändern, neue Saison, Demo-Daten, Backup-Export/-Import |

- **Tablet-Modus** (Monitor-Symbol oben rechts): blendet Eingaben aus und vergrößert die Schrift.
- **Als App installieren:** Seite im Browser öffnen → „Zum Home-Bildschirm hinzufügen“.
  Die PWA funktioniert erst im Produktions-Build (`npm run build && npm run preview` bzw. gehostet über HTTPS).

## Liga-Kasse

- Neue Spieltage starten leer: **„Spieltag starten“**, dann die Anwesenden antippen. Jeder Anwesende bringt
  das Startgeld (Standard 15 €) in die Kasse, der Spielplan entsteht aus den Anwesenden.
- Jede 180 (Reiter „Specials“) kostet jeden Anwesenden des Spieltags einen Betrag (Standard 5 €).
  Optional zahlt der Werfer nicht mit. Ändert sich die Anwesenheit später, wird neu gerechnet.
- **Wett-Pot pro Spieltag (separat gerechnet):** Vom Startgeld sind 5 € pro Anwesendem Wettgeld. Jeder Spieltag hat
  seinen eigenen Wett-Pot: Wettgeld − zurück an die Spieler (Treffer) − noch offene Wetten = geht in den Pot dieses
  Spieltags (verlorene Einsätze + nicht gesetztes Guthaben). Die Spieltags-Kasse zeigt daher: Startgeld ohne Wettgeld
  (11 × 10 €) + 180er + Wett-Pot. Steht so auch in der Abendbilanz, im Wettbüro und unter „Alle Einzahlungen“.
- **Aktueller Pot** = Startgeld aller Spieltage + alle Liga-180er + Turnier-Startgeld + Turnier-180er. Er steht
  im Turnier und bei jeder Spieltags-Kasse. „Alle Einzahlungen anzeigen“ listet jede Einzahlung einzeln nach Spieltag.
  Der Turniersieger bekommt diesen Pot in der Hall of Fame eingetragen. Beträge unter Admin → Liga-Kasse.

- **Unternehmenskasse** (getrennt vom Pot): An jedem gestarteten Spieltag zahlt **jeder Liga-Spieler** 10 €, auch wer
  nicht anwesend ist. Steht in der Spieltags-Kasse und als eigener Abschnitt unter „Alle Einzahlungen“; Betrag unter Admin → Liga-Kasse.

- **Spieler-Profil → Kasse & Auszahlung:** zeigt, wie viel jemand bisher eingezahlt hat (Startgeld, Anteil an
  den 180ern, Unternehmenskasse, Turnier) und ob die **Mindestteilnahme von 6 Spieltagen** für eine Auszahlung
  erreicht ist (Fortschrittsring + Übersicht der 12 Spieltage). Mindestteilnahme unter Admin → Liga-Kasse.

## Statistiken & Wettquoten

- **Average:** Im Reiter „Specials“ trägt der Admin pro Spieler und Spieltag den 3-Dart-Average aus Scolia ein
  (Komma oder Punkt). Das Oche-Profil zeigt Ø Saison, besten Abend, letzten Wert und den Verlauf über 12 Spieltage.
- **Direkter Vergleich** im Profil: Spiele, Siege, Niederlagen und Legs gegen jeden Gegner (Liga + K.O. am Spieltag),
  mit Lieblings- und Angstgegner.
- **Wettquoten (just for fun)** an jeder offenen Partie am Spieltag und bei „Jetzt am Board“ im Turnier (nur Liga-Spieler):
  Stärke-Rating nach Elo (Siege gegen starke Gegner und klare Siege zählen mehr), Form der letzten 5 Spiele,
  Punkte pro Spiel, direkter Vergleich und Average. Bei wenigen Spielen werden die Unterschiede gedämpft,
  die Siegchance bleibt zwischen 10 und 90 %. Antippen zeigt, wie die Quote entsteht.

## Abendbilanz

Sobald alle Ligaspiele eines Spieltags eingetragen sind, erscheint im Spieltag die **Abendbilanz**: Tagessieger,
Top 3, K.O.-Sieger, Highlights (180er, höchstes Finish, Average, 26er), Wettbüro (wer an der Kasse wie viel
zurückbekommt, Ergebnis jeder Wette, Ausbullen) und Kasse (heute in den Pot, Unternehmenskasse, Pot gesamt).
„Als Text kopieren“ erzeugt eine fertige Nachricht für die WhatsApp-Gruppe.

## Wettbüro (Reiter „Specials“ → „Wettbüro“)

- Von den 15 € Startgeld sind **5 € Wettguthaben** pro Anwesendem und Spieltag (Admin → Liga-Kasse). Nicht gesetztes
  Guthaben bleibt im Pot.
- **Wettmenü:** Der Admin wählt pro Spieltag aus 17 Wetten aus (Tagessieger, höchstes Finish, Finish über 100?,
  meiste 180er, mehr als 2,5 180er?, bester Average, Rote Laterne, meiste 2:0-Siege, Überraschung des Abends,
  K.O.-Sieger, Sieger Winners/Losers Bracket, meiste 26er, meiste Busts, Bull-Finish?, Madhouse?, erste 180) und kann
  die Auswahl als Standard speichern.
- **Wettschein:** Wer wettet → welche Wette → Tipp. **Jede Wette kostet 1 €**, also bis zu 5 Wetten pro Abend.
  Auf sich selbst wetten ist nicht möglich. Die Annahme schließt automatisch mit dem ersten eingetragenen Ergebnis
  (Admin kann öffnen/schließen).
- **Abrechnung:** Treffer = **Einsatz zurück**, daneben = **Einsatz in den Pot**.
  Beispiel: 5 Wetten à 1 €, 2 Treffer → 2 € zurück, 3 € in den Pot.
- **Ausbullen:** Wer etwas zurückbekommt, kann seinen ganzen Gewinn ins Ausbullen setzen („macht mit“ / „behält“).
  Alle Teilnehmer werfen aufs Bull, der Admin tippt an, wer am nächsten dran war – der bekommt den ganzen Topf,
  die anderen Teilnehmer gehen leer aus. Wer nicht mitmacht, behält seinen Gewinn. Der Pot bleibt davon unberührt.
- **Ereignisse des Abends:** Zähler für 26er/Busts, Schalter für Bull-Finish, Madhouse, Auswahl erste 180.
- **Geschlossener Kreislauf:** Gesetzt wird nur aus dem Wettguthaben, niemand zahlt etwas nach, der Pot schießt
  nichts zu. Wird ein Spieler nachträglich abwesend gesetzt, werden seine Wetten und Tipps auf ihn zurückgenommen.
- **Saison-Tabelle:** Treffer, Trefferquote, gewonnene Ausbullen und Bilanz pro Spieler.

## Saisonabschluss (Rangliste → „Saisonabschluss“)

- **Wettgewinne werden gesammelt:** Was jemand an einem Abend aus den Wetten zurückbekommt (Treffer, Ausbullen),
  wird gutgeschrieben und **beim Saisonabschluss ausgezahlt**. Die Tabelle zeigt pro Spieler Treffer, Einsatz,
  gewonnene Ausbullen und den Betrag, den er bekommt (auf Wunsch pro Spieltag aufgeschlüsselt).
- **Pot → Platz 1–3 des Abschlussturniers:** 50 % an den Sieger, 30 % an den Zweiten (Finalverlierer), 20 % an den Dritten
  (Verlierer des Losers-Bracket-Finales). Wer die Mindestteilnahme (6 Spieltage) nicht erfüllt, bekommt nichts, sein Anteil bleibt im Pot.
  Aufteilung unter Admin → Liga-Kasse.
- **Kasse:** „Muss in der Kasse liegen“ = Pot + gesammelte Wettgewinne (die Unternehmenskasse ist getrennt).
- Bis alle 12 Spieltage gespielt sind, ist die Übersicht als „vorläufig“ markiert. „Als Text kopieren“ erzeugt die
  Nachricht für die WhatsApp-Gruppe.

## Turnier-Modus (1 Board)

- **Gruppen:** Die Liga-Gesamttabelle setzt die Gruppen im Schlangen-System (Platz 1 → A, 2 → B, 3 → B, 4 → A, 5 → A, 6 → B …),
  Gäste ohne Liga-Platz kommen ausgelost ans Ende. Die Board-Reihenfolge wird aus 400 zufälligen
  Varianten ausgewählt: Gruppen abwechselnd (bei ungleicher Größe gleichmäßig verteilt), niemand zweimal direkt
  hintereinander, möglichst gleichmäßige Pausen. Die Kennzahlen (längste Pause, spätester Einstieg) stehen über dem Spielplan.
- **Gruppenphase:** Standard 301 Single Out, Best of 3. Sieg = 2 Punkte. Sortierung wie in der Liga
  (Punkte → Leg-Differenz → gewonnene Legs → direkter Vergleich).
- **Double Elimination:** obere Hälfte jeder Gruppe ins Winners Bracket (2 Leben), untere Hälfte ins Losers
  Bracket (1 Leben), Gruppen über Kreuz gesetzt (A1, B1, A2, B2 …), Freilose an die Bestplatzierten.
  Finale Winners- gegen Losers-Sieger (ein Spiel; Reset-Finale nur, wenn man es in den Turnier-Einstellungen einschaltet). „Jetzt am Board“ wählt das nächste Spiel mit
  Vorausschau so, dass möglichst niemand direkt hintereinander spielt. Nur am Ende, wenn nur noch ein Spiel offen ist,
  lässt sich das nicht immer vermeiden.
- **Zufallsgenerator:** In der Gruppenphase „Reihenfolge neu mischen“ (Gruppen und gespielte Partien bleiben,
  offene Partien werden neu gewürfelt) oder „Gruppen neu auslosen“. Am Liga-Spieltag würfelt „Partien mischen“
  Paarungen und Reihenfolge neu, eingetragene Ergebnisse bleiben erhalten.
- **Kasse:** Turnier-Pot = Anzahl „bezahlt: Ja“ × Teilnahmegebühr + jede 180 × (Teilnehmer × Betrag pro Person,
  Standard 5 €, gleiche Regel wie in der Liga), live.
  Neue Teilnehmer können direkt als bezahlt angemeldet werden. 180er zählt man in der Teilnehmerliste
  oder mit „+180“ direkt bei „Jetzt am Board“. Die Pot-Karte zeigt auch, was noch offen ist.

## Regeln (in der App umgesetzt)

- Sieg = 1 Punkt, Niederlage = 0 Punkte, Tagessieg = +2 Bonuspunkte, K.O.-Sieg am Spieltag = +1 Bonuspunkt (nur Gesamttabelle)
- Sortierung: Punkte → Leg-Differenz → gewonnene Legs → direkter Vergleich
- Ränge: Kneipen-Rookie (0–5), Single-Shooter (6–12), Double-Hunter (13–20), Treble-Striker (21–30),
  Checkout-Artist (31–42), Dart-Legende (43+)

## Hinweise

- Es wird immer der komplette Liga-Stand gespeichert. Tragen zwei Admins in derselben Sekunde etwas ein,
  gewinnt die letzte Speicherung. Im Alltag passiert das praktisch nie.
