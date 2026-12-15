# change2.ps1 - smooth sidebar hover. Frontend only, backend not touched.
# Files changed: frontend/src/components/layout/Sidebar.tsx and DashboardLayout.tsx
# Run from the project folder (Code2):
#   .\change2.ps1          -> apply the change (safe to run again)
#   .\change2.ps1 -Undo    -> put both files back exactly as they were before
# A backup of the original files is kept in .change-backups\change2 until you run -Undo.
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path
$layoutDir = Join-Path $root 'frontend/src/components/layout'
if (-not (Test-Path $layoutDir)) { throw 'frontend/src/components/layout not found - run this from the Code2 folder' }
$files = @('Sidebar.tsx', 'DashboardLayout.tsx')
$backupDir = Join-Path $root '.change-backups/change2'

# ---------------------------------------------------------------- UNDO
if ($Undo) {
  if (-not (Test-Path $backupDir)) { Write-Host 'Nothing to undo (no backup found).' -ForegroundColor Yellow; return }
  foreach ($f in $files) {
    if (-not (Test-Path (Join-Path $backupDir $f))) { throw "Backup file missing: $f - nothing changed" }
  }
  foreach ($f in $files) { Copy-Item (Join-Path $backupDir $f) (Join-Path $layoutDir $f) -Force }
  Remove-Item $backupDir -Recurse -Force
  Write-Host 'Undone: Sidebar.tsx and DashboardLayout.tsx are back to the original.' -ForegroundColor Green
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

$sidebarPath = Join-Path $layoutDir 'Sidebar.tsx'
$layoutPath = Join-Path $layoutDir 'DashboardLayout.tsx'
$sbRaw = [IO.File]::ReadAllText($sidebarPath, $utf8)
$dlRaw = [IO.File]::ReadAllText($layoutPath, $utf8)
if ($sbRaw.Contains('will-change-[width]')) { Write-Host 'Already applied, nothing to do. (Use -Undo to revert.)' -ForegroundColor Yellow; return }
$sbCrlf = $sbRaw.Contains("`r`n")
$dlCrlf = $dlRaw.Contains("`r`n")
$sb = $sbRaw.Replace("`r`n", "`n")
$dl = $dlRaw.Replace("`r`n", "`n")

# ================================================================ Sidebar.tsx
# 1) only measure the item rectangle when the item really has a flyout submenu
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
$sb = Replace-Once $sb $old $new 'Sidebar: handleMouseEnter'

# 2) labels / badges / chevron stay mounted and fade (no mount-unmount while the width animates)
$old = @'
      {isSidebarHovered && (
        <>
          <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">{item.title}</span>
'@
$new = @'
      <div className={`flex items-center flex-1 min-w-0 transition-opacity duration-200 ${isSidebarHovered ? 'opacity-100 delay-75' : 'opacity-0 pointer-events-none'}`}>
          <span className="ml-4 whitespace-nowrap flex-1 text-left tracking-wide">{item.title}</span>
'@
$sb = Replace-Once $sb $old $new 'Sidebar: label block open'

$old = @'
          {item.hasDropdown && (
            <ChevronRight className="w-4 h-4 text-white/70" />
          )}
        </>
      )}
'@
$new = @'
          {item.hasDropdown && (
            <ChevronRight className="w-4 h-4 text-white/70" />
          )}
      </div>
'@
$sb = Replace-Once $sb $old $new 'Sidebar: label block close'

# 3) sidebar shell: animate ONLY width (was transition-all, 300ms)
$old = 'transition-all duration-300 ease-in-out z-[400]'
$new = 'transition-[width] duration-200 ease-out will-change-[width] z-[400]'
$sb = Replace-Once $sb $old $new 'Sidebar: aside classes'

# 4) both logos stay mounted and cross-fade
$old = @'
              {!isSidebarHovered ? (
                <img src={siLogoCollapsed} alt="SI" className="h-10 w-auto object-contain" />
              ) : (
                <img src={siLogo} alt="Strategic Innovations" className="h-10 w-auto object-contain" />
              )}
'@
$new = @'
              <div className="relative h-10 flex-1">
                <img
                  src={siLogoCollapsed}
                  alt="SI"
                  className={`absolute left-1/2 top-0 h-10 w-auto max-w-none -translate-x-1/2 object-contain transition-opacity duration-200 ${isSidebarHovered ? 'opacity-0' : 'opacity-100'}`}
                />
                <img
                  src={siLogo}
                  alt="Strategic Innovations"
                  className={`absolute left-1/2 top-0 h-10 w-auto max-w-none -translate-x-1/2 object-contain transition-opacity duration-200 ${isSidebarHovered ? 'opacity-100' : 'opacity-0'}`}
                />
              </div>
'@
$sb = Replace-Once $sb $old $new 'Sidebar: logo swap'

# 5) footer pill: remove backdrop blur (expensive while the panel is animating)
$old = 'bg-white/5 backdrop-blur-md border border-white/20 rounded-full'
$new = 'bg-white/10 border border-white/20 rounded-full'
$sb = Replace-Once $sb $old $new 'Sidebar: footer blur'

# 6) warm the image cache so the first hover does not decode images mid-animation
$old = @'
  const isFullScreen = typeof document !== "undefined" && !!document.fullscreenElement;
  if (isFullScreen) return null;
'@
$new = @'
  useEffect(() => {
    [siLogo, siLogoCollapsed, sidebarElement].forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  const isFullScreen = typeof document !== "undefined" && !!document.fullscreenElement;
  if (isFullScreen) return null;
'@
$sb = Replace-Once $sb $old $new 'Sidebar: image preload'

# ================================================================ DashboardLayout.tsx
# page content keeps a fixed 80px left padding: the sidebar now overlays it on hover (no page relayout)
$old = @'
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
'@
$new = @'
  const [isSupportOpen, setIsSupportOpen] = useState(false);
'@
$dl = Replace-Once $dl $old $new 'Layout: hover state'

$old = '<Sidebar onHoverStateChange={setIsSidebarHovered} />'
$new = '<Sidebar />'
$dl = Replace-Once $dl $old $new 'Layout: Sidebar usage'

$old = ' relative z-0 transition-[padding-left] duration-300 ${'
$new = ' relative z-0 ${'
$dl = Replace-Once $dl $old $new 'Layout: padding transition'

$old = 'isFullScreen ? "lg:pl-0 p-0" : isSidebarHovered ? "lg:pl-[280px]" : "lg:pl-[80px]"'
$new = 'isFullScreen ? "lg:pl-0 p-0" : "lg:pl-[80px]"'
$dl = Replace-Once $dl $old $new 'Layout: padding value'

# ================================================================ write (only after every replace matched)
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
foreach ($f in $files) {
  $bak = Join-Path $backupDir $f
  if (-not (Test-Path $bak)) { Copy-Item (Join-Path $layoutDir $f) $bak }
}
if ($sbCrlf) { $sb = $sb.Replace("`n", "`r`n") }
if ($dlCrlf) { $dl = $dl.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($sidebarPath, $sb, $utf8)
[IO.File]::WriteAllText($layoutPath, $dl, $utf8)

Write-Host 'Updated Sidebar.tsx and DashboardLayout.tsx (sidebar now overlays the page, only its own width animates).' -ForegroundColor Green
Write-Host 'Original files saved in .change-backups\change2 . To discard this change run:  .\change2.ps1 -Undo' -ForegroundColor Cyan
Write-Host 'Check in browser: hover the left sidebar on Dashboard, Quotations and a heavy page.'