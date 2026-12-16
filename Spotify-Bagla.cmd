@echo off
cd /d "%~dp0"
chcp 65001 >nul
title Kumanda - Spotify
node spotify-login.js
if errorlevel 1 pause
