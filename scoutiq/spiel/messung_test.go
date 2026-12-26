package spiel_test

import (
	"fmt"
	"strings"
	"testing"

	"scoutiq/attrappe"
	"scoutiq/spiel"
)

func messwelt(t *testing.T) (*spiel.Spiel, []*spiel.Spieler) {
	g, _ := oeffne(t, attrappe.Kuenstlich(3000))
	g.Suche(nil)
	l, _ := g.Alle("pflicht", nil)
	if len(l) < 2500 {
		t.Fatal("zu wenige Spieler", len(l))
	}
	return g, l
}

func prozent(uid uint32) *float64 { x := float64(attrappe.Fitness(uid)); return &x }

func hat(f spiel.Fund, teil string, versatz, dann int, art string) bool {
	for _, s := range f.Stellen {
		if s.Teil == teil && s.Versatz == versatz && s.Dann == dann && s.Art == art {
			return true
		}
	}
	return false
}

// angaben: gefüllt sind zehn Gesunde und zwei Verletzte, der Rest steht nur in der Datei
func angaben(l []*spiel.Spieler) (a []spiel.Angabe) {
	gesund, krank := 0, 0
	for _, p := range l[40:140] {
		x := spiel.Angabe{UID: p.UID, Name: p.Name}
		if v := attrappe.Verletzt(p.UID); v && krank < 2 || !v && gesund < 10 {
			x.Gefuellt, x.Fitness = true, prozent(p.UID)
			if v {
				x.Verletzt = "Zerrung, 2 Wochen"
				krank++
			} else {
				gesund++
			}
		}
		a = append(a, x)
	}
	return
}

func TestMessung(t *testing.T) {
	g, l := messwelt(t)
	a := angaben(l)
	m := g.Miss(a)
	if len(m.Spieler) != len(a) {
		t.Errorf("gelesen %d von %d", len(m.Spieler), len(a))
	}
	if !m.Fitness.Genug || m.Fitness.Anzahl != 1 || !hat(m.Fitness, "hinten", attrappe.FitnessPlatz, -1, "16 Bit, Hundertstel") {
		t.Errorf("Fitness: %+v", m.Fitness)
	}
	if !m.Verletzung.Genug || !hat(m.Verletzung, "hinten", attrappe.VerletztPlatz, -1, "Liste") {
		t.Errorf("Verletzung: %+v", m.Verletzung)
	}
	/* Die Datei enthält den ganzen Weg bis zum Namen der Verletzung */
	name, summe := false, 0
	for _, b := range m.Stuecke {
		summe += len(b)
		name = name || strings.HasPrefix(string(b[4:]), "Muskelfaserriss")
	}
	if !name {
		t.Error("der Name der Verletzung fehlt in", len(m.Stuecke), "Stücken")
	}
	if summe > 12<<20 {
		t.Error("Messung zu groß", summe)
	}
	if m.Verletzung.Anzahl > 16 { // Liste, Eintrag und Art zählen mehrfach
		t.Errorf("zu viele Stellen für Verletzung: %d", m.Verletzung.Anzahl)
	}

	/* Zeigt das Spiel nur Symbole, zählt die Reihenfolge */
	for i := range a {
		if a[i].Gefuellt {
			a[i].Fitness, a[i].Stufe = nil, 1+(attrappe.Fitness(a[i].UID)-61)/8
		}
	}
	if m = g.Miss(a); !m.Fitness.Genug || !hat(m.Fitness, "hinten", attrappe.FitnessPlatz, -1, "16 Bit") {
		t.Errorf("Stufen: %+v", m.Fitness)
	}
}

func TestMessungFalscheAngaben(t *testing.T) {
	g, l := messwelt(t)
	a := angaben(l)
	n := 0
	for i := range a { // ein Tippfehler
		if a[i].Gefuellt && n == 0 {
			x := *a[i].Fitness - 9
			a[i].Fitness = &x
			n++
		}
	}
	if m := g.Miss(a); !m.Fitness.Genug || m.Fitness.Anzahl != 0 {
		t.Errorf("Tippfehler: %+v", m.Fitness)
	}
	/* zu wenig, um etwas zu sagen */
	for name, f := range map[string]func(x *spiel.Angabe){
		"leer":          func(x *spiel.Angabe) { x.Gefuellt = false },
		"alle gleich":   func(x *spiel.Angabe) { y := 90.; x.Fitness, x.Verletzt = &y, "" },
		"ohne Fitness":  func(x *spiel.Angabe) { x.Fitness, x.Stufe, x.Verletzt = nil, 0, "" },
		"unbekannt":     func(x *spiel.Angabe) { x.UID = 4_000_000_000 },
		"nur eine Art":  func(x *spiel.Angabe) { x.Fitness, x.Stufe, x.Verletzt = nil, 4, "" },
		"alle verletzt": func(x *spiel.Angabe) { x.Fitness, x.Verletzt = nil, "Grippe" },
	} {
		b := append([]spiel.Angabe{}, a...)
		for i := range b {
			f(&b[i])
		}
		if m := g.Miss(b); m.Fitness.Genug || m.Verletzung.Genug || m.Fitness.Anzahl+m.Verletzung.Anzahl != 0 {
			t.Errorf("%s: %+v %+v", name, m.Fitness, m.Verletzung)
		}
	}
	if s := fmt.Sprint(len(g.Miss(a[:1]).Spieler)); s != "1" {
		t.Error(s)
	}
}
