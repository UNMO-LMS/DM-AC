# change2.ps1 - AI screen in maroon theme + shimmer for the support chat list (frontend only, needs change1)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = 'frontend/src/components/ai'
$list = "$dir/supportChats.tsx"
$skeleton = "$dir/openSkeleton.tsx"

if (-not (Test-Path (Join-Path $root $skeleton))) { throw "Run change1 first, from the Code2 folder ($skeleton not found in $root)." }
if ([IO.File]::ReadAllText((Join-Path $root $list)).Contains('ListSkeleton')) { Write-Host 'change2 is already applied.' -ForegroundColor Yellow; return }

$files = @{}
$crlf = @{}
function Read-Code([string]$file) {
    if (-not $files.ContainsKey($file)) {
        $text = [IO.File]::ReadAllText((Join-Path $root $file), [Text.Encoding]::UTF8)
        $crlf[$file] = $text.Contains("`r`n")
        $files[$file] = $text.Replace("`r`n", "`n")
    }
}
function Edit-Code([string]$file, [string]$old, [string]$new) {
    Read-Code $file
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    $found = $files[$file].Split([string[]]@($old), [StringSplitOptions]::None).Count - 1
    if ($found -ne 1) { throw "Expected 1 match, found $found in $file. No files were changed. Code: $($old.Split("`n")[0])" }
    $files[$file] = $files[$file].Replace($old, $new)
}

# ========== Module 1: purple -> maroon (AI welcome, effects, shimmer) ==========
$colors = @(
    @('#05000f', '#140203'), @('#efedfd', '#fdeeee'), @('rgba(239,237,253,', 'rgba(253,238,238,'),
    @('rgba(139,92,246,', 'rgba(185,28,28,'), @('rgba(167,139,250,', 'rgba(248,113,113,'),
    @('rgba(168,85,247,', 'rgba(220,38,38,'), @('rgba(124,58,237,', 'rgba(153,0,0,'),
    @('rgba(192,132,252,', 'rgba(248,113,113,'), @('rgba(14,6,34,', 'rgba(34,6,8,'),
    @('#a855f7', '#c81e1e'), @('#7c3aed', '#8b0000'), @('#a78bfa', '#f87171'), @('#ec4899', '#d62828'),
    @('#d6c9ff', '#ffd0d0'), @('#b9aee6', '#f0b4b4'), @('#d8a8ff', '#ffb4b4'), @('#b7a6f5', '#f5a6a6'),
    @('#e9d5ff', '#ffe0e0'), @('#ddd6fe', '#fedcdc'), @('#a7a2c2', '#c9a3a3'), @('#7d769d', '#9d7676'),
    @('#17102b', '#2a0a0d'), @('#17101c', '#1c1010')
)
foreach ($file in @("$dir/aiShowcase.css", "$dir/openSkeleton.css")) {
    Read-Code $file
    foreach ($pair in $colors) { $files[$file] = $files[$file].Replace($pair[0], $pair[1]) }
}

# ========== Module 2: green shimmer rows and bar for Support ==========
Edit-Code $skeleton @'
export function ListSkeleton() {
  return (
    <div className="os-list" role="status" aria-label="Loading chats">
'@ @'
export function ListSkeleton({ support }: { support?: boolean }) {
  return (
    <div className={`os-list ${support ? "os-list-support" : ""}`} role="status" aria-label="Loading chats">
'@
Read-Code "$dir/openSkeleton.css"
$files["$dir/openSkeleton.css"] += "`n.os-list-support { --os-base: rgba(5,150,105,.14); }`n"

# ========== Module 3: support chat list ==========
Edit-Code $list @'
import { supportApiService } from "../../api/supportApiService";
'@ @'
import { supportApiService } from "../../api/supportApiService";
import { ListSkeleton, ProgressBar } from "./openSkeleton";
'@
Edit-Code $list @'
export function SupportChatList({
'@ @'
/** Last server list per user, so switching back to Support shows it at once. */
const serverCache = new Map<string, SupportChat[]>();

export function SupportChatList({
'@
Edit-Code $list @'
  const [chats, setChats] = useState<SupportChat[]>([]);
'@ @'
  const [chats, setChats] = useState<SupportChat[]>([]);
  const [loading, setLoading] = useState(() => !!email && !serverCache.has(email));
'@
Edit-Code $list @'
    setChats(merge([]));
    if (email) {
      void supportApiService.getConversations(email).then((res) => {
        if (cancelled) return;
        setChats(merge(res.conversations.map((c) => ({
          id: c.id,
          title: c.title || c.snippet || `Support chat #${c.id}`,
          updatedAt: c.updatedAt || c.createdAt,
          ended: c.status !== "open",
        }))));
      });
    }
'@ @'
    setChats(merge((email && serverCache.get(email)) || []));
    if (email) {
      setLoading(!serverCache.has(email));
      void supportApiService.getConversations(email).then((res) => {
        if (cancelled) return;
        if (res.ok) {
          const server = res.conversations.map((c) => ({
            id: c.id,
            title: c.title || c.snippet || `Support chat #${c.id}`,
            updatedAt: c.updatedAt || c.createdAt,
            ended: c.status !== "open",
          }));
          serverCache.set(email, server);
          setChats(merge(server));
        }
      }).catch(() => { /* keep the chats saved in this browser */ })
        .finally(() => { if (!cancelled) setLoading(false); });
    }
'@
Edit-Code $list @'
      {shown.length === 0 && <div className="px-2 py-4 text-xs text-gray-400 text-center">No previous chats</div>}
      {shown.map((c) => (
'@ @'
      {loading && <><ProgressBar support /><ListSkeleton support /></>}
      {!loading && shown.length === 0 && <div className="px-2 py-4 text-xs text-gray-400 text-center">No previous chats</div>}
      {!loading && shown.map((c) => (
'@

# ---------- All matches passed: write ----------
foreach ($file in $files.Keys) {
    $out = $files[$file]
    if ($crlf[$file]) { $out = $out.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText((Join-Path $root $file), $out, $utf8)
    Write-Host "updated  $file" -ForegroundColor Green
}
Write-Host 'Done. Refresh the browser.' -ForegroundColor Cyan