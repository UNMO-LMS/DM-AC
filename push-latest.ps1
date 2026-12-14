param([string]$Message = "Update $(Get-Date -Format 'yyyy-MM-dd HH:mm')")

Set-Location $PSScriptRoot

function Fail($text) { Write-Host "ERROR: $text" -ForegroundColor Red; exit 1 }

if (-not (Test-Path ".git")) { Fail "Ye script repo ke root folder mein rakho." }
$branch = git branch --show-current
if (-not $branch) { Fail "Detached HEAD. Pehle koi branch checkout karo." }

# Local-only files (.git/info/exclude is never pushed)
$exclude = ".git/info/exclude"
$current = @()
if (Test-Path $exclude) { $current = @(Get-Content $exclude) }
$rules = @(".env", ".env.*", "!.env.example", "backend/uploads/", "backend/tmp/",
           "backend/feedback-submissions.json", "code-export.txt", "ui-files-to-share.txt", "*.ps1")
$missing = @($rules | Where-Object { $current -notcontains $_ })
if ($missing.Count -gt 0) { Add-Content $exclude -Value (@("") + $missing) -Encoding ASCII }

if (git diff --name-only --diff-filter=U) { git diff --name-only --diff-filter=U; Fail "Pehle ye conflicts resolve karo." }
git add -A
if ($LASTEXITCODE -ne 0) { Fail "git add failed." }

$bad = @(git diff --cached --name-only --diff-filter=AMR | Where-Object {
    ($_ -match '(^|/)\.env($|\.)' -and $_ -notmatch '\.(example|template)$') -or
    ($_ -match '(^|/)uploads/(payslips|profiles)/')
})
if ($bad.Count -gt 0) {
    $bad | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
    git reset -q
    Fail "Sensitive files mili hain. Kuch commit nahi hua."
}

git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    git commit -m $Message
    if ($LASTEXITCODE -ne 0) { Fail "Commit failed." }
}

if ($branch -ne "main") {
    git checkout main
    if ($LASTEXITCODE -ne 0) { Fail "main checkout nahi hua." }
}

git fetch origin main
if ($LASTEXITCODE -ne 0) { Fail "Fetch failed. Upar wala message dekho." }
git merge --no-edit origin/main
if ($LASTEXITCODE -ne 0) {
    git diff --name-only --diff-filter=U | ForEach-Object { Write-Host "  CONFLICT: $_" -ForegroundColor Yellow }
    Fail "Merge fail hua. Upar wala message dekho."
}

if ($branch -ne "main") {
    git merge --no-edit $branch
    if ($LASTEXITCODE -ne 0) { Fail "Merge conflict. Fix karo, 'git add -A', 'git commit', phir dobara chalao." }
}

git push origin main
if ($LASTEXITCODE -ne 0) { Fail "Push failed. Upar wala message dekho." }

Write-Host "Done: code main par push ho gaya." -ForegroundColor Green