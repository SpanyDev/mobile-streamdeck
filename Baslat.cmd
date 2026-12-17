@echo off
cd /d "%~dp0"
chcp 65001 >nul
title Mobile Streamdeck
where node >nul 2>nul || (echo Node.js 22+ : https://nodejs.org & pause & exit /b 1)
if not exist "node_modules\obs-websocket-js" (
  call npm.cmd ci --omit=dev
  if errorlevel 1 goto failed
)
rem "Baslat.cmd console" keeps the old console window with the QR code.
if /i "%~1"=="console" goto console
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0tray.ps1"
exit /b
:console
node audio-install.js
node server.js
if not errorlevel 1 exit /b
:failed
pause
