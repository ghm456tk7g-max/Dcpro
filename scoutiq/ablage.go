package main

import (
	"bytes"
	"compress/gzip"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
)

// ablage speichert alles als gepackte Dateien in einem Ordner. Kleine Dateien (Handelsbuch, Merkliste, Einstellungen)
// kommen einmal am Tag zusätzlich in den Ordner „Sicherungen“.
type ablage struct {
	ordner string
	mu     sync.Mutex
	heute  string // Tag der letzten Sicherung
}

const (
	endung       = ".gz"
	sicherungen  = 10      // so viele Tage bleiben
	sicherGrenze = 4 << 20 // größere Dateien sind geladene Spieler, die holt man neu
	sicherName   = "Sicherungen"
	standTeil    = "-stand-" // geladene Stände („k1-stand-2026-07-01“) nie doppelt sichern
)

var name80 = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,79}$`)

func gueltig(key string) bool { return name80.MatchString(key) }

func oeffneAblage(o string) (*ablage, error) {
	if e := os.MkdirAll(filepath.Join(o, sicherName), 0o700); e != nil {
		return nil, e
	}
	/* Reste von abgebrochenem Speichern */
	alt, _ := filepath.Glob(filepath.Join(o, "*.neu"))
	for _, f := range alt {
		os.Remove(f)
	}
	return &ablage{ordner: o}, nil
}

func (a *ablage) pfad(key string) string { return filepath.Join(a.ordner, key+endung) }

var errKaputt = errors.New("Datei beschädigt")

// lies gibt die gepackten Bytes. Ist eine kleine Datei beschädigt, kommt die jüngste heile Kopie, dazu deren Tag.
func (a *ablage) lies(key string) (b []byte, kopie string, e error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	b, e = os.ReadFile(a.pfad(key))
	if e != nil || heil(b) {
		return b, "", e
	}
	l, _ := filepath.Glob(filepath.Join(a.ordner, sicherName, "*", key+endung))
	slices.Sort(l)
	for _, f := range slices.Backward(l) {
		if k, e := os.ReadFile(f); e == nil && heil(k) {
			return k, filepath.Base(filepath.Dir(f)), nil
		}
	}
	return nil, "", errKaputt
}

func heil(b []byte) bool {
	z, e := gzip.NewReader(bytes.NewReader(b))
	if e != nil {
		return false
	}
	_, e = io.Copy(io.Discard, z)
	return e == nil
}

// schreib legt erst eine neue Datei an und tauscht sie dann. So bleibt bei einem Absturz die alte erhalten.
func (a *ablage) schreib(key string, b []byte) error {
	if !gueltig(key) {
		return errors.New("ungültiger Name: " + key)
	}
	p := packe(b)
	a.mu.Lock()
	defer a.mu.Unlock()
	a.sichere()
	return tausche(a.pfad(key), p)
}

func packe(b []byte) []byte {
	var p bytes.Buffer
	z, _ := gzip.NewWriterLevel(&p, gzip.BestSpeed)
	z.Write(b)
	z.Close()
	return p.Bytes()
}

// tausche ersetzt eine Datei in einem Zug. Wer sie gerade liest, sieht nie eine halbe.
func tausche(ziel string, b []byte) error {
	n := ziel + ".neu"
	f, e := os.OpenFile(n, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if e != nil {
		return e
	}
	_, e = f.Write(b)
	e = errors.Join(e, f.Sync(), f.Close())
	if e == nil {
		for i := range 5 { // ein Virenscanner hält die alte Datei manchmal kurz fest
			if e = os.Rename(n, ziel); e == nil {
				break
			}
			time.Sleep(time.Duration(50*(i+1)) * time.Millisecond)
		}
	}
	if e != nil {
		os.Remove(n)
	}
	return e
}

func (a *ablage) loesche(key string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.sichere()
	if e := os.Remove(a.pfad(key)); e != nil && !errors.Is(e, fs.ErrNotExist) {
		return e
	}
	return nil
}

type datei struct {
	Name    string `json:"name"`
	Groesse int64  `json:"groesse"`
}

func (a *ablage) liste() ([]datei, error) {
	l, e := os.ReadDir(a.ordner)
	if e != nil {
		return nil, e
	}
	r := []datei{}
	for _, x := range l {
		if n, ok := strings.CutSuffix(x.Name(), endung); ok && gueltig(n) && !x.IsDir() {
			if i, e := x.Info(); e == nil {
				r = append(r, datei{n, i.Size()})
			}
		}
	}
	return r, nil
}

// sichere kopiert vor der ersten Änderung des Tages den Stand von vorher
func (a *ablage) sichere() {
	tag := time.Now().Format(time.DateOnly)
	if a.heute == tag {
		return
	}
	a.heute = tag
	ziel := filepath.Join(a.ordner, sicherName, tag)
	if _, e := os.Stat(ziel); e == nil {
		return
	}
	l, e := a.liste()
	if e != nil {
		return
	}
	n := 0
	for _, x := range l {
		if x.Groesse > sicherGrenze || x.Name == paketName || strings.Contains(x.Name, standTeil) {
			continue
		}
		if b, e := os.ReadFile(a.pfad(x.Name)); e == nil {
			if os.MkdirAll(ziel, 0o700) == nil && os.WriteFile(filepath.Join(ziel, x.Name+endung), b, 0o600) == nil {
				n++
			}
		}
	}
	if n == 0 {
		return
	}
	alte, _ := os.ReadDir(filepath.Join(a.ordner, sicherName))
	var tage []string
	for _, x := range alte {
		if _, e := time.Parse(time.DateOnly, x.Name()); e == nil && x.IsDir() {
			tage = append(tage, x.Name())
		}
	}
	slices.Sort(tage)
	for len(tage) > sicherungen {
		os.RemoveAll(filepath.Join(a.ordner, sicherName, tage[0]))
		tage = tage[1:]
	}
}
