// Transferbüro: öffnet FM27-Transfer.html in einem eigenen Fenster und holt die Spielerdaten über ScoutIQ aus dem laufenden Spiel.
// Das Programm selbst liest nichts aus dem Spiel. Es fragt nur ScoutIQ auf demselben PC und ist nur auf 127.0.0.1 erreichbar.
package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed FM27-Transfer.html
var seite string

const (
	kennung = "fm27-transferbuero"
	name    = "FM27 Transferbüro"
	marke   = `<meta name="bruecke" content="">`
)

type programm struct {
	port, token string
	html        []byte
	mu          sync.Mutex
	letztes     time.Time // letztes Lebenszeichen der Seite
	hol         *holer
}

func main() {
	port := flag.Int("port", 8747, "Port auf diesem PC. Er muss gleich bleiben, sonst findet der Browser deine Daten nicht wieder")
	ohne := flag.Bool("ohne-fenster", false, "kein Fenster öffnen (für Tests)")
	ordner := flag.String("scoutiq", "", "Ordner, in dem ScoutIQ liegt (sonst der eigene Ordner)")
	flag.Parse()
	if !strings.Contains(seite, marke) {
		ende("In dieser Datei fehlt die Verbindungsstelle zur Seite. Bitte neu bauen.")
	}
	eigen := *ordner
	if eigen == "" {
		if x, e := os.Executable(); e == nil {
			eigen = filepath.Dir(x)
		}
	}
	p := &programm{port: fmt.Sprint(*port), token: zufall(), letztes: time.Now(), hol: &holer{ordner: eigen}}
	p.html = []byte(strings.Replace(seite, marke, `<meta name="bruecke" content="`+html.EscapeString(p.token)+`">`, 1))
	adresse := "http://127.0.0.1:" + p.port + "/"
	l, e := net.Listen("tcp4", "127.0.0.1:"+p.port)
	if e != nil {
		if schonDa(adresse) { // läuft schon: nur ein Fenster dazu öffnen
			if !*ohne {
				fenster(adresse)
			}
			return
		}
		ende("Der Port " + p.port + " ist von einem anderen Programm belegt. Schließe es oder starte den PC neu.")
	}
	srv := &http.Server{Handler: p, ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if e := srv.Serve(l); !errors.Is(e, http.ErrServerClosed) {
			ende("Der lokale Dienst ist ausgefallen: " + e.Error())
		}
	}()
	log.Println(name, "läuft auf", adresse)
	zu := make(chan struct{})
	if *ohne {
		select {}
	}
	go func() { fenster(adresse); close(zu) }()
	/* Beenden, wenn das Fenster zu ist und sich die Seite eine Weile nicht mehr gemeldet hat */
	geschlossen := false
	for {
		select {
		case <-zu:
			geschlossen, zu = true, nil
		case <-time.After(10 * time.Second):
		}
		p.mu.Lock()
		still := time.Since(p.letztes)
		p.mu.Unlock()
		if (geschlossen && still > 3*time.Minute || still > 6*time.Hour) && !p.hol.laeuft() {
			c, stop := context.WithTimeout(context.Background(), 3*time.Second)
			srv.Shutdown(c)
			stop()
			return
		}
	}
}

func zufall() string {
	b := make([]byte, 24)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	return hex.EncodeToString(b)
}

func schonDa(adresse string) bool {
	r, e := (&http.Client{Timeout: 3 * time.Second}).Get(adresse + "bruecke/ping")
	if e != nil {
		return false
	}
	defer r.Body.Close()
	var a struct{ App string }
	return json.NewDecoder(io.LimitReader(r.Body, 1000)).Decode(&a) == nil && a.App == kennung
}

func antwort(w http.ResponseWriter, code int, x any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(x)
}

func (p *programm) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	k := w.Header()
	k.Set("Cache-Control", "no-store")
	k.Set("X-Content-Type-Options", "nosniff")
	k.Set("X-Frame-Options", "DENY")
	k.Set("Referrer-Policy", "no-referrer")
	/* Nur die eigene Seite darf anfragen: Adresse, Herkunft und Schlüssel müssen stimmen */
	if r.Host != "127.0.0.1:"+p.port && r.Host != "localhost:"+p.port {
		http.Error(w, "nicht erlaubt", http.StatusForbidden)
		return
	}
	if o := r.Header.Get("Origin"); o != "" && o != "http://"+r.Host {
		http.Error(w, "nicht erlaubt", http.StatusForbidden)
		return
	}
	switch r.URL.Path {
	case "/":
		if r.Host != "127.0.0.1:"+p.port { // immer dieselbe Adresse, sonst liegen die Daten doppelt
			http.Redirect(w, r, "http://127.0.0.1:"+p.port+"/", http.StatusFound)
			return
		}
		k.Set("Content-Type", "text/html; charset=utf-8")
		k.Set("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
		w.Write(p.html)
		return
	case "/bruecke/ping":
		antwort(w, 200, map[string]string{"app": kennung})
		return
	case "/favicon.ico":
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Bruecke")), []byte(p.token)) != 1 {
		antwort(w, http.StatusForbidden, map[string]string{"fehler": "Diese Seite gehört zu einem früheren Start. Lade sie neu."})
		return
	}
	p.mu.Lock()
	p.letztes = time.Now()
	p.mu.Unlock()
	switch r.Method + " " + r.URL.Path {
	case "POST /bruecke/leben":
		antwort(w, 200, map[string]bool{"ok": true})
	case "POST /bruecke/laden":
		if !p.hol.start() {
			antwort(w, http.StatusConflict, map[string]string{"fehler": "Es wird gerade schon geladen."})
			return
		}
		antwort(w, 200, map[string]bool{"ok": true})
	case "GET /bruecke/stand":
		antwort(w, 200, p.hol.zeig())
	case "GET /bruecke/spieler":
		d := p.hol.nimm()
		if d == nil {
			antwort(w, http.StatusNotFound, map[string]string{"fehler": "Es sind keine Daten da. Lade noch einmal."})
			return
		}
		k.Set("Content-Type", "application/json; charset=utf-8")
		w.Write(d)
	default:
		antwort(w, http.StatusNotFound, map[string]string{"fehler": "Unbekannte Anfrage."})
	}
}
