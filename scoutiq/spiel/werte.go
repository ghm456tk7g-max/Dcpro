package spiel

import "math"

// zeile ist die Saisonstatistik eines Spielers im gewählten Umfang
type zeile struct {
	notenSumme, minuten, starts, ein, bewertet, tore, vorlagen, gegentore, elfer, elferTore, spielerDes, rot, gelb, zuNull int
	a                                                                                                                      [ausfLaenge / 2]int // ausführlicher Teil, Stelle = Lage/2
}

// torwartSumme: Paraden stehen nur in den einzelnen Wettbewerben richtig
type torwartSumme struct{ paraden, gegentore, minuten, xgp100, zuNull int }

// Wie genau hat das Spiel gezählt? In kleinen Ligen fehlen viele Werte. Sie bleiben dann leer und werden nie als 0 gezeigt.
const (
	stufeKeine = iota
	stufeEinfach
	stufeTeil
	stufeVoll
)

func (g *Spiel) liesZeile(a uint64) *zeile {
	var b [zeileLaenge]byte
	if a == 0 || !g.s.Lies(a, b[:]) {
		return nil
	}
	z := &zeile{notenSumme: int(u16(b[zNotenSumme:])), minuten: int(u16(b[zMinuten:])), starts: int(b[zStart]), ein: int(b[zEin]), bewertet: int(b[zBewertet]), tore: int(b[zTore]), vorlagen: int(b[zVorlagen]),
		gegentore: int(b[zGegentore]), elfer: int(b[zElfer]), elferTore: int(b[zElferTore]), spielerDes: int(b[zSpielerDes]), rot: int(b[zRot]), gelb: int(b[zGelb]), zuNull: int(b[zZuNull])}
	var d [ausfLaenge]byte
	if q := u64(b[:]); q != 0 && g.s.Lies(q, d[:]) {
		for i := range z.a {
			z.a[i] = int(u16(d[2*i:]))
		}
		z.a[aXGP/2] = int(int16(u16(d[aXGP:])))
	}
	return z
}

func (z *zeile) plus(y *zeile) {
	z.notenSumme += y.notenSumme
	z.minuten += y.minuten
	z.starts += y.starts
	z.ein += y.ein
	z.bewertet += y.bewertet
	z.tore += y.tore
	z.vorlagen += y.vorlagen
	z.gegentore += y.gegentore
	z.elfer += y.elfer
	z.elferTore += y.elferTore
	z.spielerDes += y.spielerDes
	z.rot += y.rot
	z.gelb += y.gelb
	z.zuNull += y.zuNull
	for i := range z.a {
		z.a[i] += y.a[i]
	}
}

func (p *Spieler) istTorwart() bool {
	n := p.Positionen[torwart]
	for i, w := range p.Positionen {
		if i != torwart && (w > n || w == n && n < beherrscht) {
			return false
		}
	}
	return n > 0
}

func (l *leser) statistik(p *Spieler, q uint64, nummer uint32) {
	if q == 0 {
		return
	}
	var b [sBesitz + 4]byte
	if !l.g.s.Lies(q+sStart, b[:]) {
		return
	}
	p.eigen = u32(b[sBesitz:]) == nummer
	p.fremd = !p.eigen
	if !p.eigen {
		return
	}
	leer := true
	if len(l.umfang.teile) == 5 { // „alles“: die fertige Summe im Spiel ist unvollständig, deshalb selbst addieren
		for _, t := range l.umfang.teile {
			leer = leer && u64(b[t:]) == 0
			if z := l.g.liesZeile(u64(b[t:])); z != nil {
				if p.Zeile == nil {
					p.Zeile = z
				} else {
					p.Zeile.plus(z)
				}
			}
		}
	} else {
		leer = u64(b[l.umfang.wo:]) == 0
		p.Zeile = l.g.liesZeile(u64(b[l.umfang.wo:]))
	}
	p.ohneSpiele = leer
	if p.Zeile == nil || p.Zeile.minuten == 0 {
		return
	}
	if p.istTorwart() {
		var s torwartSumme
		da := false
		for _, t := range l.umfang.teile {
			z := l.g.liesZeile(u64(b[t:]))
			if z == nil {
				continue
			}
			s.zuNull += z.zuNull
			par := z.a[aKopfV/2] + z.a[aKopf/2] + z.a[aParadeTipp/2]
			if par == 0 || z.gegentore > par { // dann fehlen Spiele in der Zählung
				continue
			}
			da = true
			s.paraden += par
			s.gegentore += z.gegentore
			s.minuten += z.minuten
			s.xgp100 += z.a[aFlankeSp/2] - 100*z.gegentore
		}
		if da || s.zuNull > 0 {
			p.torwart = &s
		}
	}
	p.Stufe = p.genauigkeit()
}

