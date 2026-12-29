# change7.ps1 - mini previews in Drift + click scrolls to the matching bottom card. Needs change6. Run from Code2.
$ErrorActionPreference = "Stop"
$dir = Join-Path (Get-Location).Path "frontend\src\components\dashboard"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$files = @{}
foreach ($n in "DriftTop.tsx", "drift.css", "BentoCards.tsx") {
  $p = Join-Path $dir $n
  if (-not (Test-Path $p)) { throw "$n not found. Run this from the Code2 folder." }
  $files[$n] = [IO.File]::ReadAllText($p).Replace("`r`n", "`n")
}
function Swap($name, $old, $new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if ($files[$name].Contains($new)) { return }
  if (-not $files[$name].Contains($old)) { throw "Anchor not found in $name (run change6.ps1 first). No file was changed." }
  $files[$name] = $files[$name].Replace($old, $new)
}

# ---------- mini previews, same data as the bottom cards ----------
if (-not $files["BentoCards.tsx"].Contains("function MiniCharts")) {
  $files["BentoCards.tsx"] += @'

/** Scroll to a board card. Returns false when that card is not on the board. */
export function jumpTo(id: string | undefined, e: { preventDefault: () => void }) {
  const el = id ? document.querySelector<HTMLElement>(`[data-wid="${id}"]`) : null;
  if (!el) return false;
  e.preventDefault();
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.animate([{ outline: "3px solid #6366f1", outlineOffset: "4px" }, { outline: "3px solid transparent", outlineOffset: "4px" }], { duration: 2000, delay: 400 });
  return true;
}

function Mini({ id, to, title, value, children }: { id: string; to: string; title: string; value: string; children: ReactNode }) {
  return (
    <Link to={to} onClick={(e) => jumpTo(id, e)} className="dr-mini">
      <span>{title}</span>
      <b>{value}</b>
      {children}
    </Link>
  );
}

export function MiniCharts() {
  const so = useData(orders);
  const qu = useData(quotes);
  const inv = useData(invoices);

  const sales = toSales(so.rows ?? []);
  const month = between(sales, 30, 0);
  let running = 0;
  const run = Array.from({ length: 30 }, (_, i) => (running += sum(between(month, 30 - i, 29 - i))));
  const revenue = run.map((v, i): [number, number] => [(i / 29) * 200, 46 - (v / Math.max(1, running)) * 42]);

  const year = new Date().getFullYear();
  const up = perMonth((so.rows ?? []).map((o) => o.created_at), year);
  const down = perMonth((qu.rows ?? []).map((q) => (q as { created_at?: string }).created_at ?? q.quoted_date), year);
  const max = Math.max(1, ...up, ...down);
  const wave = (list: number[], dir: number) => smooth(list.map((v, i): [number, number] => [(i / 11) * 200, 24 + dir * (2 + (v / max) * 20)]));

  const byStatus = new Map<string, number>();
  (so.rows ?? []).forEach((o) => {
    const key = String(o.status || "Unknown").toLowerCase();
    byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
  });
  const statuses = [...byStatus].sort((a, b) => b[1] - a[1]).slice(0, 4);

  const today = new Date().toISOString().slice(0, 10);
  let owed = 0;
  let late = 0;
  (inv.rows ?? []).forEach((v) => {
    const status = String((v as { status?: string }).status ?? "");
    const due = Number(v.amount_due) || 0;
    if (/void|cancel|draft|delete/i.test(status) || due <= 0) return;
    if (v.currency_code && v.currency_code.toUpperCase() !== "GBP") return;
    owed += due;
    if (v.due_date && v.due_date.slice(0, 10) < today) late += due;
  });

  return (
    <div className="dr-minis">
      <Mini id="ordervalue" to="/sales-orders" title="Order value, 30 days" value={so.rows ? money(running) : "..."}>
        <svg viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
          <path d={`${smooth(revenue)}L200,48L0,48Z`} fill="#3BF08C" fillOpacity="0.14" />
          <path d={smooth(revenue)} fill="none" stroke="#3BF08C" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      </Mini>
      <Mini id="waves" to="/quotations" title="Orders and quotations" value={so.rows && qu.rows ? `${up.reduce((a, b) => a + b, 0)} / ${down.reduce((a, b) => a + b, 0)}` : "..."}>
        <svg viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
          <path d={wave(up, -1)} fill="none" stroke="#38bdf8" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <path d={wave(down, 1)} fill="none" stroke="#FF3DA5" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      </Mini>
      <Mini id="quotes" to="/sales-orders" title="Sales order status" value={so.rows ? `${so.rows.length} orders` : "..."}>
        <ul className="dr-tiles">
          {statuses.map(([name, count]) => <li key={name}><strong>{count}</strong>{name}</li>)}
        </ul>
      </Mini>
      <Mini id="invoices" to="/invoices" title="Money owed to you" value={inv.rows ? money(owed) : "..."}>
        <i className="dr-owed"><i style={{ width: `${owed ? (late / owed) * 100 : 0}%` }} /></i>
        <small>{money(late)} overdue</small>
      </Mini>
    </div>
  );
}
'@.Replace("`r`n", "`n")
}

