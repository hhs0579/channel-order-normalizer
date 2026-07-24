@echo off
cd /d "%~dp0"
call npm.cmd install
call npx firebase login
pause
