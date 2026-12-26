// Paket attrappe baut ein künstliches Football Manager im Speicher, mit frei erfundenen Spielern. Nur für Tests.
package attrappe

import (
	"encoding/binary"
	"encoding/json"
	"fmt"
	"hash/fnv"
	"math"
	"os"
	"strings"
	"time"

	"scoutiq/spiel"
)

type Spieler struct {
	UID                                                   uint32
	Name, Geb, Nation, Verein, Liga, Leihe, Vertrag, Team string
	Wert, Gehalt                                          uint32
	Groesse, Min, Starts, Ein                             int
	Pos                                                   []int
	Attr                                                  map[string]int
	Stat                                                  map[string]float64
	Stab, Rufname, Tot, OhneZweiteUID, Doppelt, AlteLeihe bool
	OhneStat                                              bool // das Spiel hat keine Statistik zu ihm
	Stufe                                                 int  // 0 voll, 1 teilweise, 2 einfach
}

type Welt struct {
	Datum, Verein string
	Spieler       []*Spieler
	Zeit, Groesse uint32 // Build des Spiels, 0: FM27 27.1.0
	Fremde        bool   // ein Team nennt einen Spieler, den es nicht gibt
	OhneUhr       bool
}

func Lade(datei string) (*Welt, error) {
	b, e := os.ReadFile(datei)
	if e != nil {
		return nil, e
	}
	w := &Welt{}
	if e = json.Unmarshal(b, w); e != nil {
		return nil, e
	}
	w.Sonderfaelle()
	return w, nil
}

// Sonderfaelle macht aus einigen Spielern die seltenen Fälle, die es im echten Spiel auch gibt
func (w *Welt) Sonderfaelle() {
	n := len(w.Spieler)
	for i, s := range w.Spieler {
		s.Rufname = i%17 == 3
		s.Stab = i%61 == 7
		s.OhneZweiteUID = i%53 == 9
		s.AlteLeihe = i%47 == 5
		if i%37 == 20 && s.Verein != "" { // geliehen von einem anderen Verein
			s.Leihe = w.Spieler[(i*7)%n].Verein
			if s.Leihe == s.Verein {
				s.Leihe = ""
			}
		}
		if i%23 == 11 {
			s.Stufe = 2
		} else if i%19 == 6 {
			s.Stufe = 1
		}
		if i%29 == 13 {
			s.Team = "U19"
		} else if i%31 == 14 {
			s.Team = "2"
		}
	}
	dazu := func(i int, name string, f func(s *Spieler)) {
		if i >= n {
			return
		}
		s := *w.Spieler[i]
		s.UID, s.Name = 8000001+uint32(len(w.Spieler)-n), name+" (T)"
		f(&s)
		w.Spieler = append(w.Spieler, &s)
	}
	fremd := w.Spieler[n-1]
	dazu(1, "Verliehen Beispiel", func(s *Spieler) { s.Leihe, s.Verein, s.Liga, s.Team = w.Verein, fremd.Verein, fremd.Liga, "" })
	dazu(2, "Jugend Beispiel", func(s *Spieler) { s.Team = "U19" })
	dazu(40, "Vereinslos Beispiel", func(s *Spieler) { s.Verein, s.Liga, s.Vertrag, s.Leihe, s.Wert, s.Gehalt = "", "", "", "", 0, 0 })
	dazu(41, "Gelöscht Beispiel", func(s *Spieler) { s.Tot = true })
	dazu(42, "Doppelt Beispiel", func(s *Spieler) { s.Doppelt = true })
	dazu(43, "Unverkäuflich Beispiel", func(s *Spieler) { s.Wert = 300_000_000 })
}

// Abbild ist der fertige Speicher: Bereiche mit festen Adressen und das Spielmodul
type Abbild struct {
	DLL      []byte
	Groesse  int
	Stuecke  map[uint64][]byte
	uhr      uint64
	schreibe func(a uint64, n int, v uint64)
}

var le = binary.LittleEndian

const heap, stueckGroesse = 0x20000000000, 16<<20 + 0x10000

