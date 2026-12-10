# ============================================================
#  run-dev.ps1
#  Backend + Frontend dono ek sath chalata ha (2 alag windows ma)
#
#  Usage:  .\run-dev.ps1              -> normal run
#          .\run-dev.ps1 -Install     -> npm install force karo
#          .\run-dev.ps1 -KeepPorts   -> busy ports band na karo
#          .\run-dev.ps1 -NoBrowser   -> browser automatically na kholo
# ============================================================
param(
    [switch]$Install,
    [switch]$KeepPorts,
    [switch]$NoBrowser
)

$Root     = $PSScriptRoot
$Backend  = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"
$AppUrl   = "http://localhost:5173/app"      # app ka base path /app ha

# ---------- Node / npm check ----------
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "Node.js/npm installed nahi ha. Install karo: https://nodejs.org" -ForegroundColor Red
    exit 1
}

# ---------- Folder check ----------
foreach ($dir in @($Backend, $Frontend)) {
    if (-not (Test-Path $dir)) {
        Write-Host "Folder nahi mila: $dir" -ForegroundColor Red
        exit 1
    }
}

# ---------- backend\.env check (na ho to .env.example se bana do) ----------
$envFile    = Join-Path $Backend ".env"
$envExample = Join-Path $Backend ".env.example"
if (-not (Test-Path $envFile)) {
    if (Test-Path $envExample) {
        Copy-Item $envExample $envFile
        Write-Host "backend\.env nahi thi, .env.example se bana di." -ForegroundColor Yellow
    }
    Write-Host "ZAROORI: backend\.env kholo aur ye values bharo: DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME, JWT_SECRET, PORT" -ForegroundColor Yellow
    Write-Host "         (JWT_SECRET banane ke liye: node backend\scripts\generate-jwt-secret.js)" -ForegroundColor Yellow
    Write-Host "         Values bharne ka bad script dobara chalao." -ForegroundColor Yellow
    notepad $envFile
    exit 1
}

# ---------- package.json ma se sahi script chuno (dev, warna start) ----------
function Get-RunScript($folder) {
    $pkgPath = Join-Path $folder "package.json"
    if (-not (Test-Path $pkgPath)) { return $null }
    $pkg = Get-Content $pkgPath -Raw | ConvertFrom-Json
    if ($pkg.scripts.PSObject.Properties.Name -contains "dev")   { return "dev" }
    if ($pkg.scripts.PSObject.Properties.Name -contains "start") { return "start" }
    return $null
}

$backendScript  = Get-RunScript $Backend
$frontendScript = Get-RunScript $Frontend

if (-not $backendScript)  { Write-Host "backend/package.json ma 'dev' ya 'start' script nahi mili."  -ForegroundColor Red; exit 1 }
if (-not $frontendScript) { Write-Host "frontend/package.json ma 'dev' ya 'start' script nahi mili." -ForegroundColor Red; exit 1 }

# ---------- Busy ports khali karo ----------
function Stop-PortOwner([int]$port) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) { return }
    foreach ($procId in ($conns | Select-Object -ExpandProperty OwningProcess -Unique)) {
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc) {
            Write-Host "Port $port par '$($proc.ProcessName)' (PID $procId) chal raha tha. Band kar raha hun..." -ForegroundColor Yellow
            Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Milliseconds 800
}

# Backend ka port .env ki PORT= line se
$backendPort = $null
$portLine = Get-Content $envFile | Where-Object { $_ -match '^\s*PORT\s*=\s*(\d+)' } | Select-Object -First 1
if ($portLine -match '(\d+)') { $backendPort = [int]$Matches[1] }

if (-not $KeepPorts) {
    $portsToFree = @(5173)
    if ($backendPort) { $portsToFree += $backendPort }
    foreach ($p in ($portsToFree | Select-Object -Unique)) { Stop-PortOwner $p }
}

# ---------- npm install (workspaces: node_modules ROOT ma hota ha, sirf ek bar) ----------
$rootModules = Join-Path $Root "node_modules"
$stamp = Join-Path $rootModules ".package-lock.json"
$depsChanged = (Test-Path $stamp) -and (@("package.json", "frontend\package.json", "backend\package.json") |
    Where-Object { (Get-Item (Join-Path $Root $_)).LastWriteTime -gt (Get-Item $stamp).LastWriteTime })
if ($Install -or $depsChanged -or -not (Test-Path $rootModules)) {
    Write-Host "npm install chal raha ha (pehli bar 3-5 min lag sakte hain)..." -ForegroundColor Cyan
    Push-Location $Root
    npm install
    Pop-Location
    if (-not (Test-Path $rootModules)) {
        Write-Host "npm install fail hua. Upar ka error dekho." -ForegroundColor Red
        exit 1
    }
}

# ---------- Har folder ke liye command banao ----------
function Build-Command($folder, $script, $title) {
    return "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$folder'; npm run $script"
}

$backendCmd  = Build-Command $Backend  $backendScript  "BACKEND"
$frontendCmd = Build-Command $Frontend $frontendScript "FRONTEND"

# ---------- MariaDB (portable: ampracore\mariadb + ampracore\mariadb-data) ----------
$ProjectRoot = Split-Path $Root -Parent
$MariaRoot   = Join-Path $ProjectRoot "mariadb"
$MariaData   = Join-Path $ProjectRoot "mariadb-data"

