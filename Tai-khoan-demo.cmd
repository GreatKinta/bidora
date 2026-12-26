@echo off
setlocal
cd /d "%~dp0"
echo Chi dung cho Hardhat thu nghiem. KHONG su dung vi that.
echo Tat chia se man hinh truoc khi xem mat khau va khoa vi.
pause
docker compose exec -T app npm run wallets
pause
endlocal
