package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"log"
	"net/http"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"scoutiq/spiel"
)

// dienst verbindet die Oberfläche mit dem Spiel und der Ablage
type dienst struct {
	adresse, host, token string
	html                 []byte
	ablage               *ablage
	schluss              chan struct{}
	mu                   sync.Mutex
	letztes              time.Time // letztes Lebenszeichen der Seite
	stand                stand
	spiel                *spiel.Spiel // nur anfassen, wenn nicht geladen wird
	spielMu              sync.Mutex
	imSpiel              *imSpiel
}

type stand struct {
	Laedt   bool          `json:"laedt"`
	Schritt string        `json:"schritt,omitempty"`
	Anteil  float64       `json:"anteil"`
	Nummer  int           `json:"nummer"` // zählt hoch, sobald neue Daten da sind
	Fehler  *spiel.Fehler `json:"fehler,omitempty"`
}

const paketName = "spieler"

func neuerDienst(adresse string, a *ablage) *dienst {
	b := make([]byte, 24)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	d := &dienst{adresse: adresse, host: strings.TrimSuffix(strings.TrimPrefix(adresse, "http://"), "/"), token: hex.EncodeToString(b), ablage: a, schluss: make(chan struct{}), letztes: time.Now()}
	d.html = []byte(mitSchluessel(d.token))
	d.imSpiel = neuesImSpiel(filepath.Join(a.ordner, "Im Spiel"))
	return d
}

// schonDa: Läuft unter dieser Adresse schon ein ScoutIQ, und welche Version?
func schonDa(adresse string) (string, bool) {
	r, e := (&http.Client{Timeout: 2 * time.Second}).Get(adresse + "api/ping")
	if e != nil {
		return "", false
	}
	defer r.Body.Close()
	var a struct{ App, Version string }
	return a.Version, json.NewDecoder(io.LimitReader(r.Body, 1000)).Decode(&a) == nil && a.App == kennung
}

// aelter vergleicht „2.7.0“ mit „2.10.0“ Zahl für Zahl. Was keine Version ist, gilt nicht als älter.
func aelter(a, b string) bool {
	x, y := strings.Split(a, "."), strings.Split(b, ".")
	if len(x) != len(y) {
		return false
	}
	for i := range x {
		n, e := strconv.Atoi(x[i])
		m, f := strconv.Atoi(y[i])
		if e != nil || f != nil {
			return false
		}
		if n != m {
			return n < m
		}
	}
	return false
}

var schluesselMarke = regexp.MustCompile(`<meta name="scoutiq" content="([0-9a-f]+)">`)

// beendeAlte bittet ein älteres ScoutIQ, sich zu beenden, genau wie der Knopf „ScoutIQ beenden“. Sonst öffnet die neue EXE nur das alte Fenster.
func beendeAlte(adresse string) bool {
	c := &http.Client{Timeout: 3 * time.Second}
	frag := func(art, was, key string) ([]byte, bool) {
		q, e := http.NewRequest(art, adresse+was, nil)
		if e != nil {
			return nil, false
		}
		q.Header.Set("X-ScoutIQ", key)
		r, e := c.Do(q)
		if e != nil {
			return nil, false
		}
		defer r.Body.Close()
		b, e := io.ReadAll(io.LimitReader(r.Body, 8<<20))
		return b, e == nil && r.StatusCode == 200
	}
	seite, ok := frag("GET", "", "")
	m := schluesselMarke.FindSubmatch(seite)
	if !ok || m == nil {
		return false
	}
	var s stand
	if b, ok := frag("GET", "api/stand", string(m[1])); !ok || json.Unmarshal(b, &s) != nil || s.Laedt { // mitten im Laden nicht stören
		return false
	}
	_, ok = frag("POST", "api/ende", string(m[1]))
	return ok
}

func (d *dienst) still() time.Duration {
	d.mu.Lock()
	defer d.mu.Unlock()
	return time.Since(d.letztes)
}

func (d *dienst) laedt() bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.stand.Laedt
}

func (d *dienst) schliesse() {
	d.spielMu.Lock()
	defer d.spielMu.Unlock()
	if d.spiel != nil {
		d.spiel.Schliesse()
		d.spiel = nil
	}
}

func antwort(w http.ResponseWriter, code int, x any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(x)
}