func (p *Spieler) genauigkeit() int {
	a := &p.Zeile.a
	if a[aPassV/2] == 0 && a[aStrecke/2] == 0 && a[aSprint/2] == 0 && a[aFlankeSp/2] == 0 && a[aBallweg/2] == 0 && a[aXG/2] == 0 {
		return stufeEinfach
	}
	if a[aPassV/2] > 0 {
		km := float64(a[aStrecke/2]) / 10 * 90 / float64(p.Zeile.minuten)
		if !p.istTorwart() && km < 8.5 || a[aStrecke/2] == 0 && a[aSprint/2] == 0 {
			return stufeTeil
		}
	}
	return stufeVoll
}

// Kennzahlen in fester Reihenfolge. ab: ab welcher Stufe es den Wert gibt. wer: 0 alle, 1 nur Feldspieler, 2 nur Torhüter.
type kennzahl struct {
	Name string
	ab   int
	wer  int
	f    func(r *rechner) float64
}

type rechner struct {
	p   *Spieler
	z   *zeile
	min float64
}

func (r *rechner) je90(x float64) float64 { return x * 90 / r.min }
func (r *rechner) a(lage int) float64     { return float64(r.z.a[lage/2]) }
func (r *rechner) a90(lage int) float64   { return r.je90(r.a(lage)) }
func (r *rechner) quote(x, y int) float64 { return teile(100*r.a(x), r.a(y)) }
func (r *rechner) ohneElfer() float64     { return float64(r.z.tore - r.z.elferTore) }
func (r *rechner) tw() (t torwartSumme)   { return *r.p.torwart }
func (r *rechner) tw90(x int) float64     { t := r.tw(); return teile(float64(x)*90, float64(t.minuten)) }
func (r *rechner) twDa() bool {
	return r.p.torwart != nil && r.p.torwart.minuten > 0 && !(r.p.torwart.paraden == 0 && r.min >= 270)
}

func teile(x, y float64) float64 {
	if y == 0 {
		return math.NaN()
	}
	return x / y
}

func je(lage int) func(*rechner) float64 { return func(r *rechner) float64 { return r.a90(lage) } }
func anteil(x, y int) func(*rechner) float64 {
	return func(r *rechner) float64 { return r.quote(x, y) }
}
func je100(lage int) func(*rechner) float64 {
	return func(r *rechner) float64 { return r.a90(lage) / 100 }
}
func summe(f func(*zeile) int) func(*rechner) float64 {
	return func(r *rechner) float64 { return r.je90(float64(f(r.z))) }
}

