npm @echo off
title ProctorAI - Exam Proctoring Dashboard
echo.
echo =====================================================
echo        ProctorAI - Exam Proctoring Dashboard
echo =====================================================
echo.
echo Starting Backend Server (Port 5000)...
start "ProctorAI Backend" cmd /k "cd /d %~dp0backend && node server.js"

timeout /t 3 /nobreak >nul

echo Starting Frontend (Port 5173)...
start "ProctorAI Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

timeout /t 4 /nobreak >nul

echo.
echo =====================================================
echo  Both servers are starting up!
echo =====================================================
echo.
echo  Frontend:  http://localhost:5173
echo  Backend:   http://localhost:5000
echo.
echo  === DEMO CREDENTIALS ===
echo  Admin:   admin@demo.proctorai.com   / Demo@123
echo  Proctor: proctor@demo.proctorai.com / Demo@123
echo  Student: alice@demo.proctorai.com   / Demo@123
echo  Student: bob@demo.proctorai.com     / Demo@123
echo  Student: carol@demo.proctorai.com   / Demo@123
echo.
echo  Opening browser in 3 seconds...
timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"
echo.
echo Press any key to close this window...
pause >nul
