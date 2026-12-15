@echo off
setlocal EnableExtensions DisableDelayedExpansion
title DartTrainer - automatischer Build
cd /d "%~dp0"

rem ==========================================================================
rem  DartTrainer - Build per Doppelklick
rem  - laedt eine portable Python-Version (keine Installation, keine Registry)
rem  - installiert alle Bibliotheken, entpackt den eingebetteten Programmcode
rem  - baut DartTrainer.exe, testet sie und raeumt danach auf
rem  Aufruf:  Build_DartTrainer.bat          normaler Build
rem           Build_DartTrainer.bat clean    Werkzeug-Cache komplett loeschen
rem ==========================================================================

set "APPVERSION=__APPVERSION__"
set "PYVER=3.13.12"
set "PYURL=https://api.nuget.org/v3-flatcontainer/python/%PYVER%/python.%PYVER%.nupkg"
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "CACHE=%LOCALAPPDATA%\DartTrainerBuild"
set "PYDIR=%CACHE%\python-%PYVER%"
set "PY=%PYDIR%\tools\python.exe"
set "WORK=%ROOT%\_build_temp"
set "DT_BAT=%~f0"
set "PIP_CACHE_DIR=%CACHE%\pip-cache"
set "PIP_DISABLE_PIP_VERSION_CHECK=1"
set "PYTHONNOUSERSITE=1"
set "PYTHONPATH="
set "CI_MODE="
if /i "%~1"=="--ci" set "CI_MODE=1"
if /i "%~1"=="clean" goto :clean

echo.
echo  ==========================================================
echo     DartTrainer %APPVERSION%  -  automatischer Build
echo  ==========================================================
echo   Zielordner : %ROOT%
echo   Werkzeuge  : %CACHE%
echo.

if /i not "%PROCESSOR_ARCHITECTURE%"=="AMD64" if not defined PROCESSOR_ARCHITEW6432 echo [Hinweis] Kein 64-Bit-Windows erkannt - der Build benoetigt Windows 10/11 64 Bit.

tasklist /FI "IMAGENAME eq DartTrainer.exe" 2>nul | find /i "DartTrainer.exe" >nul
if not errorlevel 1 goto :running

rem --------------------------------------------------------------------------
echo [1/6] Portable Python %PYVER% pruefen ...
if exist "%PY%" goto :python_ok
if not exist "%CACHE%" mkdir "%CACHE%"
set "DT_URL=%PYURL%"
set "DT_OUT=%CACHE%\python-%PYVER%.zip"
echo       Lade Python herunter (ca. 15 MB, einmalig) ...
call :download
if errorlevel 1 goto :fail_download
echo       Entpacke ...
set "DT_ZIP=%DT_OUT%"
set "DT_DEST=%PYDIR%"
call :unzip
if errorlevel 1 goto :fail
del /q "%DT_OUT%" >nul 2>&1
if not exist "%PY%" goto :fail
:python_ok
"%PY%" -c "import sys; print('       Python', sys.version.split()[0], 'bereit')"
if errorlevel 1 goto :fail

"%PY%" -m pip --version >nul 2>&1
if not errorlevel 1 goto :pip_ok
echo       Richte pip ein ...
"%PY%" -m ensurepip --upgrade
if errorlevel 1 goto :fail
:pip_ok

rem --------------------------------------------------------------------------
echo [2/6] Programmcode entpacken ...
if exist "%WORK%" rmdir /s /q "%WORK%"
mkdir "%WORK%"
if errorlevel 1 goto :fail
set "DT_ZIP=%WORK%\src.zip"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $l = Get-Content -LiteralPath $env:DT_BAT; $i = [Array]::IndexOf($l, '::__PAYLOAD__'); if ($i -lt 0) { throw 'Payload nicht gefunden' }; $b = [Convert]::FromBase64String(($l[($i+1)..($l.Count-1)] -join '')); [IO.File]::WriteAllBytes($env:DT_ZIP, $b)"
if errorlevel 1 goto :fail
set "DT_DEST=%WORK%\src"
call :unzip
if errorlevel 1 goto :fail
if not exist "%WORK%\src\main.py" goto :fail

rem --------------------------------------------------------------------------
echo [3/6] Bibliotheken installieren (beim ersten Mal einige Minuten) ...
"%PY%" -m pip install --no-warn-script-location --prefer-binary -q -r "%WORK%\src\requirements.txt"
if errorlevel 1 goto :fail_pip

