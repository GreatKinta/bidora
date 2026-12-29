@echo off
setlocal
cd /d "%~dp0"
docker info >nul 2>&1
if errorlevel 1 docker desktop start
docker compose up -d --build --wait --wait-timeout 120
if errorlevel 1 (
 echo Khoi dong chua thanh cong. Kiem tra Docker Desktop va cong 3080, 8545, 8025.
 docker compose logs --tail 12 app
 pause
 exit /b 1
)
echo Bidora: http://127.0.0.1:3080
echo Mailpit OTP: http://127.0.0.1:8025
echo Dung Tai-khoan-demo.cmd de xem tai khoan thu nghiem.
start "" "http://127.0.0.1:3080"
endlocal
