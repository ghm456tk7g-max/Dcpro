package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

func versteckt(k *exec.Cmd) { k.SysProcAttr = &syscall.SysProcAttr{HideWindow: true} }

/* Öffnet Edge als eigenes Programmfenster und wartet, bis es zu ist. Ohne Edge: Standardbrowser */
func fenster(adresse string) {
	for _, v := range []string{"ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"} {
		f := filepath.Join(os.Getenv(v), "Microsoft", "Edge", "Application", "msedge.exe")
		if _, e := os.Stat(f); os.Getenv(v) == "" || e != nil {
			continue
		}
		o := filepath.Join(os.Getenv("LOCALAPPDATA"), "FM27 Transferbuero", "Fenster")
		if os.MkdirAll(o, 0o700) != nil {
			break
		}
		k := exec.Command(f, "--app="+adresse, "--user-data-dir="+o, "--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--window-size=1360,900")
		if k.Run() == nil {
			return
		}
	}
	k := exec.Command("rundll32", "url.dll,FileProtocolHandler", adresse)
	versteckt(k)
	k.Run()
}

func ende(text string) {
	t, _ := syscall.UTF16PtrFromString(text)
	n, _ := syscall.UTF16PtrFromString(name)
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(n)), 0x10)
	os.Exit(1)
}
