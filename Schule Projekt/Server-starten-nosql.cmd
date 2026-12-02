@echo off
rem Startet "Bücher der besonderen Art" OHNE MySQL (nur Windows).
rem Alle Funktionen sind dabei: Shop, Kundenkonten, Bestellungen, Bewertungen, Merkliste,
rem Autorenkonten und -anfragen, Admin-Bereich, Demo-Postfach.
rem Die Daten liegen in der Datei app\data\test.sqlite (eingebautes SQLite von Node.js) -
rem dieselben Inhalte wie beim Testen. Kein MySQL, kein npm install, kein Internet nötig.
rem Ist Node.js zu alt für SQLite (vor Version 22.13), speichert der Shop in JSON-Dateien in app\data.
rem Beenden: das Fenster "Bücher der besonderen Art - Server (ohne MySQL)" schliessen.
chcp 65001 >nul
setlocal
cd /d "%~dp0app"
if "%PORT%"=="" set "PORT=3456"
set "URL=http://localhost:%PORT%"

where node >nul 2>nul
if errorlevel 1 goto :keinnode

rem Läuft schon ein Server auf dem Port? Dann nur den Browser öffnen.
node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/info').then(r=>r.json()).then(i=>{console.log('Der Shop läuft bereits (Datenbank: '+i.datenbank+').');process.exit(0)},()=>process.exit(1))"
if not errorlevel 1 goto :oeffnen

rem Speicherart wählen: SQLite, wenn Node.js es mitbringt - sonst JSON-Dateien
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
  set "BDA_DB=json"
  set "ART=JSON-Dateien in app\data"
) else (
  set "BDA_DB=sqlite"
  set "ART=SQLite-Datei app\data\test.sqlite"
)

for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "VERSION=%%v"
echo Bücher der besonderen Art %VERSION% - Server wird ohne MySQL gestartet ...
echo Daten: %ART%
if not exist data mkdir data
start "Bücher der besonderen Art - Server (ohne MySQL)" cmd /k "node server\server.js"

rem Bis zu 15 Sekunden warten, bis der Server antwortet.
node -e "const u='http://127.0.0.1:'+process.env.PORT+'/api/auth/me';let n=0;const t=()=>fetch(u).then(r=>process.exit(r.ok?0:1),()=>++n<75?setTimeout(t,200):process.exit(1));t()"
if errorlevel 1 goto :fehler

:oeffnen
start "" "%URL%"
echo Der Shop ist geöffnet: %URL%
echo Zum Beenden das Server-Fenster schliessen.
timeout /t 5 >nul
exit /b 0

:fehler
echo.
echo Der Server ist nicht gestartet. Die Fehlermeldung steht im Fenster
echo "Bücher der besonderen Art - Server (ohne MySQL)".
echo Häufige Ursache: Port %PORT% ist belegt - dann läuft der Shop vermutlich schon in einem anderen Fenster.
echo.
pause
exit /b 1

:keinnode
echo Node.js wurde nicht gefunden. Bitte von https://nodejs.org installieren, Version 22 oder neuer.
pause
exit /b 1
