package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

/* Der Holer spricht mit ScoutIQ: läuft es schon, wird es benutzt. Sonst wird es ohne Fenster gestartet und danach wieder beendet. */
type stand struct {
	Laeuft  bool     `json:"laeuft"`
	Text    string   `json:"text"`
	Anteil  float64  `json:"anteil"` // 0 bis 1, -1 = unbekannt
	Fertig  bool     `json:"fertig"`
	Fehler  string   `json:"fehler,omitempty"`
	Hinweis string   `json:"hinweis,omitempty"`
	Details []string `json:"details,omitempty"`
}

type holer struct {
	ordner string
	mu     sync.Mutex
	s      stand
	daten  []byte
}

type meldung struct {
	text, hinweis string
	details       []string
}

func (m *meldung) Error() string { return m.text }

func (h *holer) laeuft() bool { h.mu.Lock(); defer h.mu.Unlock(); return h.s.Laeuft }
func (h *holer) zeig() stand  { h.mu.Lock(); defer h.mu.Unlock(); return h.s }
func (h *holer) nimm() []byte {
	h.mu.Lock()
	defer h.mu.Unlock()
	d := h.daten
	h.daten, h.s.Fertig = nil, false
	return d
}
func (h *holer) sag(text string, anteil float64) {
	h.mu.Lock()
	h.s.Text, h.s.Anteil = text, anteil
	h.mu.Unlock()
}
func (h *holer) start() bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.s.Laeuft {
		return false
	}
	h.s, h.daten = stand{Laeuft: true, Text: "Suche ScoutIQ", Anteil: -1}, nil
	go func() {
		c, stop := context.WithTimeout(context.Background(), 10*time.Minute)
		defer stop()
		d, e := h.hole(c)
		h.mu.Lock()
		defer h.mu.Unlock()
		h.s = stand{Fertig: e == nil}
		h.daten = d
		if e != nil {
			h.s.Fehler = e.Error()
			var m *meldung
			if errors.As(e, &m) {
				h.s.Hinweis, h.s.Details = m.hinweis, m.details
			} else if errors.Is(e, context.DeadlineExceeded) {
				h.s.Fehler, h.s.Hinweis = "Das Laden hat zu lange gedauert.", "Starte ScoutIQ und das Spiel neu und versuche es noch einmal."
			}
		}
	}()
	return true
}

/* ---------- ScoutIQ finden ---------- */
type sitzung struct {
	Port    int    `json:"port"`
	Token   string `json:"token"`
	Version string `json:"version"`
}

var draht = &http.Client{Transport: &http.Transport{Proxy: nil}}

func (h *holer) ablagen() []string {
	l := []string{filepath.Join(h.ordner, "ScoutIQ-Daten")}
	if f := h.exe(); f != "" {
		l = append(l, filepath.Join(filepath.Dir(f), "ScoutIQ-Daten"))
	}
	if x := os.Getenv("LOCALAPPDATA"); x != "" {
		l = append(l, filepath.Join(x, "ScoutIQ FM27"))
	}
	return l
}

/* Nur im eigenen Ordner und eine Ebene darunter suchen, damit nie ein fremdes Programm gestartet wird */
func (h *holer) exe() string {
	var l []string
	for _, m := range []string{"*", filepath.Join("*", "*")} {
		f, _ := filepath.Glob(filepath.Join(h.ordner, m))
		for _, x := range f {
			if n := strings.ToLower(filepath.Base(x)); strings.Contains(n, "scoutiq") && strings.HasSuffix(n, ".exe") {
				l = append(l, x)
			}
		}
		if len(l) > 0 {
			break
		}
	}
	sort.Slice(l, func(a, b int) bool { return zeitVon(l[a]).After(zeitVon(l[b])) })
	if len(l) == 0 {
		return ""
	}
	return l[0]
}
func zeitVon(f string) time.Time {
	if s, e := os.Stat(f); e == nil {
		return s.ModTime()
	}
	return time.Time{}
}

func (h *holer) offene(c context.Context) *sitzung {
	for _, o := range h.ablagen() {
		b, e := os.ReadFile(filepath.Join(o, "instance.json"))
		var s sitzung
		if e != nil || json.Unmarshal(b, &s) != nil || s.Port <= 0 || s.Port > 65535 || s.Token == "" {
			continue
		}
		/* erst fragen, wer dort antwortet, dann den Schlüssel schicken */
		var p struct{ App string }
		k, stop := context.WithTimeout(c, 3*time.Second)
		e = (&sitzung{Port: s.Port}).frag(k, "GET", "ping", nil, &p)
		stop()
		if e == nil && p.App == "scoutiq-fm27" {
			return &s
		}
	}
	return nil
}

