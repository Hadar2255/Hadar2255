@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo   SummAI — שיתוף באינטרנט
echo   (הרץ SummAI.bat בחלון נפרד אם עדיין לא פעיל)
echo.

node scripts\share-online.mjs
pause
