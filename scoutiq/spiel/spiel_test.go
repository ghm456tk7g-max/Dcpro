package spiel_test

import (
	"math"
	"os"
	"testing"

	"scoutiq/attrappe"
	"scoutiq/spiel"
)

func oeffne(t *testing.T, w *attrappe.Welt) (*spiel.Spiel, *attrappe.Abbild) {
	t.Helper()
	a := w.Baue()
	g, e := spiel.Oeffne(a.Prozess())
	if e != nil {
		t.Fatal(e)
	}
	return g, a
}

func TestAllesLesen(t *testing.T) {
	w := attrappe.Kuenstlich(4000)
	g, a := oeffne(t, w)
	if g.Build != "6AF5C8C6-179AD000" || g.Bekannt == "" {
		t.Fatal("Build", g.Build, g.Bekannt)
	}
	g.Suche(nil)
	l, fremd := g.Alle("pflicht", nil)
	if fremd != 1 { // der Gelöschte steht noch in seiner Mannschaft
		t.Error("fremd", fremd)
	}
	if len(l) != len(w.Spieler)-1 { // der Gelöschte fehlt, der Doppelte zählt einmal
		t.Errorf("%d Spieler, erwartet %d", len(l), len(w.Spieler)-1)
	}
	if g.Heute().String() != "2027-02-14" {
		t.Error("Datum", g.Heute())
	}
	if v := g.MeineVereine(); len(v) != 1 || v[0].Name != "Telstar" {
		t.Error("Verein", v)
	}
	soll := map[uint32]*attrappe.Spieler{}
	for _, s := range w.Spieler {
		soll[s.UID] = s
	}
	for _, p := range l {
		s := soll[p.UID]
		if s == nil || s.Tot {
			t.Fatal("unerwartet", p.UID, p.Name)
		}
		wert := func(was string, ist, soll any) {
			if ist != soll {
				t.Errorf("%s %s: %v statt %v", s.Name, was, ist, soll)
			}
		}
		wert("Name", p.Name, s.Name)
		wert("Geburt", p.Geboren.String(), s.Geb)
		wert("Verein", p.Verein.Name, s.Verein)
		wert("Besitzer", p.Besitzer.Name, s.Leihe)
		wert("Liga", p.Liga, s.Liga)
		wert("Vertrag", p.Vertrag.String(), s.Vertrag)
		wert("Wert", p.Wert, s.Wert)
		wert("Gehalt", p.Gehalt, s.Gehalt)
		wert("Größe", int(p.Groesse), s.Groesse)
		wert("Kürzel", p.Kuerzel, s.Nation)
		wert("Nation", p.Nation, "Land "+s.Nation)
		team := map[string]string{"": "Erste Mannschaft", "2": "Zweite Mannschaft", "U19": "U19"}[s.Team]
		if s.Verein == "" {
			team = ""
		}
		wert("Mannschaft", p.Team, team)
		for i, w := range s.Pos {
			wert("Position", int(p.Positionen[i]), w)
		}
		wert("Flanken", int(p.Attribute[0]), s.Attr["flanken"])
		wert("Konzentration", int(p.Attribute[53]), s.Attr["konzentration"])
	}
	for _, x := range spiel.Pruefe(l, g.Heute()) {
		if !x.Ok {
			t.Error("Prüfung", x)
		}
	}
	/* Weiterspielen: die Uhr geht mit, die Adressen bleiben gültig */
	a.StelleUhr("2027-03-01")
	if g.Heute().String() != "2027-03-01" || !g.Gesund() {
		t.Error("Uhr", g.Heute(), g.Gesund())
	}
}

