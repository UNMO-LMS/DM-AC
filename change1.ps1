# change9.ps1 - Naya "Shop floor" vitals card (frontend only)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change9.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$path = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
$comp = Join-Path $root 'frontend/src/components/dashboard/ShopFloorCard.tsx'
$raw = [IO.File]::ReadAllText($path, $utf8)
if ($raw.Contains('ShopFloorCard')) { Write-Host 'skip: change9 pehle se applied hai.'; return }
$t = $raw.Replace("`r`n", "`n")
$r = [regex]'(?m)^<DashboardBoard>\n'
if ($r.Matches($t).Count -ne 1) { throw 'DashboardBoard nahi mila (koi file change nahi hui).' }
$card = @'
        <ShopFloorCard
          openJobs={data.kpis.activeJobs}
          overdueJobs={data.pending.overdueJobs}
          machines={data.machineStatus.total || 0}
          running={data.machineStatus.runningCount ?? 0}
          idle={data.machineStatus.idleCount ?? 0}
        />
'@
$t = $r.Replace($t, $card.Replace("`r`n", "`n") + "`n<DashboardBoard>`n")
$i = $t.IndexOf('import {', [StringComparison]::Ordinal)
$t = $t.Insert($i, "import { ShopFloorCard } from `"../../components/dashboard/ShopFloorCard`";`n")
if ($raw.Contains("`r`n")) { $t = $t.Replace("`n", "`r`n") }
$code = @'
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { AlertTriangle, Cpu, Power } from "lucide-react";

type Props = { openJobs: number; overdueJobs: number; machines: number; running: number; idle: number };

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((Math.min(Math.max(part, 0), whole) / whole) * 100) : 0);

/** Vitals style card: teen rings + beech mein score, sirf asal dashboard data se */
export function ShopFloorCard({ openJobs, overdueJobs, machines, running, idle }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const still = useReducedMotion();
  const rings = [
    { label: "Jobs on time", value: pct(openJobs - overdueJobs, openJobs), color: "#34d399", radius: 92 },
    { label: "Machines running", value: pct(running, machines), color: "#fb7185", radius: 72 },
    { label: "Machines assigned", value: pct(running + idle, machines), color: "#60a5fa", radius: 52 },
  ];
  const shown = rings[active ?? 0];
  const stats = [
    { label: "Overdue jobs", value: `${overdueJobs} of ${openJobs}`, to: "/jobs", icon: AlertTriangle, color: "#fbbf24" },
    { label: "Machines running", value: `${running} of ${machines}`, to: "/scheduling", icon: Cpu, color: "#fb7185" },
    { label: "Without a job", value: String(Math.max(machines - running - idle, 0)), to: "/scheduling", icon: Power, color: "#60a5fa" },
  ];

  return (
    <section aria-label="Shop floor" className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-[#111113] p-6 text-white">
      <div className="min-w-0">
        <h2 className="text-lg font-bold">Shop floor</h2>
        <ul className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
          {stats.map(({ label, value, to, icon: Icon, color }) => (
            <li key={label}>
              <Link to={to} className="flex items-center gap-3 rounded-lg text-white no-underline hover:opacity-80">
                <Icon size={22} style={{ color }} />
                <span>
                  <span className="block text-xl font-semibold leading-tight tabular-nums">{value}</span>
                  <span className="block text-xs text-gray-400">{label}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="mx-auto flex items-center gap-5 sm:mx-0">
        <ul className="space-y-1">
          {rings.map((r, i) => (
            <li key={r.label}>
              <button type="button" onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)} onBlur={() => setActive(null)}
                className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs text-gray-300 hover:bg-white/10">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                {r.label}
                <span className="ml-auto pl-2 font-semibold text-white tabular-nums">{r.value}%</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="relative h-48 w-48 shrink-0" aria-hidden="true">
          <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90">
            {rings.map((r, i) => (
              <g key={r.label} style={{ opacity: active !== null && active !== i ? 0.3 : 1 }}>
                <circle cx="110" cy="110" r={r.radius} fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="15" />
                {r.value > 0 && (
                  <motion.circle cx="110" cy="110" r={r.radius} fill="none" stroke={r.color} strokeWidth="15" strokeLinecap="round"
                    initial={still ? false : { pathLength: 0 }} animate={{ pathLength: r.value / 100 }}
                    transition={{ duration: 0.9, delay: i * 0.12, ease: "easeOut" }} />
                )}
              </g>
            ))}
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold tabular-nums">{shown.value}%</span>
        </div>
      </div>
    </section>
  );
}
'@
[IO.File]::WriteAllText($comp, $code, $utf8)
[IO.File]::WriteAllText($path, $t, $utf8)
Write-Host 'Done: change9 apply ho gaya.' -ForegroundColor Green