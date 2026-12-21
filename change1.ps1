# change15.ps1 - Quick Actions ko "Quick Navigation" banata hai (10 shortcuts, "Create new" sirf ek baar)
# change14 ke baad Code2 folder se chalayen: powershell -ExecutionPolicy Bypass -File .\change15.ps1
$ErrorActionPreference = 'Stop'
$src = Join-Path (Get-Location).Path 'frontend\src'
$paths = @{
  side = Join-Path $src 'components\layout\Sidebar.tsx'
  menu = Join-Path $src 'components\ui\morphing-create-menu.tsx'
}
$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = @{}; $crlf = @{}
foreach ($k in $paths.Keys) {
  if (-not (Test-Path -LiteralPath $paths[$k])) { throw "File nahi mili. Pehle change14.ps1 tak chalayen: $($paths[$k])" }
  $raw = [IO.File]::ReadAllText($paths[$k], $utf8)
  $crlf[$k] = $raw.Contains("`r`n")
  $text[$k] = $raw.Replace("`r`n", "`n")
}
if ($text.menu.Contains('Quick Navigation')) { Write-Host 'Pehle se patched hai.' -ForegroundColor Yellow; return }

function Swap([string]$k, [string]$old, [string]$new) {
  $count = ([regex]::Matches($text[$k], [regex]::Escape($old))).Count
  if ($count -ne 1) { throw "Code match nahi hua ($count): $old  -- koi change save nahi hui." }
  $text[$k] = $text[$k].Replace($old, $new.Replace("`r`n", "`n"))
}

# ---- Sidebar: shortcuts ----
$rx = "(title: 'Quick Actions',\n\s*icon: Plus,\n\s*hasDropdown: true,\n\s*submenu: \[\n)[\s\S]*?(\n\s*\],\n\s*\},)"
if ([regex]::Matches($text.side, $rx).Count -ne 1) { throw 'Quick Actions list nahi mili. Koi change nahi hui.' }
$list = @'
      { title: 'Vendor', url: '/vendors/add', isReactRoute: true, icon: Truck },
      { title: 'Customer', url: '/customers/add', isReactRoute: true, icon: Users },
      { title: 'Quotation', url: '/quotations/add', isReactRoute: true, icon: FileText },
      { title: 'Sales Order', url: '/sales-orders/add', isReactRoute: true, icon: ShoppingCart },
      { title: 'Purchase Order', url: '/purchase-orders/add', isReactRoute: true, icon: ClipboardList },
      { title: 'Contract Review', url: '/contracts/add', isReactRoute: true, icon: FileSignature },
      { title: 'Item', url: '/items?create=1', isReactRoute: true, icon: Boxes },
      { title: 'Inventory', url: '/inventory?create=1', isReactRoute: true, icon: Package },
      { title: 'Inspection', url: '/quality-control/create', isReactRoute: true, icon: BadgeCheck },
      { title: 'Event', url: '/calendar?create=true', isReactRoute: true, icon: Calendar },
'@.Replace("`r`n", "`n").TrimEnd()
$text.side = [regex]::Replace($text.side, $rx, { param($m) $m.Groups[1].Value + $list + $m.Groups[2].Value })
$text.side = $text.side.Replace("'Quick Actions'", "'Quick Navigation'")

# ---- Menu card ----
Swap 'menu' 'triggerLabel = "Quick Actions"' 'triggerLabel = "Quick Navigation"'
Swap 'menu' 'aria-label="Close quick actions"' 'aria-label="Close quick navigation"'
Swap 'menu' 'const cardHeight = 52 + 24 + rows * 80 + (rows - 1) * 6;' 'const cardHeight = 52 + 24 + 24 + rows * 80 + (rows - 1) * 6;'
# Chhoti screen par card neeche se na kate
Swap 'menu' 'top: rect.top,' 'top: Math.max(8, Math.min(rect.top, window.innerHeight - cardHeight - 8)),'
Swap 'menu' '<div role="menu" aria-label={triggerLabel}' @'
<p className="relative mb-2 h-4 px-1 text-[12px] leading-4 text-white/60">Create new</p>
                <div role="menu" aria-label="Create new"
'@.TrimEnd()
# Akela aakhri tile beech me
Swap 'menu' 'className="relative flex h-20 cursor-pointer' 'className="relative flex h-20 [&:last-child:nth-child(3n+1)]:col-start-2 cursor-pointer'
# Calendar par pehle se ho to bhi Event form khule
Swap 'menu' 'navigate(url);' @'
if (url.startsWith("/calendar") && window.location.pathname.endsWith("/calendar")) {
                            window.dispatchEvent(new CustomEvent("mrp:open-create-event"));
                          } else {
                            navigate(url);
                          }
'@.TrimEnd()

foreach ($k in $paths.Keys) {
  $out = $text[$k]
  if ($crlf[$k]) { $out = $out.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($paths[$k], $out, $utf8)
  Write-Host "OK  $($paths[$k])" -ForegroundColor Green
}