func (s *sitzung) frag(c context.Context, art, was string, hin, her any) error {
	var b io.Reader
	if hin != nil {
		j, _ := json.Marshal(hin)
		b = bytes.NewReader(j)
	}
	r, e := http.NewRequestWithContext(c, art, fmt.Sprintf("http://127.0.0.1:%d/api/%s", s.Port, was), b)
	if e != nil {
		return e
	}
	if s.Token != "" {
		r.Header.Set("X-ScoutIQ-Token", s.Token)
	}
	r.Header.Set("Content-Type", "application/json")
	a, e := draht.Do(r)
	if e != nil {
		if c.Err() != nil {
			return c.Err()
		}
		return &meldung{text: "ScoutIQ antwortet nicht mehr.", hinweis: "Lade noch einmal. Hilft das nicht, starte ScoutIQ neu."}
	}
	defer a.Body.Close()
	if a.StatusCode >= 300 {
		var f struct{ Problem *problem }
		if json.NewDecoder(io.LimitReader(a.Body, 1<<20)).Decode(&f) == nil && f.Problem != nil {
			m := f.Problem.meldung()
			m.details = append(m.details, fmt.Sprint("Status ", a.StatusCode))
			return m
		}
		return &meldung{text: fmt.Sprint("ScoutIQ meldet den Fehler ", a.StatusCode, ".")}
	}
	if roh, ok := her.(*[]byte); ok {
		*roh, e = io.ReadAll(a.Body)
		return e
	}
	if her == nil {
		return nil
	}
	return json.NewDecoder(a.Body).Decode(her)
}

type problem struct {
	Code    string   `json:"code"`
	Message string   `json:"message"`
	Hint    string   `json:"hint"`
	Details []string `json:"details"`
}

func (p *problem) meldung() *meldung {
	return &meldung{text: p.Message, hinweis: strings.ReplaceAll(p.Hint, "Aus Spiel laden", "Aus dem Spiel laden"), details: p.Details}
}

/* ---------- Ablauf ---------- */
func (h *holer) hole(c context.Context) ([]byte, error) {
	s := h.offene(c)
	if s == nil {
		f := h.exe()
		if f == "" {
			return nil, &meldung{text: "ScoutIQ läuft nicht und liegt nicht im selben Ordner.", hinweis: "Lege ScoutIQ_FM27.exe neben Transferbuero.exe oder starte ScoutIQ von Hand. Danach lade noch einmal."}
		}
		h.sag("Starte ScoutIQ", -1)
		k := exec.Command(f, "-headless")
		k.Dir = filepath.Dir(f)
		versteckt(k)
		if e := k.Start(); e != nil {
			return nil, &meldung{text: "ScoutIQ lässt sich nicht starten.", hinweis: "Starte ScoutIQ einmal von Hand und lade dann noch einmal.", details: []string{e.Error()}}
		}
		weg := make(chan struct{})
		go func() { k.Wait(); close(weg) }()
		/* Danach wieder beenden, sonst öffnet sich ScoutIQ später nicht mehr mit Fenster */
		defer func() {
			if s != nil {
				q, stop := context.WithTimeout(context.Background(), 3*time.Second)
				s.frag(q, "POST", "quit", map[string]any{}, nil)
				stop()
			}
			select {
			case <-weg:
			case <-time.After(4 * time.Second):
				k.Process.Kill()
			}
		}()
		for i := 0; s == nil && i < 100; i++ {
			select {
			case <-c.Done():
				return nil, c.Err()
			case <-weg:
				return nil, &meldung{text: "ScoutIQ hat sich gleich wieder beendet.", hinweis: "Starte ScoutIQ einmal von Hand und schau, welche Meldung erscheint."}
			case <-time.After(250 * time.Millisecond):
			}
			s = h.offene(c)
		}
		if s == nil {
			return nil, &meldung{text: "ScoutIQ antwortet nicht.", hinweis: "Starte ScoutIQ einmal von Hand und lade dann noch einmal."}
		}
	}
	h.sag("Verbinde mit dem Spiel", -1)
	e := s.frag(c, "POST", "load", map[string]any{"scope": "competitive", "rescan": true}, nil)
	var m *meldung
	if e != nil && !(errors.As(e, &m) && len(m.details) > 0 && m.details[len(m.details)-1] == "Status 409") { // 409: ScoutIQ lädt gerade schon, dann nur warten
		return nil, e
	}
	for {
		select {
		case <-c.Done():
			return nil, c.Err()
		case <-time.After(300 * time.Millisecond):
		}
		var f struct {
			Running     bool
			Label       string
			Done, Total float64
		}
		if e := s.frag(c, "GET", "progress", nil, &f); e != nil {
			return nil, e
		}
		if !f.Running {
			break
		}
		a := -1.
		if f.Total > 0 {
			a = min(1, f.Done/f.Total)
		}
		if f.Label == "" {
			f.Label = "Lese das Spiel"
		}
		h.sag(f.Label, a)
	}
	var st struct {
		LastError *problem `json:"last_error"`
	}
	if e := s.frag(c, "GET", "status", nil, &st); e != nil {
		return nil, e
	}
	if st.LastError != nil {
		return nil, st.LastError.meldung()
	}
	h.sag("Übernehme die Spieler", -1)
	var sp []byte
	if e := s.frag(c, "GET", "players", nil, &sp); e != nil {
		return nil, e
	}
	/* Der Umrechnungskurs steht in den Einstellungen von ScoutIQ. Fehlt er, gilt dessen Startwert */
	var ein struct {
		EurRate json.Number `json:"eurRate"`
	}
	kurs := 1.15
	if s.frag(c, "GET", "doc/settings", nil, &ein) == nil {
		if x, e := ein.EurRate.Float64(); e == nil && x > 0 {
			kurs = x
		}
	}
	if !json.Valid(sp) {
		return nil, &meldung{text: "ScoutIQ hat unvollständige Daten geliefert.", hinweis: "Lade noch einmal."}
	}
	return fmt.Appendf(nil, `{"quelle":"ScoutIQ","version":%q,"eurRate":%g,"daten":%s}`, s.Version, kurs, sp), nil
}
