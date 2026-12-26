package spiel

import (
	"bytes"
	"encoding/binary"
	"runtime"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"unicode/utf8"
)

// Spiel ist die offene Verbindung zum laufenden Football Manager.
type Spiel struct {
	s        Speicher
	Build    string // Zeitstempel und Größe des Spielmoduls
	Bekannt  string // Name der Version, leer bei unbekanntem Build
	basis    uint64
	groesse  uint64
	klassen  struct{ spieler, stab, virtuell, leihe, mensch, uhr, team uint64 }
	uhr      uint64
	spieler  []uint64
	stab     map[uint64]bool
	menschen []uint64
	teams    []uint64
	wo       map[uint32]uint64 // UID → Adresse, seit dem letzten Lesen aller Spieler
}

// Oeffne liest das Spielmodul und sucht darin die Klassen. Das dauert etwa eine Sekunde und ist nur einmal je Spielstart nötig.
func Oeffne(s Speicher) (*Spiel, error) {
	b, e := ladeBild(s)
	if e != nil {
		return nil, e
	}
	g := &Spiel{s: s, Build: b.build, Bekannt: versionen[b.build], basis: b.basis, groesse: uint64(len(b.d))}
	k := &g.klassen
	auf := []struct {
		ziel *uint64
		name string
		lage int
	}{
		{&k.spieler, ".?AVACTUAL_PLAYER@db@@", lagePlayer}, {&k.stab, ".?AVACTUAL_PLAYER_AND_NON_PLAYER@db@@", lageStab}, {&k.virtuell, ".?AVVIRTUAL_PLAYER@db@@", 0},
		{&k.leihe, ".?AVLOAN_CONTRACT@db@@", -1}, {&k.mensch, ".?AVHUMAN_NON_PLAYER@db@@", lageMensch}, {&k.uhr, ".?AVTRANSFER_MANAGER@@", 0}, {&k.team, ".?AVTEAM@db@@", 0},
	}
	var w sync.WaitGroup
	for _, a := range auf {
		w.Go(func() { *a.ziel = b.tabelle(a.name, a.lage) })
	}
	w.Wait()
	if k.spieler == 0 {
		return nil, &Fehler{Text: "Diese Version von Football Manager kennt ScoutIQ noch nicht.", Hinweis: "Vermutlich hat ein Update das Spiel verändert. ScoutIQ muss dafür angepasst werden.", Details: []string{"Build " + g.Build, "Spielerklasse nicht gefunden"}}
	}
	return g, nil
}

func (g *Spiel) Schliesse()      { g.s.Schliesse() }
func (g *Spiel) PID() int        { return g.s.PID() }
func (g *Spiel) Version() string { return g.s.Version() }

// Gesund: läuft das Spiel noch, und stimmen die gemerkten Adressen noch?
func (g *Spiel) Gesund() bool {
	if !g.erreichbar() {
		return false
	}
	n, gut := 0, 0
	for i := 0; i < len(g.spieler); i += max(1, len(g.spieler)/200) {
		n++
		if g.lebendig(g.spieler[i]) {
			gut++
		}
	}
	return n > 0 && gut*100 >= n*98
}

func (g *Spiel) versatz(p uint64) uint64 {
	if g.stab[p] {
		return stabVersatz
	}
	return 0
}

// lebendig: gehört die Adresse zu einem Spieler, der im Spielstand wirklich vorkommt?
func (g *Spiel) lebendig(p uint64) bool {
	var b [0xB0]byte
	if !g.s.Lies(p, b[:]) {
		return false
	}
	x, y := u32(b[pUID:]), u32(b[pUID2:])
	if x == 0 || x == y {
		return x != 0
	}
	return y == 0 && u64(b[pVertrag:]) != 0 && g.zeiger(p-uint64(-pStatistik)-g.versatz(p)) != 0
}

