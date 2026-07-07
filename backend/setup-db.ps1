# Creates the bi_platform database and loads schema + sample data.
# Prompts for your Postgres password securely (it is NOT saved to disk).
# Run from the backend folder:  .\setup-db.ps1

$ErrorActionPreference = 'Stop'

$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
if (-not (Test-Path $psql)) { throw "psql not found at $psql — adjust the path." }

$pgUser = Read-Host "Postgres user (default: postgres)"
if ([string]::IsNullOrWhiteSpace($pgUser)) { $pgUser = 'postgres' }

$secure = Read-Host "Postgres password" -AsSecureString
$bstr   = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)

try {
    Write-Host "Creating database bi_platform (ignore error if it already exists)..."
    & $psql -U $pgUser -d postgres -c "CREATE DATABASE bi_platform;" 2>$null

    Write-Host "Loading schema..."
    & $psql -U $pgUser -d bi_platform -f "$PSScriptRoot\sql\schema.sql"

    Write-Host "Loading sample data (this generates ~1900 orders, takes a few seconds)..."
    & $psql -U $pgUser -d bi_platform -f "$PSScriptRoot\sql\seed.sql"

    Write-Host "`nDone. Database bi_platform is ready." -ForegroundColor Green
}
finally {
    $env:PGPASSWORD = $null   # clear the password from this session
}
