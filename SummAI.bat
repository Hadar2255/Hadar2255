@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js לא מותקן — https://nodejs.org
  pause
  exit /b 1
)

echo.
echo   SummAI — עוזר פגישות AI
echo   מפעיל שרת + אפליקציה...
echo.

start "" cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:3001"
node scripts\summai-start.mjs
