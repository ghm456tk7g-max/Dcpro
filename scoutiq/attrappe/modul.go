package attrappe

import "encoding/binary"

// Klasse mit den Lagen ihrer Teilobjekte, so wie Visual C++ sie im Programm ablegt
type klasse struct {
	name  string
	lagen []uint32
}

var klassen = []klasse{
	{".?AVACTUAL_PLAYER@db@@", []uint32{0, 0x10, 0x288, 0x2A0}}, {".?AVACTUAL_PLAYER_AND_NON_PLAYER@db@@", []uint32{0, 0x288, 0x380}}, {".?AVVIRTUAL_PLAYER@db@@", []uint32{0x18, 0}},
	{".?AVLOAN_CONTRACT@db@@", []uint32{0}}, {".?AVHUMAN_NON_PLAYER@db@@", []uint32{0, 0x468}}, {".?AVTRANSFER_MANAGER@@", []uint32{0}}, {".?AVTEAM@db@@", []uint32{0, 0x10}}, {".?AVCLUB@db@@", []uint32{0}},
}

const (
	Basis     = 0x180000000 // feste Ladeadresse, die DLL hat keine Umzugsdaten
	abschnitt = 0x1000
	datenEnde = 0x8000
)

// Modul baut eine gültige, leere DLL mit RTTI. Ergebnis: Datei und die Adressen der Tabellen je Klasse und Lage.
func Modul(zeit, groesse uint32) (datei []byte, tabellen map[string]map[uint32]uint64) {
	le := binary.LittleEndian
	d := make([]byte, datenEnde-abschnitt)
	tabellen = map[string]map[uint32]uint64{}
	typ, col, vt := 0x1100, 0x2800, 0x5000
	for _, k := range klassen {
		copy(d[typ-abschnitt+0x10:], k.name)
		tabellen[k.name] = map[uint32]uint64{}
		for _, l := range k.lagen {
			c := d[col-abschnitt:]
			le.PutUint32(c, 1)
			le.PutUint32(c[4:], l)
			le.PutUint32(c[0xC:], uint32(typ))
			le.PutUint32(c[0x14:], uint32(col))
			le.PutUint64(d[vt-abschnitt:], Basis+uint64(col))
			tabellen[k.name][l] = Basis + uint64(vt) + 8
			col += 0x40
			vt += 0x80
		}
		typ += 0x60
	}
	h := make([]byte, 0x400)
	copy(h, "MZ")
	le.PutUint32(h[0x3C:], 0x80)
	p := h[0x80:]
	copy(p, "PE\x00\x00")
	le.PutUint16(p[4:], 0x8664)
	le.PutUint16(p[6:], 1)
	le.PutUint32(p[8:], zeit)
	le.PutUint16(p[0x14:], 0xF0)
	le.PutUint16(p[0x16:], 0x2022)
	o := p[0x18:]
	le.PutUint16(o, 0x20B)
	le.PutUint32(o[8:], uint32(len(d)))
	le.PutUint64(o[0x18:], Basis)
	le.PutUint32(o[0x20:], 0x1000)
	le.PutUint32(o[0x24:], 0x200)
	le.PutUint16(o[0x28:], 6)
	le.PutUint16(o[0x30:], 6)
	le.PutUint32(o[0x38:], groesse)
	le.PutUint32(o[0x3C:], 0x400)
	le.PutUint16(o[0x44:], 3)
	le.PutUint64(o[0x48:], 0x100000)
	le.PutUint64(o[0x50:], 0x1000)
	le.PutUint64(o[0x58:], 0x100000)
	le.PutUint64(o[0x60:], 0x1000)
	le.PutUint32(o[0x6C:], 16)
	s := o[0xF0:]
	copy(s, ".rdata")
	le.PutUint32(s[8:], groesse-abschnitt)
	le.PutUint32(s[0xC:], abschnitt)
	le.PutUint32(s[0x10:], uint32(len(d)))
	le.PutUint32(s[0x14:], 0x400)
	le.PutUint32(s[0x24:], 0x40000040)
	return append(h, d...), tabellen
}