type bauer struct {
	a       *Abbild
	frei    uint64
	ende    uint64
	namen   map[string]uint64
	nummern map[uint32]bool
	vereine map[string]uint64
	teams   map[string]*team
	ligen   map[string]uint64
	liga    map[string]string
	vt      map[string]map[uint32]uint64
}

type team struct {
	a       uint64
	spieler []uint64
}

func (b *bauer) hol(n int) uint64 {
	n = (n + 31) &^ 15
	if b.frei+uint64(n) > b.ende {
		b.frei = heap + uint64(len(b.a.Stuecke))*0x4000000
		b.a.Stuecke[b.frei] = make([]byte, stueckGroesse)
		b.ende = b.frei + stueckGroesse
	}
	a := b.frei
	b.frei += uint64(n)
	return a
}

func (a *Abbild) stelle(adr uint64) []byte {
	i := heap + (adr-heap)/0x4000000*0x4000000
	return a.Stuecke[i][adr-i:]
}
func (b *bauer) p8(a uint64, v int)     { b.a.stelle(a)[0] = byte(v) }
func (b *bauer) p16(a uint64, v int)    { le.PutUint16(b.a.stelle(a), uint16(v)) }
func (b *bauer) p32(a uint64, v uint32) { le.PutUint32(b.a.stelle(a), v) }
func (b *bauer) p64(a, v uint64)        { le.PutUint64(b.a.stelle(a), v) }

func (b *bauer) text(t string) uint64 {
	a := b.hol(len(t) + 5)
	b.p32(a, uint32(len(t)))
	copy(b.a.stelle(a+4), t)
	return a
}

// name: Zeiger auf einen Zeiger auf den Text, gleiche Namen teilen sich den Eintrag
func (b *bauer) name(t string) uint64 {
	if t == "" {
		return 0
	}
	if b.namen[t] == 0 {
		a := b.hol(8)
		b.p64(a, b.text(t))
		b.namen[t] = a
	}
	return b.namen[t]
}

func datum(t string) uint32 {
	d, e := time.Parse(time.DateOnly, t)
	if e != nil {
		return 0
	}
	return uint32(d.Year())<<16 | uint32(d.YearDay())
}

func (b *bauer) verein(name string) uint64 {
	if name == "" {
		return 0
	}
	if b.vereine[name] == 0 {
		a := b.hol(0x100)
		/* Wie im echten Spiel hat ein Verein in jedem Stand dieselbe Nummer. Hier entsteht sie aus dem Namen */
		f := fnv.New32a()
		f.Write([]byte(name))
		uid := 1000 + f.Sum32()%2e9
		for b.nummern[uid] {
			uid++
		}
		b.nummern[uid] = true
		b.p32(a+0xC, uid)
		b.p64(a, b.vt[".?AVCLUB@db@@"][0])
		if len(b.vereine)%2 == 0 { // manche haben nur einen langen Namen
			b.p64(a+0xC8, b.text(name))
		} else {
			b.p64(a+0xC0, b.text(name))
		}
		b.vereine[name] = a
	}
	return b.vereine[name]
}

func (b *bauer) team(verein, art, liga string) *team {
	if verein == "" {
		return &team{}
	}
	k := verein + "|" + art
	if b.teams[k] == nil {
		if liga == "" {
			liga = b.liga[verein]
		}
		a := b.hol(0x80)
		b.p64(a, b.vt[".?AVTEAM@db@@"][0])
		b.p64(a+0x30, b.verein(verein))
		b.p8(a+0x2C, 100)
		if strings.HasPrefix(art, "U") {
			var n int
			fmt.Sscan(art[1:], &n)
			b.p8(a+0x2C, n)
		} else if art != "" {
			b.p32(a+0x28, 2)
		}
		if liga != "" {
			if b.ligen[liga] == 0 {
				d := b.hol(0x60)
				b.p64(d+0x40, b.text(liga))
				b.ligen[liga] = d
			}
			b.p64(a+0x50, b.ligen[liga])
		}
		b.teams[k] = &team{a: a}
	}
	return b.teams[k]
}

