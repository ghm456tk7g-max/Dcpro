//go:build !windows

package spiel

func laeuft() bool   { return false }
func ordner() string { return "" }
func verbinde() (Speicher, error) {
	return nil, &Fehler{Text: "Das Auslesen geht nur unter Windows.", Hinweis: "Starte ScoutIQ auf dem PC, auf dem Football Manager läuft."}
}
