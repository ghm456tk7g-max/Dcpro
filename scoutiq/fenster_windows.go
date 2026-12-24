package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

// fenster öffnet ScoutIQ als eigenes Programmfenster und wartet, bis es zu ist. Edge gehört zu Windows, sonst kommt der normale Browser.
func fenster(adresse string) {
	for _, v := range []string{"ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"} {
		f := filepath.Join(os.Getenv(v), "Microsoft", "Edge", "Application", "msedge.exe")
		if _, e := os.Stat(f); os.Getenv(v) == "" || e != nil {
			continue
		}
		o := filepath.Join(os.Getenv("LOCALAPPDATA"), "ScoutIQ 2", "Fenster")
		if os.MkdirAll(o, 0o700) != nil {
			break
		}
		if exec.Command(f, "--app="+adresse, "--user-data-dir="+o, "--no-first-run", "--no-default-browser-check", "--disable-background-mode",
			// Meist liegt das Fenster hinter dem Spiel. Ohne diese drei Schalter bremst der Browser es dort aus, und das Laden von selbst käme nicht voran.
			"--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
			"--window-size=1440,920").Run() == nil {
			return
		}
	}
	k := exec.Command("rundll32", "url.dll,FileProtocolHandler", adresse)
	k.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	k.Run()
}

// dokumente nennt die Ordner, in denen „Dokumente“ liegen kann. Zuerst der, den Windows angibt: Er kann auch auf OneDrive liegen.
func dokumente() []string {
	var l []string
	id := syscall.GUID{Data1: 0xFDD39AD0, Data2: 0x238F, Data3: 0x46AF, Data4: [8]byte{0xAD, 0xB4, 0x6C, 0x85, 0x48, 0x03, 0x69, 0xC7}}
	var p *[1 << 15]uint16
	if r, _, _ := syscall.NewLazyDLL("shell32.dll").NewProc("SHGetKnownFolderPath").Call(uintptr(unsafe.Pointer(&id)), 0, 0, uintptr(unsafe.Pointer(&p))); r == 0 && p != nil {
		n := 0
		for n < len(p) && p[n] != 0 {
			n++
		}
		l = append(l, syscall.UTF16ToString(p[:n]))
		syscall.NewLazyDLL("ole32.dll").NewProc("CoTaskMemFree").Call(uintptr(unsafe.Pointer(p)))
	}
	if h := os.Getenv("USERPROFILE"); h != "" {
		l = append(l, filepath.Join(h, "Documents"), filepath.Join(h, "OneDrive", "Documents"), filepath.Join(h, "OneDrive", "Dokumente"))
	}
	return l
}

func ordner(pfad string) { exec.Command("explorer.exe", pfad).Start() }

func ende(text string) {
	t, _ := syscall.UTF16PtrFromString(text)
	n, _ := syscall.UTF16PtrFromString(name)
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(n)), 0x10)
	os.Exit(1)
}
