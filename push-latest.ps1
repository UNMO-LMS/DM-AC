param(
    [string]$Message = "Update $(Get-Date -Format 'yyyy-MM-dd HH:mm')",
    [string]$Remote = ""
)

Set-Location $PSScriptRoot

function Fail($text) { Write-Host "ERROR: $text" -ForegroundColor Red; exit 1 }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail "Git is not installed." }

if (-not (Test-Path ".git")) {
    if (-not $Remote) { Fail "No git repo here. Run: .\push-latest.ps1 -Remote <repo-url>" }
    git init
    git branch -M main
}

if ($Remote) {
    if ((git remote) -contains "origin") { git remote set-url origin $Remote }
    else { git remote add origin $Remote }
}
if (-not ((git remote) -contains "origin")) { Fail "No 'origin' remote. Pass -Remote <repo-url>" }

# Keep secrets, backups and private data out of the repo
$ignore = @("node_modules/", "_backup/", ".env", ".env.*", "!.env.example",
            "backend/uploads/", "backend/tmp/", "backend/feedback-submissions.json", "code-export.txt")
$current = @()
if (Test-Path ".gitignore") { $current = @(Get-Content ".gitignore") }
$missing = @($ignore | Where-Object { $current -notcontains $_ })
if ($missing.Count -gt 0) { Add-Content ".gitignore" -Value (@("") + $missing) -Encoding ASCII }

git add -A
if ($LASTEXITCODE -ne 0) { Fail "git add failed." }

# Stop if a sensitive file is about to be committed
$bad = @(git diff --cached --name-only --diff-filter=AMR | Where-Object {
    ($_ -match '(^|/)\.env($|\.)' -and $_ -notmatch '\.(example|template)$') -or
    ($_ -match '(^|/)uploads/(payslips|profiles)/')
})
if ($bad.Count -gt 0) {
    $bad | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
    git reset -q
    Fail "Sensitive files found (listed above). Nothing was committed."
}

git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    git commit -m $Message
    if ($LASTEXITCODE -ne 0) { Fail "Commit failed." }
} else {
    Write-Host "No new changes to commit, pushing existing commits." -ForegroundColor Yellow
}

$branch = git branch --show-current
if (-not $branch) { Fail "Detached HEAD. Checkout a branch first." }

git ls-remote --exit-code --heads origin $branch | Out-Null
if ($LASTEXITCODE -eq 0) {
    git pull --rebase origin $branch
    if ($LASTEXITCODE -ne 0) { Fail "Pull failed. Fix conflicts, run 'git rebase --continue', then run this again." }
}

git push -u origin $branch
if ($LASTEXITCODE -ne 0) { Fail "Push failed. Check the message above." }

Write-Host "Done: pushed '$branch' to origin." -ForegroundColor Green