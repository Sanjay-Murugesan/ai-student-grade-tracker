# PowerShell Script to start all services (MySQL, AI Engine, Backend, Frontend)

$rootDir = $PSScriptRoot
$aiEngineDir = Join-Path $rootDir "ai-engine"
$backendDir = Join-Path $rootDir "backend"
$frontendDir = Join-Path $rootDir "frontend\student-tracker"

Write-Host "`n=========================================="
Write-Host "  Student Tracker - Full Stack Application" -ForegroundColor Cyan
Write-Host "==========================================`n" -ForegroundColor Cyan

# Ensure valid JAVA_HOME for Spring Boot / Maven Wrapper
if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME "bin\java.exe"))) {
    $jdk = Get-ChildItem "C:\Program Files\Java\jdk-*" -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
    if ($jdk) {
        $env:JAVA_HOME = $jdk.FullName
        $env:PATH = "$($env:JAVA_HOME)\bin;$env:PATH"
    }
}

# Add MySQL to PATH if present
$mysqlBin = "C:\Program Files\MySQL\MySQL Server 8.0\bin"
if (Test-Path $mysqlBin) {
    $env:PATH += ";$mysqlBin"
}

# Check MySQL
Write-Host "[1/4] Checking MySQL Server..." -ForegroundColor Yellow
$dbUsername = if ($env:DB_USERNAME) { $env:DB_USERNAME } else { "root" }
if (-not $env:DB_PASSWORD) {
    $securePassword = Read-Host "Enter MySQL password for $dbUsername (leave blank if none)" -AsSecureString
    $env:DB_PASSWORD = (New-Object System.Net.NetworkCredential("", $securePassword)).Password
}
$env:MYSQL_PWD = $env:DB_PASSWORD
mysql --user="$dbUsername" -e "CREATE DATABASE IF NOT EXISTS student_tracker_db; SELECT 'MySQL is running' as status;" 2>$null
$mysqlExitCode = $LASTEXITCODE
Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
if ($mysqlExitCode -ne 0) {
    Write-Host "✗ MySQL is not running or credentials differ. Please ensure MySQL Server is running on port 3306." -ForegroundColor Red
    exit 1
}
Write-Host "✓ MySQL is running and student_tracker_db is ready" -ForegroundColor Green

# Start AI Engine
Write-Host "`n[2/4] Starting AI Engine (FastAPI) on port 8000..." -ForegroundColor Yellow
$pythonCommand = Get-Command python -ErrorAction SilentlyContinue
if (-not $pythonCommand) {
    Write-Host "Python was not found. Install Python and ensure it is on PATH." -ForegroundColor Red
    exit 1
}
Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "cd /d `"$aiEngineDir`" && python -m uvicorn app:app --host 0.0.0.0 --port 8000" -WindowStyle Normal

# Start Backend
Write-Host "`n[3/4] Starting Spring Boot Backend on port 8080..." -ForegroundColor Yellow
Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "cd /d `"$backendDir`" && set `"JAVA_HOME=$($env:JAVA_HOME)`" && mvnw.cmd spring-boot:run" -WindowStyle Normal

Start-Sleep -Seconds 12

# Start Frontend
Write-Host "`n[4/4] Starting React Frontend on port 3000..." -ForegroundColor Yellow
Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "cd /d `"$frontendDir`" && npm start" -WindowStyle Normal

Start-Sleep -Seconds 8

Write-Host "`n=========================================="
Write-Host "✓ All services started!" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green
Write-Host "`nAI Engine:    http://localhost:8000" -ForegroundColor Cyan
Write-Host "Backend API:  http://localhost:8080" -ForegroundColor Cyan
Write-Host "Frontend:     http://localhost:3000" -ForegroundColor Cyan
Start-Process "http://localhost:3000"
