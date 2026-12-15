@echo off
chcp 65001 >nul
rem Moneyball-Aufsatz fuer Jonukas Paper einrichten. FM27 vorher schliessen.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "$ErrorActionPreference='Stop';" ^
 "$here = '%~dp0';" ^
 "$docs = [Environment]::GetFolderPath('MyDocuments');" ^
 "$skins = Join-Path $docs 'Sports Interactive\Football Manager 27\skins';" ^
 "$src = Join-Path $skins 'jonukas-paper';" ^
 "$dst = Join-Path $skins 'moneyball-paper';" ^
 "if (-not (Test-Path (Join-Path $src 'skin.json'))) { Write-Host ('Jonukas Paper nicht gefunden unter ' + $src + '. Bitte zuerst den Jonukas Skin installieren.'); exit 1 };" ^
 "if (Test-Path $dst) { Remove-Item -LiteralPath $dst -Recurse -Force };" ^
 "Copy-Item -LiteralPath $src -Destination $dst -Recurse;" ^
 "$meta = Get-Content -LiteralPath (Join-Path $dst 'skin.json') -Raw -Encoding UTF8 | ConvertFrom-Json;" ^
 "$sheet = Join-Path $dst @($meta.Sheets)[0];" ^
 "$add = Get-Content -LiteralPath (Join-Path $here 'moneyball-paper.uss') -Raw -Encoding UTF8;" ^
 "$enc = New-Object System.Text.UTF8Encoding $false;" ^
 "[IO.File]::AppendAllText($sheet, [Environment]::NewLine + $add, $enc);" ^
 "$meta.Name = 'Jonukas Paper + Moneyball';" ^
 "[IO.File]::WriteAllText((Join-Path $dst 'skin.json'), ($meta | ConvertTo-Json), $enc);" ^
 "Write-Host ('Fertig: ' + $dst); Write-Host 'In FM27 unter Einstellungen den Skin Jonukas Paper + Moneyball waehlen.'"
pause
