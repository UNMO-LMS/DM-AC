# change2 - Production lots tab ke summary cards ko gradient cards banana (sirf frontend)
# Usage (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change2.ps1
param([switch]$NoBuild)
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { $root = $PSScriptRoot }
if (-not (Test-Path (Join-Path $root 'frontend\src'))) { throw 'frontend\src nahi mila. Script Code2 folder se chalayein.' }
$utf8 = New-Object System.Text.UTF8Encoding($false)

$tabRel = 'frontend\src\components\items\detail\ItemDetailProductionLotsTab.tsx'
$cardRel = 'frontend\src\components\ui\gradient-card.tsx'
$tabPath = Join-Path $root $tabRel
if (-not (Test-Path $tabPath)) { throw "$tabRel nahi mili." }
$raw = [IO.File]::ReadAllText($tabPath, $utf8)
$crlf = $raw.Contains("`r`n")
$script:text = $raw.Replace("`r`n", "`n")
$missing = New-Object System.Collections.ArrayList
$applied = $script:text.Contains('<GradientCard')

# Pehle sab edits memory mein; koi ek bhi na mile to kuch bhi save nahi hoga.
function Swap([string]$old, [string]$new) {
  $old = $old.Replace("`r`n", "`n"); $new = $new.Replace("`r`n", "`n")
  if (-not $script:text.Contains($old)) { [void]$script:missing.Add($old.Trim().Split("`n")[0]); return }
  $script:text = $script:text.Replace($old, $new)
}

