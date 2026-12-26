package spiel

import (
	"cmp"
	"slices"
	"sync"
)

type Verein struct {
	UID  uint32 `json:"uid"`
	Name string `json:"name"`
}

// Spieler mit den Werten, wie sie im Spiel stehen. Geld in Pfund, Gehalt pro Woche.
type Spieler struct {
	UID                      uint32
	Name                     string
	Geboren, Vertrag         Datum
	Alter                    int // -1: unbekannt
	Nation, Kuerzel          string
	Verein, Besitzer         Verein // Besitzer nur bei Leihspielern
	Liga, Team, BesitzerTeam string
	Wert, Gehalt             uint32
	Groesse, Links, Rechts   uint8
	Positionen               [15]uint8
	Attribute                [54]uint8
	Zeile                    *zeile // nil: keine Saisondaten
	Stufe                    int    // wie genau die Statistik ist, siehe werte.go
	eigen, fremd             bool   // gehört die Statistik nachweislich zu ihm?
	ohneSpiele               bool   // seine Statistik ist da, zählt in diesem Umfang aber noch kein Spiel. FM27 zeigt dann 0
	torwart                  *torwartSumme
	adresse                  uint64
}

// Leser hält beim Lesen aller Spieler, was mehrfach vorkommt: Namen, Vereine, Ligen
type leser struct {
	g      *Spiel
	heute  Datum
	umfang Umfang
	teams  map[[2]uint64]string
	namen  sync.Map
	verein sync.Map
}

// Alle liest alle Spieler. Vorher muss Suche gelaufen sein.
func (g *Spiel) Alle(umfang string, fortschritt func(float64)) ([]*Spieler, int) {
	l := &leser{g: g, heute: g.Heute(), umfang: Umfaenge[umfang]}
	var fremd int
	l.teams, fremd = g.mannschaften()
	r := make([]*Spieler, len(g.spieler))
	parallel(len(r), func(i int) {
		r[i] = l.spieler(g.spieler[i])
		if fortschritt != nil && i%2000 == 0 {
			fortschritt(float64(i) / float64(len(r)))
		}
	})
	/* Manche Spieler liegen doppelt im Speicher. Es zählt der Eintrag, der in einer Mannschaft steht */
	da := map[uint32]int{}
	aus := make([]*Spieler, 0, len(r))
	for _, p := range r {
		if p == nil {
			continue
		}
		if i, ok := da[p.UID]; ok {
			if aus[i].Team == "" && p.Team != "" {
				aus[i] = p
			}
			continue
		}
		da[p.UID] = len(aus)
		aus = append(aus, p)
	}
	g.wo = make(map[uint32]uint64, len(aus))
	for _, p := range aus {
		g.wo[p.UID] = p.adresse
	}
	return aus, fremd
}

func (l *leser) spieler(a uint64) *Spieler {
	g, v := l.g, int(l.g.versatz(a))
	var b [blockBis - blockVon]byte
	if !g.s.Lies(a-uint64(-blockVon), b[:]) {
		return nil
	}
	vorn := func(o int) []byte { return b[o-v-blockVon:] } // Felder vor dem Teilobjekt
	hinten := func(o int) []byte { return b[o-blockVon:] }
	p := &Spieler{UID: u32(hinten(pUID)), Alter: -1, adresse: a}
	p.Name = l.name(u64(hinten(pRufname)))
	if p.Name == "" {
		vor, nach := l.name(u64(hinten(pVorname))), l.name(u64(hinten(pNachname)))
		p.Name = vor
		if vor != "" && nach != "" {
			p.Name += " "
		}
		p.Name += nach
	}
	if p.Name == "" {
		p.Name = g.text(u64(hinten(pVollname)))
	}
	p.Geboren = alsDatum(u32(hinten(pGeburt)))
	if p.Geboren != 0 && l.heute != 0 {
		p.Alter = alter(p.Geboren, l.heute)
	}
	if n := u64(hinten(pNation)); n != 0 {
		p.Kuerzel, p.Nation = l.name(n+0x28), l.name(n+0x18)
	}
	p.Groesse, p.Wert = vorn(pGroesse)[0], u32(vorn(pWert))
	copy(p.Positionen[:], vorn(pPosition))
	copy(p.Attribute[:], vorn(pAttribute))
	p.Links, p.Rechts = p.Attribute[attrLinks], p.Attribute[attrRechts]

	/* Vertrag und Leihe */
	var stamm uint64
	if c := u64(hinten(pVertrag)); c != 0 {
		var vb [vGroesse]byte
		if g.s.Lies(c, vb[:]) {
			stamm, p.Gehalt = u64(vb[vTeam:]), u32(vb[vGehalt:])
			if d := alsDatum(u32(vb[vEnde:])); d.Jahr() >= 1950 {
				p.Vertrag = d
			}
		}
	}
	team := l.jetzigesTeam(stamm, u64(hinten(pLeihe)))
	hier, besitzer := g.zeiger(team+tVerein), uint64(0)
	if stamm != team {
		besitzer = g.zeiger(stamm + tVerein)
	} else {
		besitzer = hier
	}
	p.Verein = l.vereinName(hier)
	p.Team = l.teams[[2]uint64{a, hier}]
	if besitzer != 0 && besitzer != hier {
		p.Besitzer, p.BesitzerTeam = l.vereinName(besitzer), l.teams[[2]uint64{a, besitzer}]
	}
	if team != 0 {
		if d := g.zeiger(team + tLiga); d != 0 {
			p.Liga = l.name(d + 0x40)
		}
	}
	l.statistik(p, u64(vorn(pStatistik)), u32(hinten(pNummer)))
	return p
}

