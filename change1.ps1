# change11.ps1
# Part A: Page top header (title + Create Quotation / tabs) scroll karne par top par STICKY rahe
# Part B: "Create Quotation" Liquid button par hover effect (spotlight + halka lift + glow + liquid thora zyada khule)
#
# Step 1/3  QuotationHeaderTabs.tsx                          : header sticky (top-0), full-width bg, z-30
# Step 2/3  QuotationForm / SalesOrderForm / PurchaseOrderForm: wrapper overflow-x-hidden -> overflow-x-clip
#                                                              (overflow-hidden sticky ko tod deta tha)
# Step 3/3  ui/LiquidButton.tsx                              : hover effects
#
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change11.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$comp = Join-Path $root "frontend/src/components"
$pages = Join-Path $root "frontend/src/pages"
$hdr  = Join-Path $comp "quotations/QuotationHeaderTabs.tsx"
$liq  = Join-Path $comp "ui/LiquidButton.tsx"
$forms = @(
  (Join-Path $pages "quotations/QuotationForm.tsx"),
  (Join-Path $pages "salesOrders/SalesOrderForm.tsx"),
  (Join-Path $pages "purchaseOrders/PurchaseOrderForm.tsx")
)

if (-not (Test-Path $hdr)) { throw "Code2 folder se chalao (QuotationHeaderTabs.tsx nahi mili)." }
if (-not (Test-Path $liq)) { throw "LiquidButton.tsx nahi mili - pehle change9/change10 chalao." }

$bk = Join-Path $root ("_backup/change11-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $bk | Out-Null
function Backup($path) {
  if (Test-Path $path) {
    $rel  = $path.Substring($root.Length).TrimStart('\','/')
    $dest = Join-Path $bk $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item $path $dest
  }
}
function ReadText($path) { return ([IO.File]::ReadAllText($path)).Replace("`r`n", "`n") }
function Save($path, $text) {
  Backup $path
  [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8)
}
function ReplaceOnce($text, $old, $new, $label) {
  $i = $text.IndexOf($old)
  if ($i -lt 0) { throw "Marker nahi mila ($label). File pehle se badli hui ho sakti ha." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

# ---------------------------------------------------------------
Write-Host "Step 1/3: QuotationHeaderTabs.tsx (sticky header)" -ForegroundColor Cyan
$t = ReadText $hdr
if ($t.Contains("sticky top-0")) {
  Write-Host "   (already sticky - skip)" -ForegroundColor DarkGray
} else {
  $old = 'className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[#e2e8f0]"'
  $new = 'className="sticky top-0 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[#e2e8f0] bg-[#F8FAFC]/95 backdrop-blur-sm"'
  $t = ReplaceOnce $t $old $new "header root div"
  Save $hdr $t
}

# ---------------------------------------------------------------
Write-Host "Step 2/3: form wrappers (overflow-x-hidden -> overflow-x-clip)" -ForegroundColor Cyan
$wrapOld = 'px-3 sm:px-6 pt-3 pb-4 sm:pt-4 sm:pb-5 max-w-full overflow-x-hidden'
$wrapNew = 'px-3 sm:px-6 pt-3 pb-4 sm:pt-4 sm:pb-5 max-w-full overflow-x-clip'
foreach ($f in $forms) {
  $name = Split-Path $f -Leaf
  if (-not (Test-Path $f)) { Write-Host "   $name nahi mili - skip" -ForegroundColor Yellow; continue }
  $t = ReadText $f
  if ($t.Contains($wrapNew)) { Write-Host "   $name (already done - skip)" -ForegroundColor DarkGray; continue }
  if (-not $t.Contains($wrapOld)) { Write-Host "   $name: wrapper marker nahi mila - skip" -ForegroundColor Yellow; continue }
  $t = ReplaceOnce $t $wrapOld $wrapNew "$name wrapper"
  Save $f $t
  Write-Host "   $name OK" -ForegroundColor Green
}

# ---------------------------------------------------------------
Write-Host "Step 3/3: ui/LiquidButton.tsx (hover effects)" -ForegroundColor Cyan
$t = ReadText $liq
if ($t.Contains("liquid-hover")) {
  Write-Host "   (already applied - skip)" -ForegroundColor DarkGray
} else {
  # 3a) cursor position state
  $t = ReplaceOnce $t "  const [isHovered, setIsHovered] = useState(false);" ("  const [isHovered, setIsHovered] = useState(false);" + "`n" + "  const [pos, setPos] = useState({ x: 0, y: 0 });") "state"

  # 3b) wrapper: smooth lift + red glow shadow on hover
  $t = ReplaceOnce $t "off ? 'opacity-60' : ''" "off ? 'opacity-60' : 'transition-all duration-500 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-8px_rgba(160,0,0,0.55)]'" "wrapper hover lift"

  # 3c) softening layer: hover par halka hota ha (liquid thora zyada nazar aata ha)
  $softOld = "<span className='absolute inset-0 rounded-lg bg-black/45 pointer-events-none'></span>"
  $softNew = @'
<span className={`absolute inset-0 rounded-lg bg-black/45 pointer-events-none transition-opacity duration-700 ${isHovered && !off ? 'opacity-40' : 'opacity-100'}`}></span>
'@.TrimEnd("`r","`n")
  $t = ReplaceOnce $t $softOld $softNew "soften layer"

  # 3d) cursor spotlight layer
  $spotOld = "blur-[15px] bg-[#600]'></span>"
  $spot = @'
        {/* liquid-hover: cursor ke sath chalne wali spotlight */}
        <span
          aria-hidden='true'
          className='absolute inset-0 rounded-lg pointer-events-none transition-opacity duration-500'
          style={{
            opacity: isHovered && !off ? 1 : 0,
            background: `radial-gradient(120px circle at ${pos.x}px ${pos.y}px, rgba(255,255,255,0.28), transparent 70%)`,
          }}
        ></span>
'@.TrimEnd("`r","`n")
  $t = ReplaceOnce $t $spotOld ($spotOld + "`n" + $spot) "spotlight layer"

  # 3e) mouse move tracking on the real button
  $evOld = "        onMouseEnter={() => setIsHovered(true)}`n        onMouseLeave={() => setIsHovered(false)}"
  $evNew = @'
        onMouseEnter={() => setIsHovered(true)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
        }}
        onMouseLeave={() => setIsHovered(false)}
'@.TrimEnd("`r","`n")
  $t = ReplaceOnce $t $evOld $evNew "mouse events"
  Save $liq $t
}

Write-Host ""
Write-Host "Done. Browser refresh karo: /app/quotations/add  (scroll karo -> header top par chipka rahe; Create Quotation par hover karo)" -ForegroundColor Green
Write-Host "Note: Sales Order / Purchase Order pages ka header bhi isi component se sticky ho gaya ha." -ForegroundColor Gray
Write-Host "Backup: $bk" -ForegroundColor Gray