# ---- Module 1: naya component (components/ui) ----
$card = @'
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";
import { ArrowRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const cardVariants = cva(
  "relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl p-4 shadow-sm transition-shadow duration-300 hover:shadow-lg",
  {
    variants: {
      gradient: {
        orange: "bg-gradient-to-br from-orange-100 to-amber-200/50",
        gray: "bg-gradient-to-br from-slate-100 to-slate-200/50",
        purple: "bg-gradient-to-br from-purple-100 to-indigo-200/50",
        green: "bg-gradient-to-br from-emerald-100 to-teal-200/50",
        red: "bg-gradient-to-br from-red-100 to-rose-200/50",
      },
    },
    defaultVariants: {
      gradient: "gray",
    },
  }
);

export interface GradientCardProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title">,
    VariantProps<typeof cardVariants> {
  badgeText: string;
  badgeColor: string;
  title: React.ReactNode;
  description: string;
  ctaText: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  imageUrl?: string;
  icon?: LucideIcon;
}

const GradientCard = React.forwardRef<HTMLDivElement, GradientCardProps>(
  (
    { className, gradient, badgeText, badgeColor, title, description, ctaText, ctaHref, onCtaClick, imageUrl, icon: Icon, ...props },
    ref
  ) => {
    const cardAnimation = {
      rest: { scale: 1, y: 0 },
      hover: { scale: 1.03, y: -4 },
    };

    const imageAnimation = {
      rest: { scale: 1, rotate: 0 },
      hover: { scale: 1.1, rotate: 3 },
    };

    const spring = { type: "spring" as const, stiffness: 400, damping: 15 };
    const ctaClass = "group mt-4 inline-flex w-fit items-center gap-2 text-[13px] font-semibold text-foreground";
    const ctaBody = (
      <>
        {ctaText}
        <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
      </>
    );

    return (
      <motion.div variants={cardAnimation} initial="rest" whileHover="hover" animate="rest" className="h-full" ref={ref}>
        <div className={cn(cardVariants({ gradient }), className)} {...props}>
          {imageUrl ? (
            <motion.img
              src={imageUrl}
              alt=""
              variants={imageAnimation}
              transition={spring}
              className="pointer-events-none absolute -bottom-1/4 -right-1/4 w-3/4 opacity-80"
            />
          ) : Icon ? (
            <motion.div
              aria-hidden="true"
              variants={imageAnimation}
              transition={spring}
              className="pointer-events-none absolute -bottom-5 -right-5 opacity-15"
            >
              <Icon className="h-28 w-28" style={{ color: badgeColor }} strokeWidth={1.5} />
            </motion.div>
          ) : null}

          <div className="relative z-10 flex h-full flex-col">
            <div className="mb-3 inline-flex w-fit items-center gap-2 rounded-full bg-background/60 px-3 py-1 text-[12px] font-medium text-foreground/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: badgeColor }} />
              {badgeText}
            </div>

            <div className="flex-grow">
              <h3 className="m-0 mb-1 text-[28px] font-bold leading-8 tabular-nums text-foreground">{title}</h3>
              <p className="m-0 text-[12px] leading-4 text-foreground/70">{description}</p>
            </div>

            {onCtaClick ? (
              <button type="button" onClick={onCtaClick} className={ctaClass}>
                {ctaBody}
              </button>
            ) : (
              <a href={ctaHref} className={ctaClass}>
                {ctaBody}
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  }
);
GradientCard.displayName = "GradientCard";

export { GradientCard, cardVariants };
'@

# ---- Module 2: Production lots tab ----
if (-not $applied) {
# Step 1: imports
$old = @'
import { ChevronDown, ChevronRight, Factory } from "lucide-react";
'@
$new = @'
import { ChevronDown, ChevronRight, Factory, Lock, PackageCheck, Truck, Warehouse } from "lucide-react";
import { GradientCard } from "../../ui/gradient-card";
'@
Swap $old $new

# Step 2: 5 summary boxes ki jagah gradient cards
$old = @'
      <div className="grid grid-cols-2 gap-3.5 p-3.5 sm:p-4 lg:grid-cols-5">
        <SummaryBox label="On hand" value={totals.onHand} hint="Available + reserved" />
        <SummaryBox label="Produced" value={totals.totalProduced} hint="From jobs" />
        <SummaryBox label="Available" value={totals.totalAvailable} valueClass="text-emerald-700" />
        <SummaryBox label="Reserved" value={totals.totalReserved} valueClass="text-amber-700" hint="For sales orders" />
        <SummaryBox label="Shipped" value={totals.totalShipped} />
      </div>
'@
$new = @'
      <div className="grid grid-cols-1 gap-3.5 p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-3 xl:grid-cols-5">
        <GradientCard
          gradient="red"
          badgeColor="#A00000"
          icon={Warehouse}
          badgeText="On hand"
          title={totals.onHand}
          description="Available + reserved"
          ctaText="View on hand"
          onCtaClick={() => setFilter("on_hand")}
          className={filter === "on_hand" ? "ring-2 ring-[#A00000]" : undefined}
        />
        <GradientCard
          gradient="purple"
          badgeColor="#8B5CF6"
          icon={Factory}
          badgeText="Produced"
          title={totals.totalProduced}
          description="From jobs"
          ctaText="View all lots"
          onCtaClick={() => setFilter("all")}
        />
        <GradientCard
          gradient="green"
          badgeColor="#10B981"
          icon={PackageCheck}
          badgeText="Available"
          title={totals.totalAvailable}
          description="Free to reserve or ship"
          ctaText="View available"
          onCtaClick={() => setFilter("available")}
          className={filter === "available" ? "ring-2 ring-[#A00000]" : undefined}
        />
        <GradientCard
          gradient="orange"
          badgeColor="#F59E0B"
          icon={Lock}
          badgeText="Reserved"
          title={totals.totalReserved}
          description="For sales orders"
          ctaText="View on hand"
          onCtaClick={() => setFilter("on_hand")}
        />
        <GradientCard
          gradient="gray"
          badgeColor="#4B5563"
          icon={Truck}
          badgeText="Shipped"
          title={totals.totalShipped}
          description="Already sent out"
          ctaText="View shipped"
          onCtaClick={() => setFilter("shipped")}
          className={filter === "shipped" ? "ring-2 ring-[#A00000]" : undefined}
        />
      </div>
'@
Swap $old $new

# Step 3: purana SummaryBox function hatana
$old = @'


/* Same box as the Details fields: 11px label, 14px-family value. */
function SummaryBox({
  label,
  value,
  hint,
  valueClass = "text-[#0F172A]",
}: {
  label: string;
  value: number;
  hint?: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#CBD5E1] bg-white px-3.5 py-2">
      <p className="m-0 text-[11px] font-medium leading-[13px] text-[#64748B]">{label}</p>
      <p className={`m-0 mt-1 text-[18px] font-semibold leading-6 tabular-nums ${valueClass}`}>{value}</p>
      {hint ? <p className="m-0 text-[11px] leading-[15px] text-[#94A3B8]">{hint}</p> : null}
    </div>
  );
}
'@
Swap $old ''

}

if ($missing.Count -gt 0) {
  Write-Host 'Kuch bhi save nahi hua. Ye code match nahi hua:' -ForegroundColor Red
  $missing | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
  exit 1
}

function Save([string]$path, [string]$content) {
  $content = $content.Replace("`r`n", "`n")
  if ($crlf) { $content = $content.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($path, $content, $utf8)
  Write-Host "saved: $path" -ForegroundColor Green
}
Save (Join-Path $root $cardRel) ($card + "`n")
if ($applied) { Write-Host "skip (pehle se applied): $tabRel" } else { Save $tabPath $script:text }

# ---- Module 3: build (localhost:4000 frontend\dist serve karta hai) ----
if (-not $NoBuild) {
  Write-Host 'Frontend build ho raha hai...' -ForegroundColor Cyan
  Push-Location (Join-Path $root 'frontend')
  try {
    npx vite build
    if ($LASTEXITCODE -ne 0) { throw 'Build fail hua. Upar wala error bhejein.' }
  } finally { Pop-Location }
}
Write-Host 'Done. Browser mein Ctrl+F5 dabayein.' -ForegroundColor Green