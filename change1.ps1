# change1.ps1 - MODULE 1: smooth sidebar (shell + internals). Frontend only, backend/mariadb NOT touched.
# Files changed:
#   frontend/src/components/layout/Sidebar.tsx
#   frontend/src/index.css   (small CSS block appended: --sidebar-w tokens + .sb-* classes)
# Run from the project folder (Code2):
#   .\change1.ps1          -> apply (safe to run again: "Already applied")
#   .\change1.ps1 -Undo    -> files go back exactly as before
# Backup is kept in .change-backups\change1 until you run -Undo.
# If the OLD overlay change1/change2 script was applied earlier, it is reverted first
# automatically (from .change-backups\change2), then this change is applied.
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$layoutDir = Join-Path $root 'frontend/src/components/layout'
$sidebarPath = Join-Path $layoutDir 'Sidebar.tsx'
$cssPath = Join-Path $root 'frontend/src/index.css'
if (-not (Test-Path $sidebarPath)) { throw 'Sidebar.tsx not found - run this from the Code2 folder' }
if (-not (Test-Path $cssPath)) { throw 'frontend/src/index.css not found - run this from the Code2 folder' }
$backupDir = Join-Path $root '.change-backups/change1'
$legacyDir = Join-Path $root '.change-backups/change2'

# ---------------------------------------------------------------- UNDO
if ($Undo) {
  if (-not (Test-Path $backupDir)) { Write-Host 'Nothing to undo (no backup found).' -ForegroundColor Yellow; return }
  foreach ($f in @('Sidebar.tsx', 'index.css')) {
    if (-not (Test-Path (Join-Path $backupDir $f))) { throw "Backup file missing: $f - nothing changed" }
  }
  Copy-Item (Join-Path $backupDir 'Sidebar.tsx') $sidebarPath -Force
  Copy-Item (Join-Path $backupDir 'index.css') $cssPath -Force
  Remove-Item $backupDir -Recurse -Force
  Write-Host 'Undone: Sidebar.tsx and index.css are back to the original.' -ForegroundColor Green
  return
}

# ---------------------------------------------------------------- helpers
function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
  $old = $old.Replace("`r`n", "`n")
  $new = $new.Replace("`r`n", "`n")
  $parts = $text.Split([string[]]@($old), [StringSplitOptions]::None)
  if ($parts.Count -ne 2) { throw "$label : expected exactly 1 match, found $($parts.Count - 1) - nothing changed" }
  return $parts[0] + $new + $parts[1]
}

$sbRaw = [IO.File]::ReadAllText($sidebarPath, $utf8)
$cssRaw = [IO.File]::ReadAllText($cssPath, $utf8)

# already applied?
$hasSb = $sbRaw.Contains('sb-aside')
$hasCss = $cssRaw.Contains('sidebar-smooth:begin')
if ($hasSb -and $hasCss) { Write-Host 'Already applied, nothing to do. (Use -Undo to revert.)' -ForegroundColor Yellow; return }
if ($hasSb -or $hasCss) { throw 'Half-applied state found (only one of Sidebar.tsx / index.css has the change). Run .\change1.ps1 -Undo first, or restore the files with git.' }

# old overlay script applied before? revert it first from its own backup
if ($sbRaw.Contains('will-change-[width]')) {
  $legSb = Join-Path $legacyDir 'Sidebar.tsx'
  $legDl = Join-Path $legacyDir 'DashboardLayout.tsx'
  if ((Test-Path $legSb) -and (Test-Path $legDl)) {
    Copy-Item $legSb $sidebarPath -Force
    Copy-Item $legDl (Join-Path $layoutDir 'DashboardLayout.tsx') -Force
    Remove-Item $legacyDir -Recurse -Force
    Write-Host 'Old overlay change reverted from .change-backups\change2 (Sidebar.tsx + DashboardLayout.tsx).' -ForegroundColor Cyan
    $sbRaw = [IO.File]::ReadAllText($sidebarPath, $utf8)
  } else {
    throw 'Old overlay change is applied but its backup (.change-backups\change2) is missing. Restore Sidebar.tsx and DashboardLayout.tsx with git (git checkout -- frontend/src/components/layout) and run again.'
  }
}