var Kennzahlen = []kennzahl{
	{"note", stufeEinfach, 0, func(r *rechner) float64 { return teile(float64(r.z.notenSumme), 10*float64(r.z.bewertet)) }},
	{"tore90", stufeEinfach, 0, summe(func(z *zeile) int { return z.tore })},
	{"nptore90", stufeEinfach, 0, func(r *rechner) float64 { return r.je90(r.ohneElfer()) }},
	{"vorl90", stufeEinfach, 0, summe(func(z *zeile) int { return z.vorlagen })},
	{"beteiligt90", stufeEinfach, 0, summe(func(z *zeile) int { return z.tore + z.vorlagen })},
	{"gelb90", stufeEinfach, 0, summe(func(z *zeile) int { return z.gelb })},
	{"rot90", stufeEinfach, 0, summe(func(z *zeile) int { return z.rot })},

	{"xg90", stufeTeil, 0, je100(aXG)}, {"npxg90", stufeTeil, 0, je100(aXGoE)}, {"xa90", stufeTeil, 0, je100(aXA)},
	{"npxgxa90", stufeTeil, 0, func(r *rechner) float64 { return (r.a90(aXGoE) + r.a90(aXA)) / 100 }},
	{"plus90", stufeTeil, 0, func(r *rechner) float64 { return r.je90(r.ohneElfer()) - r.a90(aXGoE)/100 }},
	{"schuss90", stufeTeil, 0, je(aSchuss)}, {"stor90", stufeTeil, 0, je(aAufsTor)}, {"storq", stufeTeil, 0, anteil(aAufsTor, aSchuss)},
	{"konv", stufeTeil, 0, func(r *rechner) float64 { return teile(100*r.ohneElfer(), r.a(aSchuss)) }},
	{"xgschuss", stufeTeil, 0, func(r *rechner) float64 { return teile(r.a(aXG)/100, r.a(aSchuss)) }},
	{"pass90", stufeTeil, 0, je(aPass)}, {"passq", stufeTeil, 0, anteil(aPass, aPassV)},
	{"tck90", stufeTeil, 1, je(aZwk)}, {"tckq", stufeTeil, 1, anteil(aZwk, aZwkV)},
	{"foul90", stufeTeil, 0, je(aFoul)}, {"gefoult90", stufeTeil, 0, je(aGefoult)},

	{"fern90", stufeVoll, 0, je(aSchussFern)}, {"kp90", stufeVoll, 0, je(aSchluessel)}, {"kpspiel90", stufeVoll, 0, je(aSchlSpiel)}, {"chc90", stufeVoll, 0, je(aChancen)},
	{"drb90", stufeVoll, 0, je(aDribbling)}, {"prog90", stufeVoll, 0, je(aProgressiv)},
	{"flv90", stufeVoll, 0, je(aFlankeV)}, {"fl90", stufeVoll, 0, je(aFlanke)}, {"flq", stufeVoll, 0, anteil(aFlanke, aFlankeV)},
	{"tckw90", stufeVoll, 0, je(aZwkWichtig)}, {"int90", stufeVoll, 0, je(aAbgefangen)}, {"klar90", stufeVoll, 0, je(aKlaerung)}, {"blk90", stufeVoll, 0, je(aBlock)}, {"sblk90", stufeVoll, 0, je(aSchussBlk)},
	{"def90", stufeVoll, 1, func(r *rechner) float64 { return r.a90(aZwk) + r.a90(aAbgefangen) + r.a90(aBlock) + r.a90(aKlaerung) }},
	{"kopf90", stufeVoll, 1, je(aKopf)}, {"kopfq", stufeVoll, 1, anteil(aKopf, aKopfV)}, {"kopfw90", stufeVoll, 1, je(aKopfWicht)},
	{"gew90", stufeVoll, 0, je(aBallgewinn)}, {"verl90", stufeVoll, 0, je(aBallweg)}, {"press90", stufeVoll, 0, je(aPres)}, {"pressv90", stufeVoll, 0, je(aPresV)},
	{"km90", stufeVoll, 0, func(r *rechner) float64 { return r.a90(aStrecke) / 10 }}, {"sprint90", stufeVoll, 0, je(aSprint)}, {"abseits90", stufeVoll, 0, je(aAbseits)},

	{"gg90", stufeEinfach, 2, summe(func(z *zeile) int { return z.gegentore })},
	{"zn90", stufeEinfach, 2, func(r *rechner) float64 { return r.je90(float64(r.zuNull())) }},
	{"elfq", stufeEinfach, 2, anteil(aZwk, aZwkV)},
	{"par90", stufeTeil, 2, func(r *rechner) float64 {
		if !r.twDa() {
			return math.NaN()
		}
		return r.tw90(r.tw().paraden)
	}},
	{"svq", stufeTeil, 2, func(r *rechner) float64 {
		if !r.twDa() {
			return math.NaN()
		}
		t := r.tw()
		return teile(100*float64(t.paraden), float64(t.paraden+t.gegentore))
	}},
	{"xsvq", stufeTeil, 2, func(r *rechner) float64 {
		if !r.twDa() {
			return math.NaN()
		}
		t := r.tw()
		return 100 * (1 - teile(float64(t.gegentore)+float64(t.xgp100)/100, float64(t.paraden+t.gegentore)))
	}},
	{"xgp90", stufeTeil, 2, func(r *rechner) float64 {
		if !r.twDa() {
			return math.NaN()
		}
		return r.tw90(r.tw().xgp100) / 100
	}},
}

func (r *rechner) zuNull() int {
	if r.p.torwart != nil {
		return r.p.torwart.zuNull
	}
	return r.z.zuNull
}

// Werte berechnet alle Kennzahlen. NaN heißt: gibt es für ihn nicht.
func (p *Spieler) Werte() []float64 {
	w := make([]float64, len(Kennzahlen))
	tw := p.istTorwart()
	r := &rechner{p: p, z: p.Zeile}
	if p.Zeile != nil {
		r.min = float64(p.Zeile.minuten)
	}
	for i, k := range Kennzahlen {
		w[i] = math.NaN()
		if r.min == 0 || p.Stufe < k.ab || k.wer == 1 && tw || k.wer == 2 && !tw {
			continue
		}
		if v := k.f(r); !math.IsInf(v, 0) {
			w[i] = v
		}
	}
	return w
}

func (z *zeile) Minuten() int    { return z.minuten }
func (p *Spieler) Torwart() bool { return p.istTorwart() }

// Minuten im gewählten Umfang, 0 ohne Einsatz
func (p *Spieler) Minuten() int {
	if p.Zeile == nil {
		return 0
	}
	return p.Zeile.minuten
}

// Pos sind die 15 Positionswerte als Zahlen
func (p *Spieler) Pos() []int {
	r := make([]int, len(p.Positionen))
	for i, w := range p.Positionen {
		r[i] = int(w)
	}
	return r
}
