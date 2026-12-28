# change8.ps1 - Dashboard: upar wale 6 cards animated gradient style (frontend only)
# change7.ps1 ke baad, Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change8.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Norm($s) { $s.Replace("`r`n", "`n") }
function Fail($s) { throw "Code match nahi hua: $s  -- Pehle change6.ps1 tak chalayein. Koi file change nahi hui." }
function Count($t, $s) { ($t.Length - $t.Replace($s, '').Length) / $s.Length }
$path = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
$raw = [IO.File]::ReadAllText($path, $utf8)
if ($raw.Contains('GradientBg')) { Write-Host 'skip: change8 pehle se applied hai.'; return }
$t = Norm $raw
$a = @'
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
'@
$z = "        </section>`n"
$n = @'
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 overflow-hidden rounded-2xl bg-[#0a0a0b]">
            {pendingPills.map((p, i) => (
              <Link
                key={p.label}
                to={p.to}
                onClick={(e) => {
                  if (p.label === "Low Stock Alert" && lowStockItems.length) {
                    e.preventDefault();
                    setShowLowStockModal(true);
                  }
                }}
                className="relative isolate block min-w-0 overflow-hidden no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
              >
                <GradientBg colors={GRADIENTS[i % GRADIENTS.length]} />
                <motion.span
                  className="relative flex h-full flex-col px-1 py-3 text-white"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.1 * i }}
                >
                  <span className="text-sm font-normal leading-tight">{p.label}</span>
                  <span className="mt-1 text-4xl xl:text-5xl font-medium tabular-nums">{Number(p.value) || 0}</span>
                  <span className="mt-3 text-xs text-white/80">{p.sub}</span>
                </motion.span>
              </Link>
            ))}
          </div>

'@
if ((Count $t $a) -ne 1) { Fail $a }
if ((Count $t $z) -ne 1) { Fail $z }
$t = $t.Substring(0, $t.IndexOf($a, [StringComparison]::Ordinal)) + (Norm $n) + "`n" + $t.Substring($t.IndexOf($z, [StringComparison]::Ordinal))
$o = @'
import { TrendChart } from "../../components/dashboard/TrendChart";
'@
$n = @'
import { TrendChart } from "../../components/dashboard/TrendChart";
import { GradientBg } from "../../components/dashboard/GradientBg";
import { motion } from "motion/react";
'@
$o = Norm $o
if ((Count $t $o) -ne 1) { Fail $o }
$t = $t.Replace($o, (Norm $n))
$o = @'
const formatStatusLabel
'@
$n = @'
const GRADIENTS = [
  ["#3B82F6", "#60A5FA", "#93C5FD"],
  ["#60A5FA", "#34D399", "#93C5FD"],
  ["#F59E0B", "#A78BFA", "#FCD34D"],
  ["#3B82F6", "#A78BFA", "#FBCFE8"],
  ["#EC4899", "#F472B6", "#3B82F6"],
  ["#A00000", "#EC4899", "#F59E0B"],
];

const formatStatusLabel
'@
$o = Norm $o
if ((Count $t $o) -ne 1) { Fail $o }
$t = $t.Replace($o, (Norm $n))
$comp = @'
import { useState } from "react";
import "./gradientBg.css";

/** Blurred circles jo aahista ghoomte hain (animated-gradient-with-svg jaisa) */
export function GradientBg({ colors }: { colors: string[] }) {
  // random values sirf ek dafa, taake re-render par circles jump na karein
  const [circles] = useState(() =>
    colors.map((color) => ({
      color,
      style: {
        top: `${Math.random() * 50}%`,
        left: `${Math.random() * 50}%`,
        width: `${70 + Math.random() * 60}%`,
        "--tx-1": Math.random() - 0.5,
        "--ty-1": Math.random() - 0.5,
        "--tx-2": Math.random() - 0.5,
        "--ty-2": Math.random() - 0.5,
        "--tx-3": Math.random() - 0.5,
        "--ty-3": Math.random() - 0.5,
      } as React.CSSProperties,
    })),
  );

  return (
    <span className="gradient-bg" aria-hidden="true">
      {circles.map((c, i) => (
        <svg key={i} viewBox="0 0 100 100" style={c.style}>
          <circle cx="50" cy="50" r="50" fill={c.color} />
        </svg>
      ))}
    </span>
  );
}

'@
$style = @'
.gradient-bg { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.gradient-bg svg { position: absolute; height: auto; opacity: .3; filter: blur(40px); animation: gradient-drift 20s ease-in-out infinite; }
@keyframes gradient-drift {
  0%, 100% { transform: translate(0, 0); }
  25% { transform: translate(calc(var(--tx-1) * 100%), calc(var(--ty-1) * 100%)); }
  50% { transform: translate(calc(var(--tx-2) * 100%), calc(var(--ty-2) * 100%)); }
  75% { transform: translate(calc(var(--tx-3) * 100%), calc(var(--ty-3) * 100%)); }
}
@media (prefers-reduced-motion: reduce) { .gradient-bg svg { animation: none; } }

'@
if ($raw.Contains("`r`n")) { $t = $t.Replace("`n", "`r`n") }
[IO.File]::WriteAllText((Join-Path $root 'frontend/src/components/dashboard/GradientBg.tsx'), $comp, $utf8)
[IO.File]::WriteAllText((Join-Path $root 'frontend/src/components/dashboard/gradientBg.css'), $style, $utf8)
[IO.File]::WriteAllText($path, $t, $utf8)
Write-Host 'change8 applied. Browser refresh karein.' -ForegroundColor Green