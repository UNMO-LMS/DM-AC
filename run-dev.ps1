# ============================================================
#  run-local.ps1  (MariaDB + SQL import + backend + frontend)
#  Put in: ampracore\MRP\Staging
#  Usage : .\run-local.ps1 [-Install] [-NoBrowser] [-KeepPorts] [-ReimportDb] [-ResetEnv]
#  -ReimportDb DROPS the local database (a backup is taken first)
# ============================================================
param([switch]$Install, [switch]$NoBrowser, [switch]$KeepPorts, [switch]$ReimportDb, [switch]$ResetEnv)

$Materials = "D:\Rozmarrah-CUST\DigiAmplify\MRP-System\Materials"
$EnvSource = Join-Path $Materials "DOC-20261208-WA0000.env"
$SqlDump   = Join-Path $Materials "mrp_db.sql"
$DbPort    = 3306

function Fail($msg) { Write-Host $msg -ForegroundColor Red; exit 1 }
function Test-Port([int]$p) { [bool](Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) }

$Root     = $PSScriptRoot
$Backend  = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"
$AppUrl   = "http://localhost:5173/app"
$envFile  = Join-Path $Backend ".env"

if (-not (Test-Path (Join-Path $Backend "package.json"))) { Fail "backend\package.json not found. Put this script in the Staging folder." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Fail "Install Node.js first: https://nodejs.org" }

# ---------- Find mariadb folder (search upwards) ----------
$dir = $Root
while ($dir -and -not (Test-Path (Join-Path $dir "mariadb"))) { $dir = Split-Path $dir -Parent }
if (-not $dir) { Fail "No 'mariadb' folder found above $Root" }
$MariaRoot = Join-Path $dir "mariadb"
$MariaData = Join-Path $dir "mariadb-data"
Write-Host "MariaDB: $MariaRoot" -ForegroundColor Gray

