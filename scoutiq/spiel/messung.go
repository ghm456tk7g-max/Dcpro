package spiel

import (
	"math"
	"strconv"
	"time"
)

// Wo FM27 Fitness und Verletzung ablegt, ist noch nicht bekannt. Diese Datei hilft beim Suchen: Der Nutzer nennt, was er im Spiel sieht,
// und hier wird geprüft, welche Stellen bei allen genannten Spielern dazu passen. Es wird nur gelesen und nichts übernommen.

// Angabe ist das, was der Nutzer bei einem Spieler sieht. Nur Gefuellt zählt für die Suche, die anderen stehen zum Vergleich in der Datei.
type Angabe struct {
	UID      uint32   `json:"uid"`
	Name     string   `json:"name"`
	Gefuellt bool     `json:"gefuellt"`
	Fitness  *float64 `json:"fitness"`  // Prozent
	Stufe    int      `json:"stufe"`    // 1 = schlecht bis 5 = sehr gut, wenn das Spiel keine Prozent zeigt
	Verletzt string   `json:"verletzt"` // Text aus dem Spiel, leer: nicht verletzt
}

// Stelle ist ein Ort im Speicher, vom Spieler aus gesehen. Teil „vorn“ zählt wie pStatistik, „hinten“ wie pUID.
type Stelle struct {
	Teil    string  `json:"teil"`
	Versatz int     `json:"versatz"`
	Dann    int     `json:"dann"` // -1: der Wert steht direkt da. Sonst steht dort ein Zeiger, und es geht so viele Bytes weiter
	Art     string  `json:"art"`
	Anteil  float64 `json:"anteil"` // bei wie vielen anderen Spielern der Wert möglich ist
}

type Fund struct {
	Genug   bool     `json:"genug"` // reichen die Angaben für eine Suche?
	Anzahl  int      `json:"anzahl"`
	Stellen []Stelle `json:"stellen"`
}

type messSpieler struct {
	UID    uint32         `json:"uid"`
	Stab   bool           `json:"stab"`
	Vorn   []byte         `json:"vorn"`
	Hinten []byte         `json:"hinten"`
	Ziele  map[int][]byte `json:"ziele"` // was hinter den Zeigern steht. Schlüssel: Platz in Vorn, dann in Hinten
}

type Messung struct {
	Programm   string         `json:"programm"`
	Build      string         `json:"build"`
	Version    string         `json:"version"`
	Datum      string         `json:"datum"`
	Zeit       string         `json:"zeit"`
	Angaben    []Angabe       `json:"angaben"`
	Spieler    []*messSpieler `json:"spieler"`
	Fitness    Fund           `json:"fitness"`
	Verletzung Fund           `json:"verletzung"`

	Stuecke map[string][]byte `json:"stuecke"` // was weiter weg liegt, nach Adresse (hexadezimal)
}

const (
	messVorn, messHinten = 0x288, 0x500 // so viel vor und nach dem Teilobjekt
	messZiel             = 0x100
	meisteStellen        = 40 // mehr zu nennen hilft niemandem
	mindestFitness       = 5
	mindestGesund        = 5
)

// liesWeit liest auch dann, wenn nur ein Teil lesbar ist. Der Rest bleibt 0.
func (g *Spiel) liesWeit(a uint64, b []byte) bool {
	if g.s.Lies(a, b) {
		return true
	}
	da := false
	for i := 0; i+0x20 <= len(b); i += 0x20 {
		if g.s.Lies(a+uint64(i), b[i:i+0x20]) {
			da = true
		} else {
			clear(b[i : i+0x20])
		}
	}
	return da
}

func moeglicherZeiger(z uint64) bool { return z >= 0x10000 && z < 0x7FFFFFFF0000 && z%4 == 0 }

