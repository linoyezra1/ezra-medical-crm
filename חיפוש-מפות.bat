@echo off
chcp 65001 >nul
cd /d "%~dp0"
title חיפוש גוגל מפות — לידים
echo.
echo  פותח Chrome ומחפש בגוגל מפות...
echo  אל תסגרו את החלון עד שהחיפוש מסתיים.
echo.
if not exist "node_modules\playwright" (
  echo מתקין רכיבים בפעם הראשונה...
  call npm install playwright
  if errorlevel 1 (
    echo ההתקנה נכשלה. ודאו ש־Node.js מותקן.
    pause
    exit /b 1
  )
)
call npx tsx scripts/search-maps-chrome.ts
echo.
pause
