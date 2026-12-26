package spiel

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"math"
	"time"
)

// Paket ist alles, was die Oberfläche über einen Spielstand bekommt.
//
// Aufbau der Datei: „SIQ2“, Länge des Kopfs (u32), Kopf als JSON (auf 4 Bytes aufgefüllt), dann die Spalten hintereinander.
// Spalten statt Zeilen: so lassen sich 57.000 Spieler ohne Umwandlung filtern und sortieren.
type Kopf struct {
	Build      string              `json:"build"`
	Version    string              `json:"version"` // leer bei unbekanntem Build
	Datum      string              `json:"datum"`
	Umfang     string              `json:"umfang"`
	Geladen    string              `json:"geladen"`
	Dauer      float64             `json:"dauer"`
	Anzahl     int                 `json:"anzahl"`
	Vereine    []Verein            `json:"vereine"` // die Vereine des Nutzers
	Pruefungen []Pruefung          `json:"pruefungen"`
	Warnungen  []string            `json:"warnungen"`
	Listen     map[string][]string `json:"listen"`
	Attribute  []string            `json:"attribute"`
	Spalten    []spalte            `json:"spalten"`
}

type spalte struct {
	Name string `json:"n"`
	Art  string `json:"a"` // f: Kommazahl (NaN = fehlt), i: ganze Zahl, b: Byte
	Teil int    `json:"t"` // Werte je Spieler
}

type liste struct {
	namen []string
	nr    map[string]int32
}

func (l *liste) platz(t string) int32 {
	if t == "" {
		return 0
	}
	if n, ok := l.nr[t]; ok {
		return n
	}
	l.namen = append(l.namen, t)
	l.nr[t] = int32(len(l.namen) - 1)
	return l.nr[t]
}

// Packe schreibt die Spieler in das Format der Oberfläche.
func Packe(k Kopf, l []*Spieler) []byte {
	var kern bytes.Buffer
	le := binary.LittleEndian
	n := len(l)
	kern.Grow(n * 400)
	namen, listen := make([]string, n), map[string]*liste{}
	for _, x := range []string{"verein", "liga", "nation", "team"} {
		listen[x] = &liste{[]string{""}, map[string]int32{}}
	}
	ganz := func(name string, f func(p *Spieler) int32) {
		b := make([]byte, 4*n)
		for i, p := range l {
			le.PutUint32(b[4*i:], uint32(f(p)))
		}
		kern.Write(b)
		k.Spalten = append(k.Spalten, spalte{name, "i", 1})
	}
	for i, p := range l {
		namen[i] = p.Name
	}
	ganz("uid", func(p *Spieler) int32 { return int32(p.UID) })
	ganz("geb", func(p *Spieler) int32 { return int32(p.Geboren) })
	ganz("alter", func(p *Spieler) int32 { return int32(p.Alter) })
	ganz("vertrag", func(p *Spieler) int32 { return int32(p.Vertrag) })
	ganz("verein", func(p *Spieler) int32 { return listen["verein"].platz(p.Verein.Name) })
	ganz("vereinId", func(p *Spieler) int32 { return int32(p.Verein.UID) })
	ganz("besitzer", func(p *Spieler) int32 { return listen["verein"].platz(p.Besitzer.Name) })
	ganz("besitzerId", func(p *Spieler) int32 { return int32(p.Besitzer.UID) })
	ganz("liga", func(p *Spieler) int32 { return listen["liga"].platz(p.Liga) })
	ganz("nation", func(p *Spieler) int32 { return listen["nation"].platz(oder(p.Nation, p.Kuerzel)) })
	ganz("team", func(p *Spieler) int32 { return listen["team"].platz(oder(p.Team, p.BesitzerTeam)) })
	ganz("wert", func(p *Spieler) int32 {
		if p.Wert == 0 || p.Wert == keinWert { // dafür zeigt auch das Spiel keinen Betrag
			return -1
		}
		return int32(min(p.Wert, math.MaxInt32))
	})
	ganz("gehalt", func(p *Spieler) int32 {
		if p.Gehalt == 0 {
			return -1
		}
		return int32(min(p.Gehalt, math.MaxInt32))
	})
	ganz("groesse", func(p *Spieler) int32 { return int32(p.Groesse) })
	ganz("stufe", func(p *Spieler) int32 { return int32(p.Stufe) })
	ganz("statDa", func(p *Spieler) int32 { // 0: ScoutIQ findet keine Saisondaten. So bleibt „fehlt“ von einer echten Null unterscheidbar
		if p.Zeile == nil && !p.ohneSpiele {
			return 0
		}
		return 1
	})
	leer := &zeile{}
	z := func(name string, f func(z *zeile) int) {
		ganz(name, func(p *Spieler) int32 {
			if p.Zeile == nil {
				return int32(f(leer))
			}
			return int32(f(p.Zeile))
		})
	}
	z("min", func(z *zeile) int { return z.minuten })
	z("starts", func(z *zeile) int { return z.starts })
	z("einw", func(z *zeile) int { return z.ein })
	z("tore", func(z *zeile) int { return z.tore })
	z("vorlagen", func(z *zeile) int { return z.vorlagen })
	z("gelb", func(z *zeile) int { return z.gelb })
	z("rot", func(z *zeile) int { return z.rot })
	z("motm", func(z *zeile) int { return z.spielerDes })
	z("gegentore", func(z *zeile) int { return z.gegentore })
	ganz("zuNull", func(p *Spieler) int32 {
		if p.Zeile == nil {
			return 0
		}
		return int32((&rechner{p: p, z: p.Zeile}).zuNull())
	})
	werte := make([][]float64, n)
	parallel(n, func(i int) { werte[i] = l[i].Werte() })
	for j, x := range Kennzahlen {
		b := make([]byte, 4*n)
		for i := range l {
			le.PutUint32(b[4*i:], math.Float32bits(float32(werte[i][j])))
		}
		kern.Write(b)
		k.Spalten = append(k.Spalten, spalte{x.Name, "f", 1})
	}
	/* Bytes zum Schluss, damit alles davor auf 4 Bytes ausgerichtet bleibt */
	for _, p := range l {
		kern.Write(p.Positionen[:])
	}
	k.Spalten = append(k.Spalten, spalte{"pos", "b", 15})
	var platz []int
	for i, a := range attribute {
		if a != "" {
			platz = append(platz, i)
			k.Attribute = append(k.Attribute, a)
		}
	}
	for _, p := range l {
		for _, i := range platz {
			kern.WriteByte(p.Attribute[i])
		}
	}
	k.Spalten = append(k.Spalten, spalte{"attr", "b", len(platz)})
	for _, p := range l {
		kern.WriteByte(p.Links)
		kern.WriteByte(p.Rechts)
	}
	k.Spalten = append(k.Spalten, spalte{"fuss", "b", 2})
	k.Anzahl = n
	k.Listen = map[string][]string{"name": namen}
	for x, l := range listen {
		k.Listen[x] = l.namen
	}
	if k.Vereine == nil {
		k.Vereine = []Verein{}
	}
	if k.Warnungen == nil {
		k.Warnungen = []string{}
	}
	kopf, _ := json.Marshal(k)
	for len(kopf)%4 != 0 {
		kopf = append(kopf, ' ')
	}
	aus := make([]byte, 0, 8+len(kopf)+kern.Len())
	aus = append(aus, "SIQ2"...)
	aus = le.AppendUint32(aus, uint32(len(kopf)))
	aus = append(aus, kopf...)
	return append(aus, kern.Bytes()...)
}

