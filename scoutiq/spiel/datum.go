package spiel

import "time"

// Datum als JJJJMMTT, damit es sich vergleichen lässt. 0 heißt unbekannt.
type Datum int

func (d Datum) Jahr() int { return int(d) / 10000 }

func (d Datum) String() string {
	if d == 0 {
		return ""
	}
	return time.Date(d.Jahr(), time.Month(int(d)/100%100), int(d)%100, 0, 0, 0, 0, time.UTC).Format(time.DateOnly)
}

// alsDatum: untere 16 Bit Tag im Jahr, obere 16 Bit Jahr
func alsDatum(v uint32) Datum {
	tag, jahr := int(v&0xffff), int(v>>16)
	if tag < 1 || tag > 366 || jahr < 1851 || jahr > 2199 {
		return 0
	}
	t := time.Date(jahr, 1, tag, 0, 0, 0, 0, time.UTC)
	return Datum(t.Year()*10000 + int(t.Month())*100 + t.Day())
}

// alter in vollen Jahren
func alter(geb, heute Datum) int {
	a := heute.Jahr() - geb.Jahr()
	if int(heute)%10000 < int(geb)%10000 {
		a--
	}
	return a
}
