package main

import (
	"bytes"
	"crypto/rand"
	"crypto/subtle"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"scoutiq/spiel"
)

// Das Plugin „ScoutIQ im Spiel“ für BepInEx, gebaut aus ../scoutiq-im-spiel
//
//go:embed imspiel/ScoutIQ.ImSpiel.dll
var pluginDatei []byte

const (
	pluginName   = "ScoutIQ.ImSpiel.dll"
	pluginDa     = 12 * time.Second // so lange nach der letzten Frage gilt das Plugin als verbunden
	meisteWunsch = 50
)

// imSpiel ist die Brücke zum Plugin: ScoutIQ legt einen Auszug ab, das Plugin liest ihn und schickt Wünsche zurück.
// Das Plugin bekommt einen eigenen Schlüssel. Er liegt nur im Benutzerordner und erlaubt nur diese wenigen Fragen.
type imSpiel struct {
	ordner, token string
	mu            sync.Mutex
	wuensche      []string
	gesehen       time.Time // letzte Frage des Plugins
	lage          seitenLage
	lageVon       time.Time
}

// seitenLage: was die Seite gerade tut. Das Plugin zeigt es im Fenster.
type seitenLage struct {
	Zustand string  `json:"zustand"` // ruhig, laedt, rechnet, frage, fehler
	Anteil  float64 `json:"anteil"`
	Text    string  `json:"text"`
}

var wunschForm = regexp.MustCompile(`^((merk|entmerk|bewerte) [1-9]\d{0,9}|laden)$`)

func neuesImSpiel(ordner string) *imSpiel {
	b := make([]byte, 24)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	return &imSpiel{ordner: ordner, token: hex.EncodeToString(b)}
}

// melde schreibt auf, wo das Plugin ScoutIQ findet: Adresse, Schlüssel und Programm
func (s *imSpiel) melde(adresse string) error {
	x, _ := os.Executable()
	if e := os.MkdirAll(s.ordner, 0o700); e != nil {
		return e
	}
	return tausche(filepath.Join(s.ordner, "verbindung.txt"), []byte(strings.Trim(strings.TrimPrefix(adresse, "http://"), "/")+"\n"+s.token+"\n"+x+"\n"))
}

// seite beantwortet die Oberfläche
func (s *imSpiel) seite(w http.ResponseWriter, r *http.Request) {
	if n, ok := strings.CutPrefix(r.URL.Path, "/api/imspiel/"); ok {
		b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 100<<20))
		if e == nil {
			if e = os.MkdirAll(s.ordner, 0o700); e == nil {
				e = tausche(filepath.Join(s.ordner, n+endung), packe(b))
			}
		}
		if e != nil {
			log.Println(e)
			fehler(w, http.StatusInsufficientStorage, "Der Auszug für das Spiel lässt sich nicht speichern.")
			return
		}
		antwort(w, 200, map[string]bool{"ok": true})
		return
	}
	var l seitenLage
	json.NewDecoder(io.LimitReader(r.Body, 4000)).Decode(&l)
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lage, s.lageVon = l, time.Now()
	wuensche := s.wuensche
	s.wuensche = nil
	if wuensche == nil {
		wuensche = []string{}
	}
	antwort(w, 200, map[string]any{"verbunden": time.Since(s.gesehen) < pluginDa, "wuensche": wuensche})
}

