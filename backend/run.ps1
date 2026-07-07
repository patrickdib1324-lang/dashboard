# Starts the Java Spring Boot API on http://localhost:4000
# Prompts for your Postgres password securely (NOT saved to disk).
# Run from the backend folder:  .\run.ps1

$ErrorActionPreference = 'Stop'

$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-25.0.1.8-hotspot'
$mvn = 'C:\Users\cis\tools\apache-maven-3.9.9\bin\mvn.cmd'

if (-not $env:PGPASSWORD) {
    $secure = Read-Host "Postgres password" -AsSecureString
    $bstr   = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
}
if (-not $env:PGDATABASE) { $env:PGDATABASE = 'bi_platform' }

& $mvn -q spring-boot:run
