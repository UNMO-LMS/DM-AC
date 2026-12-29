# change10.ps1 - Jobs card as a rolling step list (frontend only). Run from Code2.
$ErrorActionPreference = "Stop"
$dir = Join-Path (Get-Location).Path "frontend\src\components\dashboard"
$teamPath = Join-Path $dir "TeamCards.tsx"
if (-not (Test-Path $teamPath)) { throw "TeamCards.tsx not found. Run this from the Code2 folder." }
$utf8 = New-Object System.Text.UTF8Encoding($false)

$card = @'
import { useEffect, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ChevronDown, ChevronUp, Wrench } from "lucide-react";
import { jobService } from "../../api/jobService";
import { ListBones } from "./CardSkeleton";

type Job = Awaited<ReturnType<typeof jobService.getAll>>[number];

const DONE = /complete|shipped|closed|cancel/i;
const ROW = 56;
const VIEW = 264;
const RING = 2 * Math.PI * 18;
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const percent = (j: Job) => (j.ordered_qty ? Math.min(100, Math.round(((j.produced_qty ?? 0) / j.ordered_qty) * 100)) : 0);
const nameOf = (j: Job) => j.job_number || `Job ${j.id}`;

export function JobsCard() {
  const reduce = useReducedMotion();
  const [rows, setRows] = useState<Job[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState(0);

  useEffect(() => {
    let alive = true;
    const run = () =>
      jobService.getAll()
        .then((r) => { if (alive) { setRows(r); setFailed(false); } })
        .catch(() => { if (alive) setFailed(true); });
    run();
    const id = window.setInterval(run, 60000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);

  const today = day(new Date());
  const late = (j: Job) => Boolean(j.due_date && j.due_date.slice(0, 10) < today);
  const open = (rows ?? []).filter((j) => !DONE.test(j.status ?? "")).sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const active = Math.min(pick, Math.max(0, open.length - 1));
  const current = open[active];
  const move = (to: number) => setPick(Math.max(0, Math.min(open.length - 1, to)));
  const spring = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 260, damping: 30 };

  const onKeyDown = (e: KeyboardEvent) => {
    const to = e.key === "ArrowDown" ? active + 1 : e.key === "ArrowUp" ? active - 1 : e.key === "Home" ? 0 : e.key === "End" ? open.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    move(to);
  };

  return (
    <section aria-label="Jobs" className="flex h-full min-w-0 flex-col rounded-[28px] border border-slate-200 bg-white p-4 text-slate-800">
      <header className="flex items-start justify-between gap-3 px-2">
        <div>
          {open.length > 0 && <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Job {active + 1} of {open.length}</p>}
          <h3 className="text-lg font-semibold tracking-tight !text-slate-900">Jobs</h3>
          <p className="text-xs text-slate-500">{open.length} open, {open.filter(late).length} overdue &middot; <Link to="/jobs" className="font-semibold text-[#A00000]">View all</Link></p>
        </div>
        {current && (
          <div className="relative grid h-11 w-11 shrink-0 place-items-center" title={`${percent(current)}% produced`}>
            <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden="true">
              <circle cx="22" cy="22" r="18" fill="none" strokeWidth="3" stroke="#e2e8f0" />
              <motion.circle cx="22" cy="22" r="18" fill="none" strokeWidth="3" strokeLinecap="round" stroke="#10b981" strokeDasharray={RING}
                initial={false} animate={{ strokeDashoffset: RING * (1 - percent(current) / 100), opacity: percent(current) ? 1 : 0 }} transition={spring} />
            </svg>
            <span className="text-[11px] font-semibold tabular-nums">{percent(current)}%</span>
          </div>
        )}
      </header>

      {!rows ? (
        failed ? <p className="py-10 text-center text-sm text-slate-500">Could not load. Refresh the page to retry.</p> : <ListBones />
      ) : !current ? (
        <p className="py-10 text-center text-sm text-slate-500">No open jobs.</p>
      ) : (
        <>
          <div role="group" aria-label="Open jobs" onKeyDown={onKeyDown} className="relative overflow-hidden"
            style={{ height: VIEW, maskImage: "linear-gradient(to bottom, transparent, black 22%, black 78%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, transparent, black 22%, black 78%, transparent)" }}>
            <motion.ul className="absolute inset-x-0 top-0 m-0 list-none px-2" initial={false} animate={{ y: VIEW / 2 - (active * ROW + ROW / 2) }} transition={spring}>
              <motion.li aria-hidden="true" className="absolute inset-x-2 top-0 rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_-8px_rgba(0,0,0,0.16)]"
                style={{ height: ROW }} initial={false} animate={{ y: active * ROW }} transition={spring} />
              {open.map((j, i) => {
                const dist = Math.abs(i - active);
                return (
                  <li key={j.id} style={{ height: ROW }} className="relative flex items-center">
                    <motion.button type="button" tabIndex={i === active ? 0 : -1} aria-current={i === active ? "step" : undefined} onClick={() => move(i)}
                      initial={false} animate={{ opacity: Math.max(0.2, 1 - dist * 0.28), scale: i === active ? 1.02 : 1 - Math.min(dist, 3) * 0.025 }} transition={spring}
                      className="flex h-full w-full items-center gap-3 rounded-2xl px-3 text-left">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${late(j) ? "bg-rose-50 text-rose-600" : "bg-sky-50 text-sky-600"}`}>
                        <Wrench className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{nameOf(j)}</span>
                        <span className="block truncate text-[11px] text-slate-400">{j.status || "No status"} &middot; {percent(j)}% done</span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${late(j) ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>
                        {j.due_date ? `${late(j) ? "Late" : "Due"} ${shortDate(j.due_date)}` : "No date"}
                      </span>
                    </motion.button>
                  </li>
                );
              })}
            </motion.ul>
          </div>

          <div className="mt-auto flex items-center gap-2 rounded-2xl border border-slate-200 p-2 pl-4">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-slate-400">Selected</p>
              <p className="truncate text-sm font-medium">{nameOf(current)}</p>
            </div>
            <button type="button" aria-label="Previous job" disabled={active === 0} onClick={() => move(active - 1)} className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 disabled:opacity-40">
              <ChevronUp className="h-4 w-4" />
            </button>
            <button type="button" aria-label="Next job" disabled={active === open.length - 1} onClick={() => move(active + 1)} className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 disabled:opacity-40">
              <ChevronDown className="h-4 w-4" />
            </button>
            <Link to={`/jobs/edit/${current.id}`} className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-medium !text-white">
              Open <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
'@

# TeamCards.tsx: drop the old JobsCard, re-export the new one
$team = [IO.File]::ReadAllText($teamPath).Replace("`r`n", "`n")
$export = 'export { JobsCard } from "./JobsCard";'
if (-not $team.Contains($export)) {
  $start = $team.IndexOf("export function JobsCard()")
  if ($start -lt 0) { throw "JobsCard not found in TeamCards.tsx. No file was changed." }
  $end = $team.IndexOf("`n}`n", $start)
  if ($end -lt 0) { throw "End of JobsCard not found. No file was changed." }
  $team = $team.Substring(0, $start) + $export + "`n" + $team.Substring($end + 3)
  # remove helpers that only the old card used
  foreach ($name in "loadJobs", "DONE") {
    if ([regex]::Matches($team, "\b$name\b").Count -eq 1) {
      $team = [regex]::Replace($team, "(?m)^const $name = .*\n", "")
    }
  }
  if ([regex]::Matches($team, "\bjobService\b").Count -eq 2) {
    $team = [regex]::Replace($team, "(?m)^import \{ jobService \} from .*\n", "")
  }
}

[IO.File]::WriteAllText((Join-Path $dir "JobsCard.tsx"), $card.Replace("`r`n", "`n"), $utf8)
[IO.File]::WriteAllText($teamPath, $team, $utf8)
Write-Host "Done: new Jobs card applied." -ForegroundColor Green