// plugin beantwortet das Fenster im Spiel. Die Antwort ist bewusst einfacher Text.
func (s *imSpiel) plugin(w http.ResponseWriter, r *http.Request) {
	if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-ScoutIQ-Spiel")), []byte(s.token)) != 1 {
		fehler(w, http.StatusForbidden, "falscher Schlüssel")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.gesehen = time.Now()
	switch r.Method + " " + r.URL.Path {
	case "GET /api/spiel/stand":
	case "POST /api/spiel/wunsch":
		b, _ := io.ReadAll(io.LimitReader(r.Body, 200))
		t := strings.TrimSpace(string(b))
		if !wunschForm.MatchString(t) {
			fehler(w, http.StatusBadRequest, "Diesen Wunsch gibt es nicht.")
			return
		}
		if len(s.wuensche) < meisteWunsch {
			s.wuensche = append(s.wuensche, t)
		}
	default:
		fehler(w, http.StatusNotFound, "Unbekannte Anfrage.")
		return
	}
	l := s.lage
	if time.Since(s.lageVon) > 15*time.Second {
		l = seitenLage{Zustand: "zu"} // ScoutIQ läuft noch, aber sein Fenster ist zu
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	fmt.Fprintf(w, "%s\t%.3f\t%s\t%d", l.Zustand, l.Anteil, strings.Join(strings.Fields(l.Text), " "), len(s.wuensche))
}

// ------------------------------------------------------------------ Einbau ins Spiel

type einbauStand struct {
	Ordner  string `json:"ordner"`  // leer: das Spiel ist nicht gefunden
	BepInEx bool   `json:"bepinex"` // ohne BepInEx lädt das Spiel keine Plugins
	Stand   string `json:"stand"`   // fehlt, da, anders
	Laeuft  bool   `json:"laeuft"`
}

var ueblicherOrdner = `C:\Program Files (x86)\Steam\steamapps\common\Football Manager 27`

// spielOrdner fragt das laufende Spiel und merkt sich die Antwort. So klappt es auch, wenn das Spiel gerade zu ist.
func (d *dienst) spielOrdner() string {
	merk := filepath.Join(d.ablage.ordner, "spielordner.txt")
	alt, _ := os.ReadFile(merk)
	if o := spiel.Ordner(); o != "" {
		if o != string(alt) {
			if e := tausche(merk, []byte(o)); e != nil {
				log.Println(e)
			}
		}
		return o
	}
	for _, o := range []string{string(alt), ueblicherOrdner} {
		if s, e := os.Stat(o); o != "" && e == nil && s.IsDir() {
			return o
		}
	}
	return ""
}

func einbauLage(o string) einbauStand {
	s := einbauStand{Ordner: o, Stand: "fehlt", Laeuft: spiel.Laeuft()}
	if o == "" {
		return s
	}
	_, e := os.Stat(filepath.Join(o, "BepInEx", "core", "BepInEx.Unity.IL2CPP.dll"))
	s.BepInEx = e == nil
	if b, e := os.ReadFile(filepath.Join(o, "BepInEx", "plugins", "ScoutIQ", pluginName)); e == nil {
		s.Stand = "anders"
		if bytes.Equal(b, pluginDatei) {
			s.Stand = "da"
		}
	}
	return s
}

// baueEin legt das Plugin in den Ordner des Spiels. Läuft das Spiel, ist die alte Datei gesperrt: Umbenennen erlaubt Windows trotzdem.
func baueEin(o string) error {
	z := filepath.Join(o, "BepInEx", "plugins", "ScoutIQ")
	if e := os.MkdirAll(z, 0o755); e != nil {
		return e
	}
	f := filepath.Join(z, pluginName)
	if _, e := os.Stat(f); e == nil {
		os.Remove(f + ".alt")
		if e := os.Rename(f, f+".alt"); e != nil {
			return e
		}
	}
	if e := tausche(f, pluginDatei); e != nil {
		os.Rename(f+".alt", f)
		return e
	}
	os.Remove(f + ".alt")
	return nil
}

func baueAus(o string) error {
	z := filepath.Join(o, "BepInEx", "plugins", "ScoutIQ")
	f := filepath.Join(z, pluginName)
	if e := os.Remove(f); e != nil && !os.IsNotExist(e) {
		if e := os.Rename(f, f+".alt"); e != nil {
			return e
		}
	}
	os.Remove(f + ".alt")
	os.Remove(z) // nur, wenn sonst nichts darin liegt
	return nil
}

func (d *dienst) einbauAnfrage(w http.ResponseWriter, r *http.Request) {
	o := d.spielOrdner()
	if r.Method == "POST" {
		var x struct{ Was string }
		json.NewDecoder(io.LimitReader(r.Body, 1000)).Decode(&x)
		s := einbauLage(o)
		var e error
		switch {
		case x.Was == "datei":
			z := filepath.Join(d.ablage.ordner, "Plugin", "ScoutIQ")
			if e = os.MkdirAll(z, 0o755); e == nil {
				if e = tausche(filepath.Join(z, pluginName), pluginDatei); e == nil {
					ordner(filepath.Dir(z))
				}
			}
			if e != nil {
				log.Println(e)
				fehler(w, 500, "Das Plugin lässt sich nicht in den Datenordner schreiben.")
				return
			}
		case o == "":
			fehler(w, http.StatusConflict, "Ich finde den Ordner des Spiels nicht. Starte den Football Manager und klicke noch einmal.")
			return
		case x.Was == "raus":
			e = baueAus(o)
		case !s.BepInEx:
			fehler(w, http.StatusConflict, "Im Ordner des Spiels fehlt BepInEx. Es kommt zum Beispiel mit dem WTS Skin.")
			return
		case x.Was == "rein":
			e = baueEin(o)
		default:
			fehler(w, http.StatusBadRequest, "Unbekannte Anfrage.")
			return
		}
		if e != nil {
			log.Println(e)
			fehler(w, 500, "Windows lässt mich nicht in den Ordner des Spiels schreiben. Schließe das Spiel und versuche es noch einmal, oder nimm „Als Datei öffnen“.")
			return
		}
	}
	antwort(w, 200, einbauLage(o))
}
