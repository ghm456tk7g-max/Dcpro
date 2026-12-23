package attrappe

import "fmt"

// Kuenstlich erfindet n einfache Spieler samt Sonderfällen für die Tests
func Kuenstlich(n int) *Welt {
	w := &Welt{Datum: "2027-02-14", Verein: "Telstar"}
	attr := []string{"flanken", "dribbling", "abschluss", "kopfball", "weitschuesse", "deckung", "ohneball", "passen", "elfmeter", "tackling", "uebersicht", "fangen", "hohebaelle", "strafraum", "kommunikation", "abschlag", "abwurf", "antizipation", "entscheidungen", "eins", "stellungsspiel", "reflexe", "ballannahme", "technik", "flair", "ecken", "teamwork", "einsatz", "einwuerfe", "exzentrik", "herauslaufen", "fausten", "antritt", "freistoesse", "kraft", "ausdauer", "tempo", "sprung", "fuehrung", "balance", "mut", "aggressivitaet", "beweglichkeit", "fitness", "entschlossenheit", "nerven", "konzentration"}
	for i := range n {
		s := &Spieler{UID: uint32(5000 + i*3), Name: fmt.Sprintf("Vorname%d Nachname%d (T)", i%97, i%211), Geb: fmt.Sprintf("%d-%02d-%02d", 1990+i%18, 1+i%12, 1+i%28), Nation: []string{"NED", "GER", "FRA"}[i%3], Verein: fmt.Sprintf("Verein %d", i/25), Liga: fmt.Sprintf("Liga %d", i/250),
			Vertrag: fmt.Sprintf("%d-06-30", 2027+i%4), Wert: uint32(10000 * (1 + i%300)), Gehalt: uint32(100 * (1 + i%90)), Groesse: 165 + i%35, Min: 900 + i%1800, Starts: 10 + i%20, Ein: i % 9, Pos: make([]int, 15), Attr: map[string]int{}, Stat: map[string]float64{"note": 6.9, "tore90": .3, "vorl90": .1, "npxg90": .25, "xa90": .12, "schuss90": 2.1, "stor90": .9, "passq": 81, "tck90": 1.4, "tckq": 72, "int90": 1.2, "klar90": .9, "blk90": .3, "kopf90": 1.8, "kopfq": 48, "gew90": 6, "verl90": 9, "press90": 2, "sprint90": 9, "drb90": 1.1, "prog90": 4, "kp90": 1, "chc90": .2, "fl90": .5, "flq": 24}}
		if i%25 == 0 {
			s.Verein, s.Liga = "Telstar", "Keuken Kampioen Divisie"
		}
		for j, k := range attr {
			s.Attr[k] = 20 + (i*7+j*13)%60
		}
		tw := i%11 == 0
		for j := range s.Pos {
			s.Pos[j] = 1 + (i+j)%9
		}
		if tw {
			s.Pos[0] = 19
			s.Stat = map[string]float64{"note": 6.8, "gg90": 1.2, "svq": 70, "zn90": .25, "xgp90": .05, "passq": 70}
			s.Attr["abschluss"], s.Attr["tackling"] = 10, 12
		} else {
			s.Pos[1+i%14] = 18
			s.Attr["fangen"], s.Attr["reflexe"], s.Attr["eins"] = 5, 6, 4
		}
		w.Spieler = append(w.Spieler, s)
	}
	w.Sonderfaelle()
	return w
}