func (g *Spiel) messe(uid uint32, a uint64, ziele bool) *messSpieler {
	if a == 0 || g.zahl(a+pUID) != uid || !g.lebendig(a) {
		return nil
	}
	v := g.versatz(a)
	m := &messSpieler{UID: uid, Stab: v != 0, Vorn: make([]byte, messVorn), Hinten: make([]byte, messHinten)}
	if !g.liesWeit(a-v-messVorn, m.Vorn) || !g.liesWeit(a, m.Hinten) {
		return nil
	}
	if ziele {
		m.Ziele = map[int][]byte{}
		for i := 0; i < messVorn+messHinten; i += 8 {
			z := u64(m.hol(i, 8))
			if !moeglicherZeiger(z) || z >= g.basis && z < g.basis+g.groesse {
				continue
			}
			b := make([]byte, messZiel)
			if g.liesWeit(z, b) {
				m.Ziele[i] = b
			}
		}
	}
	return m
}

const (
	meistesUmfeld = 12 << 20 // Bytes in der Messdatei, damit sie sich noch verschicken lässt
	laengsteListe = 0x2000
)

// umfeld liest, was hinter den Zeigern der Spieler weitergeht. Eine Verletzung steht vermutlich nicht beim Spieler selbst, sondern in einer Liste:
// Liste → Eintrag → Art der Verletzung → Name. Listen gehen deshalb tiefer, und Verletzte kommen vor allen anderen.
// Jeder Zweig hat ein eigenes Limit. Sonst füllt ein einziger Verein mit all seinen Spielern die Datei.
func (g *Spiel) umfeld(l []Angabe, da map[uint32]*messSpieler) map[string][]byte {
	aus, summe := map[string][]byte{}, 0
	hol := func(a uint64, n int, rest *int) []byte {
		k := strconv.FormatUint(a, 16)
		if !moeglicherZeiger(a) || a >= g.basis && a < g.basis+g.groesse || len(aus[k]) >= n || n > *rest || summe+n > meistesUmfeld {
			return nil
		}
		b := make([]byte, n)
		if !g.liesWeit(a, b) {
			return nil
		}
		summe += n
		*rest -= n
		aus[k] = b
		return b
	}
	/* Schritt für Schritt nach außen: erst alle Einträge, dann was dahinter liegt */
	weiter := func(b []byte, tiefe int, rest *int) {
		for reihe := [][]byte{b}; tiefe > 0 && len(reihe) > 0; tiefe-- {
			var neu [][]byte
			for _, b := range reihe {
				for i := 0; i+8 <= len(b); i += 8 {
					if z := hol(u64(b[i:]), messZiel, rest); z != nil {
						neu = append(neu, z)
					}
				}
			}
			reihe = neu
		}
	}
	liste := func(b []byte, rest int) {
		if ja, geht := gesetzt(b, listeArt); ja && geht && (u64(b[8:])-u64(b))%8 == 0 {
			weiter(hol(u64(b), int(min(u64(b[8:])-u64(b), laengsteListe)), &rest), 3, &rest)
		}
	}
	direkt := func(s *messSpieler, rest int) {
		for i := 0; i+16 <= messVorn+messHinten; i += 8 {
			if b := s.hol(i, 16); b != nil {
				liste(b, rest)
			}
		}
	}
	dahinter := func(s *messSpieler, jeListe, jeSpieler int) {
		for i := 0; i < messVorn+messHinten; i += 8 {
			for j, z := 0, s.Ziele[i]; j+16 <= len(z); j += 8 {
				liste(z[j:], jeListe)
			}
		}
		for i := 0; i < messVorn+messHinten; i += 8 {
			weiter(s.Ziele[i], 1, &jeSpieler)
		}
	}
	var krank, gesund []*messSpieler
	for _, x := range l {
		if s := da[x.UID]; s == nil {
			continue
		} else if x.Verletzt != "" {
			krank = append(krank, s)
		} else {
			gesund = append(gesund, s)
		}
	}
	for _, s := range krank {
		direkt(s, 96<<10)
	}
	for _, s := range gesund {
		direkt(s, 24<<10)
	}
	for _, s := range krank {
		dahinter(s, 16<<10, 256<<10)
	}
	for _, s := range gesund {
		dahinter(s, 8<<10, 32<<10)
	}
	return aus
}

