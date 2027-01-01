# change1.ps1 - fix: two WebSocket proxies grabbing the same connection (reload hang)
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# Changes only backend\src\server.ts. No backup files are created.
$ErrorActionPreference = "Stop"

$file = Join-Path (Get-Location).Path "backend\src\server.ts"
if (-not (Test-Path $file)) { Write-Host "Not found: $file  (run this from the Code2 folder)" -ForegroundColor Red; exit 1 }

$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw  = [System.IO.File]::ReadAllText($file, $utf8)
$crlf = $raw.Contains("`r`n")
$code = $raw.Replace("`r`n", "`n")

if ($code.Contains("WS-UPGRADE-ROUTER")) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }

function Edit-Once([string]$text, [string]$pattern, [string]$replacement, [string]$label) {
    $re = New-Object System.Text.RegularExpressions.Regex($pattern)
    $n = $re.Matches($text).Count
    if ($n -ne 1) { Write-Host "Step '$label' failed (matches: $n). server.ts was NOT changed." -ForegroundColor Red; exit 1 }
    Write-Host "OK: $label" -ForegroundColor Green
    return $re.Replace($text, $replacement)
}

# 1) Support System proxy: keep a reference, no automatic WebSocket capture
$code = Edit-Once $code 'app\.use\(\n  "/api/support-system",\n  \.\.\.apiAuth,\n  createProxyMiddleware\(\{\n((?:    .*\n)+?)  \}\)\n\);\n' (
    'const supportProxy = createProxyMiddleware({' + "`n" + '$1});' + "`n" + 'app.use("/api/support-system", ...apiAuth, supportProxy);' + "`n") "support proxy"
$code = Edit-Once $code '(pathRewrite: \{ "\^/api/support-system": "/api" \},\n|changeOrigin: true,\n)    ws: true,\n(?=(?:    .*\n)*?\}\);\napp\.use\("/api/support-system")' '$1' "support proxy ws off"

# 2) Vite proxy: same
$code = Edit-Once $code '(const viteProxy = createProxyMiddleware\(\{\n    target: viteTarget,\n    changeOrigin: true,\n)    ws: true,\n  \}\);\n' (
    '$1  });' + "`n" + '  viteUpgradeProxy = viteProxy;' + "`n") "vite proxy ws off"
$code = Edit-Once $code '(const reactShellAuth = \[requireAuth\];\n)' (
    'let viteUpgradeProxy: ReturnType<typeof createProxyMiddleware> | undefined;' + "`n" + '$1') "vite proxy variable"

# 3) One router that sends each WebSocket to exactly one target
$code = Edit-Once $code '    app\.listen\(PORT, \(\) => \{\n' ('    const server = app.listen(PORT, () => {' + "`n") "server handle"

$router = @'
    // WS-UPGRADE-ROUTER: each WebSocket goes to one proxy only
    server.on("upgrade", (req, socket, head) => {
      const url = req.url || "";
      if (url.startsWith("/api/support-system")) {
        supportProxy.upgrade?.(req as any, socket as any, head);
      } else if (viteUpgradeProxy) {
        viteUpgradeProxy.upgrade?.(req as any, socket as any, head);
      } else {
        socket.destroy();
      }
    });
'@
$router = $router.Replace("`r`n", "`n").Replace('$', '$$')
$code = Edit-Once $code '(\n    \}\);\n)(?=  \}\)\n  \.catch\(\(err\) => \{\n    console\.error\("[^"\n]*DB connection failed)' ('${1}' + "`n" + $router + "`n") "upgrade router"

if ($crlf) { $code = $code.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($file, $code, $utf8)
Write-Host "`nDone. Stop the backend (Ctrl+C), start it again, then hard refresh (Ctrl+Shift+R)." -ForegroundColor Cyan