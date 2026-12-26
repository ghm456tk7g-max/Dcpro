// ScoutIQ liest die Spieler aus dem laufenden Football Manager 27 und hilft beim Kaufen und Verkaufen.
// Es liest nur, verändert nichts im Spiel und ist nur auf diesem PC erreichbar (127.0.0.1).
//
// Lizenz: GPL-3.0-or-later. Siehe LICENSE und README.md.
package main

import (
	"context"
	_ "embed"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

//go:embed web/index.html
var seite string

const (
	name    = "ScoutIQ"
	kennung = "scoutiq-2"
	ersterP = 8737
)

var version = "2.10.0" // eine Variable nur für die Tests

func main() {
	port := flag.Int("port", 0, "fester Port (sonst der erste freie ab 8737)")
	ohne := flag.Bool("ohne-fenster", false, "kein Fenster öffnen")
	daten := flag.String("daten", "", "Ordner für deine Daten")
	zeig := flag.Bool("version", false, "Version zeigen")
	flag.Parse()
	if *zeig {
		fmt.Println(name, version)
		return
	}
	probe()
	l, adresse := horche(*port)
	if l == nil { // läuft schon: nur das Fenster dazu öffnen
		if !*ohne {
			fenster(adresse)
		}
		return
	}
	a, e := oeffneAblage(datenOrdner(*daten))
	if e != nil {
		ende("Der Ordner für deine Daten lässt sich nicht anlegen:\n" + e.Error())
	}
	d := neuerDienst(adresse, a)
	if c, e := os.UserCacheDir(); *daten == "" && e == nil { // fester Platz, damit das Plugin ihn auch findet, wenn ScoutIQ vom USB-Stick läuft
		d.imSpiel.ordner = filepath.Join(c, "ScoutIQ 2", "Im Spiel")
	}
	if e := d.imSpiel.melde(adresse); e != nil {
		log.Println("Verbindung ins Spiel:", e)
	}
	srv := &http.Server{Handler: d, ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if e := srv.Serve(l); !errors.Is(e, http.ErrServerClosed) {
			ende("ScoutIQ ist ausgefallen: " + e.Error())
		}
	}()
	log.Println(name, version, "läuft auf", adresse, "Daten in", a.ordner)
	zu := make(chan struct{})
	if !*ohne {
		go func() { fenster(adresse); close(zu) }()
	}
	/* Beenden, wenn das Fenster zu ist und sich keine Seite mehr meldet */
	geschlossen := false
	for {
		select {
		case <-d.schluss:
		case <-zu:
			geschlossen, zu = true, nil
			continue
		case <-time.After(5 * time.Second):
			still := d.still()
			if *ohne || !(geschlossen && still > 150*time.Second || still > 6*time.Hour) || d.laedt() {
				continue
			}
		}
		c, stop := context.WithTimeout(context.Background(), 3*time.Second)
		srv.Shutdown(c)
		stop()
		d.schliesse()
		return
	}
}

// horche belegt einen freien Port. Läuft ScoutIQ schon, kommt nur dessen Adresse zurück.
func horche(fest int) (net.Listener, string) {
	ports := []int{fest}
	if fest == 0 {
		ports = ports[:0]
		for i := range 9 {
			ports = append(ports, ersterP+i)
		}
	}
	for _, p := range ports {
		adresse := fmt.Sprintf("http://127.0.0.1:%d/", p)
		if l, e := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", p)); e == nil {
			return l, adresse
		}
		alt, da := schonDa(adresse)
		if !da {
			continue
		}
		if aelter(alt, version) && beendeAlte(adresse) {
			for range 40 {
				time.Sleep(250 * time.Millisecond)
				if l, e := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", p)); e == nil {
					log.Println("Version", alt, "beendet,", version, "übernimmt")
					return l, adresse
				}
			}
		}
		return nil, adresse
	}
	ende("Es ist kein Port frei. Starte den PC neu und versuche es noch einmal.")
	return nil, ""
}

// datenOrdner: ein Ordner „ScoutIQ-Daten“ neben dem Programm hat Vorrang. So passt alles auf einen USB-Stick.
func datenOrdner(gewaehlt string) string {
	if gewaehlt != "" {
		return gewaehlt
	}
	if x, e := os.Executable(); e == nil {
		o := filepath.Join(filepath.Dir(x), "ScoutIQ-Daten")
		if s, e := os.Stat(o); e == nil && s.IsDir() {
			return o
		}
	}
	o, e := os.UserCacheDir() // unter Windows: AppData\Local
	if e != nil {
		o = os.TempDir()
	}
	return filepath.Join(o, "ScoutIQ 2")
}

func mitSchluessel(token string) string {
	const marke = `<meta name="scoutiq" content="">`
	if !strings.Contains(seite, marke) {
		ende("In dieser Datei fehlt die Oberfläche. Bitte lade ScoutIQ neu herunter.")
	}
	return strings.Replace(seite, marke, `<meta name="scoutiq" content="`+token+`">`, 1)
}