// hol gibt n Bytes ab Platz i. Plätze zählen erst durch Vorn, dann durch Hinten.
func (m *messSpieler) hol(i, n int) []byte {
	if i < messVorn {
		if i+n > messVorn {
			return nil
		}
		return m.Vorn[i : i+n]
	}
	if i -= messVorn; i+n > messHinten {
		return nil
	}
	return m.Hinten[i : i+n]
}

func (m *messSpieler) an(platz, dann, n int) []byte {
	if dann < 0 {
		return m.hol(platz, n)
	}
	z := m.Ziele[platz]
	if z == nil || dann+n > len(z) {
		return nil
	}
	return z[dann : dann+n]
}

func stelle(platz, dann int, art string) Stelle {
	if platz < messVorn {
		return Stelle{Teil: "vorn", Versatz: platz - messVorn, Dann: dann, Art: art}
	}
	return Stelle{Teil: "hinten", Versatz: platz - messVorn, Dann: dann, Art: art}
}

func (s Stelle) platz() int { return s.Versatz + messVorn }

type schreibweise struct {
	art    string
	n      int
	lies   func(b []byte) float64
	genau  float64 // so weit darf der Wert von der Anzeige weg sein: Das Spiel rundet vielleicht ab
	schrit int
}

var schreibweisen = []schreibweise{
	{"Byte", 1, func(b []byte) float64 { return float64(b[0]) }, .01, 1},
	{"16 Bit", 2, func(b []byte) float64 { return float64(u16(b)) }, .01, 2},
	{"16 Bit, Zehntel", 2, func(b []byte) float64 { return float64(u16(b)) / 10 }, .999, 2},
	{"16 Bit, Hundertstel", 2, func(b []byte) float64 { return float64(u16(b)) / 100 }, .999, 2},
	{"32 Bit, Hundertstel", 4, func(b []byte) float64 { return float64(u32(b)) / 100 }, .999, 4},
	{"Kommazahl", 4, func(b []byte) float64 { return float64(math.Float32frombits(u32(b))) }, .999, 4},
	{"Kommazahl von 0 bis 1", 4, func(b []byte) float64 { return 100 * float64(math.Float32frombits(u32(b))) }, .999, 4},
}

// Miss liest den Speicher rund um die genannten Spieler und sucht passende Stellen
func (g *Spiel) Miss(l []Angabe) *Messung {
	m := &Messung{Build: g.Build, Version: g.Bekannt, Datum: g.Uhr(), Zeit: time.Now().Format(time.RFC3339), Angaben: l, Spieler: []*messSpieler{}}
	da := map[uint32]*messSpieler{}
	for _, x := range l {
		if s := g.messe(x.UID, g.wo[x.UID], true); s != nil {
			m.Spieler, da[x.UID] = append(m.Spieler, s), s
		}
	}
	m.Stuecke = g.umfeld(l, da)
	var stufen bool
	m.Fitness, stufen = sucheFitness(l, da)
	m.Verletzung = sucheVerletzung(l, da)
	moeglich := func(w float64) bool { return w >= 0 && w <= 100.01 }
	if stufen { // der Maßstab ist unbekannt
		moeglich = func(w float64) bool { return w > .001 && w < 1e6 }
	}
	m.Fitness.Stellen = g.gegenAlle(m.Fitness.Stellen, moeglich, .97, 1)
	m.Verletzung.Stellen = g.gegenAlle(m.Verletzung.Stellen, func(w float64) bool { return w != 0 }, .0005, .4)
	for _, f := range []*Fund{&m.Fitness, &m.Verletzung} {
		if f.Anzahl = len(f.Stellen); f.Anzahl > meisteStellen {
			f.Stellen = f.Stellen[:meisteStellen]
		}
	}
	return m
}

