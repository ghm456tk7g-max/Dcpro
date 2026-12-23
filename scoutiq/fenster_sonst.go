//go:build !windows

package main

import (
	"log"
	"os"
	"path/filepath"
)

func fenster(adresse string) { log.Println("Öffne im Browser:", adresse) }
func ordner(pfad string)     { log.Println("Ordner:", pfad) }
func dokumente() []string    { return []string{filepath.Join(os.Getenv("HOME"), "Documents")} }
func ende(text string)       { log.Fatal(text) }
