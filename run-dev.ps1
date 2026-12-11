# ============================================================
#  run-dev.ps1  (MariaDB + SQL import + backend + frontend)
#  Usage: .\run-dev.ps1 [-Install] [-NoBrowser] [-KeepPorts] [-ReimportDb] [-ResetEnv]
# ============================================================
param([switch]$Install, [switch]$NoBrowser, [switch]$KeepPorts, [switch]$ReimportDb, [switch]$ResetEnv)

# ---------- APNE PATHS ----------
$EnvSource = "D:\Rozmarrah-CUST\DigiAmplify\MRP-System\Materials\DOC-20261208-WA0000.env"
$SqlDump   = "D:\Rozmarrah-CUST\DigiAmplify\MRP-System\Materials\mrp_db.sql"
$MariaRoot = "D:\Rozmarrah-CUST\DigiAmplify\MRP-System\Workings\Project\ampracore\mariadb"
$MariaData = "D:\Rozmarrah-CUST\DigiAmplify\MRP-System\Workings\Project\ampracore\mariadb-data"
$LocalDbPort = 3306
# --------------------------------

$Root     = $PSScriptRoot
$Backend  = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"
$AppUrl   = "http://localhost:5173/app"
$envFile  = Join-Path $Backend ".env"

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Write-Host "Node.js install karo: https://nodejs.org" -ForegroundColor Red; exit 1 }

# ---------- .env copy ----------
if ($ResetEnv -or -not (Test-Path $envFile)) {
    if (-not (Test-Path $EnvSource)) { Write-Host "Env file nahi mili: $EnvSource" -ForegroundColor Red; exit 1 }
    Copy-Item $EnvSource $envFile -Force
    Write-Host "backend\.env bana di." -ForegroundColor Green
}

function Get-EnvVal($name, $default = "") {
    $line = Get-Content $envFile | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -First 1
    if (-not $line) { return $default }
    $v = ($line -split "=", 2)[1].Trim().Trim('"').Trim("'")
    if ($v -eq "") { return $default } else { return $v }
}
function Set-EnvVal($name, $value) {
    $lines = @(Get-Content $envFile)
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match "^\s*$name\s*=") { $lines[$i] = "$name=$value"; $found = $true; break }
    }
    if (-not $found) { $lines += "$name=$value" }
    Set-Content -Path $envFile -Value $lines -Encoding UTF8
}

# ---------- Local settings force karo ----------
Set-EnvVal "DB_HOST" "127.0.0.1"
Set-EnvVal "DB_PORT" "$LocalDbPort"

# Backend port: .env > vite proxy target > 5000
$backendPort = [int](Get-EnvVal "PORT" "0")
if (-not $backendPort) {
    $vite = Get-ChildItem $Frontend -Filter "vite.config.*" -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($vite) {
        $m = [regex]::Match((Get-Content $vite.FullName -Raw), "(?:localhost|127\.0\.0\.1):(\d{4})")
        if ($m.Success) { $backendPort = [int]$m.Groups[1].Value }
    }
    if (-not $backendPort) { $backendPort = 5000 }
    Set-EnvVal "PORT" "$backendPort"
    Write-Host ".env ma PORT=$backendPort set kiya." -ForegroundColor Yellow
}

# IMAP polling band (local par asli mailbox se connect na ho)
$lines = @(Get-Content $envFile)
$changed = $false
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match "^\s*[A-Za-z_]*IMAP[A-Za-z_]*\s*=") { $lines[$i] = "# " + $lines[$i].TrimStart(); $changed = $true }
}
if ($changed) { Set-Content -Path $envFile -Value $lines -Encoding UTF8; Write-Host "IMAP settings local ke liye comment kar di." -ForegroundColor Yellow }

$dbPort = $LocalDbPort
$dbUser = Get-EnvVal "DB_USER" "root"
$dbPass = Get-EnvVal "DB_PASS" ""
$dbName = Get-EnvVal "DB_NAME" "mrp_db"

# ---------- Busy ports ----------
function Stop-PortOwner([int]$port) {
    $c = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($id in ($c | Select-Object -ExpandProperty OwningProcess -Unique)) {
        Write-Host "Port $port busy (PID $id), band kar raha hun..." -ForegroundColor Yellow
        Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    }
}
if (-not $KeepPorts) { Stop-PortOwner 5173; Stop-PortOwner $backendPort }

