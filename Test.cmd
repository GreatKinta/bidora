@echo off
setlocal
cd /d "%~dp0"
docker compose run --rm --no-deps app npm test
if errorlevel 1 goto fail
docker compose run --rm --no-deps app npm run check
if errorlevel 1 goto fail
docker compose run --rm --no-deps app npm run check -- --sepay
if errorlevel 1 goto fail
echo PASS
pause
exit /b 0
:fail
echo FAILED
pause
exit /b 1
