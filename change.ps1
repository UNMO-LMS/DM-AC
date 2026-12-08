# change.ps1 (keep in Code2) - Does everything: database, .env, import, packages, start.
# No XAMPP, winget or admin rights needed. Safe to run again.

$Root      = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$Materials = 'D:\Rozmarrah-CUST\DigiAmplify\MRP-System\Materials'
$EnvSrc    = Join-Path $Materials 'DOC-20261208-WA0000.env'
$Dump      = Join-Path $Materials 'mrp_db.sql'
$Db        = 'mrp_db'
$Port      = 3307
$Tools     = Join-Path (Split-Path $Root -Parent) 'mariadb'
$Data      = Join-Path (Split-Path $Root -Parent) 'mariadb-data'

function Fail($m) { Write-Host "ERROR: $m" -ForegroundColor Red; exit 1 }
function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }

Step '[1/7] Checks'
# If this Code2 is the cut-down copy, restore the original files from Code1
if (-not (Test-Path (Join-Path $Root 'backend\scripts\sync-shared.js'))) {
    $src = Join-Path (Split-Path $Root -Parent) 'Code1\mrpsystem'
    if (-not (Test-Path (Join-Path $src 'backend\scripts\sync-shared.js'))) { Fail "Original project not found: $src" }
    Write-Host 'Cut-down copy found. Restoring original files from Code1...' -ForegroundColor Yellow
    foreach ($dir in 'backend', 'frontend', 'shared') {
        robocopy (Join-Path $src $dir) (Join-Path $Root $dir) /E /XD node_modules dist /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { Fail "Copy failed for $dir" }
    }
    Get-ChildItem $src -File | Where-Object Name -match '^(package(-lock)?\.json|(postcss|tailwind)\.config\.js)$' |
        Copy-Item -Destination $Root -Force
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Node.js is not installed.' }
if (-not (Test-Path $EnvSrc)) { Fail "Env file not found: $EnvSrc" }
if (-not (Test-Path $Dump))   { Fail "SQL file not found: $Dump" }

function PortOpen {
    $c = New-Object Net.Sockets.TcpClient
    try { $c.Connect('127.0.0.1', $Port); $true } catch { $false } finally { $c.Close() }
}
function Find-Tool($name) {
    Get-ChildItem $Tools -Recurse -Filter $name -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
}

Step '[2/7] Portable MariaDB (MySQL compatible)'
if (-not (Find-Tool 'mariadbd.exe')) {
    New-Item -ItemType Directory -Force $Tools | Out-Null
    # A ZIP you downloaded yourself is used first
    $zip = Get-ChildItem "$env:USERPROFILE\Downloads\mariadb-*-winx64.zip" -ErrorAction SilentlyContinue |
        Where-Object Name -notmatch 'debug' | Select-Object -First 1 -ExpandProperty FullName
    if (-not $zip) {
        $zip = Join-Path $Tools 'mariadb.zip'
        try {
            [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            $ProgressPreference = 'SilentlyContinue'
            $json = (Invoke-WebRequest 'https://downloads.mariadb.org/rest-api/mariadb/11.4/latest/' -UseBasicParsing).Content | ConvertFrom-Json
            $file = $json.releases.PSObject.Properties.Value.files |
                Where-Object { $_.file_name -match '^mariadb-[\d.]+-winx64\.zip$' } | Select-Object -First 1
            if (-not $file) { throw 'ZIP not found in the release list' }
            Write-Host "Downloading $($file.file_name) (please wait)..."
            curl.exe -L --fail -o "$zip" $file.file_download_url   # shows % progress
            if ($LASTEXITCODE -ne 0) { Remove-Item $zip -ErrorAction SilentlyContinue; throw 'curl failed' }
        } catch {
            Fail "Download failed ($_). Download the 'Windows x86_64 ZIP' from https://mariadb.org/download into your Downloads folder, then run again."
        }
    }
    Write-Host 'Extracting...'
    Expand-Archive $zip -DestinationPath $Tools -Force
}
$server  = Find-Tool 'mariadbd.exe'
$mysql   = Find-Tool 'mariadb.exe'
$install = Find-Tool 'mariadb-install-db.exe'
if (-not ($server -and $mysql -and $install)) { Fail "MariaDB files are incomplete. Delete $Tools and run again." }

if (-not (Test-Path (Join-Path $Data 'mysql'))) {
    & $install "--datadir=$Data"
    if ($LASTEXITCODE -ne 0) { Fail 'Could not create the database folder.' }
}
if (-not (PortOpen)) {
    Start-Process $server -WindowStyle Hidden -ArgumentList @(
        "--datadir=`"$Data`"", "--port=$Port", '--bind-address=127.0.0.1', '--max-allowed-packet=512M')
    for ($i = 0; $i -lt 60 -and -not (PortOpen); $i++) { Start-Sleep 1 }
    if (-not (PortOpen)) { Fail "Database did not start. See the .err file in $Data" }
}
Write-Host "Database running on port $Port"

Step '[3/7] Safe local backend\.env'
$envPath = Join-Path $Root 'backend\.env'
$user = 'root'
$pass = ''

# Local settings that replace the live ones: no real email, no live Xero/QuickBooks
$set = [ordered]@{
    NODE_ENV='development'; PORT='4000'; DB_HOST='127.0.0.1'; DB_PORT="$Port"; DB_NAME=$Db; DB_USER=$user; DB_PASS=$pass
    EMAILS_ENABLED='false'; SEND_AUTH_EMAILS='false'
}
$blank = '^(SMTP_|IMAP_|RESEND_|XERO_|QUICKBOOKS_|SUPPORT_|UPLOADS_DIR|DB_PASSWORD)'

if (Test-Path $envPath) { Copy-Item $envPath "$envPath.bak-$(Get-Date -Format yyyyMMdd-HHmmss)" }
$lines = foreach ($line in Get-Content $EnvSrc) {
    if ($line -match '^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=') {
        $k = $Matches[1]
        if ($set.Contains($k) -or $k -match $blank) { continue }
    }
    $line
}
$lines = @($lines) + ($set.Keys | ForEach-Object { "$_=$($set[$_])" })
if (-not ($lines -match '^\s*JWT_SECRET\s*=\s*\S')) { $lines += "JWT_SECRET=local-$([guid]::NewGuid().ToString('N'))" }
[IO.File]::WriteAllLines($envPath, [string[]]$lines, (New-Object Text.UTF8Encoding($false)))
Write-Host 'Written: backend\.env (emails and live integrations are OFF)'

Step '[4/7] Database'
$conn = @('-h', '127.0.0.1', '-P', "$Port", '-u', $user)
$count = & $mysql @conn -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$Db';"
if ($LASTEXITCODE -ne 0) { Fail 'Cannot connect to MySQL. Is it running? Is the password correct?' }
if ([int]$count -gt 0) {
    Write-Host "$Db already has $count tables. Import skipped." -ForegroundColor Yellow
} else {
    & $mysql @conn -e "CREATE DATABASE IF NOT EXISTS $Db CHARACTER SET utf8mb4;"
    Write-Host 'Importing mrp_db.sql (can take a few minutes)...'
    $sql = $Dump.Replace('\', '/')
    $total = [Math]::Max(1, @(Select-String -LiteralPath $Dump -Pattern '^CREATE TABLE').Count)
    $p = Start-Process $mysql -NoNewWindow -PassThru -ArgumentList ($conn + @(
        '--default-character-set=utf8mb4', '--max-allowed-packet=512M', $Db, '-e', "`"source $sql`""))
    $null = $p.Handle
    $clock = [Diagnostics.Stopwatch]::StartNew()
    while (-not $p.HasExited) {
        $done = [int](& $mysql @conn -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$Db';")
        $pct = [Math]::Min(99, [int](100 * $done / $total))
        Write-Progress -Activity 'Importing database' -Status "$done of $total tables, $([int]$clock.Elapsed.TotalSeconds) sec" -PercentComplete $pct
        Start-Sleep 2
    }
    Write-Progress -Activity 'Importing database' -Completed
    if ($p.ExitCode -ne 0) {
        & $mysql @conn -e "DROP DATABASE $Db;"
        Fail 'Import failed. Send me the error shown above.'
    }
}

Set-Location $Root
Step '[5/7] Packages'
npm install --ignore-scripts
if ($LASTEXITCODE -ne 0) { Fail 'npm install failed.' }
npm rebuild esbuild puppeteer
npm run tailwind:build --workspace=backend

Step '[6/7] Migrations (local database)'
npm run db:migrate
if ($LASTEXITCODE -ne 0) { Write-Host 'Migration reported an error. Send me the output. Starting anyway.' -ForegroundColor Yellow }

Step '[7/7] Start - open http://localhost:4000/login   (Ctrl+C to stop)'
npm run dev