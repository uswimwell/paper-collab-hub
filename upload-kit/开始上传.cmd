@echo off
chcp 65001 >/dev/null
cd /d "%~dp0"
node upload-paper.mjs
echo.
pause
