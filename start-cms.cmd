@echo off
chcp 65001 >nul
cd /d "%~dp0"
title FLORA CMS

echo.
echo   正在启动 FLORA CMS 本地服务…
echo   后台地址：http://localhost:4173/#/admin
echo.

start "FLORA CMS Server" /min cmd /c "npm start"
timeout /t 3 /nobreak >nul
start "" "http://localhost:4173/#/admin"
exit
