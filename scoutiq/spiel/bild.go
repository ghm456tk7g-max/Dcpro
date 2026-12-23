package spiel

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"strconv"
)

func itoa(i int) string { return strconv.Itoa(i) }

// bild ist eine Kopie des Spielmoduls im Speicher. Darin stehen die Namen aller Klassen (RTTI von Visual C++).
type bild struct {
	basis uint64
	d     []byte
	build string
}

func ladeBild(s Speicher) (*bild, error) {
	basis, n, e := s.Modul()
	if e != nil {
		return nil, e
	}
	kaputt := &Fehler{Text: "Das Spielmodul ist nicht lesbar.", Hinweis: "Starte Football Manager neu und versuche es noch einmal."}
	kopf := make([]byte, 0x1000)
	if n < len(kopf) || !s.Lies(basis, kopf) || string(kopf[:2]) != "MZ" {
		return nil, kaputt
	}
	pe := int(u32(kopf[0x3C:]))
	if pe < 0 || pe > 0xF00 || string(kopf[pe:pe+4]) != "PE\x00\x00" {
		return nil, kaputt
	}
	b := &bild{basis: basis, d: make([]byte, n), build: fmt.Sprintf("%08X-%08X", u32(kopf[pe+8:]), u32(kopf[pe+0x50:]))}
	const stueck = 16 << 20
	for a := 0; a < n; a += stueck {
		z := b.d[a:min(a+stueck, n)]
		if s.Lies(basis+uint64(a), z) {
			continue
		}
		for i := 0; i < len(z); i += 0x1000 { // einzelne Seiten können gesperrt sein, sie bleiben leer
			q := z[i:min(i+0x1000, len(z))]
			if !s.Lies(basis+uint64(a+i), q) {
				clear(q)
			}
		}
	}
	return b, nil
}

// tabellen sucht die Funktionstabellen einer Klasse. Ergebnis: Adresse der Tabelle → Lage des Teilobjekts.
func (b *bild) tabellen(klasse string) map[uint64]uint32 {
	t := map[uint64]uint32{}
	suche := func(muster []byte, schritt int, f func(int)) {
		for a := 0; ; {
			i := bytes.Index(b.d[a:], muster)
			if i < 0 {
				return
			}
			if (a+i)%schritt == 0 {
				f(a + i)
			}
			a += i + 1
		}
	}
	name := bytes.Index(b.d, append([]byte(klasse), 0))
	if name < 0x10 {
		return t
	}
	suche(binary.LittleEndian.AppendUint32(nil, uint32(name-0x10)), 4, func(i int) {
		col := i - 0xC
		if col < 0 || u32(b.d[col:]) != 1 {
			return
		}
		suche(binary.LittleEndian.AppendUint64(nil, b.basis+uint64(col)), 8, func(j int) { t[b.basis+uint64(j)+8] = u32(b.d[col+4:]) })
	})
	return t
}

// tabelle liefert die Tabelle des Teilobjekts an der Stelle lage, bei mehreren die mit der kleinsten Adresse. lage < 0: egal.
func (b *bild) tabelle(klasse string, lage int) uint64 {
	var r uint64
	for a, l := range b.tabellen(klasse) {
		if (lage < 0 || l == uint32(lage)) && (r == 0 || a < r) {
			r = a
		}
	}
	return r
}
