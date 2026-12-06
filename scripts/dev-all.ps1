# Launches IRSSPL Central API (8000) + Public Landing (3000) + 4 Role Portals (3001-3004)
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\services\api'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:public"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:student"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:coach"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:admin"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root'; npm run dev:superadmin"

Write-Host "Started IRSSPL stack:"
Write-Host "  API:         http://127.0.0.1:8000/api/docs"
Write-Host "  Public:      http://localhost:3000"
Write-Host "  Student:     http://localhost:3001"
Write-Host "  Coach:       http://localhost:3002"
Write-Host "  Admin:       http://localhost:3003"
Write-Host "  Super Admin: http://localhost:3004"
