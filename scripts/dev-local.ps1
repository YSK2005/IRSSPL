# Instant local IRSSPL stack launcher (zero Docker/Postgres setup required).
# Uses local SQLite DB (services/api/irsspl_local.db) by default, runs Alembic migrations + dev seed,
# then launches API (8000) + Public (3000) + Student (3001) + Coach (3002) + Admin (3003) + Super Admin (3004).
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$apiDir = Join-Path $root "services\api"
$envFile = Join-Path $apiDir ".env"

if (-not (Test-Path $envFile)) {
    @"
ENVIRONMENT=development
DATABASE_URL=sqlite:///./irsspl_local.db
REDIS_URL=redis://127.0.0.1:6379/0
SECRET_KEY=dev-only-irsspl-secret-key-change-before-staging-32b
CORS_ORIGINS=http://127.0.0.1:3000,http://127.0.0.1:3001,http://127.0.0.1:3002,http://127.0.0.1:3003,http://127.0.0.1:3004,http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003,http://localhost:3004
"@ | Set-Content -Path $envFile -Encoding UTF8
    Write-Host "Created local dev config: $envFile"
}

Push-Location $apiDir
try {
    .\.venv\Scripts\python.exe -m alembic upgrade head
    .\.venv\Scripts\python.exe ..\..\scripts\seed_dev.py
} finally {
    Pop-Location
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$apiDir'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:public"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:student"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:coach"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:admin"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:superadmin"

Write-Host ""
Write-Host "IRSSPL Local Stack Started:"
Write-Host "  API Docs:    http://127.0.0.1:8000/api/docs"
Write-Host "  Public Site: http://localhost:3000"
Write-Host "  Student:     http://localhost:3001"
Write-Host "  Coach:       http://localhost:3002"
Write-Host "  Admin:       http://localhost:3003"
Write-Host "  Super Admin: http://localhost:3004"
