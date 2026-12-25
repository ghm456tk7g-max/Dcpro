package main

import (
	"bytes"
	"compress/gzip"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"scoutiq/attrappe"
	"scoutiq/spiel"
)

type probe1 struct {
	t   *testing.T
	d   *dienst
	srv *httptest.Server
}

func stelleAuf(t *testing.T) *probe1 {
	t.Helper()
	seite = `<meta name="scoutiq" content="">`
	a, e := oeffneAblage(t.TempDir())
	if e != nil {
		t.Fatal(e)
	}
	p := &probe1{t: t}
	p.srv = httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { p.d.ServeHTTP(w, r) }))
	p.d = neuerDienst("http://"+p.srv.Listener.Addr().String()+"/", a)
	p.srv.Start()
	t.Cleanup(p.srv.Close)
	return p
}

func (p *probe1) frage(art, pfad, koerper string, kopf ...string) (int, string, http.Header) {
	p.t.Helper()
	r, _ := http.NewRequest(art, p.srv.URL+pfad, strings.NewReader(koerper))
	r.Header.Set("X-ScoutIQ", p.d.token)
	for i := 0; i+1 < len(kopf); i += 2 {
		if kopf[i] == "Host" {
			r.Host = kopf[i+1]
		}
		r.Header.Set(kopf[i], kopf[i+1])
	}
	a, e := http.DefaultClient.Do(r)
	if e != nil {
		p.t.Fatal(e)
	}
	defer a.Body.Close()
	b, _ := io.ReadAll(a.Body)
	return a.StatusCode, string(b), a.Header
}

func (p *probe1) lade(umfang string) stand {
	p.t.Helper()
	if c, b, _ := p.frage("POST", "/api/laden", `{"umfang":"`+umfang+`"}`); c != 200 {
		p.t.Fatal(c, b)
	}
	for range 400 {
		var s stand
		_, b, _ := p.frage("GET", "/api/stand", "")
		json.Unmarshal([]byte(b), &s)
		if !s.Laedt {
			return s
		}
		time.Sleep(20 * time.Millisecond)
	}
	p.t.Fatal("wird nicht fertig")
	return stand{}
}

func TestZugang(t *testing.T) {
	p := stelleAuf(t)
	for _, x := range []struct {
		name, art, pfad string
		kopf            []string
		code            int
	}{
		{"Seite", "GET", "/", nil, 200},
		{"Ping", "GET", "/api/ping", []string{"X-ScoutIQ", ""}, 200},
		{"mit Schlüssel", "GET", "/api/stand", nil, 200},
		{"ohne Schlüssel", "GET", "/api/stand", []string{"X-ScoutIQ", ""}, 403},
		{"falscher Schlüssel", "GET", "/api/ablage", []string{"X-ScoutIQ", strings.Repeat("0", 48)}, 403},
		{"fremde Herkunft", "GET", "/api/stand", []string{"Origin", "https://example.com"}, 403},
		{"fremder Host", "GET", "/", []string{"Host", "boese.example:8737"}, 403},
		{"gibt es nicht", "GET", "/api/quatsch", nil, 404},
		{"Pfad nach oben", "GET", "/api/ablage/..%2f..%2fetc", nil, 400},
		{"Spieler überschreiben", "PUT", "/api/ablage/spieler", nil, 400},
		{"Umfang falsch", "POST", "/api/laden", nil, 400},
		{"noch keine Spieler", "GET", "/api/spieler", nil, 204},
	} {
		c, b, k := p.frage(x.art, x.pfad, "", x.kopf...)
		if c != x.code {
			t.Errorf("%s: %d statt %d: %s", x.name, c, x.code, b)
		}
		if x.pfad == "/" && x.code == 200 && (!strings.Contains(b, p.d.token) || !strings.Contains(k.Get("Content-Security-Policy"), "default-src 'none'") || k.Get("X-Frame-Options") != "DENY") {
			t.Error("Seite ohne Schlüssel oder Schutz")
		}
		if k.Get("Access-Control-Allow-Origin") != "" {
			t.Error("fremde Seiten dürfen nicht lesen")
		}
	}
}