// name liest einen Text über einen Zeiger. Vor- und Nachnamen teilen sich viele Spieler, deshalb wird gemerkt.
func (l *leser) name(a uint64) string {
	if a == 0 {
		return ""
	}
	if t, ok := l.namen.Load(a); ok {
		return t.(string)
	}
	t := l.g.text(l.g.zeiger(a))
	l.namen.Store(a, t)
	return t
}

func (l *leser) vereinName(a uint64) Verein {
	if a == 0 {
		return Verein{}
	}
	if v, ok := l.verein.Load(a); ok {
		return v.(Verein)
	}
	v := l.g.verein(a)
	l.verein.Store(a, v)
	return v
}

func (g *Spiel) verein(a uint64) Verein {
	if a == 0 {
		return Verein{}
	}
	n := g.text(g.zeiger(a + 0xC8))
	if n == "" {
		n = g.text(g.zeiger(a + 0xC0))
	}
	return Verein{g.zahl(a + 0xC), n}
}

// jetzigesTeam: bei einer laufenden Leihe das Team, bei dem er gerade spielt
func (l *leser) jetzigesTeam(stamm, leihe uint64) uint64 {
	if leihe == 0 || l.g.klassen.leihe == 0 {
		return stamm
	}
	leihe = l.g.zeiger(leihe) // der Zeiger führt zu einer Liste, die laufende Leihe steht vorn
	var b [lGroesse]byte
	if !l.g.s.Lies(leihe, b[:]) || u64(b[:]) != l.g.klassen.leihe {
		return stamm
	}
	von, bis := alsDatum(u32(b[lStart:])), alsDatum(u32(b[lEnde:]))
	if l.heute != 0 && (von != 0 && l.heute < von || bis != 0 && l.heute > bis) {
		return stamm
	}
	if t := u64(b[lTeam:]); t != 0 {
		return t
	}
	return stamm
}

// mannschaften ordnet jedem Spieler seine Mannschaft im Verein zu. fremd: Einträge, die zu keinem gefundenen Spieler passen.
func (g *Spiel) mannschaften() (map[[2]uint64]string, int) {
	m := map[[2]uint64]string{}
	da := make(map[uint64]bool, len(g.spieler))
	for _, p := range g.spieler {
		da[p] = true
	}
	fremd := 0
	for _, t := range g.teams {
		var b [0x48]byte
		if !g.s.Lies(t, b[:]) {
			continue
		}
		von, bis := u64(b[tListe:]), u64(b[tListeEnde:])
		if von == 0 || bis <= von || bis-von > 0x1000 {
			continue
		}
		name := "Erste Mannschaft"
		if art := int(b[tArt]); art < 100 {
			name = "U" + itoa(art)
		} else if u32(b[tNummer:]) != 0 {
			name = "Zweite Mannschaft"
		}
		liste := make([]byte, (bis-von)/8*8)
		if !g.s.Lies(von, liste) {
			continue
		}
		verein := u64(b[tVerein:])
		for i := 0; i < len(liste); i += 8 {
			q := u64(liste[i:])
			switch {
			case q == 0:
			case da[q+lagePlayer]:
				m[[2]uint64{q + lagePlayer, verein}] = name
			case da[q+lageStab]:
				m[[2]uint64{q + lageStab, verein}] = name
			case g.zeiger(q) != g.klassen.virtuell:
				fremd++
			}
		}
	}
	return m, fremd
}

// MeineVereine: alle Vereine, die ein Mensch in diesem Spielstand trainiert
func (g *Spiel) MeineVereine() []Verein {
	var l []Verein
	for _, h := range g.menschen {
		v := g.verein(g.zeiger(g.zeiger(g.zeiger(h+0x80)+0x10) + tVerein))
		if v.Name != "" && !slices.ContainsFunc(l, func(x Verein) bool { return x.UID == v.UID }) {
			l = append(l, v)
		}
	}
	slices.SortStableFunc(l, func(a, b Verein) int { return cmp.Compare(a.Name, b.Name) })
	return l
}
