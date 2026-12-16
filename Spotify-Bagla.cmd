@echo off
cd /d "%~dp0"
chcp 65001 >nul
title Mobile Streamdeck - Spotify
node spotify-login.js
if errorlevel 1 pause
