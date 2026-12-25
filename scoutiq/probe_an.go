//go:build probe

package main

import (
	"log"
	"os"
	"strings"
	"sync"
	"time"

	"scoutiq/attrappe"
	"scoutiq/spiel"
)

// Nur für Tests: ein künstliches Spiel statt des echten. PROBE=datei.json, dazu eine Datei PROBE+".art" mit „aus“, „leer“, „neu“ oder einem Datum.
func probe() {
	datei := os.Getenv("PROBE")
	art := func() string { b, _ := os.ReadFile(datei + ".art"); return strings.TrimSpace(string(b)) }
	var mu sync.Mutex
	var a *attrappe.Abbild
	var vorher time.Time
	var letzte string
	spiel.Laeuft = func() bool { return art() != "aus" }
	spiel.Ordner = func() string {
		if art() == "aus" {
			return ""
		}
		return os.Getenv("PROBE_ORDNER")
	}
	ueblicherOrdner = ""
	hol := func() *attrappe.Abbild {
		mu.Lock()
		defer mu.Unlock()
		s, e := os.Stat(datei)
		if e != nil {
			log.Fatal(e)
		}
		// Nur das Datum ist anders: Im selben Spiel ist Zeit vergangen
		if t := art(); a != nil && s.ModTime() == vorher && t != letzte && len(t) == 10 && (letzte == "" || len(letzte) == 10) {
			a.StelleUhr(t)
			letzte = t
		}
		if a == nil || s.ModTime() != vorher || art() != letzte {
			w, e := attrappe.Lade(datei)
			if e != nil {
				log.Fatal(e)
			}
			if art() == "leer" {
				w.Spieler = nil
			}
			if art() == "neu" {
				w.Zeit = 0x70000000
			}
			if art() == "kaputt" {
				for _, s := range w.Spieler {
					for k := range s.Attr {
						s.Attr[k] = 50
					}
				}
			}
			a, vorher, letzte = w.Baue(), s.ModTime(), art()
			if len(letzte) == 10 {
				a.StelleUhr(letzte)
			}
		}
		return a
	}
	spiel.Verbinde = func() (spiel.Speicher, error) {
		if art() == "aus" {
			return nil, spiel.NichtGestartet
		}
		b := hol()
		return &probeSpiel{b.Prozess(), func() bool { return art() != "aus" && hol() == b }}, nil
	}
}

// Ändert sich die Testdatei, ist das wie ein neu gestartetes Spiel
type probeSpiel struct {
	spiel.Speicher
	lebt func() bool
}

func (p *probeSpiel) Lebt() bool { return p.lebt() }
