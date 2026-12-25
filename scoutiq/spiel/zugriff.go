// Paket spiel liest Spieler aus dem laufenden Football Manager 27. Es liest nur, es schreibt nie in das Spiel.
//
// Der Aufbau im Speicher folgt ScoutIQ 1.6.1 und FMMT 27 (beide GPL-3.0). Der Code ist neu geschrieben.
package spiel

import "encoding/binary"

type Bereich struct {
	Adresse uint64
	Groesse int
}

// Speicher ist der lesende Zugriff auf einen Prozess. In den Tests steht dahinter ein künstliches Spiel.
type Speicher interface {
	Lies(adresse uint64, ziel []byte) bool // alles oder nichts
	Bereiche() []Bereich                   // beschreibbarer, privater Speicher
	Modul() (basis uint64, groesse int, err error)
	PID() int
	Version() string // Dateiversion von fm.exe, leer wenn unbekannt
	Lebt() bool
	Schliesse()
}

// Austauschbar, damit die Tests ein künstliches Spiel unterschieben können
var (
	Laeuft   = laeuft   // ist der Football Manager gestartet?
	Verbinde = verbinde // öffnet das laufende Spiel zum Lesen
	Ordner   = ordner   // Ordner des laufenden Spiels, leer wenn es nicht läuft
)

// Fehler für den Nutzer: was ist los, was kann er tun?
type Fehler struct {
	Text    string   `json:"fehler"`
	Hinweis string   `json:"hinweis,omitempty"`
	Details []string `json:"details,omitempty"`
}

var NichtGestartet = &Fehler{Text: "Football Manager läuft nicht.", Hinweis: "Starte das Spiel, lade deinen Spielstand und versuche es noch einmal."}

func (f *Fehler) Error() string { return f.Text }

func u32(b []byte) uint32 { return binary.LittleEndian.Uint32(b) }
func u64(b []byte) uint64 { return binary.LittleEndian.Uint64(b) }
func u16(b []byte) uint16 { return binary.LittleEndian.Uint16(b) }
