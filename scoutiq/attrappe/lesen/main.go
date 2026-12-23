// Liest das laufende Spiel mit dem neuen Leser und schreibt alles als JSON, zum Vergleich mit einem anderen Programm
package main

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"time"

	"scoutiq/spiel"
)

func main() {
	umfang := "pflicht"
	if len(os.Args) > 1 {
		umfang = os.Args[1]
	}
	t := time.Now()
	s, e := spiel.Verbinde()
	if e != nil {
		fmt.Fprintln(os.Stderr, e)
		os.Exit(1)
	}
	g, e := spiel.Oeffne(s)
	if e != nil {
		fmt.Fprintln(os.Stderr, e, e.(*spiel.Fehler).Details)
		os.Exit(1)
	}
	n := g.Suche(nil)
	l, fremd := g.Alle(umfang, nil)
	fmt.Fprintln(os.Stderr, n, "Spieler,", fremd, "fremd,", g.Build, g.Version(), g.Heute(), g.MeineVereine(), time.Since(t))
	for _, p := range spiel.Pruefe(l, g.Heute()) {
		fmt.Fprintln(os.Stderr, p)
	}
	aus := []map[string]any{}
	for _, p := range l {
		w := map[string]any{}
		for i, v := range p.Werte() {
			if !math.IsNaN(v) {
				w[spiel.Kennzahlen[i].Name] = v
			}
		}
		aus = append(aus, map[string]any{"p": p, "w": w, "geb": p.Geboren.String(), "vertrag": p.Vertrag.String(), "tw": p.Torwart(), "min": p.Minuten(), "pos": p.Pos()})
	}
	json.NewEncoder(os.Stdout).Encode(aus)
}