$sbCrlf = $sbRaw.Contains("`r`n")
$cssCrlf = $cssRaw.Contains("`r`n")
$sb = $sbRaw.Replace("`r`n", "`n")
$css = $cssRaw.Replace("`r`n", "`n")

# ================================================================ Sidebar.tsx

# 1) import hooks
$old = @'
import React, { useMemo, useState, useRef, useEffect } from 'react';
'@
$new = @'
import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react';
'@
$sb = Replace-Once $sb $old $new 'Sidebar: import hooks'

# 2) MenuItemNode memo open
$old = @'
const MenuItemNode = ({ item, isSidebarHovered, pendingCount = 0 }: { item: MenuItem; isSidebarHovered: boolean; pendingCount?: number }) => {
'@
$new = @'
const MenuItemNode = React.memo(function MenuItemNode({ item, isSidebarHovered, pendingCount = 0 }: { item: MenuItem; isSidebarHovered: boolean; pendingCount?: number }) {
'@
$sb = Replace-Once $sb $old $new 'Sidebar: MenuItemNode memo open'

# 3) MenuItemNode memo close
$old = @'
    </>
  );
};

function MobileSidebarDrawer({
'@
$new = @'
    </>
  );
});

function MobileSidebarDrawer({
'@
$sb = Replace-Once $sb $old $new 'Sidebar: MenuItemNode memo close'

# 4) measure rect only for submenu items
$old = @'
    if (itemRef.current) {
      setRect(itemRef.current.getBoundingClientRect());
    }
'@
$new = @'
    if (item.submenu && itemRef.current) {
      setRect(itemRef.current.getBoundingClientRect());
    }
'@
$sb = Replace-Once $sb $old $new 'Sidebar: measure rect only for submenu items'

# 5) pill transition
$old = @'
text-white transition-all duration-200 cursor-pointer border border-transparent
'@
$new = @'
text-white overflow-hidden transition-[background-color,box-shadow] duration-200 cursor-pointer border border-transparent
'@
$sb = Replace-Once $sb $old $new 'Sidebar: pill transition'

# 6) label block open
$old = @'
      {isSidebarHovered && (
        <>
          <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">{item.title}</span>
'@
$new = @'
      <div className="sb-fade flex items-center flex-1 min-w-0">
          <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">{item.title}</span>
'@
$sb = Replace-Once $sb $old $new 'Sidebar: label block open'

# 7) label block close
$old = @'
          {item.hasDropdown && (
            <ChevronRight className="w-4 h-4 text-white/70" />
          )}
        </>
      )}
    </div>
  );
'@
$new = @'
          {item.hasDropdown && (
            <ChevronRight className="w-4 h-4 text-white/70" />
          )}
      </div>
    </div>
  );
'@
$sb = Replace-Once $sb $old $new 'Sidebar: label block close'

# 8) item wrapper width follows sidebar
$old = @'
        className="relative w-full px-4"
        ref={itemRef}
'@
$new = @'
        className="sb-item relative px-4"
        ref={itemRef}
'@
$sb = Replace-Once $sb $old $new 'Sidebar: item wrapper width follows sidebar'

# 9) flyout light shadow
$old = @'
shadow-[0_0_20px_rgba(255,42,42,0.2)] flex flex-col gap-1 text-white before:
'@
$new = @'
shadow-[0_0_12px_rgba(255,42,42,0.18)] flex flex-col gap-1 text-white before:
'@
$sb = Replace-Once $sb $old $new 'Sidebar: flyout light shadow'

