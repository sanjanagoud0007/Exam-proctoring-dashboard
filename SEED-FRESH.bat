@echo off
title ProctorAI - Fresh Seed
echo.
echo =====================================================
echo     ProctorAI - Re-seeding Demo Database
echo =====================================================
echo.
echo Make sure the backend is running first!
echo (Run START.bat if not already running)
echo.
echo Seeding fresh demo data...
curl -s -X POST http://localhost:5000/api/seed -H "Content-Type: application/json" -d "{}"
echo.
echo.
echo =====================================================
echo  Fresh demo data seeded!
echo =====================================================
echo  Credentials:
echo  Admin:   admin@demo.proctorai.com   / Demo@123
echo  Proctor: proctor@demo.proctorai.com / Demo@123
echo  Alice:   alice@demo.proctorai.com   / Demo@123
echo  Bob:     bob@demo.proctorai.com     / Demo@123
echo  Carol:   carol@demo.proctorai.com   / Demo@123
echo =====================================================
echo.
pause
