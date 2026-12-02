@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js fehlt. Bitte zuerst die LTS-Version von https://nodejs.org installieren
  echo   und danach diese Datei erneut doppelklicken.
  echo.
  start https://nodejs.org
  pause
  exit /b 1
)
node scripts\setup.mjs %*
echo.
pause