# 10) hover intent + preload
$old = @'
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
'@
$new = @'
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);

  // CSS (index.css) animates width/opacity from <html data-sidebar="open|closed">,
  // so the layout can follow the sidebar without any React re-render.
  const applySidebarOpen = useCallback((open: boolean) => {
    document.documentElement.dataset.sidebar = open ? 'open' : 'closed';
    setIsSidebarHovered(open);
  }, []);

  // Hover-intent: open almost at once, close after a short delay (no edge flicker).
  const scheduleSidebarOpen = useCallback((open: boolean) => {
    if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      applySidebarOpen(open);
    }, open ? 30 : 80);
  }, [applySidebarOpen]);

  useEffect(() => {
    document.documentElement.dataset.sidebar = 'closed';
    return () => {
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
      delete document.documentElement.dataset.sidebar;
    };
  }, []);

  // Decode images once up front so the first hover does not decode mid-animation.
  useEffect(() => {
    [siLogo, siLogoCollapsed, sidebarElement].forEach((src) => {
      const img = new Image();
      img.src = src;
      void img.decode?.().catch(() => undefined);
    });
  }, []);
'@
$sb = Replace-Once $sb $old $new 'Sidebar: hover intent + preload'

# 11) aside shell
$old = @'
      <aside
        className={`hidden lg:flex fixed left-0 top-0 h-screen bg-black text-white transition-all duration-300 ease-in-out z-[400] flex-col border-r border-[#ff2a2a]/20 shadow-[5px_0_30px_rgba(255,0,0,0.15)] ${isSidebarHovered ? 'w-[280px]' : 'w-[80px]'}`}
        onMouseEnter={() => setIsSidebarHovered(true)}
        onMouseLeave={() => setIsSidebarHovered(false)}
      >
        <div className={`flex-1 flex flex-col h-full overflow-y-auto overflow-x-hidden relative ${isSidebarHovered ? 'custom-scrollbar' : '[&::-webkit-scrollbar]:hidden'}`}>
'@
$new = @'
      <div className="sb-glow hidden lg:block" aria-hidden="true" />
      <aside
        className="sb-aside hidden lg:flex fixed left-0 top-0 h-screen bg-black text-white z-[400] flex-col border-r border-[#ff2a2a]/20 overflow-hidden"
        onMouseEnter={() => scheduleSidebarOpen(true)}
        onMouseLeave={() => scheduleSidebarOpen(false)}
      >
        <div className={`sb-inner flex-1 flex flex-col h-full overflow-y-auto overflow-x-hidden relative ${isSidebarHovered ? 'custom-scrollbar' : '[&::-webkit-scrollbar]:hidden'}`}>
'@
$sb = Replace-Once $sb $old $new 'Sidebar: aside shell'

# 12) logos cross-fade
$old = @'
            <div className="flex items-center justify-center flex-1">
              {!isSidebarHovered ? (
                <img src={siLogoCollapsed} alt="SI" className="h-10 w-auto object-contain" />
              ) : (
                <img src={siLogo} alt="Strategic Innovations" className="h-10 w-auto object-contain" />
              )}
            </div>
'@
$new = @'
            <div className="relative flex items-center justify-center flex-1 h-10">
              <div className="sb-fade-inv absolute inset-y-0 -left-4 w-[80px] flex items-center justify-center">
                <img src={siLogoCollapsed} alt="SI" className="h-10 w-auto object-contain" />
              </div>
              <img src={siLogo} alt="Strategic Innovations" className="sb-fade h-10 w-auto object-contain" />
            </div>
'@
$sb = Replace-Once $sb $old $new 'Sidebar: logos cross-fade'

# 13) divider width follows sidebar
$old = @'
<div className="w-full px-8 mb-2">
'@
$new = @'
<div className="sb-item px-8 mb-2">
'@
$sb = Replace-Once $sb $old $new 'Sidebar: divider width follows sidebar'

