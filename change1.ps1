# fix-push.ps1 - push-latest.ps1 ka pull step theek karta hai. Code2 folder se chalayen.
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$file = Join-Path $root 'push-latest.ps1'
if (-not (Test-Path -LiteralPath $file)) { Write-Host "push-latest.ps1 nahi mili." -ForegroundColor Red; exit 1 }
$t = [IO.File]::ReadAllText($file)

$new = @'
git fetch origin main
if ($LASTEXITCODE -ne 0) { Fail "Fetch failed. Upar wala message dekho." }
git merge --no-edit origin/main
if ($LASTEXITCODE -ne 0) {
    git diff --name-only --diff-filter=U | ForEach-Object { Write-Host "  CONFLICT: $_" -ForegroundColor Yellow }
    Fail "Merge fail hua. Upar wala message dekho."
}
'@

$guard = @'
if (git diff --name-only --diff-filter=U) { git diff --name-only --diff-filter=U; Fail "Pehle ye conflicts resolve karo." }
git add -A
'@

$pull = [regex]'(?m)^git pull --no-rebase --no-edit origin main\r?\nif \(\$LASTEXITCODE -ne 0\) \{[^\r\n]*\}'
if ($pull.IsMatch($t)) {
  $t = $pull.Replace($t, { param($m) $new }, 1)
  $add = [regex]'(?m)^git add -A(?=\r?$)'
  $t = $add.Replace($t, { param($m) $guard }, 1)
  [IO.File]::WriteAllText($file, $t, (New-Object Text.UTF8Encoding($false)))
  Write-Host "push-latest.ps1 theek ho gayi." -ForegroundColor Green
} else {
  Write-Host "Pull line pehle hi badli hui hai." -ForegroundColor Yellow
}

& $file