// Suche geht den Spielspeicher durch und merkt sich, wo Spieler, Teams, Trainer und die Uhr liegen.
func (g *Spiel) Suche(fortschritt func(float64)) int {
	const stueck = 16 << 20
	type teil struct {
		a uint64
		n int
	}
	var auf []teil
	gesamt := 0
	for _, r := range g.s.Bereiche() {
		gesamt += r.Groesse
		for i := 0; i < r.Groesse; i += stueck {
			auf = append(auf, teil{r.Adresse + uint64(i), min(stueck, r.Groesse-i)})
		}
	}
	type fund struct{ spieler, stab, menschen, teams, uhren []uint64 }
	arbeiter := min(8, max(1, runtime.NumCPU()-1))
	funde := make([]fund, arbeiter)
	var naechster, fertig atomic.Int64
	var w sync.WaitGroup
	k := g.klassen
	for i := range arbeiter {
		w.Go(func() {
			puffer, f := make([]byte, stueck), &funde[i]
			for {
				j := int(naechster.Add(1)) - 1
				if j >= len(auf) {
					return
				}
				t := auf[j]
				g.inTeilen(t.a, puffer[:t.n], func(b []byte, ab uint64) {
					durchsuche(b, ab, g.basis, g.groesse, func(tabelle, adresse uint64) {
						switch tabelle {
						case k.spieler:
							f.spieler = append(f.spieler, adresse)
						case k.stab:
							f.stab = append(f.stab, adresse)
						case k.mensch:
							f.menschen = append(f.menschen, adresse)
						case k.team:
							f.teams = append(f.teams, adresse)
						case k.uhr:
							f.uhren = append(f.uhren, adresse)
						}
					})
				})
				n := fertig.Add(int64(t.n))
				if fortschritt != nil && i == 0 {
					fortschritt(float64(n) / float64(max(1, gesamt)))
				}
			}
		})
	}
	w.Wait()
	var a fund
	for _, f := range funde {
		a.spieler, a.stab = append(a.spieler, f.spieler...), append(a.stab, f.stab...)
		a.menschen, a.teams, a.uhren = append(a.menschen, f.menschen...), append(a.teams, f.teams...), append(a.uhren, f.uhren...)
	}
	g.stab = map[uint64]bool{}
	for _, p := range a.stab {
		g.stab[p] = true
	}
	alle := append(a.spieler, a.stab...)
	gut := make([]bool, len(alle))
	parallel(len(alle), func(i int) { gut[i] = g.lebendig(alle[i]) })
	g.spieler = g.spieler[:0]
	for i, p := range alle {
		if gut[i] {
			g.spieler = append(g.spieler, p)
		}
	}
	slices.Sort(g.spieler)
	g.spieler = slices.Compact(g.spieler)
	slices.Sort(a.menschen)
	slices.Sort(a.teams)
	slices.Sort(a.uhren)
	g.menschen, g.teams, g.uhr = a.menschen, a.teams, 0
	for _, u := range a.uhren {
		if g.datumAnUhr(u) != 0 {
			g.uhr = u
			break
		}
	}
	return len(g.spieler)
}

// inTeilen liest ein Stück Speicher. Gibt das Spiel währenddessen etwas davon frei, geht nur dieser kleine Teil verloren.
func (g *Spiel) inTeilen(a uint64, b []byte, f func(b []byte, ab uint64)) {
	if g.s.Lies(a, b) {
		f(b, a)
		return
	}
	if h := len(b) / 2 &^ 0xfff; h >= 0x1000 {
		g.inTeilen(a, b[:h], f)
		g.inTeilen(a+uint64(h), b[h:], f)
	}
}

// durchsuche meldet jede durch 8 teilbare Stelle, an der ein Zeiger in das Spielmodul steht.
func durchsuche(b []byte, ab, basis, groesse uint64, f func(tabelle, adresse uint64)) {
	for i := 0; i+8 <= len(b); i += 8 {
		if v := binary.LittleEndian.Uint64(b[i:]); v-basis < groesse {
			f(v, ab+uint64(i))
		}
	}
}

func parallel(n int, f func(int)) {
	var naechster atomic.Int64
	var w sync.WaitGroup
	for range min(8, max(1, runtime.NumCPU()-1)) {
		w.Go(func() {
			for {
				a := int(naechster.Add(64)) - 64
				if a >= n {
					return
				}
				for i := a; i < min(a+64, n); i++ {
					f(i)
				}
			}
		})
	}
	w.Wait()
}

func (g *Spiel) zeiger(a uint64) uint64 {
	var b [8]byte
	if !g.s.Lies(a, b[:]) {
		return 0
	}
	return u64(b[:])
}

func (g *Spiel) zahl(a uint64) uint32 {
	var b [4]byte
	if !g.s.Lies(a, b[:]) {
		return 0
	}
	return u32(b[:])
}

// text: Länge (4 Bytes), dann der Text in UTF-8
func (g *Spiel) text(a uint64) string {
	var b [4]byte
	if a == 0 || !g.s.Lies(a, b[:]) {
		return ""
	}
	n := u32(b[:])
	if n == 0 || n > 400 {
		return ""
	}
	t := make([]byte, n)
	if !g.s.Lies(a+4, t) {
		return ""
	}
	if i := bytes.IndexByte(t, 0); i >= 0 {
		t = t[:i]
	}
	if !utf8.Valid(t) {
		t = bytes.ToValidUTF8(t, []byte("�"))
	}
	return strings.TrimSpace(string(t))
}

func (g *Spiel) datumAnUhr(u uint64) Datum {
	if d := alsDatum(g.zahl(u + uhrDatum)); d.Jahr() >= 2000 {
		return d
	}
	return 0
}

// Heute ist das Datum im Spiel, 0 wenn es nicht lesbar ist.
func (g *Spiel) Heute() Datum {
	if g.uhr != 0 && g.zeiger(g.uhr) == g.klassen.uhr {
		if d := g.datumAnUhr(g.uhr); d != 0 {
			return d
		}
	}
	var h Datum
	for _, p := range g.spieler {
		if d := alsDatum(g.zahl(p + pHeute)); d > h && d.Jahr() >= 2000 {
			h = d
		}
	}
	return h
}