# 14) footer open
$old = @'
          {isSidebarHovered && (
            <div
              className="mt-auto shrink-0 relative flex items-end justify-center pb-6 pt-12"
'@
$new = @'
          <div
              className="sb-fade mt-auto shrink-0 relative flex items-end justify-center pb-6 pt-12"
'@
$sb = Replace-Once $sb $old $new 'Sidebar: footer open'

# 15) footer pill no blur
$old = @'
bg-white/5 backdrop-blur-md border border-white/20
'@
$new = @'
bg-white/10 border border-white/20
'@
$sb = Replace-Once $sb $old $new 'Sidebar: footer pill no blur'

# 16) footer close
$old = @'
            </div>
          )}
        </div>
      </aside>
'@
$new = @'
            </div>
        </div>
      </aside>
'@
$sb = Replace-Once $sb $old $new 'Sidebar: footer close'

# ================================================================ index.css
$cssBlock = @'
/* sidebar-smooth:begin (change1) - sidebar width/labels driven by <html data-sidebar> */
:root {
  --sidebar-w: 80px;
  --sb-duration: 250ms;
  --sb-ease: cubic-bezier(0.4, 0, 0.2, 1);
}
:root[data-sidebar="open"] {
  --sidebar-w: 280px;
}
@media (prefers-reduced-motion: reduce) {
  :root {
    --sb-duration: 0ms;
  }
}
.sb-aside {
  width: var(--sidebar-w);
  transition: width var(--sb-duration) var(--sb-ease);
  will-change: width;
}
/* inner content is always 280px wide: the aside only reveals it, so text never reflows */
.sb-inner {
  width: 280px;
  flex-shrink: 0;
}
.sb-item {
  width: var(--sidebar-w);
  transition: width var(--sb-duration) var(--sb-ease);
}
.sb-fade {
  opacity: 0;
  pointer-events: none;
  transition: opacity 150ms ease-out;
}
:root[data-sidebar="open"] .sb-fade {
  opacity: 1;
  pointer-events: auto;
  transition: opacity 200ms ease-out 60ms;
}
.sb-fade-inv {
  opacity: 1;
  transition: opacity 200ms ease-out 40ms;
}
:root[data-sidebar="open"] .sb-fade-inv {
  opacity: 0;
  pointer-events: none;
  transition: opacity 120ms ease-out;
}
/* static red glow next to the sidebar edge; moves with transform (no blur repaint) */
.sb-glow {
  position: fixed;
  top: 0;
  left: 0;
  width: 30px;
  height: 100vh;
  z-index: 399;
  pointer-events: none;
  background: linear-gradient(to right, rgba(255, 0, 0, 0.15), rgba(255, 0, 0, 0));
  transform: translateX(var(--sidebar-w));
  transition: transform var(--sb-duration) var(--sb-ease);
  will-change: transform;
}
@media (prefers-reduced-motion: reduce) {
  .sb-fade, .sb-fade-inv { transition: none !important; }
}
/* sidebar-smooth:end */
'@
$css = $css.TrimEnd("`n") + "`n`n" + $cssBlock + "`n"


# ================================================================ write (all matched, so now it is safe)
if ($sbCrlf) { $sb = $sb.Replace("`n", "`r`n") }
if ($cssCrlf) { $css = $css.Replace("`n", "`r`n") }
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
[IO.File]::WriteAllText((Join-Path $backupDir 'Sidebar.tsx'), $sbRaw, $utf8)
[IO.File]::WriteAllText((Join-Path $backupDir 'index.css'), $cssRaw, $utf8)
[IO.File]::WriteAllText($sidebarPath, $sb, $utf8)
[IO.File]::WriteAllText($cssPath, $css, $utf8)

Write-Host ''
Write-Host 'change1 applied: Sidebar.tsx + index.css updated.' -ForegroundColor Green
Write-Host 'Sidebar now animates width (250ms) from a CSS variable; labels fade, text never reflows.' -ForegroundColor Green
Write-Host 'NOTE: page content still uses the old padding until change2.ps1 (layout sync).' -ForegroundColor Yellow
Write-Host 'Backup: .change-backups\change1   Undo: .\change1.ps1 -Undo' -ForegroundColor Cyan
Write-Host 'Backend, mariadb and mariadb-data were not touched.' -ForegroundColor Cyan