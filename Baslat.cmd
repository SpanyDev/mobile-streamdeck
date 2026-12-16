@echo off
cd /d "%~dp0"
chcp 65001 >nul
title Mobile Streamdeck
if not exist "node_modules\obs-websocket-js" (
  call npm.cmd ci --omit=dev
  if errorlevel 1 goto failed
)
node audio-install.js
node server.js
if not errorlevel 1 exit /b
:failed
pause
