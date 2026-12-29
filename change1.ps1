# change3.ps1 - Balanced Floating ka naya design (frontend only). Pehle change2.ps1 applied ho.
# .\change3.ps1      wapas:  .\change3.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root "frontend\src\components\dashboard"
$backup = Join-Path $root ".backup-change3"
$files = "BalancedTop.tsx", "balanced.css"
if (-not (Test-Path (Join-Path $dir "BalancedTop.tsx"))) { throw "Code2 folder se chalayen, aur pehle change2.ps1 apply karein." }
if ($Undo) {
    if (-not (Test-Path $backup)) { throw "Backup nahi mila." }
    foreach ($f in $files) { Copy-Item (Join-Path $backup $f) (Join-Path $dir $f) -Force }
    Remove-Item $backup -Recurse -Force
    Write-Host "Undo ho gaya." -ForegroundColor Yellow
    return
}
$tsx = [IO.File]::ReadAllText((Join-Path $dir "BalancedTop.tsx")).Replace("`r`n", "`n")
if ($tsx.Contains("bl-stage")) { Write-Host "Pehle se applied hai." -ForegroundColor Yellow; return }

# ---- Module 1: markup (left panel, center stage, right rail) ----
$a = $tsx.IndexOf('    <article className="bl">')
$z = $tsx.IndexOf('export function BalancedSkeleton')
if ($a -lt 0 -or $z -lt 0) { throw "BalancedTop.tsx expected shakal mein nahi." }
$body = @'
    <article className="bl">
      <div className="bl-side">
        <header className="bl-head">
          <div className="bl-hello">{greeting}<p>{today}</p></div>
          <div className="bl-search">{search}</div>
          <div className="bl-tools">{tools}</div>
        </header>
        <section className="bl-shop" aria-label="Shop floor">
          <div className="bl-shop-head">
            <h2>Shop floor</h2>
            <Link to="/scheduling" className="bl-ring" style={{ background: `conic-gradient(#10b981 ${onTime}%, rgba(148, 163, 184, .25) 0)` }}>
              <span><b><Count value={onTime} />%</b><small>on time</small></span>
            </Link>
          </div>
          <ul>
            {stats.map((r) => (
              <li key={r.text}><Link to={r.to}><b><Count value={r.value} /></b>{r.text}</Link></li>
            ))}
          </ul>
        </section>
      </div>

      <div className="bl-main">
        <section className="bl-stage" aria-label="Inventory and workflow">
          {pill("Low Stock Alert", "bl-stock", "items low on stock")}
          {pill("Overdue Jobs", "bl-dot bl-late", "jobs overdue")}
          {pill("Pending Quotations", "bl-dot bl-quotes", "quotations waiting")}
          {pill("Pending RFQs", "bl-dot bl-rfqs", "RFQs open")}
          {kpi("Open Jobs", "bl-dot bl-jobs")}
        </section>
        <div className="bl-money">
          {kpi("Inventory Value", "bl-value")}
          {kpi("Sales Orders", "bl-sales")}
        </div>
      </div>

      <div className="bl-rail">
        {pill("Pending Sales Orders", "bl-big bl-so", "sales orders pending")}
        {pill("Pending POs", "bl-big bl-pos", "POs pending")}
        {kpi("Total Customers", "bl-row")}
        {kpi("Total Quotations", "bl-row")}
        {kpi("Purchase Orders", "bl-row")}
      </div>
    </article>
  );
}

'@
$skeleton = @'
export function BalancedSkeleton() {
  return (
    <article className="bl" aria-hidden="true">
      <div className="bl-side"><Skeleton className="h-9 w-52 rounded-full" /><Skeleton className="h-12 w-full rounded-full" /><Skeleton className="h-64 w-full rounded-[24px]" /></div>
      <div className="bl-main"><Skeleton className="mx-auto size-72 rounded-full" /><Skeleton className="h-32 w-full rounded-[24px]" /></div>
      <div className="bl-rail">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 w-full rounded-[20px]" />)}</div>
    </article>
  );
}
'@

