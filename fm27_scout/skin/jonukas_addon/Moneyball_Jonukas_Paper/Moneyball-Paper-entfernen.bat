@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "$docs = [Environment]::GetFolderPath('MyDocuments');" ^
 "$dst = Join-Path $docs 'Sports Interactive\Football Manager 27\skins\moneyball-paper';" ^
 "if (Test-Path $dst) { Remove-Item -LiteralPath $dst -Recurse -Force; Write-Host 'moneyball-paper entfernt.' } else { Write-Host 'Nichts zu entfernen.' }"
pause