// Fortschritt beim Laden: Schritt und Anteil von 0 bis 1
type Fortschritt func(schritt string, anteil float64)

// Lade liest den geladenen Spielstand komplett. g darf aus einem früheren Laden stammen, sonst nil.
func Lade(g *Spiel, umfang string, f Fortschritt) (*Spiel, []byte, *Fehler) {
	t := time.Now()
	fehler := func(e error) (*Spiel, []byte, *Fehler) {
		if x, ok := e.(*Fehler); ok {
			return nil, nil, x
		}
		return nil, nil, &Fehler{Text: "Das Spiel lässt sich nicht lesen.", Details: []string{e.Error()}}
	}
	if g != nil && !g.erreichbar() {
		g.Schliesse()
		g = nil
	}
	if g == nil {
		f("Verbinde mit dem Spiel", 0)
		s, e := Verbinde()
		if e != nil {
			return fehler(e)
		}
		f("Verstehe die Spielversion", .03)
		if g, e = Oeffne(s); e != nil {
			s.Schliesse()
			return fehler(e)
		}
	}
	f("Suche die Spieler", .06)
	n := g.Suche(func(a float64) { f("Suche die Spieler", .06+.54*a) })
	if n < mindestSpieler {
		g.Schliesse()
		return fehler(&Fehler{Text: "Es ist kein Spielstand geladen.", Hinweis: "Lade im Football Manager deinen Spielstand, warte bis du im Spiel bist, und klicke dann noch einmal."})
	}
	heute := g.Heute()
	l, fremd := g.Alle(umfang, func(a float64) { f("Lese Werte und Attribute", .6+.33*a) })
	f("Prüfe die Werte", .94)
	p := Pruefe(l, heute)
	var schlecht []string
	for _, x := range p {
		if x.Hart && !x.Ok {
			schlecht = append(schlecht, x.Name+": "+x.Text)
		}
	}
	if len(schlecht) > 0 {
		g.Schliesse()
		return fehler(&Fehler{Text: "Die gelesenen Werte passen nicht zusammen. Deshalb zeige ich sie nicht an.", Hinweis: "Hat das Spiel gerade geladen oder simuliert? Dann warte kurz und versuche es noch einmal. Kommt das immer wieder, hat ein Update das Spiel verändert und ScoutIQ muss angepasst werden.", Details: append([]string{"Build " + g.Build}, schlecht...)})
	}
	k := Kopf{Build: g.Build, Version: g.Bekannt, Datum: heute.String(), Umfang: umfang, Geladen: time.Now().UTC().Format(time.RFC3339), Vereine: g.MeineVereine(), Pruefungen: p}
	if g.Bekannt == "" {
		k.Warnungen = append(k.Warnungen, "Diese Version des Spiels ist neu für ScoutIQ. Alle Prüfungen sind bestanden. Vergleiche trotzdem ein paar Spieler mit dem Spiel.")
	}
	if fremd > len(l)/200 {
		k.Warnungen = append(k.Warnungen, "Einige Spieler aus Vereinskadern konnte ich nicht lesen. Sie fehlen in der Liste.")
	}
	f("Packe die Daten", .96)
	k.Dauer = math.Round(time.Since(t).Seconds()*10) / 10
	return g, Packe(k, l), nil
}

// erreichbar: läuft noch dasselbe Spiel?
func (g *Spiel) erreichbar() bool {
	var b [2]byte
	return g.s.Lebt() && g.s.Lies(g.basis, b[:]) && string(b[:]) == "MZ"
}

// Datum im Spiel ohne neues Laden. Leer, wenn das Spiel zu ist oder ein anderer Spielstand geladen wurde.
func (g *Spiel) Uhr() string {
	if g.erreichbar() && g.uhr != 0 && g.zeiger(g.uhr) == g.klassen.uhr {
		return g.datumAnUhr(g.uhr).String()
	}
	return ""
}
