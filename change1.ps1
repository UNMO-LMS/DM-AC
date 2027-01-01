# change2.ps1 - Support chat: local delivery to admin panel + "New Chat" in Live Support (frontend only)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$widget = 'frontend/src/components/ai/AiAssistantWidget.tsx'
$vite = 'frontend/vite.config.ts'

if (-not (Test-Path (Join-Path $root $widget))) { throw "Run this from the Code2 folder ($widget not found in $root)." }
if ([IO.File]::ReadAllText((Join-Path $root $widget)).Contains('startSupportChat')) {
    Write-Host 'change2 is already applied. Nothing to do.' -ForegroundColor Yellow; return
}

$files = @{}
$crlf = @{}
function Edit-Code([string]$file, [string]$old, [string]$new, [int]$count = 1) {
    if (-not $files.ContainsKey($file)) {
        $text = [IO.File]::ReadAllText((Join-Path $root $file), [Text.Encoding]::UTF8)
        $crlf[$file] = $text.Contains("`r`n")
        $files[$file] = $text.Replace("`r`n", "`n")
    }
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $found = $files[$file].Split([string[]]@($old), [StringSplitOptions]::None).Count - 1
    if ($found -ne $count) { throw "Expected $count match(es), found $found in $file. No files were changed. Code: $($old.Split("`n")[0])" }
    $files[$file] = $files[$file].Replace($old, $new)
}

# ---------- Module 1: send local support messages to the local support-system ----------
Edit-Code $vite @'
    proxy: {
      '/api': {
'@ @'
    proxy: {
      // Local dev only: Live Support goes straight to the local support-system (port 4500).
      // Must stay above '/api', the first match wins.
      '/api/support-system': {
        target: process.env.VITE_SUPPORT_PROXY || 'http://localhost:4500',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/support-system/, '/api'),
        headers: { Authorization: `Bearer ${process.env.VITE_SUPPORT_KEY || 'COMPANY_A_SECRET_KEY'}` },
      },
      '/api': {
'@

# ---------- Module 2: "New Chat" opens a new ticket while in Live Support ----------
Edit-Code $widget @'
  const startNewChat = async () => {
'@ @'
  const startSupportChat = async () => {
    const ok = await supportApiService.resetConversation(user?.email);
    const note: ChatMessage = {
      role: "system",
      content: ok
        ? "New support chat started. Send your message and our team will reply here."
        : "Could not start a new support chat. Please check that the support system is running.",
      timestamp: formatCurrentTime(),
      createdAt: new Date().toISOString(),
    };
    if (!ok) {
      setMessages((prev) => [...prev, note]);
      return;
    }
    setSupportConversationId(null);
    setSupportTicketClosed(false);
    setAttachedFile(null);
    setInput("");
    setMessages([note]);
  };

  const startNewChat = async () => {
'@

Edit-Code $widget 'onClick={() => void startNewChat()}' 'onClick={() => void (supportMode ? startSupportChat() : startNewChat())}' 2

# ---------- Save (with backup) ----------
$backup = Join-Path $root ".patch-backup/change2-$(Get-Date -Format yyyyMMdd-HHmmss)"
foreach ($file in $files.Keys) {
    $source = Join-Path $root $file
    $copy = Join-Path $backup $file
    New-Item -ItemType Directory -Force -Path (Split-Path $copy -Parent) | Out-Null
    Copy-Item $source $copy
    $text = $files[$file]
    if ($crlf[$file]) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($source, $text, $utf8)
    Write-Host "Updated: $file" -ForegroundColor Green
}
Write-Host "Backup: $backup" -ForegroundColor Gray

# ---------- Check (read only) ----------
$envFile = Join-Path $root 'backend/.env'
if (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*SUPPORT_SYSTEM_URL\s*=' } | Select-Object -Last 1
    if ($line) { Write-Host "backend/.env has: $line" -ForegroundColor Yellow }
    else { Write-Host 'backend/.env has no SUPPORT_SYSTEM_URL (default is http://localhost:4500).' }
}
Write-Host "`nNow restart the FRONTEND window (npm run dev), keep support-system running on 4500," -ForegroundColor Cyan
Write-Host "and open http://localhost:5173/app (not port 4000)." -ForegroundColor Cyan