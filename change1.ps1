# change1.ps1  -  Text "generate" fade-in (blur + fade, word by word) on page load
# Module 1: (a) TextGenerateEffect component, (b) page title in Header, (c) field labels on Create Quotation,
#           (d) input / dropdown value text fade-in.   FRONTEND ONLY.
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# Safe to run twice. "motion" already installed in frontend/package.json (no npm install needed).
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-F($p) { if (-not (Test-Path $p)) { throw "Code2 folder se chalao (file nahi mili: $p)" }; [IO.File]::ReadAllText($p) }
function Write-F($p, $t) { [IO.File]::WriteAllText($p, $t, $utf8) }

# ---------------------------------------------------------------- 1) component
$comp = Join-Path $root "frontend/src/components/ui/text-generate-effect.tsx"
if (Test-Path $comp) {
  Write-Host "[1] text-generate-effect.tsx already there - skip" -ForegroundColor DarkGray
} else {
  $code = @'
"use client";

import { motion, type Transition } from "motion/react";
import { type ElementType, useMemo } from "react";
import { cn } from "@/lib/utils";

export type TextGenerateEffectProps = {
  children: string;
  as?: ElementType;
  className?: string;
  wordClassName?: string;
  trigger?: boolean;
  staggerDuration?: number;
  transition?: Transition;
  filter?: boolean;
};

export function TextGenerateEffect({
  children,
  as = "p",
  className,
  wordClassName,
  trigger = true,
  staggerDuration = 0.1,
  transition = { duration: 0.5 },
  filter = true,
}: TextGenerateEffectProps) {
  const words = useMemo(() => children.split(" "), [children]);
  const MotionTag = motion[as as keyof typeof motion] as typeof motion.div;

  return (
    <MotionTag aria-label={children} className={cn("inline-block", className)}>
      <span className="sr-only">{children}</span>
      {words.map((word, i) => (
        <motion.span
          animate={
            trigger
              ? { filter: filter ? "blur(0px)" : undefined, opacity: 1 }
              : { filter: filter ? "blur(4px)" : undefined, opacity: 0 }
          }
          aria-hidden="true"
          className={cn("inline-block whitespace-pre opacity-0", wordClassName)}
          initial={{ filter: filter ? "blur(4px)" : undefined, opacity: 0 }}
          key={`${i}-${word}`}
          transition={{ ...transition, delay: i * staggerDuration }}
        >
          {word}{" "}
        </motion.span>
      ))}
    </MotionTag>
  );
}

export default TextGenerateEffect;
'@
  Write-F $comp ($code -replace "`r?`n", "`r`n")
  Write-Host "[1] components/ui/text-generate-effect.tsx created" -ForegroundColor Green
}

# ---------------------------------------------------------------- 2) Header page title
$hdr = Join-Path $root "frontend/src/components/layout/Header.tsx"
$t = Read-F $hdr
if ($t.Contains("TextGenerateEffect")) {
  Write-Host "[2] Header already patched - skip" -ForegroundColor DarkGray
} else {
  $imp = 'import { DashboardReportDownloadButton } from "../reports/DashboardReportDownloadButton";'
  if (-not $t.Contains($imp)) { throw "Header.tsx: import anchor nahi mila" }
  $t = $t.Replace($imp, $imp + "`r`n" + 'import { TextGenerateEffect } from "@/components/ui/text-generate-effect";')

  $pat = '(<h1 className="text-\[17px\] sm:text-\[22px\] font-bold text-\[#0F172A\] leading-tight truncate">\s*)\{pageTitle\}(\s*</h1>)'
  if (-not [regex]::IsMatch($t, $pat)) { throw "Header.tsx: <h1>{pageTitle}</h1> nahi mila" }
  $rep = '$1<TextGenerateEffect key={pageTitle} as="span" className="max-w-full truncate align-bottom" staggerDuration={0.07} transition={{ duration: 0.45 }}>{pageTitle}</TextGenerateEffect>$2'
  $t = [regex]::Replace($t, $pat, $rep)
  Write-F $hdr $t
  Write-Host "[2] Header page title -> TextGenerateEffect (re-plays on every page / reload)" -ForegroundColor Green
}

# ---------------------------------------------------------------- 3) Field labels (Create Quotation)
$qf = Join-Path $root "frontend/src/components/quotations/design/QField.tsx"
$t = Read-F $qf
if ($t.Contains("TextGenerateEffect")) {
  Write-Host "[3] QField already patched - skip" -ForegroundColor DarkGray
} else {
  $anchor = 'import "./fields.css";'
  if (-not $t.Contains($anchor)) { throw "QField.tsx: import anchor nahi mila" }
  $t = $t.Replace($anchor, $anchor + "`r`n" + 'import { TextGenerateEffect } from "@/components/ui/text-generate-effect";')

  $pat = '\{label\}(\s*)\{required \?'
  if (-not [regex]::IsMatch($t, $pat)) { throw "QField.tsx: {label} anchor nahi mila" }
  $rep = '{typeof label === "string" ? (<TextGenerateEffect as="span" staggerDuration={0.05} transition={{ duration: 0.4 }}>{label}</TextGenerateEffect>) : label}$1{required ?'
  $t = [regex]::Replace($t, $pat, $rep, 1)
  Write-F $qf $t
  Write-Host "[3] Field labels (Customer, Status, Phone Number ...) -> word fade-in" -ForegroundColor Green
}

# ---------------------------------------------------------------- 4) Input / select value text fade-in
$css = Join-Path $root "frontend/src/components/quotations/design/fields.css"
$t = Read-F $css
if ($t.Contains("q-value-fade-in")) {
  Write-Host "[4] fields.css already patched - skip" -ForegroundColor DarkGray
} else {
  $add = @'


/* q-value-fade: input text, selected value and placeholder fade in (blur -> sharp) on page load
   and every time a dropdown value changes (Ant remounts the selected item). */
@keyframes q-value-fade-in {
  from { opacity: 0; filter: blur(3px); }
  to   { opacity: 1; filter: blur(0); }
}

.q-f .ant-input,
.q-f .ant-select .ant-select-selection-item,
.q-f .ant-select .ant-select-selection-placeholder {
  animation: q-value-fade-in 0.5s ease-out both;
}

@media (prefers-reduced-motion: reduce) {
  .q-f .ant-input,
  .q-f .ant-select .ant-select-selection-item,
  .q-f .ant-select .ant-select-selection-placeholder {
    animation: none !important;
  }
}
'@
  Write-F $css ($t.TrimEnd() + ($add -replace "`r?`n", "`r`n"))
  Write-Host "[4] fields.css: input + dropdown value text fade-in added" -ForegroundColor Green
}

Write-Host ""
Write-Host "change1 done. Browser hard refresh (Ctrl+Shift+R) karo: /app/quotations/add" -ForegroundColor Cyan