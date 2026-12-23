package spiel

import (
	"fmt"
	"math"
)

// Pruefung zeigt dem Nutzer, ob die gelesenen Werte zusammenpassen.
type Pruefung struct {
	Name string `json:"name"`
	Ok   bool   `json:"ok"`
	Text string `json:"text"`
	Hart bool   `json:"-"` // ohne sie werden keine Daten gezeigt
}

const mindestSpieler = 1000

// Pruefe schaut, ob die gelesenen Spieler so aussehen, wie echte Spieler aussehen müssen.
// Ändert ein Update den Aufbau des Spiels, fällt das hier auf, statt falsche Zahlen zu zeigen.
func Pruefe(l []*Spieler, heute Datum) []Pruefung {
	var r []Pruefung
	dazu := func(name string, hart, ok bool, text string, a ...any) {
		r = append(r, Pruefung{name, ok, fmt.Sprintf(text, a...), hart})
	}
	n := len(l)
	dazu("Spieler gefunden", true, n >= mindestSpieler, "%d Spieler", n)
	dazu("Datum im Spiel", true, heute != 0, "%s", oder(heute.String(), "nicht lesbar"))
	var name, stat, statOk, attrN, attrOk, viel, unmoeglich, alterDa, alterOk int
	var fang, reflex, eins, schuss [2]float64 // Feldspieler, Torhüter
	var zahl [2]float64
	var gegen, gegenN [2]float64
	for _, p := range l {
		if p.Name != "" {
			name++
		}
		if p.Alter >= 0 {
			alterDa++
			if p.Alter >= 13 && p.Alter <= 60 {
				alterOk++
			}
		}
		if p.Zeile != nil || p.eigen {
			statOk++
			stat++
		} else if p.fremd {
			stat++
		}
		t := 0
		if p.istTorwart() {
			t = 1
		}
		for i, k := range attribute {
			if k == "" {
				continue
			}
			attrN++
			if v := p.Attribute[i]; v >= 1 && v <= 100 {
				attrOk++
			}
		}
		zahl[t]++
		fang[t] += float64(p.Attribute[11])
		reflex[t] += float64(p.Attribute[21])
		eins[t] += float64(p.Attribute[19])
		schuss[t] += float64(p.Attribute[2])
		if p.Zeile == nil || p.Zeile.minuten < 450 {
			continue
		}
		viel++
		gegenN[t]++
		if p.Zeile.gegentore > 0 {
			gegen[t]++
		}
		if unmoeglicherWert(p) {
			unmoeglich++
		}
	}
	teil := func(a, b int) float64 { return float64(a) / math.Max(1, float64(b)) }
	dazu("Namen lesbar", true, teil(name, n) >= .98, "%d von %d", name, n)
	dazu("Alter möglich", true, teil(alterOk, alterDa) >= .98 && teil(alterDa, n) >= .9, "%d von %d", alterOk, alterDa)
	dazu("Statistik gehört zum Spieler", true, stat > 0 && teil(statOk, stat) >= .99, "%d von %d", statOk, stat)
	m := func(x [2]float64, i int) float64 { return x[i] / math.Max(1, zahl[i]) / 5 }
	dazu("Attribute passen zur Position", true, teil(attrOk, attrN) >= .999 && m(fang, 1) > m(fang, 0)+5 && m(reflex, 1) > m(reflex, 0)+5 && m(eins, 1) > m(eins, 0)+5 && m(schuss, 0) > m(schuss, 1)+3,
		"Fangsicherheit: Torhüter %.1f, Feldspieler %.1f", m(fang, 1), m(fang, 0))
	if viel >= 200 {
		dazu("Keine unmöglichen Werte", true, teil(unmoeglich, viel) <= .02, "%d von %d auffällig", unmoeglich, viel)
		if gegenN[1] >= 20 {
			a, b := gegen[1]/gegenN[1], gegen[0]/math.Max(1, gegenN[0])
			dazu("Gegentore stehen bei Torhütern", false, a >= .5 && b <= .05, "Torhüter %.0f %%, andere %.0f %%", 100*a, 100*b)
		}
	}
	return r
}

func oder(a, b string) string {
	if a == "" {
		return b
	}
	return a
}

func unmoeglicherWert(p *Spieler) bool {
	z, w := p.Zeile, p.Werte()
	if z.minuten > 8000 || z.minuten > 130*(z.starts+z.ein) || z.a[aAufsTor/2] > z.a[aSchuss/2] || z.elferTore > z.elfer {
		return true
	}
	for i, k := range Kennzahlen {
		v := w[i]
		if math.IsNaN(v) {
			continue
		}
		switch k.Name {
		case "note":
			if v < 1 || v > 10 {
				return true
			}
		case "storq", "passq", "tckq", "flq", "kopfq", "elfq", "svq":
			if v < 0 || v > 100.0001 {
				return true
			}
		case "km90":
			if v > 25 {
				return true
			}
		case "npxg90", "xa90":
			if v > 5 {
				return true
			}
		case "schuss90", "press90", "verl90":
			if v > 60 {
				return true
			}
		}
	}
	return false
}
