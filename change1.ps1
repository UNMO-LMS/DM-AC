# change17.ps1 - 2 unused purane pages hatao, frontend build, phir commit + push
# Run (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change17.ps1
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot
$branch = 'code2feature/quotation-extension-canvas'
$files = 'frontend/src/pages/customers/CustomerList.tsx', 'frontend/src/pages/vendors/VendorList.tsx'

function Stop-Script($msg) { Write-Host "STOP: $msg" -ForegroundColor Red; exit 1 }

if ((git rev-parse --abbrev-ref HEAD) -ne $branch) { Stop-Script "Aap '$branch' par nahi hain." }

git rm --quiet --ignore-unmatch -- $files
if ($LASTEXITCODE -ne 0) { Stop-Script 'Files remove nahi huin.' }

Push-Location frontend
npm run build
$ok = $LASTEXITCODE -eq 0
Pop-Location
if (-not $ok) { Stop-Script 'Build fail hai, commit nahi kiya. Error paste karein.' }

git diff --cached --quiet -- $files
if ($LASTEXITCODE -ne 0) {
    git commit -m 'Remove unused CustomerList and VendorList pages' -- $files
    if ($LASTEXITCODE -ne 0) { Stop-Script 'Commit fail ho gaya.' }
}
git push origin "HEAD:refs/heads/$branch"
if ($LASTEXITCODE -ne 0) { Stop-Script 'Push fail ho gaya.' }
Write-Host 'Build pass aur push ho gaya.' -ForegroundColor Green