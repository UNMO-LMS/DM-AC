# change3.ps1 - fix "Rendered more hooks than during the previous render" (frontend only)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$widget = 'frontend/src/components/ai/AiAssistantWidget.tsx'

if (-not (Test-Path (Join-Path $root $widget))) { throw "Run this from the Code2 folder ($widget not found in $root)." }
$script:text = [IO.File]::ReadAllText((Join-Path $root $widget), [Text.Encoding]::UTF8)
if (-not $script:text.Contains('pendingAiQuestion')) { throw 'change1 is not applied, so this fix is not needed.' }
if ($script:text.Contains('askAiRef')) { Write-Host 'change3 is already applied.' -ForegroundColor Yellow; return }

$crlf = $script:text.Contains("`r`n")
$script:text = $script:text.Replace("`r`n", "`n")
function Edit-Code([string]$old, [string]$new) {
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $found = $script:text.Split([string[]]@($old), [StringSplitOptions]::None).Count - 1
    if ($found -ne 1) { throw "Expected 1 match, found $found. No files were changed. Code: $($old.Split("`n")[0])" }
    $script:text = $script:text.Replace($old, $new)
}

# 1) The hook must run on every render, so it goes above the early "return null"
Edit-Code @'
  const firstName = (status?.userName || "").trim().split(/\s+/)[0] || "there";
'@ @'
  /** Filled further down, once sendMessage exists. */
  const askAiRef = useRef<(question: string) => void>(() => {});

  useEffect(() => {
    if (!pendingAiQuestion || supportMode || !sessionReady) return;
    setPendingAiQuestion("");
    askAiRef.current(pendingAiQuestion);
  }, [pendingAiQuestion, supportMode, sessionReady]);

  const firstName = (status?.userName || "").trim().split(/\s+/)[0] || "there";
'@

# 2) Replace the old hook (it was below the early return) with a plain assignment
Edit-Code @'
  useEffect(() => {
    if (!pendingAiQuestion || supportMode || !sessionReady) return;
    setPendingAiQuestion("");
    void sendMessage(pendingAiQuestion, true);
  }, [pendingAiQuestion, supportMode, sessionReady]);

  const send = () => {
'@ @'
  askAiRef.current = (question) => void sendMessage(question, true);

  const send = () => {
'@

$out = $script:text
if ($crlf) { $out = $out.Replace("`n", "`r`n") }
[IO.File]::WriteAllText((Join-Path $root $widget), $out, $utf8)
Write-Host "updated  $widget" -ForegroundColor Green
Write-Host 'Done. Reload the browser page.' -ForegroundColor Cyan