func TestLadenUndPaket(t *testing.T) {
	p := stelleAuf(t)
	w := attrappe.Kuenstlich(3000)
	a := w.Baue()
	an := true
	spiel.Verbinde = func() (spiel.Speicher, error) {
		if !an {
			return nil, spiel.NichtGestartet
		}
		return a.Prozess(), nil
	}
	spiel.Laeuft = func() bool { return an }
	if s := p.lade("pflicht"); s.Fehler != nil || s.Nummer != 1 {
		t.Fatal(s, s.Fehler)
	}
	_, b, _ := p.frage("GET", "/api/spieler", "")
	k, sp := entpacke(t, []byte(b))
	if k.Datum != "2027-02-14" || k.Anzahl < 2900 || len(k.Vereine) == 0 || k.Vereine[0].Name != "Telstar" || k.Version == "" {
		t.Fatal(k.Datum, k.Anzahl, k.Vereine, k.Version)
	}
	/* Stichprobe gegen die Vorlage */
	soll := map[uint32]*attrappe.Spieler{}
	for _, s := range w.Spieler {
		soll[s.UID] = s
	}
	attr := map[string]int{}
	for i, x := range k.Attribute {
		attr[x] = i
	}
	n := 0
	for i := range k.Anzahl {
		s := soll[binary.LittleEndian.Uint32(sp["uid"][4*i:])]
		if s == nil {
			t.Fatal("unbekannter Spieler", i)
		}
		if g := k.Listen["name"][i]; g != s.Name {
			t.Errorf("Name %q statt %q", g, s.Name)
		}
		if g := int32(binary.LittleEndian.Uint32(sp["wert"][4*i:])); s.Wert > 0 && s.Wert < 3e8 && g != int32(s.Wert) {
			t.Errorf("Wert %d statt %d", g, s.Wert)
		}
		for x, v := range s.Attr {
			if j, ok := attr[x]; ok && int(sp["attr"][len(k.Attribute)*i+j]) != v {
				t.Errorf("%s: %s %d statt %d", s.Name, x, sp["attr"][len(k.Attribute)*i+j], v)
			}
		}
		for j, v := range s.Pos {
			if int(sp["pos"][15*i+j]) != v {
				t.Errorf("%s: Position %d", s.Name, j)
			}
		}
		n++
	}
	t.Log(n, "Spieler,", len(b), "Bytes, Dauer", k.Dauer)
	/* Uhr läuft im Spiel weiter, ohne neues Laden */
	a.StelleUhr("2027-03-01")
	if _, b, _ := p.frage("GET", "/api/uhr", ""); !strings.Contains(b, `"2027-03-01"`) {
		t.Error("Uhr:", b)
	}
	/* Gleichzeitig laden geht nicht doppelt; danach zählt die Nummer weiter */
	if s := p.lade("liga"); s.Fehler != nil || s.Nummer != 2 {
		t.Error(s)
	}
	/* Spiel beendet: klare Meldung, alte Daten bleiben */
	an = false
	p.d.schliesse()
	if s := p.lade("liga"); s.Fehler == nil || s.Nummer != 2 {
		t.Error(s)
	}
	if c, _, _ := p.frage("GET", "/api/spieler", ""); c != 200 {
		t.Error("alte Daten weg")
	}
}

