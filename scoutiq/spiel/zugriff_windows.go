//go:build windows

package spiel

import (
	"errors"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

var (
	kernel     = syscall.NewLazyDLL("kernel32.dll")
	version    = syscall.NewLazyDLL("version.dll")
	readMem    = kernel.NewProc("ReadProcessMemory")
	queryEx    = kernel.NewProc("VirtualQueryEx")
	modFirst   = kernel.NewProc("Module32FirstW")
	modNext    = kernel.NewProc("Module32NextW")
	imageName  = kernel.NewProc("QueryFullProcessImageNameW")
	infoSize   = version.NewProc("GetFileVersionInfoSizeW")
	infoGet    = version.NewProc("GetFileVersionInfoW")
	infoQuery  = version.NewProc("VerQueryValueW")
	spielDatei = "fm.exe"
)

const (
	rechteLesen   = 0x410 // PROCESS_QUERY_INFORMATION | PROCESS_VM_READ
	speicherFest  = 0x1000
	speicherPriv  = 0x20000
	nurSchreibbar = 0x04 | 0x08 | 0x40 | 0x80
	waechter      = 0x100 | 0x01
)

type prozess struct {
	pid    uint32
	handle syscall.Handle
}

func sucheSpiel() (uint32, error) {
	h, e := syscall.CreateToolhelp32Snapshot(syscall.TH32CS_SNAPPROCESS, 0)
	if e != nil {
		return 0, e
	}
	defer syscall.CloseHandle(h)
	p := syscall.ProcessEntry32{}
	p.Size = uint32(unsafe.Sizeof(p))
	for e = syscall.Process32First(h, &p); e == nil; e = syscall.Process32Next(h, &p) {
		if strings.EqualFold(syscall.UTF16ToString(p.ExeFile[:]), spielDatei) {
			return p.ProcessID, nil
		}
	}
	return 0, nil
}

func laeuft() bool { p, e := sucheSpiel(); return e == nil && p != 0 }

func verbinde() (Speicher, error) {
	pid, e := sucheSpiel()
	if e != nil {
		return nil, &Fehler{Text: "Die Liste der laufenden Programme ist nicht lesbar.", Details: []string{e.Error()}}
	}
	if pid == 0 {
		return nil, NichtGestartet
	}
	h, e := syscall.OpenProcess(rechteLesen, false, pid)
	if errors.Is(e, syscall.ERROR_ACCESS_DENIED) {
		return nil, &Fehler{Text: "Windows erlaubt den Zugriff auf Football Manager nicht.", Hinweis: "Läuft das Spiel als Administrator? Dann starte auch ScoutIQ mit Rechtsklick und „Als Administrator ausführen“."}
	}
	if e != nil {
		return nil, &Fehler{Text: "Football Manager lässt sich nicht öffnen.", Hinweis: "Versuche es noch einmal, wenn das Spiel fertig geladen ist.", Details: []string{e.Error()}}
	}
	return &prozess{pid, h}, nil
}

func (p *prozess) PID() int   { return int(p.pid) }
func (p *prozess) Schliesse() { syscall.CloseHandle(p.handle) }
func (p *prozess) Lebt() bool {
	var c uint32
	return syscall.GetExitCodeProcess(p.handle, &c) == nil && c == 259
}

func (p *prozess) Lies(adresse uint64, ziel []byte) bool {
	if len(ziel) == 0 || adresse < 0x10000 {
		return false
	}
	var n uintptr
	r, _, _ := readMem.Call(uintptr(p.handle), uintptr(adresse), uintptr(unsafe.Pointer(&ziel[0])), uintptr(len(ziel)), uintptr(unsafe.Pointer(&n)))
	return r != 0 && n == uintptr(len(ziel))
}

type speicherInfo struct {
	Basis, AllocBasis uintptr
	AllocSchutz       uint32
	Partition         uint16
	_                 uint16
	Groesse           uintptr
	Zustand, Schutz   uint32
	Art               uint32
	_                 uint32
}

func (p *prozess) Bereiche() []Bereich {
	var l []Bereich
	var m speicherInfo
	for a := uintptr(0x10000); a < 0x7fffffffffff; a = m.Basis + m.Groesse {
		r, _, _ := queryEx.Call(uintptr(p.handle), a, uintptr(unsafe.Pointer(&m)), unsafe.Sizeof(m))
		if r == 0 || m.Groesse == 0 {
			break
		}
		if m.Zustand == speicherFest && m.Art == speicherPriv && m.Schutz&nurSchreibbar != 0 && m.Schutz&waechter == 0 {
			l = append(l, Bereich{uint64(m.Basis), int(m.Groesse)})
		}
	}
	return l
}

type modulEintrag struct {
	Groesse, ID, PID, Zaehler, PZaehler uint32
	Basis                               uintptr
	BasisGroesse                        uint32
	Handle                              uintptr
	Name                                [256]uint16
	Pfad                                [260]uint16
}

func (p *prozess) Modul() (uint64, int, error) {
	var h syscall.Handle
	var e error
	for i := 0; i < 20; i++ { // während das Spiel Module lädt, meldet Windows „falsche Länge“
		if h, e = syscall.CreateToolhelp32Snapshot(syscall.TH32CS_SNAPMODULE|syscall.TH32CS_SNAPMODULE32, p.pid); e != syscall.Errno(24) {
			break
		}
	}
	if e != nil {
		return 0, 0, &Fehler{Text: "Die Bestandteile des Spiels sind nicht lesbar.", Hinweis: "Warte, bis das Spiel fertig geladen ist, und versuche es noch einmal.", Details: []string{e.Error()}}
	}
	defer syscall.CloseHandle(h)
	m := modulEintrag{}
	m.Groesse = uint32(unsafe.Sizeof(m))
	r, _, _ := modFirst.Call(uintptr(h), uintptr(unsafe.Pointer(&m)))
	for ; r != 0; r, _, _ = modNext.Call(uintptr(h), uintptr(unsafe.Pointer(&m))) {
		if strings.EqualFold(syscall.UTF16ToString(m.Name[:]), "game_plugin.dll") {
			return uint64(m.Basis), int(m.BasisGroesse), nil
		}
	}
	return 0, 0, &Fehler{Text: "Das Spiel ist noch nicht bereit.", Hinweis: "Warte, bis das Hauptmenü da ist, lade deinen Spielstand und versuche es noch einmal.", Details: []string{"game_plugin.dll nicht geladen"}}
}

// ordner nennt den Ordner des laufenden Spiels, sonst nichts
func ordner() string {
	pid, e := sucheSpiel()
	if e != nil || pid == 0 {
		return ""
	}
	h, e := syscall.OpenProcess(0x1000, false, pid) // PROCESS_QUERY_LIMITED_INFORMATION
	if e != nil {
		return ""
	}
	defer syscall.CloseHandle(h)
	if b := programmDatei(h); b != nil {
		return filepath.Dir(syscall.UTF16ToString(b))
	}
	return ""
}

func programmDatei(h syscall.Handle) []uint16 {
	b := make([]uint16, 32768)
	n := uint32(len(b))
	if r, _, _ := imageName.Call(uintptr(h), 0, uintptr(unsafe.Pointer(&b[0])), uintptr(unsafe.Pointer(&n))); r == 0 {
		return nil
	}
	return b
}

func (p *prozess) Version() string {
	b := programmDatei(p.handle)
	if b == nil {
		return ""
	}
	g, _, _ := infoSize.Call(uintptr(unsafe.Pointer(&b[0])), 0)
	if g == 0 {
		return ""
	}
	d := make([]byte, g)
	if r, _, _ := infoGet.Call(uintptr(unsafe.Pointer(&b[0])), 0, g, uintptr(unsafe.Pointer(&d[0]))); r == 0 {
		return ""
	}
	var z *[13]uint32
	var l uint32
	w, _ := syscall.UTF16PtrFromString(`\`)
	if r, _, _ := infoQuery.Call(uintptr(unsafe.Pointer(&d[0])), uintptr(unsafe.Pointer(w)), uintptr(unsafe.Pointer(&z)), uintptr(unsafe.Pointer(&l))); r == 0 || l < 52 || z[0] != 0xFEEF04BD {
		return ""
	}
	t := func(v uint32) string { return itoa(int(v>>16)) + "." + itoa(int(v&0xffff)) }
	return t(z[2]) + "." + t(z[3])
}