func fehler(w http.ResponseWriter, code int, text string) {
	antwort(w, code, map[string]string{"fehler": text})
}

func (d *dienst) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	k := w.Header()
	k.Set("Cache-Control", "no-store")
	k.Set("X-Content-Type-Options", "nosniff")
	k.Set("X-Frame-Options", "DENY")
	k.Set("Referrer-Policy", "no-referrer")
	k.Set("Cross-Origin-Resource-Policy", "same-origin")
	/* Andere Webseiten im Browser dürfen nichts abfragen: Adresse, Herkunft und Schlüssel müssen stimmen */
	if o := r.Header.Get("Origin"); r.Host != d.host || o != "" && o != "http://"+d.host {
		http.Error(w, "nicht erlaubt", http.StatusForbidden)
		return
	}
	switch r.URL.Path {
	case "/":
		k.Set("Content-Type", "text/html; charset=utf-8")
		k.Set("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
		w.Write(d.html)
		return
	case "/api/ping":
		antwort(w, 200, map[string]string{"app": kennung, "version": version})
		return
	case "/favicon.ico":
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/spiel/") { // das Plugin im Spiel hat einen eigenen Schlüssel und darf nur das
		d.imSpiel.plugin(w, r)
		return
	}
	if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-ScoutIQ")), []byte(d.token)) != 1 {
		fehler(w, http.StatusForbidden, "Dieses Fenster gehört zu einem früheren Start. Schließe es und öffne ScoutIQ neu.")
		return
	}
	d.mu.Lock()
	d.letztes = time.Now()
	d.mu.Unlock()
	if key, ok := strings.CutPrefix(r.URL.Path, "/api/ablage/"); ok {
		d.ablageAnfrage(w, r, key)
		return
	}
	switch r.Method + " " + r.URL.Path {
	case "POST /api/leben":
		antwort(w, 200, map[string]bool{"ok": true})
	case "POST /api/laden":
		var x struct{ Umfang string }
		json.NewDecoder(io.LimitReader(r.Body, 1000)).Decode(&x)
		if _, ok := spiel.Umfaenge[x.Umfang]; !ok {
			fehler(w, http.StatusBadRequest, "Diese Auswahl der Spiele gibt es nicht.")
			return
		}
		if !d.starte(x.Umfang) {
			fehler(w, http.StatusConflict, "Es wird gerade schon geladen.")
			return
		}
		antwort(w, 200, map[string]bool{"ok": true})
	case "GET /api/stand":
		d.mu.Lock()
		s := d.stand
		d.mu.Unlock()
		antwort(w, 200, s)
	case "GET /api/uhr":
		antwort(w, 200, d.uhr())
	case "GET /api/spieler":
		d.schicke(w, r, paketName)
	case "GET /api/ablage":
		l, e := d.ablage.liste()
		if e != nil {
			fehler(w, 500, "Der Datenordner lässt sich nicht lesen.")
			return
		}
		antwort(w, 200, map[string]any{"ordner": d.ablage.ordner, "dateien": l})
	case "POST /api/ordner":
		ordner(d.ablage.ordner)
		antwort(w, 200, map[string]bool{"ok": true})
	case "GET /api/views":
		s, _ := views(viewOrdner(), false)
		antwort(w, 200, s)
	case "POST /api/views":
		var x struct{ Ziel string }
		json.NewDecoder(io.LimitReader(r.Body, 1000)).Decode(&x)
		o := viewOrdner()
		if x.Ziel == "ordner" {
			eigen := filepath.Join(d.ablage.ordner, "Views")
			if _, e := views(eigen, true); e != nil {
				log.Println(e)
				fehler(w, 500, "Die Views lassen sich nicht in den Datenordner schreiben.")
				return
			}
			ordner(eigen)
		}
		s, e := views(o, x.Ziel == "spiel")
		if e != nil {
			log.Println(e)
			fehler(w, 500, "Windows lässt mich nicht in den Spielordner schreiben. Nimm „Als Dateien öffnen“ und kopiere sie selbst.")
			return
		}
		antwort(w, 200, s)
	case "POST /api/imspiel", "PUT /api/imspiel/spieler", "PUT /api/imspiel/listen":
		d.imSpiel.seite(w, r)
	case "GET /api/einbau", "POST /api/einbau":
		d.einbauAnfrage(w, r)
	case "POST /api/export/kader", "POST /api/export/ordner", "POST /api/export/messung":
		d.exportAnfrage(w, r)
	case "GET /api/alt":
		antwort(w, 200, altDaten(d.ablage.ordner, r.URL.Query().Get("weit") != ""))
	case "POST /api/ende":
		antwort(w, 200, map[string]bool{"ok": true})
		select {
		case <-d.schluss:
		default:
			close(d.schluss)
		}
	default:
		fehler(w, http.StatusNotFound, "Unbekannte Anfrage.")
	}
}

