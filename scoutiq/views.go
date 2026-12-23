package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"time"
)

// Die acht Moneyball-Views für die Tabellen im Football Manager
//
//go:embed views/*.fmf
var viewDateien embed.FS

type viewStand struct {
	Ordner  string     `json:"ordner"` // leer, wenn der Football Manager dort noch nie gespeichert hat
	Dateien []viewFile `json:"dateien"`
	Neu     int        `json:"neu"`
}

type viewFile struct {
	Name  string `json:"name"`
	Stand string `json:"stand"` // da, anders, fehlt
}

// viewOrdner sucht den Ordner des Spiels in den Dokumenten. Er wird nie angelegt, nur „views“ darin.
func viewOrdner() string {
	for _, d := range dokumente() {
		o := filepath.Join(d, "Sports Interactive", "Football Manager 27")
		if s, e := os.Stat(o); d != "" && e == nil && s.IsDir() {
			return filepath.Join(o, "views")
		}
	}
	return ""
}

// views vergleicht den Ordner mit den mitgelieferten Dateien. Mit schreib kommen fehlende dazu, vorhandene bleiben immer, wie sie sind.
func views(o string, schreib bool) (s viewStand, e error) {
	s = viewStand{Ordner: o, Dateien: []viewFile{}}
	l, _ := fs.Glob(viewDateien, "views/*.fmf")
	if schreib && o != "" {
		if e = os.MkdirAll(o, 0o755); e != nil {
			return
		}
	}
	for _, f := range l {
		neu, _ := viewDateien.ReadFile(f)
		v := viewFile{filepath.Base(f), "fehlt"}
		if o != "" {
			ziel := filepath.Join(o, v.Name)
			if alt, x := os.ReadFile(ziel); x == nil {
				v.Stand = "anders"
				if bytes.Equal(alt, neu) {
					v.Stand = "da"
				}
			} else if schreib && os.IsNotExist(x) {
				if e = legeAn(ziel, neu); e != nil {
					return
				}
				v.Stand = "da"
				s.Neu++
			}
		}
		s.Dateien = append(s.Dateien, v)
	}
	return
}

func legeAn(ziel string, b []byte) error {
	f, e := os.OpenFile(ziel, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if e != nil {
		return e
	}
	_, e = f.Write(b)
	if x := f.Close(); e == nil {
		e = x
	}
	if e != nil {
		os.Remove(ziel)
	}
	return e
}

// altDaten findet Shortlist, Suchen und Einstellungen von ScoutIQ 1 und liest sie. Weit sucht auch in Downloads, Dokumenten und auf dem Desktop.
func altDaten(eigener string, weit bool) map[string]any {
	l := []string{eigener}
	if x, e := os.Executable(); e == nil {
		l = append(l, filepath.Join(filepath.Dir(x), "ScoutIQ-Daten"))
	}
	if o, e := os.UserCacheDir(); e == nil {
		l = append(l, filepath.Join(o, "ScoutIQ FM27"))
	}
	if weit {
		wo := dokumente()
		if h, e := os.UserHomeDir(); e == nil {
			wo = append(wo, h, filepath.Join(h, "Downloads"), filepath.Join(h, "Desktop"), filepath.Join(h, "OneDrive", "Desktop"))
		}
		for _, w := range wo {
			for _, m := range []string{"ScoutIQ-Daten", "*/ScoutIQ-Daten", "*/*/ScoutIQ-Daten"} {
				t, _ := filepath.Glob(filepath.Join(w, filepath.FromSlash(m)))
				l = append(l, t...)
			}
		}
	}
	var wo string
	var wann time.Time
	for _, o := range l {
		for _, n := range altNamen {
			if s, e := os.Stat(filepath.Join(o, n+".json")); e == nil && s.ModTime().After(wann) {
				wo, wann = o, s.ModTime()
			}
		}
	}
	r := map[string]any{"da": wo != "", "ordner": wo}
	for _, n := range altNamen {
		for _, f := range []string{n + ".json", n + ".bak.json"} {
			b, e := os.ReadFile(filepath.Join(wo, f))
			b = bytes.TrimPrefix(b, []byte("\ufeff"))
			if wo == "" || e != nil || len(b) > 32<<20 {
				continue
			}
			if json.Valid(b) {
				r[n] = json.RawMessage(b)
				break
			}
			log.Println("nicht lesbar:", f)
		}
	}
	return r
}

var altNamen = []string{"shortlist", "searches", "settings"}
