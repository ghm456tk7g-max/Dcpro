#!/bin/sh
# Baut ScoutIQ.exe. Nötig sind Node und Go 1.25 oder neuer, sonst nichts.
set -e
cd "$(dirname "$0")"
node web/bauen.js
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui" -o ScoutIQ.exe .
ls -l ScoutIQ.exe
