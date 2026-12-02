@echo off
rem Startet den lokalen Server von "Bücher der besonderen Art" (Windows).
rem Fenster schliessen oder Strg+C beendet den Server.
rem Die Daten liegen in MySQL - Zugangsdaten in app\data\config.json unter "datenbank".
chcp 65001 >nul
setlocal
cd /d "%~dp0app"
if "%PORT%"=="" set "PORT=3456"

where node >nul 2>nul
if errorlevel 1 goto :keinnode

node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/auth/me').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
if not errorlevel 1 goto :laeuftschon

rem MySQL-Treiber (Paket mysql2) beim ersten Start einmalig installieren - braucht Internet
if not exist "node_modules\mysql2" (
  echo Erster Start: MySQL-Treiber wird installiert ^(npm install^) ...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 goto :installfehler
)

for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "VERSION=%%v"
title Bücher der besonderen Art %VERSION% - Server
echo Bücher der besonderen Art %VERSION% - Server startet auf http://localhost:%PORT%
echo Beenden mit Strg+C oder durch Schliessen dieses Fensters.
node server\server.js
pause
exit /b

:laeuftschon
echo Der Shop läuft bereits auf http://localhost:%PORT%
pause
exit /b 0

:installfehler
echo Installation fehlgeschlagen. Bitte Internetverbindung prüfen und erneut starten.
pause
exit /b 1

:keinnode
echo Node.js wurde nicht gefunden. Bitte von https://nodejs.org installieren, Version 20 oder neuer.
pause
exit /b 1