// Baue erzeugt den Speicher
func (w *Welt) Baue() *Abbild {
	if w.Zeit == 0 {
		w.Zeit, w.Groesse = 0x6AF5C8C6, 0x179AD000
	}
	a := &Abbild{Groesse: int(w.Groesse), Stuecke: map[uint64][]byte{}}
	b := &bauer{a: a, namen: map[string]uint64{}, vereine: map[string]uint64{}, nummern: map[uint32]bool{}, teams: map[string]*team{}, ligen: map[string]uint64{}, liga: map[string]string{}}
	a.DLL, b.vt = Modul(w.Zeit, w.Groesse)
	for _, s := range w.Spieler {
		if s.Leihe == "" && s.Verein != "" && s.Liga != "" {
			b.liga[s.Verein] = s.Liga
		}
	}
	/* Die Uhr und der Trainer */
	b.hol(0x40)
	a.uhr = b.hol(0x900)
	if !w.OhneUhr {
		b.p64(a.uhr, b.vt[".?AVTRANSFER_MANAGER@@"][0])
		b.p32(a.uhr+0x7F4, datum(w.Datum))
	}
	if w.Verein != "" {
		m := b.hol(0x600)
		b.p64(m, b.vt[".?AVHUMAN_NON_PLAYER@db@@"][0])
		b.p64(m+0x468, b.vt[".?AVHUMAN_NON_PLAYER@db@@"][0x468])
		x, y := b.hol(0x20), b.hol(0x40)
		b.p64(m+0x468+0x80, x)
		b.p64(x+0x10, y)
		b.p64(y+0x30, b.verein(w.Verein))
	}
	nationen := map[string]uint64{}
	for i, s := range w.Spieler {
		if nationen[s.Nation] == 0 {
			n := b.hol(0x60)
			b.p64(n+0x28, b.text(s.Nation))
			b.p64(n+0x18, b.text("Land "+s.Nation))
			nationen[s.Nation] = n
		}
		b.spieler(s, nationen[s.Nation], datum(w.Datum), w.Datum)
		if s.Doppelt { // dieselbe UID noch einmal, aber in keiner Mannschaft
			t := *s
			t.Verein, t.Name, t.Doppelt = "", "Falscher Doppelter", false
			b.spieler(&t, nationen[s.Nation], datum(w.Datum), w.Datum)
		}
		if i%40 == 0 {
			b.hol(64 + i%7*48) // Lücken wie in einem echten Speicher
		}
	}
	/* Mannschaftslisten, dazu Platzhalter-Spieler, die ScoutIQ überspringen muss */
	for _, k := range sortiert(b.teams) {
		t := b.teams[k]
		if t.a == 0 {
			continue
		}
		v := b.hol(0x40)
		b.p64(v, b.vt[".?AVVIRTUAL_PLAYER@db@@"][0])
		l := append(t.spieler, v, 0)
		if w.Fremde {
			l = append(l, b.hol(0x40))
		}
		q := b.hol(8 * len(l))
		for i, x := range l {
			b.p64(q+uint64(8*i), x)
		}
		b.p64(t.a+0x38, q)
		b.p64(t.a+0x40, q+uint64(8*len(l)))
	}
	return a
}

var attrReihe = strings.Fields("flanken dribbling abschluss kopfball weitschuesse deckung ohneball passen elfmeter tackling uebersicht fangen hohebaelle strafraum kommunikation abschlag abwurf antizipation entscheidungen eins stellungsspiel reflexe ballannahme technik LINKS RECHTS flair ecken teamwork einsatz einwuerfe exzentrik herauslaufen fausten antritt freistoesse kraft ausdauer tempo sprung fuehrung ? balance mut ? aggressivitaet beweglichkeit ? ? ? fitness entschlossenheit nerven konzentration")

