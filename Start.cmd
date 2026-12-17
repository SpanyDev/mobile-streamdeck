@echo off
cd /d "%~dp0"
title Mobile Streamdeck
where node >nul 2>nul || (echo Node.js 22 or newer is required: https://nodejs.org & pause & exit /b 1)
if not exist "node_modules\obs-websocket-js" (
  call npm.cmd ci --omit=dev || (pause & exit /b 1)
)
if /i "%~1"=="console" (
  chcp 65001 >nul
  node src\audio-install.js && node src\server.js
  if errorlevel 1 pause
  exit /b
)
start "" powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0src\tray.ps1"