func entpacke(t *testing.T, b []byte) (k spiel.Kopf, sp map[string][]byte) {
	t.Helper()
	if string(b[:4]) != "SIQ2" {
		t.Fatal("Kennung", string(b[:4]))
	}
	n := int(binary.LittleEndian.Uint32(b[4:]))
	var spalten struct {
		Spalten []struct {
			N, A string
			T    int
		}
	}
	if e := json.Unmarshal(b[8:8+n], &k); e != nil {
		t.Fatal(e)
	}
	json.Unmarshal(b[8:8+n], &spalten)
	sp, b = map[string][]byte{}, b[8+n:]
	for _, s := range spalten.Spalten {
		g := k.Anzahl * s.T
		if s.A != "b" {
			g *= 4
		}
		sp[s.N], b = b[:g], b[g:]
	}
	if len(b) != 0 {
		t.Fatal("Rest", len(b))
	}
	return
}

func TestAblage(t *testing.T) {
	p := stelleAuf(t)
	o := p.d.ablage.ordner
	setz := func(k, v string) {
		t.Helper()
		if c, b, _ := p.frage("PUT", "/api/ablage/"+k, v); c != 200 {
			t.Fatal(c, b)
		}
	}
	hol := func(k string) string { _, b, _ := p.frage("GET", "/api/ablage/"+k, ""); return b }
	setz("buch", `{"a":"Größe"}`)
	setz("k1-stand-2026-07-01", "[1]")
	if hol("buch") != `{"a":"Größe"}` || hol("k1-stand-2026-07-01") != "[1]" || hol("fehlt") != "" {
		t.Fatal("lesen")
	}
	/* Am nächsten Tag wird vor der ersten Änderung gesichert, geladene Stände nicht */
	os.RemoveAll(filepath.Join(o, sicherName, time.Now().Format(time.DateOnly)))
	p.d.ablage.heute = "gestern"
	setz("buch", "neu")
	l, _ := filepath.Glob(filepath.Join(o, sicherName, "*", "*"))
	if len(l) != 1 || filepath.Base(l[0]) != "buch.gz" {
		t.Error("Sicherung:", l)
	}
	/* Nur zehn Tage bleiben */
	for i := range 14 {
		os.MkdirAll(filepath.Join(o, sicherName, fmt.Sprintf("2026-01-%02d", i+1)), 0o700)
	}
	os.RemoveAll(filepath.Join(o, sicherName, time.Now().Format(time.DateOnly)))
	p.d.ablage.heute = ""
	setz("buch", "neuer")
	if l, _ = filepath.Glob(filepath.Join(o, sicherName, "*")); len(l) != sicherungen {
		t.Error("Tage:", len(l))
	}
	/* Eine beschädigte Datei wird durch die letzte Kopie ersetzt, ohne Kopie gibt es einen Fehler */
	os.WriteFile(filepath.Join(o, "buch.gz"), []byte("kaputt"), 0o600)
	if x := hol("buch"); x != "neu" {
		t.Errorf("Kopie: %q", x)
	}
	setz("ohne", "x")
	os.WriteFile(filepath.Join(o, "ohne.gz"), []byte("kaputt"), 0o600)
	if c, _, _ := p.frage("GET", "/api/ablage/ohne", ""); c != 500 {
		t.Error("beschädigt ohne Kopie:", c)
	}
	if c, _, _ := p.frage("DELETE", "/api/ablage/buch", ""); c != 200 || hol("buch") != "" {
		t.Error("löschen")
	}
	if l, _ := filepath.Glob(filepath.Join(o, "*.neu")); len(l) > 0 {
		t.Error("Reste", l)
	}
	/* viele gleichzeitig */
	f := make(chan string)
	for i := range 20 {
		go func() {
			w := bytes.Repeat([]byte{byte('a' + i)}, 100000)
			r, _ := http.NewRequest("PUT", p.srv.URL+"/api/ablage/viel", bytes.NewReader(w))
			r.Header.Set("X-ScoutIQ", p.d.token)
			a, e := http.DefaultClient.Do(r)
			if e != nil || a.StatusCode != 200 {
				f <- fmt.Sprint(e, a)
				return
			}
			a.Body.Close()
			f <- ""
		}()
	}
	for range 20 {
		if x := <-f; x != "" {
			t.Error(x)
		}
	}
	if x := hol("viel"); len(x) != 100000 || strings.Trim(x, x[:1]) != "" {
		t.Error("vermischt")
	}
}

