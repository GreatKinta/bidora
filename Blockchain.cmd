@echo off
cd /d "%~dp0"
docker compose exec app node scripts/explorer.js
if errorlevel 1 pause