# ---- Module 2: styling ----
$css = @'
.bl { --soft: 0 1px 2px rgba(15, 23, 42, .03), 0 18px 36px -24px rgba(15, 23, 42, .24); --ink: #17203a; --muted: #64748b; container-type: inline-size; padding-bottom: 24px; color: var(--ink); font-family: Inter, system-ui, sans-serif; }
.bl a { text-decoration: none; color: inherit; }
.bl a:focus-visible { outline: 2px solid #6366f1; outline-offset: 2px; }
.bl > div { display: flex; flex-direction: column; gap: 16px; min-width: 0; }

/* left: greeting, search, buttons */
.bl-head { display: flex; flex-direction: column; gap: 16px; }
.bl-hello h1 { margin: 0; font-size: 36px; line-height: 40px; font-weight: 700; letter-spacing: -.03em; color: inherit; }
.bl-hello p { margin-top: 4px; font-size: 13px; color: var(--muted); }
.bl-search .dx-search { display: inline-flex; width: 100%; height: 48px; border-color: transparent; box-shadow: var(--soft); font-size: 14px; }
.bl-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.bl-tools .dx-action { min-width: 0; width: 40px; height: 40px; padding: 0; }
.bl-tools .dx-action span { font-size: 0; gap: 0; }
.bl-tools .dx-profile .top-full { left: 0; right: auto; }

.bl-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-width: 0; padding: 8px 16px; text-align: center; border-radius: 24px; background: #fff; box-shadow: var(--soft); transition: translate .2s ease; }
.bl-card:hover { translate: 0 -2px; }
.bl-card b { font-size: 32px; line-height: 1; font-weight: 700; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.bl-card span { font-size: 13px; line-height: 16px; font-weight: 500; color: var(--muted); }

.bl-shop { display: flex; flex-direction: column; gap: 24px; padding: 24px; border-radius: 24px; background: var(--card); box-shadow: var(--soft); }
.bl-shop-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.bl-shop h2 { margin: 0; font-size: 20px; font-weight: 700; color: inherit; }
.bl-ring { display: grid; place-items: center; flex: none; width: 88px; height: 88px; border-radius: 50%; }
.bl-ring > span { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 72px; height: 72px; border-radius: 50%; background: #fff; color: var(--ink); }
.bl-ring b { font-size: 20px; line-height: 24px; }
.bl-ring small { font-size: 11px; color: var(--muted); }
.bl-shop ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.bl-shop li a { display: grid; grid-template-columns: 32px minmax(0, 1fr); align-items: baseline; column-gap: 8px; font-size: 13px; line-height: 24px; font-weight: 500; }
.bl-shop li b { text-align: right; font-size: 18px; }

/* center stage: bara circle, ird gird chhote alag circles */
.bl-stage { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); justify-items: center; align-items: center; gap: 16px; }
.bl-card.bl-stock { grid-column: 1 / -1; width: min(100%, 288px); aspect-ratio: 1; border-radius: 50%; background: var(--t2); }
.bl-stock b { font-size: 60px !important; font-weight: 800 !important; }
.bl-stock span { font-size: 15px !important; }
.bl-card.bl-dot { width: 120px; height: 120px; padding: 12px; border-radius: 50%; }
.bl-card.bl-late { background: #fff1f3; }
.bl-late b { color: #be123c; }
.bl-card.bl-rfqs { width: 104px; height: 104px; background: var(--t0); }
.bl-card.bl-jobs { width: 104px; height: 104px; border: 1px dashed var(--accent); }
.bl-money { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.bl > div.bl-money { display: grid; }
.bl-card.bl-value, .bl-card.bl-sales { height: 128px; }
.bl-card.bl-value { background: var(--ink); color: #fff; }
.bl-value b { font-size: 44px; }
.bl .bl-value span { color: #cbd5e1; }
.bl-sales { background: var(--t0); }

/* right rail: do bare pastel, teen patli rows */
.bl-card.bl-big { height: 128px; }
.bl-big b { font-size: 44px; }
.bl-so { background: var(--t1); }
.bl-pos { background: var(--t3); }
.bl-card.bl-row { flex-direction: row; justify-content: flex-start; gap: 16px; height: 64px; padding: 0 24px; border-radius: 20px; text-align: left; }
.bl-row b { min-width: 56px; font-size: 28px; }

@container (min-width: 40rem) {
  .bl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 24px; }
  .bl-side { grid-column: 1; grid-row: 1 / 3; }
  .bl-main { grid-column: 2; }
  .bl-rail { grid-column: 2; }
}

@container (min-width: 72rem) {
  .bl { grid-template-columns: 17rem minmax(0, 36rem) 15rem; justify-content: space-between; column-gap: 32px; }
  .bl-side { grid-column: 1; grid-row: auto; gap: 32px; }
  .bl-main { grid-column: 2; gap: 32px !important; }
  .bl-rail { grid-column: 3; }
  .bl-stage { grid-template-columns: 1fr 288px 1fr; grid-template-rows: repeat(2, 144px); gap: 0 16px; }
  .bl-card.bl-stock { grid-column: 2; grid-row: 1 / 3; width: 288px; }
  .bl-late { grid-area: 1 / 1; justify-self: end; }
  .bl-rfqs { grid-area: 2 / 1; justify-self: center; }
  .bl-quotes { grid-area: 1 / 3; justify-self: start; }
  .bl-jobs { grid-area: 2 / 3; justify-self: center; }
  .bl > div.bl-money { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
}

.dash-widget[data-tone="solid"] .bl :is(.bl-stock, .bl-so, .bl-pos, .bl-shop) { background: var(--solid); color: #fff; }
.dash-widget[data-tone="solid"] .bl :is(.bl-stock, .bl-so, .bl-pos) span { color: #e2e8f0; }
.dx-thumb-balanced > span i { border-radius: 4px; }
.dx-thumb-balanced > span i:nth-child(1) { grid-column: 1 / 4 !important; height: 1rem; }
.dx-thumb-balanced > span i:nth-child(2) { grid-column: 5 / 10 !important; height: 1rem; border-radius: 999px; }
.dx-thumb-balanced > span i:nth-child(3) { grid-column: 11 / 13 !important; height: 1rem; }
.dx-thumb-balanced > span i:nth-child(4) { grid-column: 5 / 10 !important; height: .35rem; }
@media (prefers-reduced-motion: reduce) { .bl * { transition: none !important; } }
'@

New-Item -ItemType Directory -Force $backup | Out-Null
foreach ($f in $files) { Copy-Item (Join-Path $dir $f) (Join-Path $backup $f) -Force }
$new = $tsx.Substring(0, $a) + $body.Replace("`r`n", "`n") + "`n" + $skeleton.Replace("`r`n", "`n") + "`n"
[IO.File]::WriteAllText((Join-Path $dir "BalancedTop.tsx"), $new, $utf8)
[IO.File]::WriteAllText((Join-Path $dir "balanced.css"), $css, $utf8)
Write-Host "Done. Browser refresh karein." -ForegroundColor Green