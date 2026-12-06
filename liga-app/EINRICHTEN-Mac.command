#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "  Node.js fehlt. Bitte zuerst die LTS-Version von https://nodejs.org installieren"
  echo "  und danach diese Datei erneut doppelklicken."
  echo
  open https://nodejs.org
  read -n 1 -s -r -p "  Taste drücken zum Schließen"
  exit 1
fi
node scripts/setup.mjs "$@"
echo
read -n 1 -s -r -p "  Fertig – Taste drücken zum Schließen"