func (b *bauer) spieler(s *Spieler, nation uint64, heute uint32, heuteText string) {
	o := b.hol(0x600)
	p, v, art := o+0x288, uint64(0), ".?AVACTUAL_PLAYER@db@@"
	lage := uint32(0x288)
	if s.Stab {
		p, v, art, lage = o+0x380, 0xF8, ".?AVACTUAL_PLAYER_AND_NON_PLAYER@db@@", 0x380
	}
	b.p64(o, b.vt[art][0])
	b.p64(p, b.vt[art][lage])
	b.p32(p+8, s.UID^0x5A5A)
	b.p32(p+0xC, s.UID)
	switch {
	case s.Tot:
		b.p32(p+0x10, s.UID+1)
	case !s.OhneZweiteUID:
		b.p32(p+0x10, s.UID)
	}
	if t := strings.SplitN(s.Name, " ", 2); s.Rufname {
		b.p64(p+0x60, b.name(s.Name))
	} else if len(t) == 2 {
		b.p64(p+0x50, b.name(t[0]))
		b.p64(p+0x58, b.name(t[1]))
	} else {
		b.p64(p+0x40, b.text(s.Name))
	}
	b.p64(p+0x68, nation)
	b.p32(p+0x88, datum(s.Geb))
	b.p32(p+0x11C, heute)
	/* Vertrag bei dem Verein, dem er gehört; bei einer Leihe zeigt ein eigener Eintrag auf das jetzige Team */
	hier := b.team(s.Verein, s.Team, s.Liga)
	stamm := hier
	if s.Leihe != "" {
		stamm = b.team(s.Leihe, "", "")
	}
	c := b.hol(0x80)
	b.p64(p+0xA8, c)
	b.p64(c+0x10, stamm.a)
	b.p32(c+0x20, s.Gehalt)
	if s.Vertrag != "" {
		b.p32(c+0x48, datum(s.Vertrag))
	}
	if s.Leihe != "" || s.AlteLeihe {
		l, t := b.hol(0x80), hier.a
		b.p64(l, b.vt[".?AVLOAN_CONTRACT@db@@"][0])
		jahr := int(heute >> 16)
		von, bis := fmt.Sprintf("%d-01-10", jahr), fmt.Sprintf("%d-06-30", jahr+1)
		if s.Leihe == "" { // abgelaufene Leihe: zählt nicht mehr
			von, bis = fmt.Sprintf("%d-08-01", jahr-2), fmt.Sprintf("%d-05-30", jahr-1)
			t = b.team("Alter Leihverein", "", "Eredivisie").a
		}
		b.p64(l+0x10, t)
		b.p32(l+0x44, datum(von))
		b.p32(l+0x48, datum(bis))
		liste := b.hol(16)
		b.p64(liste, l)
		b.p64(p+0xB0, liste)
	}
	if hier.a != 0 {
		hier.spieler = append(hier.spieler, o)
	}
	if stamm != hier && stamm.a != 0 {
		stamm.spieler = append(stamm.spieler, o)
	}
	/* Felder vor dem Teilobjekt */
	q := p - v
	for i, w := range s.Pos {
		b.p8(q-0x138+uint64(i), w)
	}
	for i, k := range attrReihe {
		w := s.Attr[k]
		switch {
		case k == "LINKS":
			w = []int{35, 90, 85}[s.UID%3]
		case k == "RECHTS":
			w = []int{95, 30, 80}[s.UID%3]
		case k == "?":
			w = 50
		}
		b.p8(q-0x129+uint64(i), max(1, w))
	}
	b.p8(q-0x5A, s.Groesse)
	b.p32(q-0x54, s.Wert)
	b.statistik(s, q-0x180)
	/* Fitness und Verletzung: Diese Plätze sind frei erfunden und nur da, um die Suche zu prüfen. Im echten Spiel liegen sie woanders */
	b.p16(p+FitnessPlatz, 100*Fitness(s.UID)+int(s.UID%100))
	if Verletzt(s.UID) {
		l, eintrag, art := b.hol(16), b.hol(0x40), b.hol(0x40)
		b.p64(l, eintrag)
		b.p64(eintrag+0x18, art)
		b.p64(art+0x20, b.text("Muskelfaserriss"))
		b.p64(p+VerletztPlatz, l)
		b.p64(p+VerletztPlatz+8, l+8)
	}
}

const FitnessPlatz, VerletztPlatz = 0x1D4, 0x200

func Fitness(uid uint32) int   { return 61 + int(uid*7%39) }
func Verletzt(uid uint32) bool { return uid%17 == 3 }

type werte struct{ kurz, lang []int }