# DB port .env ki DB_PORT= se (default 3306)
$dbPort = 3306
$dbLine = Get-Content $envFile | Where-Object { $_ -match '^\s*DB_PORT\s*=\s*(\d+)' } | Select-Object -First 1
if ($dbLine -match '(\d+)') { $dbPort = [int]$Matches[1] }

if (Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue) {
    Write-Host "Database pehle se chal raha ha (port $dbPort)." -ForegroundColor Green
}
elseif ((Test-Path $MariaRoot) -and (Test-Path $MariaData)) {
    # mariadb folder ma kahin bhi (subfolders samet) server exe dhoondo
    $dbExeFile = Get-ChildItem -Path $MariaRoot -Recurse -Include "mariadbd.exe","mysqld.exe" -ErrorAction SilentlyContinue |
                 Select-Object -First 1
    $dbExe = if ($dbExeFile) { $dbExeFile.FullName } else { $null }
    $binDir = if ($dbExeFile) { $dbExeFile.DirectoryName } else { $null }

    if (-not $dbExe) {
        Write-Host "$MariaRoot ma mariadbd.exe / mysqld.exe kahin nahi mila. Folder check karo." -ForegroundColor Red
    }
    else {
        # Data folder khali ho to initialise karo
        if (-not (Test-Path (Join-Path $MariaData "mysql"))) {
            $installDb = Join-Path $binDir "mariadb-install-db.exe"
            if (Test-Path $installDb) {
                Write-Host "mariadb-data khali ha, database initialise ho raha ha..." -ForegroundColor Yellow
                & $installDb "--datadir=$MariaData"
            } else {
                Write-Host "mariadb-data khali ha aur mariadb-install-db.exe nahi mila." -ForegroundColor Red
            }
        }

        Write-Host "MariaDB start ho raha ha: $dbExe (port $dbPort)" -ForegroundColor Cyan
        $dbArgs = @("--datadir=$MariaData", "--port=$dbPort", "--console")
        Start-Process -FilePath $dbExe -ArgumentList $dbArgs -WorkingDirectory $binDir

        $dbReady = $false
        for ($i = 0; $i -lt 30; $i++) {
            if (Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue) { $dbReady = $true; break }
            Start-Sleep -Seconds 1
        }
        if ($dbReady) {
            Write-Host "MariaDB tayar ha." -ForegroundColor Green
        } else {
            Write-Host "WARNING: 30 sec ma MariaDB port $dbPort par nahi aya. DATABASE window/error dekho." -ForegroundColor Red
        }
    }
}
else {
    Write-Host "Portable MariaDB nahi mila ($MariaRoot / $MariaData). Apna MySQL/MariaDB khud start karo." -ForegroundColor Yellow
}

# DB tayar nahi to backend chalane ka faida nahi
if (-not (Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue)) {
    Write-Host ""
    Write-Host "Database port $dbPort par nahi chal raha, isliye backend start nahi kiya." -ForegroundColor Red
    Write-Host "Pehle MariaDB/MySQL start karo (ya backend\.env ka DB_PORT sahi karo), phir dobara chalao." -ForegroundColor Red
    exit 1
}

# ---------- Backend start ----------
Write-Host "Backend  start ho raha ha  (npm run $backendScript)" -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $backendCmd

# Backend ka port open hone ka intezar (max 90 sec)
if ($backendPort) {
    Write-Host "Backend ka intezar (port $backendPort)..." -ForegroundColor Gray
    $ready = $false
    for ($i = 0; $i -lt 90; $i++) {
        if (Get-NetTCPConnection -LocalPort $backendPort -State Listen -ErrorAction SilentlyContinue) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if ($ready) {
        Write-Host "Backend tayar ha (port $backendPort)." -ForegroundColor Green
    } else {
        Write-Host "WARNING: 90 sec ma backend port $backendPort par nahi aya." -ForegroundColor Red
        Write-Host "         BACKEND window ka error dekho (aksar .env ya DB connection ka masla)." -ForegroundColor Red
    }
} else {
    Write-Host "backend\.env ma PORT= nahi mili, 5 sec ruk raha hun..." -ForegroundColor Yellow
    Start-Sleep -Seconds 5
}

# ---------- Frontend start ----------
Write-Host "Frontend start ho raha ha  (npm run $frontendScript)" -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $frontendCmd

# ---------- Browser kholo ----------
if (-not $NoBrowser) {
    Start-Sleep -Seconds 6
    try { Start-Process $AppUrl } catch { Write-Host "Browser khud kholo: $AppUrl" -ForegroundColor Yellow }
}

Write-Host ""
Write-Host "Dono windows khul gayi hain." -ForegroundColor Green
Write-Host "App URL : $AppUrl" -ForegroundColor Green
Write-Host "Login   : $AppUrl/login" -ForegroundColor Green
Write-Host "NOTE    : http://localhost:5173/login kaam nahi karay ga, hamesha /app lagao." -ForegroundColor Yellow
Write-Host "Band karne ke liye BACKEND/FRONTEND windows close karo. MariaDB band karna ho: Task Manager ma mariadbd.exe (ya mysqld.exe) End Task." -ForegroundColor Gray