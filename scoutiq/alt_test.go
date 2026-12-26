package main

import (
	"net"
	"net/http"
	"strconv"
	"testing"
	"time"
)

func TestAelter(t *testing.T) {
	for _, x := range []struct {
		a, b string
		soll bool
	}{{"2.6.0", "2.7.0", true}, {"2.9.0", "2.10.0", true}, {"2.7.0", "2.7.0", false}, {"2.8.0", "2.7.1", false}, {"", "2.7.0", false}, {"x.7.0", "2.7.0", false}, {"2.7", "2.7.1", false}} {
		if aelter(x.a, x.b) != x.soll {
			t.Error(x)
		}
	}
}

// Läuft noch eine ältere Version, beendet die neue sie. Dieselbe oder eine neuere bleibt, und wer gerade lädt, wird nicht gestört.
func TestAbloesung(t *testing.T) {
	alt := version
	t.Cleanup(func() { version = alt })
	starte := func(v string) (*dienst, int, string) {
		l, e := net.Listen("tcp4", "127.0.0.1:0")
		if e != nil {
			t.Fatal(e)
		}
		a, e := oeffneAblage(t.TempDir())
		if e != nil {
			t.Fatal(e)
		}
		adresse := "http://" + l.Addr().String() + "/"
		d := neuerDienst(adresse, a)
		version = v
		srv := &http.Server{Handler: d}
		go srv.Serve(l)
		go func() { <-d.schluss; srv.Close(); d.schliesse() }()
		return d, l.Addr().(*net.TCPAddr).Port, adresse
	}
	pruefe := func(name, laeuft, neu string, laedt, soll bool) {
		d, port, adresse := starte(laeuft)
		d.mu.Lock()
		d.stand.Laedt = laedt
		d.mu.Unlock()
		v, da := schonDa(adresse)
		if !da || v != laeuft {
			t.Fatal(name, v, da)
		}
		ging := aelter(v, neu) && beendeAlte(adresse)
		if ging != soll {
			t.Errorf("%s: %v statt %v", name, ging, soll)
		}
		if soll {
			version = neu
			ende := time.Now().Add(5 * time.Second)
			for {
				l, e := net.Listen("tcp4", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
				if e == nil {
					l.Close()
					break
				}
				if time.Now().After(ende) {
					t.Fatal(name, "gibt den Port nicht frei")
				}
				time.Sleep(20 * time.Millisecond)
			}
			return
		}
		if _, da := schonDa(adresse); !da {
			t.Error(name, "läuft nicht mehr")
		}
		close(d.schluss)
	}
	pruefe("ältere", "2.7.0", "2.8.0", false, true)
	pruefe("dieselbe", "2.8.0", "2.8.0", false, false)
	pruefe("neuere", "2.9.0", "2.8.0", false, false)
	pruefe("ältere lädt", "2.7.0", "2.8.0", true, false)
}
