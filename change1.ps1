# change25.ps1 - Status field: animated morphing list instead of the dropdown (FRONTEND ONLY, no new packages)
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change25.ps1

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root "frontend\src"))) { $root = $PSScriptRoot }
$design = Join-Path $root "frontend\src\components\quotations\design"
if (-not (Test-Path $design)) { throw "frontend\src not found. Run this script from the Code2 folder." }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$selPath = Join-Path $design "QuotationAntSelect.tsx"
$sel = [System.IO.File]::ReadAllText($selPath)
if ($sel.Contains("StatusMorphPicker")) { Write-Host "[skip] already applied" -ForegroundColor Yellow; exit 0 }
$nl = if ($sel.Contains("`r`n")) { "`r`n" } else { "`n" }
$anchor = 'import { DEFAULT_STATUS_TONE, STATUS_TONE, StatusIcon } from "./StatusIcon";'
$marker = 'const labelText = typeof label === "string" ? label : undefined;'
if (-not $sel.Contains($anchor) -or -not $sel.Contains($marker)) { throw "QuotationAntSelect.tsx does not match, nothing changed." }

$comp = @'
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, ListFilter } from "lucide-react";
import { DEFAULT_STATUS_TONE, STATUS_TONE, StatusIcon } from "./StatusIcon";

type Option = { value: string; label: string };

type Props = {
  label: React.ReactNode;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
};

type Box = { top: number; left: number; width: number; height: number };

const ROW = 36;
const toneOf = (v: string) => STATUS_TONE[v.toLowerCase()] ?? DEFAULT_STATUS_TONE;

function Row({ option, index, selected, onPick }: { option: Option; index: number; selected: boolean; onPick: () => void }) {
  const [replay, setReplay] = useState(0);
  const tone = toneOf(option.value);
  return (
    <motion.button
      type="button"
      role="option"
      aria-selected={selected}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0.1, duration: 0.25, delay: (index + 4) * 0.025 }}
      onClick={onPick}
      onMouseEnter={() => setReplay((n) => n + 1)}
      style={{ height: ROW }}
      className="flex w-full shrink-0 items-center justify-between rounded-xl border-0 bg-transparent px-3 text-left text-[13px] font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
    >
      <span className="flex items-center gap-3">
        <span style={{ color: tone }} className="inline-flex [&_.q-st__icon]:!h-[18px] [&_.q-st__icon]:!w-[18px]">
          <StatusIcon key={replay} status={option.value} />
        </span>
        {option.label}
      </span>
      <span
        className="flex h-[18px] w-[18px] items-center justify-center rounded-full text-white"
        style={selected ? { background: "#a00000" } : { border: "2px solid #e2e8f0" }}
      >
        {selected ? <Check size={12} strokeWidth={3} /> : null}
      </span>
    </motion.button>
  );
}

/** Status field: two round buttons that morph into a spring-animated list. */
export function StatusMorphPicker({ label, value, options, onChange, disabled = false, error }: Props) {
  const [box, setBox] = useState<Box | null>(null);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  const show = () => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r || disabled) return;
    setBox({ top: r.top, left: r.left, width: r.width, height: r.height });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: Event) => {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const resize = () => setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", outside, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", resize);
    };
  }, [open]);

  const height = Math.min(options.length * (ROW + 3) + 7, window.innerHeight - 16);
  const width = Math.max(box?.width ?? 0, 260);
  const top = box ? Math.max(8, Math.min(box.top, window.innerHeight - height - 8)) : 0;
  const left = box ? Math.max(8, Math.min(box.left, window.innerWidth - width - 8)) : 0;

  return (
    <div className="min-w-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={show}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-[66px] w-full items-center border-0 bg-transparent p-0 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
      >
        <span className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-solid border-slate-200 bg-white text-slate-800">
          <ListFilter size={22} />
        </span>
        <motion.span
          animate={{ x: open ? -14 : 8 }}
          transition={{ type: "spring", bounce: 0.3, duration: 1 }}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-solid bg-white [&_.q-st__icon]:!h-6 [&_.q-st__icon]:!w-6"
          style={{ color: toneOf(value), borderColor: error ? "#dc2626" : "#e2e8f0" }}
        >
          <StatusIcon key={value} status={value} />
        </motion.span>
        <span className="ml-5 min-w-0">
          <span className="block text-[11px] font-medium text-slate-500">{label}</span>
          <span className="block truncate text-[15px] font-semibold" style={{ color: toneOf(value) }}>
            {current?.label ?? value ?? "Select"}
          </span>
        </span>
      </button>
      {error ? <div className="q-f__msg q-f__msg--error" role="alert">{error}</div> : null}

      {createPortal(
        <AnimatePresence>
          {open && box ? (
            <motion.div
              ref={panelRef}
              role="listbox"
              initial={{ top: box.top, left: box.left, width: 56, height: 56, borderRadius: 40, opacity: 0.6 }}
              animate={{ top, left, width, height, borderRadius: 20, opacity: 1 }}
              exit={{ top: box.top, left: box.left, width: 56, height: 56, borderRadius: 40, opacity: 0 }}
              transition={{ type: "spring", duration: 0.55, bounce: 0.25 }}
              className="fixed z-[1100] flex flex-col gap-[3px] overflow-y-auto overflow-x-hidden border border-solid border-slate-200 bg-white p-[3px] shadow-xl"
            >
              {options.map((option, index) => (
                <Row
                  key={option.value}
                  option={option}
                  index={index}
                  selected={option.value === value}
                  onPick={() => {
                    onChange(option.value);
                    window.setTimeout(() => setOpen(false), 150);
                  }}
                />
              ))}
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
'@
[System.IO.File]::WriteAllText((Join-Path $design "StatusMorphPicker.tsx"), $comp, $utf8)

$branch = @(
  'if (statusField) {',
  '    return (',
  '      <StatusMorphPicker label={label} value={value} options={items} onChange={onChange} disabled={disabled} error={error} />',
  '    );',
  '  }',
  '  ') -join $nl
$sel = $sel.Replace($marker, $branch + $marker)
$sel = $sel.Replace($anchor, $anchor + $nl + 'import { StatusMorphPicker } from "./StatusMorphPicker";')
[System.IO.File]::WriteAllText($selPath, $sel, $utf8)
Write-Host "Done." -ForegroundColor Green