func (b *bauer) statistik(s *Spieler, feld uint64) {
	if s.OhneStat {
		return
	}
	st := b.hol(0x80)
	b.p64(feld, st)
	b.p32(st+0x20+0x40, s.UID^0x5A5A)
	if s.Min == 0 {
		return
	}
	/* Saison auf Liga, Pokal und Europapokal verteilen; dazu Testspiele und Länderspiele */
	teile := []float64{.72, .18, .10}
	var summe werte
	schreibe := func(wo uint64, w werte) {
		z := b.hol(0x20)
		b.p64(st+0x20+wo, z)
		b.p16(z+8, w.kurz[0])
		b.p16(z+0xA, w.kurz[1])
		for i := 2; i < len(w.kurz); i++ {
			b.p8(z+0xA+uint64(i), w.kurz[i])
		}
		if s.Stufe == 2 {
			return
		}
		d := b.hol(0x78)
		b.p64(z, d)
		for i, x := range w.lang {
			b.p16(d+uint64(2*i), x)
		}
	}
	for i, t := range teile {
		w := b.teil(s, t, i)
		summe = plus(summe, w)
		schreibe([]uint64{0x08, 0x10, 0x18}[i], w)
	}
	schreibe(0x28, summe)
	test, land := b.teil(s, .15, 3), b.teil(s, .08, 4)
	schreibe(0x00, test)
	schreibe(0x20, land)
	schreibe(0x30, plus(summe, test)) // unvollständig, so wie im echten Spiel
}

func plus(a, b werte) werte {
	r := werte{make([]int, len(b.kurz)), make([]int, len(b.lang))}
	copy(r.kurz, a.kurz)
	copy(r.lang, a.lang)
	for i := range b.kurz {
		r.kurz[i] += b.kurz[i]
	}
	for i := range b.lang {
		r.lang[i] += b.lang[i]
	}
	return r
}

func (b *bauer) teil(s *Spieler, anteil float64, nr int) werte {
	min := int(math.Round(float64(s.Min) * anteil))
	min = max(min, 1)
	m := func(k string) int { return int(math.Round(math.Max(0, s.Stat[k]) * float64(min) / 90)) }
	q := func(erfolg int, k string) int { // Versuche aus Erfolgen und Quote
		if s.Stat[k] <= 0 {
			return erfolg + nr
		}
		return max(erfolg, int(math.Round(float64(erfolg)*100/s.Stat[k])))
	}
	starts, ein := max(1, int(math.Round(float64(s.Starts)*anteil))), int(math.Round(float64(s.Ein)*anteil))
	for min > 120*(starts+ein) {
		starts++
	}
	n := starts + ein
	schuss := m("schuss90")
	tore := m("tore90")
	elfer := 0
	if s.UID%9 == 0 {
		elfer = 1
		tore++
	}
	w := werte{kurz: []int{int(math.Round(s.Stat["note"] * 10 * float64(n))), min, starts, ein, n, tore, m("vorl90"), 0, elfer, elfer, n / 9, int(s.UID+uint32(nr)) % 29 / 28, n / 6, 0}, lang: make([]int, 60)}
	tw := s.Pos[0] >= 15
	setz := func(lage, v int) { w.lang[lage/2] = v }
	pass := 20 + int(float64(min)*.4)
	setz(0x0A, pass)
	setz(0x08, q(pass, "passq"))
	if tw {
		gegen := m("gg90")
		par := int(math.Round(float64(gegen) * s.Stat["svq"] / math.Max(1, 100-s.Stat["svq"])))
		if s.UID%7 != 0 {
			par = max(par, gegen)
		}
		w.kurz[7], w.kurz[13] = gegen, m("zn90")
		setz(0x10, par/2)
		setz(0x12, par/4)
		setz(0x32, par-par/2-par/4)
		setz(0x34, max(0, 100*gegen+int(math.Round(s.Stat["xgp90"]*100*float64(min)/90))))
		setz(0x0C, 2+nr)
		setz(0x0E, nr)
	} else {
		setz(0x0E, m("tck90"))
		setz(0x0C, q(m("tck90"), "tckq"))
		setz(0x12, m("kopf90"))
		setz(0x10, q(m("kopf90"), "kopfq"))
		setz(0x3A, m("kopf90")/7)
		setz(0x34, m("fl90")*3/4)
		setz(0x5A, q(m("fl90")*3/4, "flq"))
	}
	setz(0x14, m("drb90"))
	setz(0x16, n)
	setz(0x18, n/2+1)
	setz(0x1A, schuss)
	setz(0x1C, min0(m("stor90"), schuss))
	if s.Stufe == 0 {
		setz(0x2E, int(float64(min)*1.18))
		setz(0x60, max(1, m("sprint90")))
	}
	setz(0x30, n/5)
	setz(0x36, m("kp90"))
	setz(0x38, m("tck90")/9)
	setz(0x3C, m("int90"))
	setz(0x3E, m("chc90"))
	setz(0x40, m("blk90")*2)
	setz(0x44, m("verl90"))
	setz(0x46, m("gew90"))
	xg := s.Stat["npxg90"] * 100 * float64(min) / 90
	setz(0x48, int(math.Round(xg))+78*elfer)
	setz(0x6C, int(math.Round(xg)))
	setz(0x4A, int(math.Round(s.Stat["xa90"]*100*float64(min)/90)))
	setz(0x4C, m("klar90"))
	setz(0x50, nr)
	setz(0x52, tore/5)
	setz(0x5C, schuss/3)
	setz(0x5E, int(uint16(int16(math.Round(s.Stat["xgp90"]*100*float64(min)/90)))))
	setz(0x64, m("prog90"))
	setz(0x68, m("press90"))
	setz(0x66, m("press90")*3+nr)
	setz(0x6A, m("kp90")*4/5)
	setz(0x72, m("fl90"))
	setz(0x70, q(m("fl90"), "flq"))
	setz(0x74, m("blk90"))
	setz(0x76, q(m("kopf90"), "kopfq")-m("kopf90"))
	return w
}

