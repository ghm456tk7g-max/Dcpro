//go:build !windows

package main

import "log"

func fenster(adresse string) { log.Println("Öffne im Browser:", adresse) }
func ordner(pfad string)     { log.Println("Ordner:", pfad) }
func ende(text string)       { log.Fatal(text) }
