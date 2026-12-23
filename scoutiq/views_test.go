package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestViews(t *testing.T) {
	heim := t.TempDir()
	t.Setenv("HOME", heim)
	t.Setenv("USERPROFILE", heim)
	p := stelleAuf(t)
	hole := func(art, k string) (s viewStand) {
		t.Helper()
		c, b, _ := p.frage(art, "/api/views", k)
		if c != 200 {
			t.Fatal(c, b)
		}
		if e := json.Unmarshal([]byte(b), &s); e != nil {
			t.Fatal(e)
		}
		return
	}
	if s := hole("POST", `{"ziel":"spiel"}`); s.Ordner != "" || len(s.Dateien) != 8 || s.Neu != 0 {
		t.Fatal("ohne Spielordner darf nichts entstehen:", s)
	}
	if _, e := os.Stat(filepath.Join(heim, "Documents")); e == nil {
		t.Fatal("Ordner angelegt, obwohl das Spiel fehlt")
	}
	o := filepath.Join(heim, "Documents", "Sports Interactive", "Football Manager 27")
	os.MkdirAll(o, 0o755)
	if s := hole("GET", ""); s.Ordner != filepath.Join(o, "views") || s.Dateien[0].Stand != "fehlt" {
		t.Fatal(s)
	}
	if _, e := os.Stat(filepath.Join(o, "views")); e == nil {
		t.Fatal("Nachsehen darf nichts anlegen")
	}
	if s := hole("POST", `{"ziel":"spiel"}`); s.Neu != 8 {
		t.Fatal(s)
	}
	os.WriteFile(filepath.Join(o, "views", "MB_Kader.fmf"), []byte("eigene"), 0o600)
	os.Remove(filepath.Join(o, "views", "MB_Abwehr.fmf"))
	s := hole("POST", `{"ziel":"spiel"}`)
	for _, d := range s.Dateien {
		if d.Stand != map[bool]string{true: "anders", false: "da"}[d.Name == "MB_Kader.fmf"] {
			t.Error(d)
		}
	}
	if b, _ := os.ReadFile(filepath.Join(o, "views", "MB_Kader.fmf")); string(b) != "eigene" || s.Neu != 1 {
		t.Fatal("fremde Datei überschrieben:", string(b), s.Neu)
	}
	if c, _, _ := p.frage("POST", "/api/views", `{"ziel":"spiel"}`, "X-ScoutIQ", "falsch"); c != 403 && c != 401 {
		t.Fatal("ohne Schlüssel:", c)
	}
}

func TestAltDaten(t *testing.T) {
	heim, a, b := t.TempDir(), t.TempDir(), ""
	t.Setenv("HOME", heim)
	t.Setenv("USERPROFILE", heim)
	t.Setenv("XDG_CACHE_HOME", filepath.Join(heim, "cache"))
	t.Setenv("LOCALAPPDATA", filepath.Join(heim, "cache"))
	if r := altDaten(a, true); r["da"] != false {
		t.Fatal(r)
	}
	b = filepath.Join(heim, "Downloads", "ScoutIQ", "ScoutIQ-Daten")
	os.MkdirAll(b, 0o755)
	schreib := func(o, n, t string, vor time.Duration) {
		os.WriteFile(filepath.Join(o, n), []byte(t), 0o600)
		z := time.Now().Add(-vor)
		os.Chtimes(filepath.Join(o, n), z, z)
	}
	schreib(b, "shortlist.json", "\ufeff{\"players\":{\"1\":{}}}", time.Hour)
	schreib(b, "searches.json", "{kaputt", time.Hour)
	schreib(b, "searches.bak.json", `{"list":[]}`, 2*time.Hour)
	if r := altDaten(a, false); r["da"] != false {
		t.Fatal("ohne weite Suche nur die üblichen Orte:", r)
	}
	r := altDaten(a, true)
	if r["ordner"] != b || string(r["shortlist"].(json.RawMessage)) != `{"players":{"1":{}}}` || string(r["searches"].(json.RawMessage)) != `{"list":[]}` || r["settings"] != nil {
		t.Fatal(r)
	}
	schreib(a, "settings.json", `{}`, 0)
	if r = altDaten(a, true); r["ordner"] != a || r["shortlist"] != nil {
		t.Fatal("der neueste Ordner zählt:", r)
	}
	if _, e := json.Marshal(r); e != nil {
		t.Fatal(e)
	}
}