# ---------- npm install (zarurat ho to) ----------
function Need-Install {
    if ($Install) { return $true }
    $hasTypeorm = (Test-Path (Join-Path $Root "node_modules\typeorm")) -or (Test-Path (Join-Path $Backend "node_modules\typeorm"))
    $hasVite    = (Test-Path (Join-Path $Root "node_modules\vite"))    -or (Test-Path (Join-Path $Frontend "node_modules\vite"))
    return -not ($hasTypeorm -and $hasVite)
}
if (Need-Install) {
    Write-Host "npm install chal raha ha (pehli bar kuch minute)..." -ForegroundColor Cyan
    Push-Location $Root; npm install; Pop-Location
    if (-not ((Test-Path (Join-Path $Root "node_modules\typeorm")) -or (Test-Path (Join-Path $Backend "node_modules\typeorm")))) {
        Push-Location $Backend; npm install; Pop-Location
    }
    if (-not ((Test-Path (Join-Path $Root "node_modules\vite")) -or (Test-Path (Join-Path $Frontend "node_modules\vite")))) {
        Push-Location $Frontend; npm install; Pop-Location
    }
}

# ---------- MariaDB exe ----------
$allFiles = Get-ChildItem -Path $MariaRoot -Recurse -File -ErrorAction SilentlyContinue
$server = $allFiles | Where-Object { $_.Name -in @("mariadbd.exe", "mysqld.exe") } | Select-Object -First 1
$client = $allFiles | Where-Object { $_.Name -in @("mariadb.exe", "mysql.exe") } | Select-Object -First 1
$installDb = $allFiles | Where-Object { $_.Name -in @("mariadb-install-db.exe", "mysql_install_db.exe") } | Select-Object -First 1
if (-not $server -or -not $client) { Write-Host "MariaDB exe nahi mile: $MariaRoot" -ForegroundColor Red; exit 1 }
$clientExe = $client.FullName

# ---------- MariaDB start ----------
if (-not (Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue)) {
    New-Item -ItemType Directory -Force $MariaData | Out-Null
    if (-not (Test-Path (Join-Path $MariaData "mysql"))) {
        if (-not $installDb) { Write-Host "mariadb-install-db.exe nahi mila." -ForegroundColor Red; exit 1 }
        Write-Host "Database pehli bar initialise ho raha ha..." -ForegroundColor Yellow
        & $installDb.FullName "--datadir=$MariaData"
    }
    Write-Host "MariaDB start ho raha ha (port $dbPort)..." -ForegroundColor Cyan
    Start-Process -FilePath $server.FullName -ArgumentList @("--datadir=$MariaData", "--port=$dbPort", "--console") -WorkingDirectory $server.DirectoryName
    for ($i = 0; $i -lt 40; $i++) {
        if (Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue) { break }
        Start-Sleep -Seconds 1
    }
}
if (-not (Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue)) {
    Write-Host "MariaDB port $dbPort par nahi aya. Uski window ka error dekho." -ForegroundColor Red; exit 1
}
Write-Host "MariaDB tayar ha (port $dbPort)." -ForegroundColor Green

# ---------- SQL helper ----------
function Run-Sql([string]$sql, [string]$user, [string]$pass) {
    $a = @("-u", $user, "-h", "127.0.0.1", "-P", "$dbPort", "-N", "-B", "-e", $sql)
    if ($pass) { $a += "--password=$pass" }
    & $clientExe @a 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -and $_ -notmatch "^WARNING:" }
}

$adminUser = "root"; $adminPass = ""
$r = Run-Sql "SELECT 1" $adminUser $adminPass | Select-Object -Last 1
if (("$r").Trim() -ne "1") {
    $adminPass = $dbPass
    $r = Run-Sql "SELECT 1" $adminUser $adminPass | Select-Object -Last 1
}
if (("$r").Trim() -ne "1") { Write-Host "root login nahi hua. Error: $r" -ForegroundColor Red; exit 1 }

