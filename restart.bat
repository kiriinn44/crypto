@echo off
cd /d "C:\api-bot"
call pm2 stop all
call pm2 delete all
call pm2 flush
call pm2 start ecosystem.config.js
call pm2 save
call pm2 list
echo.
timeout /t 3 >nul
exit

