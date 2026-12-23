#!/bin/sh
# Baut Transferbuero.exe für Windows. Braucht Node und Go: sh bruecke/bauen.sh
set -e
cd "$(dirname "$0")"
node ../bauen.js
cp ../FM27-Transfer.html FM27-Transfer.html
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-H windowsgui" -o Transferbuero.exe .
ls -l Transferbuero.exe