// jedeStelle geht alle Plätze durch, auch die hinter Zeigern
func jedeStelle(f func(platz, dann int)) {
	for i := range messVorn + messHinten {
		f(i, -1)
	}
	for i := 0; i < messVorn+messHinten; i += 8 {
		for j := range messZiel {
			f(i, j)
		}
	}
}

func sucheFitness(l []Angabe, da map[uint32]*messSpieler) (f Fund, nachStufen bool) {
	f.Stellen = []Stelle{}
	type paar struct {
		s     *messSpieler
		w     float64
		stufe int
	}
	var p []paar
	werte, stufen := map[float64]bool{}, map[int]bool{}
	for _, x := range l {
		if s := da[x.UID]; s != nil && x.Gefuellt && (x.Fitness != nil || x.Stufe > 0) {
			q := paar{s: s, stufe: x.Stufe}
			if x.Fitness != nil {
				q.w, q.stufe = *x.Fitness, 0
				werte[q.w] = true
			} else {
				stufen[x.Stufe] = true
			}
			p = append(p, q)
		}
	}
	prozent, schon := len(werte) > 0, map[[2]int]bool{}
	nachStufen = !prozent
	if f.Genug = len(p) >= mindestFitness && (prozent && len(stufen) == 0 && len(werte) >= 3 || !prozent && len(stufen) >= 2); !f.Genug {
		return
	}
	for _, a := range schreibweisen {
		if !prozent && a.art != "Byte" && a.art != "16 Bit" && a.art != "Kommazahl" { // für die Reihenfolge ist der Maßstab egal
			continue
		}
		jedeStelle(func(platz, dann int) {
			if platz%min(a.schrit, 8) != 0 && dann < 0 || dann > 0 && dann%a.schrit != 0 {
				return
			}
			if schon[[2]int{platz, dann}] { // dieselbe Stelle, nur anders gelesen
				return
			}
			var unten, oben [6]float64
			for i := range unten {
				unten[i], oben[i] = math.Inf(1), math.Inf(-1)
			}
			for _, q := range p {
				b := q.s.an(platz, dann, a.n)
				if b == nil {
					return
				}
				w := a.lies(b)
				if math.IsNaN(w) || !prozent && math.Abs(w) < .001 && w != 0 || prozent && math.Abs(w-q.w) > a.genau {
					return
				}
				unten[q.stufe], oben[q.stufe] = min(unten[q.stufe], w), max(oben[q.stufe], w)
			}
			if !prozent && !geordnet(unten[1:], oben[1:]) {
				return
			}
			schon[[2]int{platz, dann}] = true
			f.Stellen = append(f.Stellen, stelle(platz, dann, a.art))
		})
	}
	return
}

// geordnet: Liegen die Werte jeder Stufe ganz über (oder ganz unter) denen der Stufe davor?
func geordnet(unten, oben []float64) bool {
	auf, ab := true, true
	vor := -1
	for i := range unten {
		if math.IsInf(unten[i], 1) {
			continue
		}
		if vor >= 0 {
			auf, ab = auf && unten[i] > oben[vor], ab && oben[i] < unten[vor]
		}
		vor = i
	}
	return auf || ab
}

const listeArt, zahlArt = "Liste", "Zahl"

// gesetzt: Steht an dieser Stelle etwas? Eine Liste ist gefüllt, wenn Anfang und Ende verschieden sind.
func gesetzt(b []byte, art string) (ja, geht bool) {
	switch {
	case b == nil:
		return false, false
	case art == zahlArt:
		return b[0] != 0, true
	}
	x, y := u64(b), u64(b[8:])
	if x == 0 && y == 0 {
		return false, true
	}
	return x != y, moeglicherZeiger(x) && moeglicherZeiger(y) && y >= x && y-x < 1<<16
}

