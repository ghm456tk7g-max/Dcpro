package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"time"

	"scoutiq/spiel"
)

const exportName = "exports"

// programmOrdner ist der Ordner, in dem ScoutIQ.exe liegt. In Tests austauschbar.
var programmOrdner = func() (string, error) {
	x, e := os.Executable()
	return filepath.Dir(x), e
}

/* Wer die ZIP nur anklickt und nicht entpackt, startet ScoutIQ aus einem Ordner, den Windows bald wieder löscht */
var ausZip = regexp.MustCompile(`(?i)\.zip(\.[0-9a-z]{1,8})?([\\/]|$)`)

// schreibExport legt eine Datei in „exports“ neben dem Programm ab. Der Name trägt Datum und Uhrzeit, überschrieben wird nie.
func schreibExport(art, endung string, b []byte) (string, error) {
	o, e := programmOrdner()
	if e != nil {
		return "", e
	}
	o = filepath.Join(o, exportName)
	if e = os.MkdirAll(o, 0o755); e != nil {
		return o, e
	}
	stamm := filepath.Join(o, art+"_"+time.Now().Format("2006-01-02_15-04-05"))
	for i := 1; i < 100; i++ {
		ziel := stamm + endung
		if i > 1 {
			ziel = fmt.Sprintf("%s_%d%s", stamm, i, endung)
		}
		f, e := os.OpenFile(ziel, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
		if errors.Is(e, fs.ErrExist) {
			continue
		}
		if e != nil {
			return o, e
		}
		_, e = f.Write(b)
		if e = errors.Join(e, f.Close()); e != nil {
			os.Remove(ziel) // lieber keine Datei als eine halbe
			return o, e
		}
		return ziel, nil
	}
	return o, fs.ErrExist
}

func exportAntwort(w http.ResponseWriter, ziel string, e error, mehr map[string]any) {
	if e != nil {
		log.Println("Export:", e)
		antwort(w, http.StatusInsufficientStorage, map[string]string{"fehler": "ScoutIQ kann hier nicht speichern: " + ziel, "hinweis": "Leg die ScoutIQ.exe in einen eigenen Ordner, zum Beispiel auf dem Desktop, und starte sie dort."})
		return
	}
	x := map[string]any{"datei": ziel, "name": filepath.Join(exportName, filepath.Base(ziel)), "ausZip": ausZip.MatchString(filepath.Dir(ziel))}
	for k, v := range mehr {
		x[k] = v
	}
	antwort(w, 200, x)
}

func (d *dienst) exportAnfrage(w http.ResponseWriter, r *http.Request) {
	switch r.URL.Path {
	case "/api/export/kader":
		b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 16<<20))
		if e != nil || !bytes.HasPrefix(b, []byte("\ufeff")) {
			fehler(w, http.StatusBadRequest, "Die Tabelle kam nicht vollständig an.")
			return
		}
		ziel, e := schreibExport("Kader", ".csv", b)
		exportAntwort(w, ziel, e, nil)
	case "/api/export/ordner":
		o, e := programmOrdner()
		if o = filepath.Join(o, exportName); e == nil {
			e = os.MkdirAll(o, 0o755)
		}
		if e != nil {
			exportAntwort(w, o, e, nil)
			return
		}
		ordner(o)
		antwort(w, 200, map[string]bool{"ok": true})
	case "/api/export/messung":
		d.messe(w, r)
	default:
		fehler(w, http.StatusNotFound, "Unbekannte Anfrage.")
	}
}

// messe sucht, wo das Spiel Fitness und Verletzung ablegt. Es liest nur. Übernommen wird nichts, das Ergebnis geht in eine Datei.
func (d *dienst) messe(w http.ResponseWriter, r *http.Request) {
	var l []spiel.Angabe
	if e := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&l); e != nil || len(l) == 0 || len(l) > 200 {
		fehler(w, http.StatusBadRequest, "Die Angaben kamen nicht vollständig an.")
		return
	}
	if !d.spielMu.TryLock() {
		fehler(w, http.StatusConflict, "ScoutIQ lädt gerade. Versuche es gleich noch einmal.")
		return
	}
	defer d.spielMu.Unlock()
	if d.spiel == nil || !d.spiel.Gesund() {
		antwort(w, http.StatusConflict, map[string]string{"fehler": "ScoutIQ ist gerade nicht mit dem Spiel verbunden.", "hinweis": "Lade zuerst neu aus dem Spiel und miss dann noch einmal. Deine Eingaben bleiben stehen."})
		return
	}
	m := d.spiel.Miss(l)
	m.Programm = version
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	f, e := z.Create("messung.json")
	if e == nil {
		e = json.NewEncoder(f).Encode(m)
	}
	if e = errors.Join(e, z.Close()); e != nil {
		log.Println("Messung:", e)
		fehler(w, 500, "Die Messung lässt sich nicht packen.")
		return
	}
	ziel, e := schreibExport("Messung", ".zip", b.Bytes())
	exportAntwort(w, ziel, e, map[string]any{"fitness": m.Fitness, "verletzung": m.Verletzung, "gelesen": len(m.Spieler)})
}