func TestImSpiel(t *testing.T) {
	p := stelleAuf(t)
	o := p.d.imSpiel.ordner
	if e := p.d.imSpiel.melde("http://127.0.0.1:8737/"); e != nil {
		t.Fatal(e)
	}
	b, _ := os.ReadFile(filepath.Join(o, "verbindung.txt"))
	l := strings.Split(string(b), "\n")
	if len(l) != 4 || l[0] != "127.0.0.1:8737" || l[1] != p.d.imSpiel.token || len(l[1]) != 48 || l[1] == p.d.token || l[2] == "" {
		t.Fatalf("verbindung.txt: %q", l)
	}
	plugin := []string{"X-ScoutIQ", "", "X-ScoutIQ-Spiel", l[1]}
	erwarte := func(art, pfad, koerper string, soll int, teil string, kopf ...string) string {
		t.Helper()
		c, x, _ := p.frage(art, pfad, koerper, kopf...)
		if c != soll || !strings.Contains(x, teil) {
			t.Fatalf("%s %s %q: %d %s", art, pfad, koerper, c, x)
		}
		return x
	}
	/* Jeder Schlüssel öffnet nur seine Tür */
	erwarte("GET", "/api/spiel/stand", "", 403, "Schlüssel", "X-ScoutIQ-Spiel", p.d.token)
	erwarte("GET", "/api/liste", "", 403, "", "X-ScoutIQ", l[1])
	erwarte("GET", "/api/liste", "", 403, "", plugin...)
	erwarte("GET", "/api/spiel/stand", "", 403, "", append(plugin, "Origin", "http://example.com")...)
	/* Erst wenn sich das Plugin meldet, gilt es als verbunden */
	erwarte("POST", "/api/imspiel", `{"zustand":"ruhig"}`, 200, `"verbunden":false`)
	if x := erwarte("GET", "/api/spiel/stand", "", 200, "ruhig\t0.000\t", plugin...); x != "ruhig\t0.000\t\t0" {
		t.Fatalf("%q", x)
	}
	erwarte("POST", "/api/imspiel", `{"zustand":"laedt","anteil":0.42,"text":"Liest\tdie\nSpieler"}`, 200, `"verbunden":true,"wuensche":[]`)
	erwarte("GET", "/api/spiel/stand", "", 200, "laedt\t0.420\tLiest die Spieler\t0", plugin...)
	/* Wünsche: nur bekannte, der Reihe nach, jeder genau einmal */
	for _, w := range []string{"", "merk", "merk 0", "merk 12x", "merk 12345678901", "loesche 1", "laden 1", "merk 1\nmerk 2"} {
		erwarte("POST", "/api/spiel/wunsch", w, 400, "nicht", plugin...)
	}
	for _, w := range []string{"merk 11", "entmerk 12\n", "bewerte 13", "laden"} {
		erwarte("POST", "/api/spiel/wunsch", w, 200, "", plugin...)
	}
	erwarte("POST", "/api/imspiel", `{}`, 200, `"wuensche":["merk 11","entmerk 12","bewerte 13","laden"]`)
	erwarte("POST", "/api/imspiel", `{}`, 200, `"wuensche":[]`)
	for range 70 {
		p.frage("POST", "/api/spiel/wunsch", "laden", plugin...)
	}
	if n := len(p.d.imSpiel.wuensche); n != meisteWunsch {
		t.Fatal("Wünsche ohne Grenze:", n)
	}
	p.d.imSpiel.lageVon = time.Now().Add(-time.Minute)
	erwarte("GET", "/api/spiel/stand", "", 200, "zu\t", plugin...)
	erwarte("GET", "/api/spiel/sonst", "", 404, "", plugin...)
	/* Der Auszug landet gepackt im Ordner, andere Namen nicht */
	erwarte("PUT", "/api/imspiel/spieler", "ä\tb\n", 200, "ok")
	erwarte("PUT", "/api/imspiel/../x", "x", 404, "")
	g, _ := os.ReadFile(filepath.Join(o, "spieler.gz"))
	z, e := gzip.NewReader(bytes.NewReader(g))
	if e != nil {
		t.Fatal(e)
	}
	if k, _ := io.ReadAll(z); string(k) != "ä\tb\n" {
		t.Fatalf("%q", k)
	}
	/* Nachfragen des Plugins halten ScoutIQ nicht am Leben */
	p.d.mu.Lock()
	p.d.letztes = time.Now().Add(-time.Hour)
	p.d.mu.Unlock()
	erwarte("GET", "/api/spiel/stand", "", 200, "", plugin...)
	if p.d.still() < 50*time.Minute {
		t.Fatal("das Plugin hält ScoutIQ offen")
	}
}

