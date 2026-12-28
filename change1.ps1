# fix-code2.ps1 - frontend build errors + MariaDB start + backup + db:migrate
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\fix-code2.ps1
$ErrorActionPreference = 'Stop'
function Fail($m) { Write-Host "STOP: $m" -ForegroundColor Red; exit 1 }
function Step($m) { Write-Host "`n== $m ==" -ForegroundColor Cyan }

$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend/src'))) { Fail 'Ye script Code2 folder mein rakh kar chalayen.' }
Set-Location -LiteralPath $root

$utf8 = New-Object System.Text.UTF8Encoding($false)
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$parent = Split-Path $root -Parent
$backup = Join-Path $parent "code2-fix-backup-$stamp"   # Code2 se bahar, taake push na ho
New-Item -ItemType Directory -Force $backup | Out-Null

# ---------------- 1. Build errors ----------------
Step 'Module 1: CalendarRightPanel unused imports'
$cal = Join-Path $root 'frontend/src/components/calendar/CalendarRightPanel.tsx'
if (Test-Path $cal) {
    $old = [IO.File]::ReadAllText($cal, $utf8)
    $new = $old.Replace('import { isSameDay, eventOccursOnDay } from "../../lib/calendarUtils";', 'import { isSameDay } from "../../lib/calendarUtils";')
    $new = [regex]::Replace($new, 'import \{ layerColor \} from "\.\./\.\./lib/calendarTheme";\r?\n', '')
    if ($new -ne $old) {
        Copy-Item $cal (Join-Path $backup 'CalendarRightPanel.tsx')
        [IO.File]::WriteAllText($cal, $new, $utf8)
        Write-Host 'Fixed.' -ForegroundColor Green
    } else { Write-Host 'Pehle se theek.' }
}

Step 'Module 2: purani CustomerList / VendorList hatana'
foreach ($rel in 'frontend/src/pages/customers/CustomerList.tsx', 'frontend/src/pages/vendors/VendorList.tsx') {
    $file = Join-Path $root $rel
    if (-not (Test-Path $file)) { continue }
    $name = [IO.Path]::GetFileNameWithoutExtension($file)
    $used = Get-ChildItem (Join-Path $root 'frontend/src') -Recurse -Include *.ts, *.tsx |
        Where-Object { $_.Name -ne "$name.tsx" } |
        Select-String -Pattern "[/']$name[`"']" -List
    if ($used) { Fail "$name abhi import ho rahi hai: $($used.Path -join ', ')" }
    Move-Item $file (Join-Path $backup "$name.tsx")
    Write-Host "$name backup folder mein move ho gayi." -ForegroundColor Green
}

Step 'Frontend build'
npm run build:frontend
if ($LASTEXITCODE -ne 0) { Fail 'Frontend build fail. Poora output bhejen.' }

# ---------------- 2. Database ----------------
Step 'Module 3: MariaDB start'
$envFile = Join-Path $root 'backend/.env'
if (-not (Test-Path $envFile)) { Fail 'backend\.env nahi mili. MRP\Staging\backend\.env copy karen, phir dobara chalayen.' }
function Get-EnvVal($name, $default) {
    $line = Get-Content $envFile | Where-Object { $_ -match "^\s*$name\s*=" } | Select-Object -Last 1
    if (-not $line) { return $default }
    $v = ($line -split '=', 2)[1].Trim().Trim('"').Trim("'")
    if ($v) { return $v } else { return $default }
}
$dbHost = Get-EnvVal 'DB_HOST' '127.0.0.1'
$dbPort = [int](Get-EnvVal 'DB_PORT' '3306')
$dbUser = Get-EnvVal 'DB_USER' 'root'
$dbPass = Get-EnvVal 'DB_PASS' ''
$dbName = Get-EnvVal 'DB_NAME' 'mrp_db'
if ($dbHost -notin '127.0.0.1', 'localhost') { Fail "DB_HOST '$dbHost' local nahi hai. Live database par migration nahi chalaunga." }

$mariaRoot = Join-Path $parent 'mariadb'
$mariaData = Join-Path $parent 'mariadb-data'
if (-not (Test-Path $mariaRoot)) { Fail "Folder nahi mila: $mariaRoot" }
if (-not (Test-Path (Join-Path $mariaData 'mysql'))) { Fail "$mariaData initialise nahi hai. Pehle MRP\Staging se run-dev.ps1 chalayen." }
$exe = Get-ChildItem $mariaRoot -Recurse -File -Filter *.exe
$server = $exe | Where-Object { $_.Name -in 'mariadbd.exe', 'mysqld.exe' } | Select-Object -First 1
$client = $exe | Where-Object { $_.Name -in 'mariadb.exe', 'mysql.exe' } | Select-Object -First 1
$dump = $exe | Where-Object { $_.Name -in 'mariadb-dump.exe', 'mysqldump.exe' } | Select-Object -First 1
if (-not ($server -and $client -and $dump)) { Fail "MariaDB exe files nahi milin: $mariaRoot" }

function Test-Port { [bool](Get-NetTCPConnection -LocalPort $dbPort -State Listen -ErrorAction SilentlyContinue) }
if (-not (Test-Port)) {
    Start-Process -FilePath $server.FullName -ArgumentList "--datadir=`"$mariaData`"", "--port=$dbPort", '--console' -WorkingDirectory $server.DirectoryName
    for ($i = 0; $i -lt 40 -and -not (Test-Port); $i++) { Start-Sleep 1 }
}
if (-not (Test-Port)) { Fail "MariaDB port $dbPort par start nahi hua. Us ki window dekhen." }
Write-Host "MariaDB chal raha hai (port $dbPort). Us window ko band na karen." -ForegroundColor Green

Step 'Module 4: database backup'
$ErrorActionPreference = 'Continue'
$env:MYSQL_PWD = $dbPass
$conn = @('-h', '127.0.0.1', '-P', "$dbPort", '-u', $dbUser)
$count = & $client.FullName @conn -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$dbName'"
if ($LASTEXITCODE -ne 0) { Fail 'Database login fail. backend\.env ka DB_USER / DB_PASS check karen.' }
if ([int]($count | Select-Object -Last 1) -eq 0) { Fail "Database '$dbName' khali hai. Pehle run-dev.ps1 se SQL import karen." }
$sql = Join-Path $backup "$dbName.sql"
& $dump.FullName @conn "--result-file=$sql" $dbName
if ($LASTEXITCODE -ne 0) { Fail 'Backup fail. Migration nahi chalayi.' }
$env:MYSQL_PWD = $null
Write-Host "Backup: $sql" -ForegroundColor Green

Step 'Module 5: migrations'
npm run db:migrate
if ($LASTEXITCODE -ne 0) { Fail 'Migration fail. Poora output bhejen.' }

# Sync backups git mein na jayen
$exclude = Join-Path $root '.git/info/exclude'
if ((Test-Path $exclude) -and -not (Select-String -Path $exclude -SimpleMatch 'Code2-sync-logs/' -Quiet)) {
    Add-Content $exclude "`nCode2-sync-logs/" -Encoding ASCII
}
Write-Host "`nHo gaya. Backup folder: $backup" -ForegroundColor Green