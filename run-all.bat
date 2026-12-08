@echo off
setlocal
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo Starting IRSSPL Platform Stack from "%ROOT%"...
echo.

start "IRSSPL API (8000)" cmd /k "cd /d "%ROOT%\services\api" && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
start "IRSSPL Public (3000)" cmd /k "cd /d "%ROOT%" && npm run dev:public"
start "IRSSPL Student (3001)" cmd /k "cd /d "%ROOT%" && npm run dev:student"
start "IRSSPL Coach (3002)" cmd /k "cd /d "%ROOT%" && npm run dev:coach"
start "IRSSPL Admin (3003)" cmd /k "cd /d "%ROOT%" && npm run dev:admin"
start "IRSSPL Super Admin (3004)" cmd /k "cd /d "%ROOT%" && npm run dev:superadmin"

echo All IRSSPL services launched in separate windows:
echo   API Docs:    http://127.0.0.1:8000/api/docs
echo   Public:      http://localhost:3000
echo   Student:     http://localhost:3001
echo   Coach:       http://localhost:3002
echo   Admin:       http://localhost:3003
echo   Super Admin: http://localhost:3004
echo.
pause
