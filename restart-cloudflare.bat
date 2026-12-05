@echo off
:: SUWEGI - Restart Cloudflared Service (Auto Admin)
:: Klik kanan > Run as Administrator, atau double-click aja (nanti minta Admin sendiri)

:: Minta Admin otomatis kalau belum Admin
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo Minta izin Administrator dulu...
    powershell -Command "Start-Process '%~f0' -Verb RunAs"
    exit
)

echo.
echo === Restart Cloudflared agent ===
net stop cloudflared
timeout /t 3 /nobreak >nul
net start cloudflared
timeout /t 5 /nobreak >nul
echo.
echo === Status sekarang ===
sc query cloudflared | findstr STATE
echo.
echo Selesai, tunggu 10 detik baru refresh suwegi.my.id
pause