func TestStatistik(t *testing.T) {
	g, _ := oeffne(t, attrappe.Kuenstlich(1200))
	g.Suche(nil)
	l, _ := g.Alle("pflicht", nil)
	liga, _ := g.Alle("liga", nil)
	alles, _ := g.Alle("alles", nil)
	i := map[string]int{}
	for j, k := range spiel.Kennzahlen {
		i[k.Name] = j
	}
	stufen := map[int]int{}
	for j, p := range l {
		if p.UID >= 8000001 {
			continue
		}
		w := p.Werte()
		stufen[p.Stufe]++
		if liga[j].Zeile.Minuten() >= p.Zeile.Minuten() || alles[j].Zeile.Minuten() <= p.Zeile.Minuten() {
			t.Fatal("Umfang stimmt nicht", p.Name)
		}
		nah := func(k string, soll, weit float64) {
			if v := w[i[k]]; math.IsNaN(v) || math.Abs(v-soll) > weit {
				t.Errorf("%s %s = %v, erwartet etwa %v (Stufe %d)", p.Name, k, v, soll, p.Stufe)
			}
		}
		leer := func(k ...string) {
			for _, k := range k {
				if !math.IsNaN(w[i[k]]) {
					t.Errorf("%s: %s müsste leer sein (Stufe %d)", p.Name, k, p.Stufe)
				}
			}
		}
		nah("note", 6.9, .15)
		if p.Positionen[0] >= 15 {
			nah("gg90", 1.2, .2)
			leer("tck90", "kopf90", "kopfq")
			if p.Stufe >= 2 {
				nah("svq", 70, 6)
				nah("xgp90", .05, .12)
			} else {
				leer("svq", "par90")
			}
			continue
		}
		leer("gg90", "svq", "zn90", "xgp90")
		switch p.Stufe {
		case 3:
			nah("press90", 2, .2)
			nah("km90", 10.6, .3)
			fallthrough
		case 2:
			nah("npxg90", .25, .05)
			nah("passq", 81, 2)
			nah("tckq", 72, 6)
		case 1:
			leer("npxg90", "passq", "tck90", "km90")
		}
		if p.Stufe < 3 {
			leer("press90", "km90", "int90")
		}
	}
	if stufen[1] < 30 || stufen[2] < 30 || stufen[3] < 900 || stufen[0] > 0 {
		t.Error("Stufen", stufen)
	}
}

func TestFehlerfaelle(t *testing.T) {
	/* Unbekannter Build: lesbar, aber ohne Namen */
	w := attrappe.Kuenstlich(1200)
	w.Zeit, w.Groesse = 0x70000000, 0x40000
	g, _ := oeffne(t, w)
	if g.Bekannt != "" || g.Suche(nil) < 1200 {
		t.Error("unbekannter Build")
	}
	/* Kein Spielstand geladen */
	leer, _ := oeffne(t, &attrappe.Welt{Datum: "2027-01-01"})
	if n := leer.Suche(nil); n != 0 || leer.Gesund() {
		t.Error("leer", n)
	}
	if p := spiel.Pruefe(nil, 0); p[0].Ok {
		t.Error("leere Liste darf nicht gut sein")
	}
	/* Verschobene Felder müssen auffallen, statt falsche Zahlen zu zeigen */
	for name, f := range map[string]func(p *spiel.Spieler){
		"Attribute": func(p *spiel.Spieler) { copy(p.Attribute[:], p.Attribute[9:]) },
		"Alter":     func(p *spiel.Spieler) { p.Alter = 100 },
		"Namen":     func(p *spiel.Spieler) { p.Name = "" },
	} {
		l, _ := g.Alle("pflicht", nil)
		for _, p := range l {
			f(p)
		}
		ok := true
		for _, x := range spiel.Pruefe(l, g.Heute()) {
			ok = ok && (x.Ok || !x.Hart)
		}
		if ok {
			t.Error(name, "verschoben, aber alle Prüfungen grün")
		}
	}
	/* Ohne Uhr zählt das Datum bei den Spielern */
	o := attrappe.Kuenstlich(1100)
	o.OhneUhr = true
	h, _ := oeffne(t, o)
	h.Suche(nil)
	if h.Heute().String() != "2027-02-14" {
		t.Error("Datum ohne Uhr", h.Heute())
	}
}

func BenchmarkLesen(b *testing.B) {
	d := os.Getenv("SPIELER")
	if d == "" {
		b.Skip("SPIELER=datei.json fehlt")
	}
	w, e := attrappe.Lade(d)
	if e != nil {
		b.Fatal(e)
	}
	p := w.Baue().Prozess()
	for b.Loop() {
		g, e := spiel.Oeffne(p)
		if e != nil {
			b.Fatal(e)
		}
		n := g.Suche(nil)
		l, _ := g.Alle("pflicht", nil)
		b.ReportMetric(float64(n), "Spieler")
		_ = l
	}
}
