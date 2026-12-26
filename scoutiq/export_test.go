package main

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"testing"

	"scoutiq/attrappe"
	"scoutiq/spiel"
)

func TestExport(t *testing.T) {
	p, o := stelleAuf(t), t.TempDir()
	alt := programmOrdner
	t.Cleanup(func() { programmOrdner = alt })
	programmOrdner = func() (string, error) { return o, nil }
	var x struct {
		Datei, Name, Fehler, Hinweis string
		AusZip                       bool
	}
	sende := func(pfad, koerper string) int {
		x.Datei, x.Name, x.Fehler, x.Hinweis = "", "", "", ""
		c, b, _ := p.frage("POST", "/api/export/"+pfad, koerper)
		if e := json.Unmarshal([]byte(b), &x); e != nil {
			t.Fatal(b)
		}
		return c
	}
	inhalt := "\ufeffName;Alter\r\nJürgen Ñandú;23\r\n"
	da := map[string]bool{}
	for range 3 { // auch in derselben Sekunde wird nichts überschrieben
		if c := sende("kader", inhalt); c != 200 {
			t.Fatal(c, x)
		}
		if filepath.Dir(x.Datei) != filepath.Join(o, "exports") || !regexp.MustCompile(`^Kader_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d(_\d+)?\.csv$`).MatchString(filepath.Base(x.Datei)) || x.Name != filepath.Join("exports", filepath.Base(x.Datei)) {
			t.Error(x)
		}
		if b, _ := os.ReadFile(x.Datei); string(b) != inhalt {
			t.Errorf("%q", b)
		}
		da[x.Datei] = true
	}
	if len(da) != 3 || x.AusZip {
		t.Error(da, x.AusZip)
	}
	if c := sende("kader", "Name;Alter"); c != 400 || x.Fehler == "" { // ohne BOM ist etwas schiefgegangen
		t.Error(c, x)
	}
	if c, _, _ := p.frage("POST", "/api/export/kader", inhalt, "X-ScoutIQ", "falsch"); c != 403 {
		t.Error("ohne Schlüssel", c)
	}
	if c, _, _ := p.frage("GET", "/api/export/kader", ""); c != 404 {
		t.Error("GET", c)
	}

	/* Der Ordner lässt sich nicht anlegen: verständliche Meldung und keine halbe Datei */
	os.WriteFile(filepath.Join(o, "belegt"), nil, 0o600)
	programmOrdner = func() (string, error) { return filepath.Join(o, "belegt"), nil }
	if c := sende("kader", inhalt); c != 507 || x.Fehler == "" || x.Hinweis == "" {
		t.Error(c, x)
	}
	for pfad, soll := range map[string]bool{`C:\Users\x\AppData\Local\Temp\Temp1_ScoutIQ-2.7.zip\ScoutIQ-2.7\exports`: true, `C:\Temp\1f2e_ScoutIQ-2.7.zip.4a1\exports`: true, `D:\Spiele\ScoutIQ\exports`: false, `D:\zip\ScoutIQ.zipped\exports`: false} {
		if ausZip.MatchString(pfad) != soll {
			t.Error(pfad)
		}
	}
}

func TestMessungDienst(t *testing.T) {
	p, o := stelleAuf(t), t.TempDir()
	alt, verb := programmOrdner, spiel.Verbinde
	t.Cleanup(func() { programmOrdner, spiel.Verbinde = alt, verb })
	programmOrdner = func() (string, error) { return o, nil }
	w := attrappe.Kuenstlich(2500).Baue()
	spiel.Verbinde = func() (spiel.Speicher, error) { return w.Prozess(), nil }
	var l []spiel.Angabe
	for i := range 40 {
		u := uint32(5000 + 3*(60+i))
		f := float64(attrappe.Fitness(u))
		l = append(l, spiel.Angabe{UID: u, Name: fmt.Sprint(u), Gefuellt: i < 20, Fitness: &f, Verletzt: map[bool]string{true: "Zerrung"}[attrappe.Verletzt(u)]})
	}
	b, _ := json.Marshal(l)
	if c, a, _ := p.frage("POST", "/api/export/messung", string(b)); c != 409 {
		t.Fatal("ohne Spiel", c, a)
	}
	if s := p.lade("pflicht"); s.Fehler != nil {
		t.Fatal(s.Fehler)
	}
	c, a, _ := p.frage("POST", "/api/export/messung", string(b))
	var x struct {
		Datei               string
		Fitness, Verletzung spiel.Fund
		Gelesen             int
	}
	if json.Unmarshal([]byte(a), &x); c != 200 || x.Fitness.Anzahl != 1 || x.Verletzung.Anzahl == 0 || x.Gelesen < 30 {
		t.Fatal(c, a)
	}
	z, e := zip.OpenReader(x.Datei)
	if e != nil {
		t.Fatal(e)
	}
	defer z.Close()
	f, _ := z.File[0].Open()
	var m spiel.Messung
	if e := json.NewDecoder(f).Decode(&m); e != nil || m.Programm != version || m.Build == "" || len(m.Spieler) != x.Gelesen || len(m.Angaben) != 40 || len(m.Spieler[0].Hinten) != 0x500 {
		t.Error(e, m.Programm, m.Build, len(m.Spieler))
	}
	if s, _ := os.Stat(x.Datei); s.Size() > 3<<20 {
		t.Error("zu groß", s.Size())
	} else {
		t.Log("Messdatei", s.Size()/1024, "KB")
	}
	if c, _, _ := p.frage("POST", "/api/export/messung", "[]"); c != 400 {
		t.Error(c)
	}
}