rem --------------------------------------------------------------------------
echo [4/6] DartTrainer.exe kompilieren (PyInstaller, 1-3 Minuten) ...
"%PY%" -m PyInstaller --noconfirm --clean --log-level WARN --onefile --windowed ^
  --name DartTrainer ^
  --icon "%WORK%\src\assets\darttrainer.ico" ^
  --add-data "%WORK%\src\assets;assets" ^
  --paths "%WORK%\src" ^
  --hidden-import comtypes.persist ^
  --exclude-module tkinter ^
  --distpath "%WORK%\dist" --workpath "%WORK%\build" --specpath "%WORK%" ^
  "%WORK%\src\main.py"
if errorlevel 1 goto :fail
if not exist "%WORK%\dist\DartTrainer.exe" goto :fail

rem --------------------------------------------------------------------------
echo [5/6] Selbsttest der neuen EXE ...
start "" /wait "%WORK%\dist\DartTrainer.exe" --selftest
if errorlevel 1 goto :selftest_failed
echo       Selbsttest bestanden.
goto :install

:selftest_failed
echo.
echo [WARNUNG] Der Selbsttest der EXE ist fehlgeschlagen. Protokoll:
echo ----------------------------------------------------------------
type "%WORK%\dist\DartTrainer.log"
echo ----------------------------------------------------------------
if defined CI_MODE goto :fail
echo Die EXE wird trotzdem bereitgestellt. Bitte das Protokoll oben an den Entwickler schicken.

rem --------------------------------------------------------------------------
:install
echo [6/6] EXE bereitstellen und aufraeumen ...
set /a TRIES=0
:copy_retry
copy /y "%WORK%\dist\DartTrainer.exe" "%ROOT%\DartTrainer.exe" >nul 2>&1
if not errorlevel 1 goto :copied
set /a TRIES+=1
if %TRIES% geq 5 goto :fail_copy
rem Virenscanner pruefen neue EXE-Dateien oft kurz - etwas warten
ping -n 3 127.0.0.1 >nul
goto :copy_retry
:copied
if defined CI_MODE copy /y "%WORK%\dist\DartTrainer.log" "%ROOT%\selftest.log" >nul 2>&1
rem Aufraeumen - Virenscanner/Windows halten frische Dateien manchmal kurz fest, daher mehrere Versuche
set /a TRIES=0
:cleanup_retry
if exist "%WORK%" rmdir /s /q "%WORK%" >nul 2>&1
if not exist "%WORK%" goto :cleaned
set /a TRIES+=1
if %TRIES% geq 10 goto :cleanup_warn
ping -n 3 127.0.0.1 >nul
goto :cleanup_retry
:cleanup_warn
echo [Hinweis] Der Ordner _build_temp ist noch gesperrt und kann spaeter von Hand geloescht werden.
if defined CI_MODE goto :fail
:cleaned

echo.
echo  ==========================================================
echo   FERTIG!  %ROOT%\DartTrainer.exe
echo  ==========================================================
echo   Die Datenbank DartTrainer.db entsteht beim ersten Start
echo   direkt neben der EXE und bleibt bei jedem neuen Build erhalten.
echo.
if not defined CI_MODE pause
exit /b 0

rem ==========================================================================
:download
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri $env:DT_URL -OutFile $env:DT_OUT"
if not errorlevel 1 exit /b 0
echo       PowerShell-Download fehlgeschlagen, versuche curl ...
curl.exe -L --fail --retry 3 -o "%DT_OUT%" "%DT_URL%"
exit /b %errorlevel%

:unzip
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath $env:DT_ZIP -DestinationPath $env:DT_DEST -Force"
exit /b %errorlevel%

:clean
echo Loesche Werkzeug-Cache %CACHE% ...
if exist "%CACHE%" rmdir /s /q "%CACHE%"
if exist "%WORK%" rmdir /s /q "%WORK%"
echo Erledigt.
if not defined CI_MODE pause
exit /b 0

:running
echo [FEHLER] DartTrainer.exe laeuft gerade. Bitte das Programm schliessen und den Build neu starten.
goto :end_fail

:fail_download
echo [FEHLER] Download fehlgeschlagen. Bitte Internetverbindung pruefen und erneut starten.
goto :end_fail

:fail_pip
echo [FEHLER] Installation der Bibliotheken fehlgeschlagen (Internetverbindung?).
echo          Tipp: "Build_DartTrainer.bat clean" ausfuehren und danach neu bauen.
goto :end_fail

:fail_copy
echo [FEHLER] Konnte DartTrainer.exe nicht in den Zielordner kopieren (Datei gesperrt?).
echo          Die fertige EXE liegt noch unter: %WORK%\dist\DartTrainer.exe
goto :end_fail

:fail
echo.
echo [FEHLER] Der Build wurde abgebrochen. Die Meldungen oben zeigen die Ursache.

:end_fail
echo.
if not defined CI_MODE pause
exit /b 1

rem ==========================================================================
rem  Ab hier folgt der eingebettete Programmcode (ZIP, Base64). Nicht veraendern.
rem ==========================================================================