func (d *dienst) starte(umfang string) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.stand.Laedt {
		return false
	}
	n := d.stand.Nummer
	d.stand = stand{Laedt: true, Schritt: "Starte", Nummer: n}
	go func() {
		d.spielMu.Lock()
		defer d.spielMu.Unlock()
		neu := stand{Nummer: n}
		defer func() {
			if x := recover(); x != nil {
				log.Println("Absturz beim Laden:", x)
				neu.Fehler = &spiel.Fehler{Text: "Beim Lesen ist etwas schiefgegangen.", Hinweis: "Versuche es noch einmal. Deine gespeicherten Daten sind nicht betroffen."}
				d.spiel = nil
			}
			d.mu.Lock()
			d.stand = neu
			d.mu.Unlock()
		}()
		g, b, f := spiel.Lade(d.spiel, umfang, func(s string, a float64) {
			d.mu.Lock()
			d.stand.Schritt, d.stand.Anteil = s, a
			d.mu.Unlock()
		})
		d.spiel = g
		if f != nil {
			neu.Fehler = f
			return
		}
		if e := d.ablage.schreib(paketName, b); e != nil {
			neu.Fehler = &spiel.Fehler{Text: "Die Spieler lassen sich nicht speichern.", Hinweis: "Ist die Festplatte voll?", Details: []string{e.Error()}}
			return
		}
		neu.Nummer++
	}()
	return true
}

// uhr sagt der Oberfläche, ob das Spiel läuft und welches Datum dort gerade ist
func (d *dienst) uhr() map[string]any {
	if !d.spielMu.TryLock() { // es wird gerade geladen
		return map[string]any{"laeuft": true}
	}
	defer d.spielMu.Unlock()
	if d.spiel != nil {
		if t := d.spiel.Uhr(); t != "" {
			return map[string]any{"laeuft": true, "datum": t}
		}
	}
	return map[string]any{"laeuft": spiel.Laeuft()}
}

func (d *dienst) schicke(w http.ResponseWriter, r *http.Request, key string) {
	b, kopie, e := d.ablage.lies(key)
	if errors.Is(e, fs.ErrNotExist) {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if e != nil {
		fehler(w, 500, "Die Datei „"+key+"“ lässt sich nicht lesen.")
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Encoding", "gzip") // liegt schon gepackt auf der Platte
	if kopie != "" {
		w.Header().Set("X-Kopie", kopie)
	}
	w.Write(b)
}

func (d *dienst) ablageAnfrage(w http.ResponseWriter, r *http.Request, key string) {
	if !gueltig(key) || key == paketName && r.Method != "DELETE" {
		fehler(w, http.StatusBadRequest, "Dieser Name geht nicht.")
		return
	}
	switch r.Method {
	case "GET":
		d.schicke(w, r, key)
	case "PUT":
		b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 400<<20))
		if e != nil {
			fehler(w, http.StatusRequestEntityTooLarge, "Die Daten sind zu groß oder kamen nicht vollständig an.")
			return
		}
		if e := d.ablage.schreib(key, b); e != nil {
			log.Println(e)
			fehler(w, http.StatusInsufficientStorage, "Speichern geht nicht. Ist die Festplatte voll?")
			return
		}
		antwort(w, 200, map[string]bool{"ok": true})
	case "DELETE":
		if e := d.ablage.loesche(key); e != nil {
			fehler(w, 500, "Löschen geht nicht.")
			return
		}
		antwort(w, 200, map[string]bool{"ok": true})
	default:
		fehler(w, http.StatusMethodNotAllowed, "Unbekannte Anfrage.")
	}
}
