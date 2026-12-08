# Verifies IRSSPL against live Docker PostgreSQL 16 + Redis 7 containers.
# Start Docker Desktop before running this script.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$apiDir = Join-Path $root "services\api"

docker info --format "{{.ServerVersion}}" | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "Docker Desktop daemon is not running. Start Docker Desktop and re-run."
}

Push-Location $root
try {
    docker compose up -d postgres redis
    Write-Host "Waiting for PostgreSQL & Redis healthchecks..."
    for ($i = 0; $i -lt 20; $i++) {
        $pgOk = docker exec irsspl-postgres pg_isready -U irsspl -d irsspl 2>$null
        $rdOk = docker exec irsspl-redis redis-cli ping 2>$null
        if ($LASTEXITCODE -eq 0 -and $rdOk -eq "PONG") { break }
        Start-Sleep -Seconds 2
    }

    Push-Location $apiDir
    $env:DATABASE_URL = "postgresql+psycopg://irsspl:irsspl_dev@127.0.0.1:5432/irsspl"
    $env:REDIS_URL = "redis://127.0.0.1:6379/0"
    .\.venv\Scripts\python.exe -m alembic upgrade head
    .\.venv\Scripts\python.exe ..\..\scripts\seed_dev.py
    .\.venv\Scripts\python.exe ..\worker\worker.py --once
    .\.venv\Scripts\python.exe ..\..\scripts\backup_restore_drill.py --postgres
    Pop-Location

    Write-Host "Live PostgreSQL 16 + Redis 7 verification succeeded."
} finally {
    Pop-Location
}
