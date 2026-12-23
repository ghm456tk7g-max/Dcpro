//go:build !windows

package main

import (
	"log"
	"os/exec"
)

func versteckt(k *exec.Cmd)  {}
func fenster(adresse string) { log.Println("Öffne im Browser:", adresse) }
func ende(text string)       { log.Fatal(text) }