func sucheVerletzung(l []Angabe, da map[uint32]*messSpieler) (f Fund) {
	f.Stellen = []Stelle{}
	var krank, gesund []*messSpieler
	for _, x := range l {
		if s := da[x.UID]; s != nil && x.Gefuellt {
			if x.Verletzt != "" {
				krank = append(krank, s)
			} else {
				gesund = append(gesund, s)
			}
		}
	}
	if f.Genug = len(krank) > 0 && len(gesund) >= mindestGesund; !f.Genug {
		return
	}
	passt := func(platz, dann int, art string, n int) bool {
		for _, s := range krank {
			if ja, geht := gesetzt(s.an(platz, dann, n), art); !ja || !geht {
				return false
			}
		}
		for _, s := range gesund {
			b := s.an(platz, dann, n)
			if b == nil && dann >= 0 && u64(s.hol(platz, 8)) == 0 { // ohne Verletzung zeigt der Zeiger oft auf nichts
				continue
			}
			if ja, geht := gesetzt(b, art); ja || !geht {
				return false
			}
		}
		return true
	}
	letzte := [2]int{-1, -1}
	jedeStelle(func(platz, dann int) {
		ort := platz
		if dann >= 0 {
			ort = dann
		}
		if ort%8 == 0 && passt(platz, dann, listeArt, 16) {
			f.Stellen = append(f.Stellen, stelle(platz, dann, listeArt))
		}
		if !passt(platz, dann, zahlArt, 1) {
			return
		}
		/* Ein Zeiger oder eine große Zahl belegt mehrere Bytes. Einmal nennen genügt */
		gruppe := [2]int{platz &^ 7, -1}
		if dann >= 0 {
			gruppe = [2]int{platz, dann &^ 7}
		}
		if gruppe != letzte {
			f.Stellen = append(f.Stellen, stelle(platz, dann, zahlArt))
			letzte = gruppe
		}
	})
	return
}

// gegenAlle prüft die Funde an vielen anderen Spielern des Spielstands: Wer nur bei den genannten zufällig passt, fällt hier heraus.
func (g *Spiel) gegenAlle(l []Stelle, gut func(float64) bool, von, bis float64) []Stelle {
	aus := []Stelle{}
	if len(l) == 0 || len(g.spieler) == 0 {
		return aus
	}
	art := map[string]schreibweise{}
	for _, a := range schreibweisen {
		art[a.art] = a
	}
	n, treffer := 0, make([]int, len(l))
	zeiger := map[int]bool{} // nur diese Zeiger braucht es
	for _, s := range l {
		if s.Dann >= 0 {
			zeiger[s.platz()] = true
		}
	}
	for i := 0; i < len(g.spieler); i += max(1, len(g.spieler)/2000) {
		m := g.messe(g.zahl(g.spieler[i]+pUID), g.spieler[i], false)
		if m == nil {
			continue
		}
		m.Ziele = map[int][]byte{}
		for p := range zeiger {
			if z := u64(m.hol(p, 8)); moeglicherZeiger(z) {
				if b := make([]byte, messZiel); g.liesWeit(z, b) {
					m.Ziele[p] = b
				}
			}
		}
		n++
		for j, s := range l {
			var w float64
			if a, ok := art[s.Art]; ok {
				b := m.an(s.platz(), s.Dann, a.n)
				if b == nil {
					continue
				}
				w = a.lies(b)
			} else {
				lang := 1
				if s.Art == listeArt {
					lang = 16
				}
				if ja, geht := gesetzt(m.an(s.platz(), s.Dann, lang), s.Art); ja && geht {
					w = 1
				}
			}
			if gut(w) {
				treffer[j]++
			}
		}
	}
	for j, s := range l {
		s.Anteil = math.Round(1e4*float64(treffer[j])/float64(max(1, n))) / 1e4
		if s.Anteil >= von && s.Anteil <= bis {
			aus = append(aus, s)
		}
	}
	return aus
}
