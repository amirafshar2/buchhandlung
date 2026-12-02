@echo off
rem Öffnet "Bücher der besonderen Art" im Standardbrowser (Windows).
rem Läuft der Server noch nicht, wird er in einem minimierten Fenster gestartet (Log: app\data\server.log).
rem Die Daten liegen in MySQL - Zugangsdaten in app\data\config.json unter "datenbank".
chcp 65001 >nul
setlocal
cd /d "%~dp0app"
if "%PORT%"=="" set "PORT=3456"
set "URL=http://localhost:%PORT%"

where node >nul 2>nul
if errorlevel 1 goto :keinnode

node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/auth/me').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
if not errorlevel 1 goto :oeffnen

rem MySQL-Treiber (Paket mysql2) beim ersten Start einmalig installieren - braucht Internet
if not exist "node_modules\mysql2" (
  echo Erster Start: MySQL-Treiber wird installiert ^(npm install^) ...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 goto :installfehler
)

for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "VERSION=%%v"
echo Bücher der besonderen Art %VERSION% - Server wird gestartet ...
if not exist data mkdir data
start "Bücher der besonderen Art - Server" /min cmd /c "node server\server.js >> data\server.log 2>&1"

rem Bis zu 10 Sekunden warten, bis der Server antwortet.
node -e "const u='http://127.0.0.1:'+process.env.PORT+'/api/auth/me';let n=0;const t=()=>fetch(u).then(r=>process.exit(r.ok?0:1),()=>++n<50?setTimeout(t,200):process.exit(1));t()"
if errorlevel 1 goto :fehler

:oeffnen
start "" "%URL%"
exit /b 0

:fehler
echo Der Server ist nicht gestartet. Letzte Meldungen aus app\data\server.log:
echo.
node -e "const t=require('fs').readFileSync('data/server.log','utf8').trim().split(/\r?\n/);console.log(t.slice(-6).join('\n'))"
echo.
pause
exit /b 1

:installfehler
echo Installation fehlgeschlagen. Bitte Internetverbindung prüfen und erneut starten.
pause
exit /b 1

:keinnode
echo Node.js wurde nicht gefunden. Bitte von https://nodejs.org installieren, Version 20 oder neuer.
pause
exit /b 1