# ---------- .env ----------
if ($ResetEnv -or -not (Test-Path $envFile)) {
    if (-not (Test-Path $EnvSource)) { Fail "Env file not found: $EnvSource" }
    if (Test-Path $envFile) { Copy-Item $envFile "$envFile.bak-$(Get-Date -Format yyyyMMdd-HHmmss)" }
    Copy-Item $EnvSource $envFile -Force
    Write-Host "backend\.env created." -ForegroundColor Green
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

Set-EnvVal "DB_HOST" "127.0.0.1"
Set-EnvVal "DB_PORT" "$DbPort"

$backendPort = [int](Get-EnvVal "PORT" "0")
if (-not $backendPort) {
    $vite = Get-ChildItem $Frontend -Filter "vite.config.*" -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($vite) {
        $m = [regex]::Match((Get-Content $vite.FullName -Raw), "(?:localhost|127\.0\.0\.1):(\d{4})")
        if ($m.Success) { $backendPort = [int]$m.Groups[1].Value }
    }
    if (-not $backendPort) { $backendPort = 5000 }
    Set-EnvVal "PORT" "$backendPort"
}

# Disable IMAP so local run does not touch the real mailbox
$lines = @(Get-Content $envFile)
if ($lines -match "^\s*[A-Za-z_]*IMAP[A-Za-z_]*\s*=") {
    $lines = $lines | ForEach-Object { if ($_ -match "^\s*[A-Za-z_]*IMAP[A-Za-z_]*\s*=") { "# $_" } else { $_ } }
    Set-Content -Path $envFile -Value $lines -Encoding UTF8
}

$dbUser = Get-EnvVal "DB_USER" "root"
$dbPass = Get-EnvVal "DB_PASS" ""
$dbName = Get-EnvVal "DB_NAME" "mrp_db"

# ---------- Free app ports ----------
if (-not $KeepPorts) {
    foreach ($p in @(5173, $backendPort)) {
        Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty OwningProcess -Unique |
            ForEach-Object { Write-Host "Stopping PID $_ on port $p" -ForegroundColor Yellow; Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
    }
}

# ---------- npm install if needed ----------
function Has-Module($folder, $name) {
    (Test-Path (Join-Path $Root "node_modules\$name")) -or (Test-Path (Join-Path $folder "node_modules\$name"))
}
if ($Install -or -not (Has-Module $Backend "typeorm") -or -not (Has-Module $Frontend "vite")) {
    Write-Host "Running npm install (first time takes a few minutes)..." -ForegroundColor Cyan
    Push-Location $Root; npm install; Pop-Location
    if ($Install -or -not (Has-Module $Backend "typeorm")) { Push-Location $Backend; npm install; Pop-Location }
    if ($Install -or -not (Has-Module $Frontend "vite")) { Push-Location $Frontend; npm install; Pop-Location }
    if (-not (Has-Module $Backend "typeorm") -or -not (Has-Module $Frontend "vite")) { Fail "npm install failed. Check the errors above." }
}

# ---------- MariaDB ----------
$files     = Get-ChildItem -Path $MariaRoot -Recurse -File -Filter *.exe
$server    = $files | Where-Object { $_.Name -in "mariadbd.exe", "mysqld.exe" } | Select-Object -First 1
$client    = $files | Where-Object { $_.Name -in "mariadb.exe", "mysql.exe" } | Select-Object -First 1
$dumpExe   = $files | Where-Object { $_.Name -in "mariadb-dump.exe", "mysqldump.exe" } | Select-Object -First 1
$installDb = $files | Where-Object { $_.Name -in "mariadb-install-db.exe", "mysql_install_db.exe" } | Select-Object -First 1
if (-not $server -or -not $client) { Fail "MariaDB executables not found in $MariaRoot" }

if (-not (Test-Port $DbPort)) {
    if (-not (Test-Path (Join-Path $MariaData "mysql"))) {
        if (-not $installDb) { Fail "mariadb-install-db.exe not found." }
        Write-Host "Initialising database folder..." -ForegroundColor Yellow
        & $installDb.FullName "--datadir=$MariaData"
    }
    Write-Host "Starting MariaDB..." -ForegroundColor Cyan
    Start-Process -FilePath $server.FullName -ArgumentList "--datadir=`"$MariaData`"", "--port=$DbPort", "--console" -WorkingDirectory $server.DirectoryName
    for ($i = 0; $i -lt 40 -and -not (Test-Port $DbPort); $i++) { Start-Sleep 1 }
}
if (-not (Test-Port $DbPort)) { Fail "MariaDB did not start on port $DbPort. Check its window." }

# ---------- SQL ----------
function Run-Sql([string]$sql, [string]$pass) {
    $a = @("-u", "root", "-h", "127.0.0.1", "-P", "$DbPort", "-N", "-B", "-e", $sql)
    if ($pass) { $a += "--password=$pass" }
    & $client.FullName @a 2>&1 | ForEach-Object { "$_" } | Where-Object { $_ -and $_ -notmatch "^WARNING:" }
}

$adminPass = ""
if (("$(Run-Sql 'SELECT 1' '' | Select-Object -Last 1)").Trim() -ne "1") {
    $adminPass = $dbPass
    $r = Run-Sql "SELECT 1" $adminPass | Select-Object -Last 1
    if (("$r").Trim() -ne "1") { Fail "root login failed: $r" }
}

$create = "CREATE DATABASE IF NOT EXISTS ``$dbName`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
Run-Sql $create $adminPass | Out-Null
if ($dbUser -ne "root") {
    foreach ($h in "%", "localhost") {
        Run-Sql "CREATE USER IF NOT EXISTS '$dbUser'@'$h' IDENTIFIED BY '$dbPass'; GRANT ALL ON ``$dbName``.* TO '$dbUser'@'$h';" $adminPass | Out-Null
    }
} elseif ($dbPass -and $adminPass -eq "") {
    Run-Sql "ALTER USER 'root'@'localhost' IDENTIFIED BY '$dbPass';" "" | Out-Null
    $adminPass = $dbPass
}

$count = 0
[void][int]::TryParse("$(Run-Sql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$dbName'" $adminPass | Select-Object -Last 1)".Trim(), [ref]$count)

if ($ReimportDb -or $count -eq 0) {
    if (-not (Test-Path $SqlDump)) { Fail "SQL dump not found: $SqlDump" }
    $passArg = if ($adminPass) { "--password=$adminPass" } else { "" }
    if ($ReimportDb -and $count -gt 0) {
        if (-not $dumpExe) { Fail "mariadb-dump.exe not found, cannot back up. Database left unchanged." }
        $backup = Join-Path $dir "db-backup-$(Get-Date -Format yyyyMMdd-HHmmss).sql"
        $dumpArgs = @("-u", "root", "-h", "127.0.0.1", "-P", "$DbPort", "--result-file=$backup", $dbName)
        if ($passArg) { $dumpArgs = @($passArg) + $dumpArgs }
        & $dumpExe.FullName @dumpArgs
        if ($LASTEXITCODE -ne 0) { Fail "Backup failed. Database left unchanged." }
        Write-Host "Backup saved: $backup" -ForegroundColor Green
        Run-Sql "DROP DATABASE ``$dbName``; $create" $adminPass | Out-Null
    }
    Write-Host "Importing mrp_db.sql (may take a few minutes)..." -ForegroundColor Cyan
    cmd /c "`"$($client.FullName)`" -u root $passArg -h 127.0.0.1 -P $DbPort --max_allowed_packet=512M $dbName < `"$SqlDump`""
    if ($LASTEXITCODE -ne 0) { Fail "Import failed. Run again with -ReimportDb after fixing the error above." }
} else {
    Write-Host "Database has $count tables, import skipped." -ForegroundColor Gray
}

# ---------- Backend + frontend ----------
function Start-App($folder, $title) {
    $script = if ((Get-Content (Join-Path $folder "package.json") -Raw) -match '"dev"\s*:') { "dev" } else { "start" }
    Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "`$Host.UI.RawUI.WindowTitle='$title'; Set-Location '$folder'; npm run $script"
}

Write-Host "Starting backend (port $backendPort)..." -ForegroundColor Cyan
Start-App $Backend "BACKEND"
for ($i = 0; $i -lt 120 -and -not (Test-Port $backendPort); $i++) { Start-Sleep 1 }
if (-not (Test-Port $backendPort)) { Fail "Backend did not start. Send me the first error from the BACKEND window." }

Write-Host "Starting frontend..." -ForegroundColor Cyan
Start-App $Frontend "FRONTEND"
for ($i = 0; $i -lt 60 -and -not (Test-Port 5173); $i++) { Start-Sleep 1 }
if (-not (Test-Port 5173)) { Fail "Frontend did not start on 5173. Check the FRONTEND window." }

if (-not $NoBrowser) { Start-Process $AppUrl }
Write-Host "`nApp: $AppUrl" -ForegroundColor Green