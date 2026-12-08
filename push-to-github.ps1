# ============================================================
#  push-to-github.ps1
#  Code2 folder ko GitHub par PUBLIC repo "DM-AC" ma push karta ha
# ============================================================

$GitHubUser = "UNMO-LMS"
$GitEmail   = "unmogip.library@gmail.com"
$RepoName   = "DM-AC"
$Branch     = "main"

# Script jis folder ma ha wahin kaam kare (Code2)
Set-Location -Path $PSScriptRoot
Write-Host "Working folder: $(Get-Location)" -ForegroundColor Cyan

# ---------- 1. Git installed ha? ----------
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "Git installed nahi ha. Pehle install karo: https://git-scm.com/download/win" -ForegroundColor Red
    exit 1
}

# ---------- 2. .gitignore (secrets / bhari files push na hon) ----------
if (-not (Test-Path ".gitignore")) {
@"
# dependencies
node_modules/
**/node_modules/

# environment / secrets
.env
.env.*
!env.local.template
**/.env
**/.env.*

# build output
dist/
build/
coverage/
test-results/
*.log

# uploads / sensitive user data
backend/uploads/
backend/output/
backend/tmp/
backend/feedback-submissions.json

# misc
code-export.txt
*.backup
.DS_Store
Thumbs.db
.vscode/
.idea/
"@ | Set-Content -Path ".gitignore" -Encoding UTF8
    Write-Host ".gitignore bana di." -ForegroundColor Green
}

# ---------- 3. git init ----------
if (-not (Test-Path ".git")) {
    git init
}
git config user.name  $GitHubUser
git config user.email $GitEmail
git branch -M $Branch

# ---------- 4. Commit ----------
git add -A
git commit -m "Initial commit - DM-AC" 2>&1 | Out-Host

# ---------- 5. GitHub repo banao + push ----------
$cleanUrl = "https://github.com/$GitHubUser/$RepoName.git"

if (Get-Command gh -ErrorAction SilentlyContinue) {
    # --- Tareeqa A: GitHub CLI ---
    $loggedUser = (gh api user --jq .login 2>$null)
    if ($LASTEXITCODE -ne 0 -or $loggedUser -ne $GitHubUser) {
        if ($loggedUser) {
            Write-Host "gh abhi '$loggedUser' se login ha, '$GitHubUser' chahiye. Logout kar raha hun..." -ForegroundColor Yellow
            gh auth logout --hostname github.com 2>$null
        }
        Write-Host ""
        Write-Host "Browser khud kholo: https://github.com/login/device" -ForegroundColor Yellow
        Write-Host "(Make sure browser ma $GitHubUser login ho)" -ForegroundColor Yellow
        gh auth login --hostname github.com --git-protocol https --web
    }
    gh repo create "$GitHubUser/$RepoName" --public --source . --remote origin --push
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Repo shayad pehle se ha, sirf push kar raha hun..." -ForegroundColor Yellow
        git remote remove origin 2>$null
        git remote add origin $cleanUrl
        git push -u origin $Branch
    }
}
else {
    # --- Tareeqa B: Personal Access Token ---
    Write-Host ""
    Write-Host "GitHub CLI nahi mili. Personal Access Token chahiye." -ForegroundColor Yellow
    Write-Host "Yahan banao: https://github.com/settings/tokens/new  (scope: repo)" -ForegroundColor Yellow
    $secure = Read-Host "Token paste karo" -AsSecureString
    $token  = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
                [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))

    $headers = @{
        Authorization = "token $token"
        Accept        = "application/vnd.github+json"
        "User-Agent"  = "push-to-github-script"
    }
    $body = @{ name = $RepoName; private = $false; description = "DM-AC" } | ConvertTo-Json

    try {
        Invoke-RestMethod -Uri "https://api.github.com/user/repos" -Method Post -Headers $headers -Body $body -ContentType "application/json" | Out-Null
        Write-Host "Repo '$RepoName' ban gaya (public)." -ForegroundColor Green
    }
    catch {
        Write-Host "Repo banane ma masla (shayad pehle se ha): $($_.Exception.Message)" -ForegroundColor Yellow
    }

    git remote remove origin 2>$null
    git remote add origin "https://$GitHubUser`:$token@github.com/$GitHubUser/$RepoName.git"
    git push -u origin $Branch

    # token ko remote URL se hata do
    git remote set-url origin $cleanUrl
}

Write-Host ""
Write-Host "Done! Repo: https://github.com/$GitHubUser/$RepoName" -ForegroundColor Green