# ---------- Drift: previews, destinations, scroll on click ----------
Swap "DriftTop.tsx" @'
import "./drift.css";
'@ @'
import "./drift.css";
import { AlertTriangle, ClipboardList, Clock3, FileQuestion, FileText, ShoppingCart } from "lucide-react";
import { MiniCharts, jumpTo } from "./BentoCards";

/** pending card -> bottom card id, its name, icon */
const TARGET: Record<string, { id?: string; name: string; Icon: typeof Clock3 }> = {
  "Low Stock Alert": { id: "gate", name: "Stock", Icon: AlertTriangle },
  "Pending POs": { id: "po", name: "PO review", Icon: ClipboardList },
  "Pending Sales Orders": { id: "sales", name: "Sale orders", Icon: ShoppingCart },
  "Overdue Jobs": { id: "jobs", name: "Jobs", Icon: Clock3 },
  "Pending Quotations": { id: "quotes", name: "Status", Icon: FileText },
  "Pending RFQs": { name: "RFQs", Icon: FileQuestion },
};
const KPI_TARGET: Record<string, string> = {
  "Inventory Value": "stock",
  "Sales Orders": "waves",
  "Purchase Orders": "po",
  "Open Jobs": "jobs",
  "Total Customers": "customers",
  "Total Quotations": "waves",
};
'@

Swap "DriftTop.tsx" @'
            const b = boxes[i];
            return (
'@ @'
            const b = boxes[i];
            const target = TARGET[p.label];
            return (
'@

Swap "DriftTop.tsx" @'
onClick={(e) => onPill(p, e)}
'@ @'
onClick={(e) => { if (!jumpTo(target.id, e)) onPill(p, e); }}
'@

Swap "DriftTop.tsx" @'
                <i className="dr-share"><i style={{ width: `${(value / waiting) * 100}%` }} /></i>
'@ @'
                <span className="dr-go"><target.Icon size={12} aria-hidden="true" />{target.name}</span>
'@

Swap "DriftTop.tsx" @'
<Link to="/scheduling" className="dr-score"
'@ @'
<Link to="/scheduling" onClick={(e) => jumpTo("machines", e)} className="dr-score"
'@

Swap "DriftTop.tsx" @'
<li key={r.text}><Link to={r.to}>
'@ @'
<li key={r.text}><Link to={r.to} onClick={(e) => jumpTo(r.to === "/jobs" ? "jobs" : "machines", e)}>
'@

Swap "DriftTop.tsx" @'
          <Link key={k.title} to={k.href ?? "#"}>
'@ @'
          <Link key={k.title} to={k.href ?? "#"} onClick={(e) => jumpTo(KPI_TARGET[k.title], e)}>
'@

Swap "DriftTop.tsx" @'
      </nav>
    </article>
'@ @'
      </nav>

      <MiniCharts />
    </article>
'@

if (-not $files["drift.css"].Contains("/* change7 */")) {
  $files["drift.css"] += @'

/* change7 */
.dr-go { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; }
.dr .dr-cell .dr-go { font-size: 10px; font-weight: 600; color: var(--ink); }
.dr-minis { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: .75rem; margin-top: .75rem; }
.dr-mini { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 1rem 1.125rem; border-radius: 1.5rem; background: #fff; box-shadow: var(--soft); transition: translate .2s ease; }
.dr-mini:hover { translate: 0 -2px; }
.dr-mini > span { font-size: 12px; font-weight: 600; color: var(--muted); }
.dr-mini b { font-size: 22px; line-height: 1.1; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.dr-mini svg { width: 100%; height: 48px; margin-top: auto; }
.dr-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; margin: auto 0 0; padding: 0; list-style: none; }
.dr-tiles li { overflow: hidden; padding: 3px 8px; border-radius: 8px; background: var(--t0); font-size: 11px; text-transform: capitalize; white-space: nowrap; text-overflow: ellipsis; }
.dr-tiles strong { margin-right: 6px; }
.dr-owed { display: block; height: 10px; margin-top: auto; overflow: hidden; border-radius: 10px; background: #34d399; }
.dr-owed i { display: block; height: 100%; background: #fb7185; }
.dr-mini small { font-size: 11px; color: #be123c; }
'@.Replace("`r`n", "`n")
}

foreach ($n in $files.Keys) { [IO.File]::WriteAllText((Join-Path $dir $n), $files[$n], $utf8) }
Write-Host "Done: previews and scroll-to-card applied." -ForegroundColor Green