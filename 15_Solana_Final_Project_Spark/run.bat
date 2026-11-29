@echo off
cd /d "%~dp0app"
echo [Spark] Checking dependencies...
call npm install
echo [Spark] Starting Vite dev server...
call npm run dev
pause
