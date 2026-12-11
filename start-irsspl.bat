@echo off
setlocal EnableExtensions
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

echo ============================================================
echo   IRSSPL - Indian Rolling Speed Skating Premier League
echo   Project Directory: "%ROOT%"
echo ============================================================
echo.

set "PY_EXE=%ROOT%\services\api\.venv\Scripts\python.exe"
if not exist "%PY_EXE%" (
    echo [ERROR] Python virtual environment not found at:
    echo         "%PY_EXE%"
    echo Create it first inside services\api and install requirements.txt.
    pause
    exit /b 1
)

if not exist "%ROOT%\node_modules" (
    echo [ERROR] Node modules not found at "%ROOT%\node_modules".
    echo Run "npm install" in "%ROOT%" first.
    pause
    exit /b 1
)

if not exist "%ROOT%\services\api\.env" (
    if exist "%ROOT%\.env.example" (
        echo [INFO] Creating services\api\.env from .env.example...
        copy /Y "%ROOT%\.env.example" "%ROOT%\services\api\.env" >nul
    )
)

echo [1/2] Applying database migrations (alembic upgrade head)...
pushd "%ROOT%\services\api"
"%PY_EXE%" -m alembic upgrade head
if errorlevel 1 (
    popd
    echo [ERROR] Database migration failed.
    pause
    exit /b 1
)

echo [2/2] Seeding development accounts and baseline data...
"%PY_EXE%" "%ROOT%\scripts\seed_dev.py"
if errorlevel 1 (
    popd
    echo [ERROR] Development seeding failed.
    pause
    exit /b 1
)
popd

if /I "%~1"=="check" (
    echo.
    echo [CHECK OK] Prerequisites, migrations, and dev seed verified cleanly.
    exit /b 0
)

set "MODE=%~1"
if "%MODE%"=="" (
    echo.
    echo Select launch mode:
    echo   [1] Unified Mode (Recommended^) - API (:8000^), Worker, Web App (:3000 with all portals^)
    echo   [2] Full Multi-Port Mode        - API (:8000^), Worker, and Ports 3000-3004
    echo.
    set /p "CHOICE=Enter 1 or 2 [default 1]: "
    if "%CHOICE%"=="2" (
        set "MODE=all"
    ) else (
        set "MODE=unified"
    )
)

echo.
echo Starting IRSSPL services in "%MODE%" mode...

start "IRSSPL API (8000)" cmd /k "cd /d "%ROOT%\services\api" && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
start "IRSSPL Outbox Worker" cmd /k "cd /d "%ROOT%\services\api" && .venv\Scripts\python.exe ..\..\services\worker\worker.py --interval 5"
start "IRSSPL Unified Web (3000)" cmd /k "cd /d "%ROOT%" && npm run dev:public"

if /I "%MODE%"=="all" (
    start "IRSSPL Student (3001)" cmd /k "cd /d "%ROOT%" && npm run dev:student"
    start "IRSSPL Coach (3002)" cmd /k "cd /d "%ROOT%" && npm run dev:coach"
    start "IRSSPL Admin (3003)" cmd /k "cd /d "%ROOT%" && npm run dev:admin"
    start "IRSSPL Super Admin (3004)" cmd /k "cd /d "%ROOT%" && npm run dev:superadmin"
)

echo.
echo ============================================================
echo   IRSSPL Services Launched
echo ============================================================
echo   Backend API Docs : http://127.0.0.1:8000/api/docs
echo   Public Website   : http://localhost:3000
if /I "%MODE%"=="all" (
    echo   Student Portal   : http://localhost:3001
    echo   Coach Portal     : http://localhost:3002
    echo   Admin Portal     : http://localhost:3003
    echo   Super Admin      : http://localhost:3004
) else (
    echo   Student Portal   : http://localhost:3000/student
    echo   Coach Portal     : http://localhost:3000/coach
    echo   Admin Portal     : http://localhost:3000/admin
    echo   Super Admin      : http://localhost:3000/superadmin
)
echo.
echo   Demo Accounts (after seed_dev.py):
echo     Super Admin : superadmin@irsspl.in / SuperAdmin#2026
echo     Admin       : admin@irsspl.in / AdminPass#2026
echo     Coach       : IRSSPL-CO-000001 / CoachPass#2026
echo     Student     : IRSSPL-ST-000001 / StudentPass#2026
echo ============================================================
echo.
echo Opening http://localhost:3000 in 4 seconds...
timeout /t 4 /nobreak >nul
start "" "http://localhost:3000"
exit /b 0
