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
		if exec.Command(f, "--app="+adresse, "--user-data-dir="+o, "--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--window-size=1440,920").Run() == nil {
			return
		}
	}
	k := exec.Command("rundll32", "url.dll,FileProtocolHandler", adresse)
	k.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	k.Run()
}

func ordner(pfad string) { exec.Command("explorer.exe", pfad).Start() }

func ende(text string) {
	t, _ := syscall.UTF16PtrFromString(text)
	n, _ := syscall.UTF16PtrFromString(name)
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(n)), 0x10)
	os.Exit(1)
}