func TestEinbau(t *testing.T) {
	p := stelleAuf(t)
	alt, altU := spiel.Ordner, ueblicherOrdner
	t.Cleanup(func() { spiel.Ordner, ueblicherOrdner = alt, altU })
	o := ""
	spiel.Ordner, ueblicherOrdner = func() string { return o }, ""
	tu := func(was string, soll int, teil string) {
		t.Helper()
		art, k := "GET", ""
		if was != "" {
			art, k = "POST", `{"was":"`+was+`"}`
		}
		if c, x, _ := p.frage(art, "/api/einbau", k); c != soll || !strings.Contains(x, teil) {
			t.Fatalf("%s: %d %s", was, c, x)
		}
	}
	tu("", 200, `"ordner":"","bepinex":false,"stand":"fehlt"`)
	tu("rein", 409, "Starte den Football Manager")
	o = t.TempDir()
	tu("", 200, `"bepinex":false,"stand":"fehlt"`)
	tu("rein", 409, "fehlt BepInEx")
	if l, _ := os.ReadDir(o); len(l) != 0 {
		t.Fatal("ohne BepInEx darf nichts entstehen")
	}
	skin := filepath.Join(o, "BepInEx", "plugins", "WTSSkin", "skin.dll")
	for _, f := range []string{skin, filepath.Join(o, "BepInEx", "core", "BepInEx.Unity.IL2CPP.dll")} {
		os.MkdirAll(filepath.Dir(f), 0o755)
		os.WriteFile(f, []byte("x"), 0o644)
	}
	merk := o
	tu("rein", 200, `"bepinex":true,"stand":"da"`)
	f := filepath.Join(o, "BepInEx", "plugins", "ScoutIQ", pluginName)
	if b, _ := os.ReadFile(f); !bytes.Equal(b, pluginDatei) || len(b) < 50000 || string(b[:2]) != "MZ" {
		t.Fatal("falsche Datei eingebaut:", len(b))
	}
	os.WriteFile(f, []byte("alt"), 0o644)
	o = "" // Spiel ist zu: Der Ordner ist gemerkt
	tu("", 200, `"stand":"anders"`)
	tu("rein", 200, `"stand":"da"`)
	if l, _ := os.ReadDir(filepath.Dir(f)); len(l) != 1 {
		t.Fatal("Reste im Ordner:", l)
	}
	tu("quatsch", 400, "Unbekannt")
	tu("raus", 200, `"stand":"fehlt"`)
	tu("raus", 200, `"stand":"fehlt"`)
	if _, e := os.Stat(filepath.Join(merk, "BepInEx", "plugins", "ScoutIQ")); !os.IsNotExist(e) {
		t.Fatal("Ordner bleibt übrig")
	}
	if b, _ := os.ReadFile(skin); string(b) != "x" {
		t.Fatal("der Skin wurde angefasst")
	}
}