func min0(a, b int) int {
	if a < b {
		return a
	}
	return b
}

/* ---------- als laufendes Spiel ---------- */

type prozess struct {
	a   *Abbild
	bld []byte
	tot *bool
}

// Prozess tut so, als wäre das Abbild ein laufendes Spiel
func (a *Abbild) Prozess() spiel.Speicher {
	b := make([]byte, 0x400+datenEnde)
	copy(b, a.DLL[:0x400])
	copy(b[abschnitt:], a.DLL[0x400:])
	return &prozess{a: a, bld: b, tot: new(bool)}
}

func (p *prozess) PID() int                    { return 4711 }
func (p *prozess) Schliesse()                  {}
func (p *prozess) Lebt() bool                  { return !*p.tot }
func (p *prozess) Version() string             { return "27.1.0.0" }
func (p *prozess) Modul() (uint64, int, error) { return Basis, p.a.Groesse, nil }
func (p *prozess) Bereiche() (l []spiel.Bereich) {
	for _, a := range sortiertZahl(p.a.Stuecke) {
		l = append(l, spiel.Bereich{Adresse: a, Groesse: len(p.a.Stuecke[a])})
	}
	return
}
func (p *prozess) Lies(a uint64, z []byte) bool {
	if *p.tot {
		return false
	}
	if a >= Basis && a-Basis+uint64(len(z)) <= uint64(p.a.Groesse) {
		clear(z)
		if i := a - Basis; i < uint64(len(p.bld)) {
			copy(z, p.bld[i:])
		}
		return true
	}
	if a < heap {
		return false
	}
	i := heap + (a-heap)/0x4000000*0x4000000
	s := p.a.Stuecke[i]
	if uint64(len(s)) < a-i+uint64(len(z)) {
		return false
	}
	copy(z, s[a-i:])
	return true
}

// StelleUhr verändert das Datum im Spiel, so als würde weitergespielt
func (a *Abbild) StelleUhr(t string) { le.PutUint32(a.stelle(a.uhr+0x7F4), datum(t)) }

// UhrFeld ist die Adresse, an der das Datum steht
func (a *Abbild) UhrFeld() uint64 { return a.uhr + 0x7F4 }

func Datum(t string) uint32 { return datum(t) }