# ---------- Database + user ----------
Run-Sql "CREATE DATABASE IF NOT EXISTS ``$dbName`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" $adminUser $adminPass | Out-Null
if ($dbUser -ne "root") {
    Run-Sql "CREATE USER IF NOT EXISTS '$dbUser'@'%' IDENTIFIED BY '$dbPass'; CREATE USER IF NOT EXISTS '$dbUser'@'localhost' IDENTIFIED BY '$dbPass'; GRANT ALL ON ``$dbName``.* TO '$dbUser'@'%'; GRANT ALL ON ``$dbName``.* TO '$dbUser'@'localhost'; FLUSH PRIVILEGES;" $adminUser $adminPass | Out-Null
} elseif ($dbPass -and $adminPass -eq "") {
    Run-Sql "ALTER USER 'root'@'localhost' IDENTIFIED BY '$dbPass'; FLUSH PRIVILEGES;" "root" "" | Out-Null
    $adminPass = $dbPass
}
Write-Host "Database '$dbName' tayar ha." -ForegroundColor Green

# ---------- SQL dump import ----------
$tblRaw = Run-Sql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$dbName'" $adminUser $adminPass | Select-Object -Last 1
$tblCount = 0
[void][int]::TryParse(("" + $tblRaw).Trim(), [ref]$tblCount)

if ($ReimportDb -or $tblCount -eq 0) {
    if (-not (Test-Path $SqlDump)) { Write-Host "SQL dump nahi mila: $SqlDump" -ForegroundColor Red; exit 1 }
    if ($ReimportDb) {
        Run-Sql "DROP DATABASE IF EXISTS ``$dbName``; CREATE DATABASE ``$dbName`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" $adminUser $adminPass | Out-Null
    }
    Write-Host "mrp_db.sql import ho raha ha (kuch minute lag sakte hain)..." -ForegroundColor Cyan
    $passArg = if ($adminPass) { "--password=$adminPass" } else { "" }
    cmd /c "`"$clientExe`" -u $adminUser $passArg -h 127.0.0.1 -P $dbPort --max_allowed_packet=512M $dbName < `"$SqlDump`""
    Write-Host "Import mukammal." -ForegroundColor Green
} else {
    Write-Host "Database ma $tblCount tables hain, import skip. (Dobara: -ReimportDb)" -ForegroundColor Gray
}

# ---------- Backend ----------
Write-Host "Backend start (port $backendPort)..." -ForegroundColor Cyan
$bs = if ((Get-Content (Join-Path $Backend "package.json") -Raw) -match '"dev"') { "dev" } else { "start" }
Start-Process powershell -ArgumentList "-NoExit","-ExecutionPolicy","Bypass","-Command","`$Host.UI.RawUI.WindowTitle='BACKEND'; Set-Location '$Backend'; npm run $bs"

$ready = $false
for ($i = 0; $i -lt 120; $i++) {
    if (Get-NetTCPConnection -LocalPort $backendPort -State Listen -ErrorAction SilentlyContinue) { $ready = $true; break }
    Start-Sleep -Seconds 1
}
if (-not $ready) {
    Write-Host "Backend port $backendPort par nahi aya. BACKEND window ka pehla error mujhe bhejo." -ForegroundColor Red
    exit 1
}
Write-Host "Backend tayar ha." -ForegroundColor Green

# ---------- Frontend ----------
Write-Host "Frontend start..." -ForegroundColor Cyan
$fs = if ((Get-Content (Join-Path $Frontend "package.json") -Raw) -match '"dev"') { "dev" } else { "start" }
Start-Process powershell -ArgumentList "-NoExit","-ExecutionPolicy","Bypass","-Command","`$Host.UI.RawUI.WindowTitle='FRONTEND'; Set-Location '$Frontend'; npm run $fs"

# ---------- Browser ----------
if (-not $NoBrowser) {
    Start-Sleep -Seconds 6
    $opened = $false
    foreach ($b in @("chrome", "msedge", "firefox")) {
        if (Get-Command $b -ErrorAction SilentlyContinue) { Start-Process $b -ArgumentList $AppUrl; $opened = $true; break }
    }
    if (-not $opened) {
        try { Start-Process "cmd.exe" -ArgumentList "/c","start","",$AppUrl -WindowStyle Hidden; $opened = $true } catch {}
    }
    if (-not $opened) { Write-Host "Browser khud kholo: $AppUrl" -ForegroundColor Yellow }
}
Write-Host ""
Write-Host "App: $AppUrl  (hamesha /app lagao)" -ForegroundColor Green