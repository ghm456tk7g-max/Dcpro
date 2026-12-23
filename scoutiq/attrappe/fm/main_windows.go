// Ein künstliches fm.exe für Tests unter Wine: lädt eine selbst gebaute game_plugin.dll und legt erfundene Spieler in den Speicher.
package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"

	"scoutiq/attrappe"
)

func main() {
	w, e := attrappe.Lade(os.Args[1])
	muss(e)
	if len(os.Args) > 2 && os.Args[2] == "fremd" {
		w.Zeit = 0x70000000
	}
	a := w.Baue()
	x, _ := os.Executable()
	dll := filepath.Join(filepath.Dir(x), "game_plugin.dll")
	muss(os.WriteFile(dll, a.DLL, 0o600))
	k := syscall.NewLazyDLL("kernel32.dll")
	n, _ := syscall.UTF16PtrFromString(dll)
	if h, _, e := k.NewProc("LoadLibraryExW").Call(uintptr(unsafe.Pointer(n)), 0, 1); h != attrappe.Basis {
		muss(fmt.Errorf("DLL liegt bei %x: %v", h, e))
	}
	alloc := k.NewProc("VirtualAlloc")
	for adr, d := range a.Stuecke {
		r, _, e := alloc.Call(uintptr(adr), uintptr(len(d)), 0x3000, 4)
		if r != uintptr(adr) {
			muss(fmt.Errorf("Speicher bei %x: %v", adr, e))
		}
		copy(unsafe.Slice((*byte)(unsafe.Pointer(r)), len(d)), d)
		clear(d) // sonst stünde jeder Spieler zweimal im Speicher
	}
	uhr := a.UhrFeld()
	a.Stuecke = nil
	fmt.Println("bereit")
	for { // eine Datei neben dem Programm stellt die Uhr im Spiel
		time.Sleep(300 * time.Millisecond)
		if t, e := os.ReadFile(filepath.Join(filepath.Dir(x), "datum.txt")); e == nil {
			*(*uint32)(unsafe.Pointer(uintptr(uhr))) = attrappe.Datum(strings.TrimSpace(string(t)))
		}
	}
}

func muss(e error) {
	if e != nil {
		fmt.Println("Fehler:", e)
		os.Exit(1)
	}
}
