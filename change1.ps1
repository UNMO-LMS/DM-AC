# change3.ps1 - MODULE 3: sidebar hover ko pure-CSS bana do (zero React re-render, kam layout). Frontend only.
# Pehle problem:
#   - har hover par Sidebar + 25 MenuItemNode re-render hote the (setState)
#   - har menu item ki width bhi animate hoti thi (25 layouts per frame)
#   - open hone par box-shadow (blur) har frame repaint hota tha
# Ab:
#   - hover par sirf <html data-sidebar> change hota hai; React render nahi hota (jab layout ko push nahi karna)
#   - sirf aside ki width animate hoti hai, items snap hote hain, inner content fixed 280px rehta hai
#   - shadow hata di (glow already transform se move karta hai)
# Files changed:
#   frontend/src/components/layout/Sidebar.tsx
#   frontend/src/index.css   (chota CSS block append)
# Zaroori: change1.ps1 pehle apply ho chuki ho. change2.ps1 bhi apply honi chahiye (dashboard overlay).
# Run from Code2 folder:   .\change3.ps1      (dobara run karna safe hai: "Already applied")
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$sbPath = Join-Path $root 'frontend/src/components/layout/Sidebar.tsx'
$cssPath = Join-Path $root 'frontend/src/index.css'
foreach ($p in @($sbPath, $cssPath)) {
  if (-not (Test-Path $p)) { throw "File not found: $p - run this from the Code2 folder" }
}

function Read-Lf([string]$path) {
  $raw = [IO.File]::ReadAllText($path, $utf8)
  return @{ Text = $raw.Replace("`r`n", "`n"); Crlf = $raw.Contains("`r`n") }
}
function Write-Back([string]$path, [string]$text, [bool]$crlf) {
  if ($crlf) { $text = $text.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($path, $text, $utf8)
}
function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
  $parts = $text.Split([string[]]@($old), [StringSplitOptions]::None)
  if ($parts.Count -ne 2) { throw "$label : expected exactly 1 match, found $($parts.Count - 1) - nothing changed" }
  return $parts[0] + $new + $parts[1]
}

$sb = Read-Lf $sbPath
$css = Read-Lf $cssPath

if (-not $sb.Text.Contains('sb-aside') -or -not $css.Text.Contains('sidebar-smooth:begin')) {
  throw 'change1.ps1 pehle apply karein (sidebar-smooth base nahi mila).'
}
$hasSb = $sb.Text.Contains('hoverCbRef')
$hasCss = $css.Text.Contains('smooth2:begin')
if ($hasSb -and $hasCss) { Write-Host 'Already applied, nothing to do.' -ForegroundColor Yellow; return }
if ($hasSb -ne $hasCss) { throw 'Half-applied state (Sidebar.tsx / index.css mismatch). Restore both files with git and run again.' }

# ---------------------------------------------------------------- Sidebar.tsx
$t = $sb.Text
$t = Replace-Once $t "  const hoverTimerRef = useRef<number | null>(null);`n" "  const hoverTimerRef = useRef<number | null>(null);`n  // React state sirf tab update hota hai jab parent (push-layout pages) ko hover state chahiye.`n  const hoverCbRef = useRef(onHoverStateChange);`n  hoverCbRef.current = onHoverStateChange;`n" 'hover ref'
$t = Replace-Once $t "    setIsSidebarHovered(open);`n  }, []);" "    if (hoverCbRef.current) setIsSidebarHovered(open);`n  }, []);" 'applySidebarOpen'
$t = Replace-Once $t 'isSidebarHovered={isSidebarHovered} pendingCount' 'isSidebarHovered={false} pendingCount' 'MenuItemNode prop'
$t = Replace-Once $t 'left: isSidebarHovered ? 260 : 80,' "left: 'var(--sb-fly)'," 'flyout left'
$t = Replace-Once $t "`${isSidebarHovered ? 'custom-scrollbar' : '[&::-webkit-scrollbar]:hidden'}" 'sb-scroll custom-scrollbar' 'scrollbar class'
$t = Replace-Once $t 'h-2.5 w-2.5 rounded-full border shadow-md animate-pulse ${isChatTarget' 'sb-dot h-2.5 w-2.5 rounded-full border shadow-md animate-pulse ${isChatTarget' 'collapsed dot'
$sb.Text = $t

# ---------------------------------------------------------------- index.css
$block = @"

/* smooth2:begin (change3) - sidebar hover pure CSS */
:root {
  --sb-fly: 80px;
}
:root[data-sidebar="open"] {
  --sb-fly: 260px;
}
/* items width snap karti hain (animate nahi), aside ki width hi smooth reveal karti hai */
.sb-item {
  transition: none;
}
/* blur shadow har frame repaint hoti thi; glow (transform) kaafi hai */
:root[data-sidebar="open"] .sb-aside {
  box-shadow: none;
}
/* scrollbar sirf open sidebar mein */
:root:not([data-sidebar="open"]) .sb-scroll::-webkit-scrollbar {
  display: none;
}
:root:not([data-sidebar="open"]) .sb-scroll {
  scrollbar-width: none;
}
/* collapsed notification dot open sidebar mein hide */
:root[data-sidebar="open"] .sb-dot {
  display: none;
}
/* smooth2:end */
"@
$css.Text = $css.Text.TrimEnd("`n") + "`n" + $block.Replace("`r`n", "`n") + "`n"

Write-Back $sbPath $sb.Text $sb.Crlf
Write-Back $cssPath $css.Text $css.Crlf

Write-Host 'change3 applied: sidebar hover ab pure CSS hai.' -ForegroundColor Green
Write-Host 'Browser mein Ctrl+F5 karein. Behtar test ke liye: npm run build + preview (dev mode slow hota hai).' -ForegroundColor Cyan