# change9.ps1 - Quotation page: top-right "Create Quotation" button -> animated Liquid button (theme red)
# Step 1/3  ui/button-1.tsx      : Liquid animation component (motion/react; unique gradient ids)
# Step 2/3  ui/LiquidButton.tsx  : Ampracore red-themed wrapper (submit/form/disabled/loading supported)
# Step 3/3  QuotationHeaderTabs  : use LiquidButton on the quotation design page (Sales Order unchanged)
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change9.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$ui   = Join-Path $root "frontend/src/components/ui"
$hdr  = Join-Path $root "frontend/src/components/quotations/QuotationHeaderTabs.tsx"
if (-not (Test-Path $hdr)) { throw "Code2 folder se chalao (QuotationHeaderTabs.tsx nahi mili)." }
if (-not (Test-Path $ui))  { throw "frontend/src/components/ui folder nahi mila." }

$bk = Join-Path $root ("_backup/change9-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $bk | Out-Null
function Backup($path) {
  if (Test-Path $path) {
    $rel  = $path.Substring($root.Length).TrimStart('\','/')
    $dest = Join-Path $bk $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item $path $dest
  }
}
function Save($path, $text) {
  Backup $path
  [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8)
}

Write-Host "Step 1/3: ui/button-1.tsx (Liquid)" -ForegroundColor Cyan
Save (Join-Path $ui "button-1.tsx") @'
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';

type ColorKey =
  | 'color1'
  | 'color2'
  | 'color3'
  | 'color4'
  | 'color5'
  | 'color6'
  | 'color7'
  | 'color8'
  | 'color9'
  | 'color10'
  | 'color11'
  | 'color12'
  | 'color13'
  | 'color14'
  | 'color15'
  | 'color16'
  | 'color17';

export type Colors = Record<ColorKey, string>;

const svgOrder = ['svg1', 'svg2', 'svg3', 'svg4', 'svg3', 'svg2', 'svg1'] as const;

type SvgKey = (typeof svgOrder)[number];

type Stop = {
  offset: number;
  stopColor: string;
};

type SvgState = {
  gradientTransform: string;
  stops: Stop[];
};

type SvgStates = Record<SvgKey, SvgState>;

const createStopsArray = (
  svgStates: SvgStates,
  order: readonly SvgKey[],
  maxStops: number
): Stop[][] => {
  const stopsArray: Stop[][] = [];
  for (let i = 0; i < maxStops; i++) {
    const stopConfigurations = order.map((svgKey) => {
      const svg = svgStates[svgKey];
      return svg.stops[i] || svg.stops[svg.stops.length - 1];
    });
    stopsArray.push(stopConfigurations);
  }
  return stopsArray;
};

type GradientSvgProps = {
  className: string;
  isHovered: boolean;
  colors: Colors;
  gradientId: string;
};

const GradientSvg: React.FC<GradientSvgProps> = ({
  className,
  isHovered,
  colors,
  gradientId,
}) => {
  const svgStates: SvgStates = {
    svg1: {
      gradientTransform: 'translate(287.5 280) rotate(-29.0546) scale(689.807 1000)',
      stops: [
        { offset: 0, stopColor: colors.color1 },
        { offset: 0.188423, stopColor: colors.color2 },
        { offset: 0.260417, stopColor: colors.color3 },
        { offset: 0.328792, stopColor: colors.color4 },
        { offset: 0.328892, stopColor: colors.color5 },
        { offset: 0.328992, stopColor: colors.color1 },
        { offset: 0.442708, stopColor: colors.color6 },
        { offset: 0.537556, stopColor: colors.color7 },
        { offset: 0.631738, stopColor: colors.color1 },
        { offset: 0.725645, stopColor: colors.color8 },
        { offset: 0.817779, stopColor: colors.color9 },
        { offset: 0.84375, stopColor: colors.color10 },
        { offset: 0.90569, stopColor: colors.color1 },
        { offset: 1, stopColor: colors.color11 },
      ],
    },
    svg2: {
      gradientTransform: 'translate(126.5 418.5) rotate(-64.756) scale(533.444 773.324)',
      stops: [
        { offset: 0, stopColor: colors.color1 },
        { offset: 0.104167, stopColor: colors.color12 },
        { offset: 0.182292, stopColor: colors.color13 },
        { offset: 0.28125, stopColor: colors.color1 },
        { offset: 0.328792, stopColor: colors.color4 },
        { offset: 0.328892, stopColor: colors.color5 },
        { offset: 0.453125, stopColor: colors.color6 },
        { offset: 0.515625, stopColor: colors.color7 },
        { offset: 0.631738, stopColor: colors.color1 },
        { offset: 0.692708, stopColor: colors.color8 },
        { offset: 0.75, stopColor: colors.color14 },
        { offset: 0.817708, stopColor: colors.color9 },
        { offset: 0.869792, stopColor: colors.color10 },
        { offset: 1, stopColor: colors.color1 },
      ],
    },
    svg3: {
      gradientTransform: 'translate(264.5 339.5) rotate(-42.3022) scale(946.451 1372.05)',
      stops: [
        { offset: 0, stopColor: colors.color1 },
        { offset: 0.188423, stopColor: colors.color2 },
        { offset: 0.307292, stopColor: colors.color1 },
        { offset: 0.328792, stopColor: colors.color4 },
        { offset: 0.328892, stopColor: colors.color5 },
        { offset: 0.442708, stopColor: colors.color15 },
        { offset: 0.537556, stopColor: colors.color16 },
        { offset: 0.631738, stopColor: colors.color1 },
        { offset: 0.725645, stopColor: colors.color17 },
        { offset: 0.817779, stopColor: colors.color9 },
        { offset: 0.84375, stopColor: colors.color10 },
        { offset: 0.90569, stopColor: colors.color1 },
        { offset: 1, stopColor: colors.color11 },
      ],
    },
    svg4: {
      gradientTransform: 'translate(860.5 420) rotate(-153.984) scale(957.528 1388.11)',
      stops: [
        { offset: 0.109375, stopColor: colors.color11 },
        { offset: 0.171875, stopColor: colors.color2 },
        { offset: 0.260417, stopColor: colors.color13 },
        { offset: 0.328792, stopColor: colors.color4 },
        { offset: 0.328892, stopColor: colors.color5 },
        { offset: 0.328992, stopColor: colors.color1 },
        { offset: 0.442708, stopColor: colors.color6 },
        { offset: 0.515625, stopColor: colors.color7 },
        { offset: 0.631738, stopColor: colors.color1 },
        { offset: 0.692708, stopColor: colors.color8 },
        { offset: 0.817708, stopColor: colors.color9 },
        { offset: 0.869792, stopColor: colors.color10 },
        { offset: 1, stopColor: colors.color11 },
      ],
    },
  };

  const maxStops = Math.max(...Object.values(svgStates).map((svg) => svg.stops.length));
  const stopsAnimationArray = createStopsArray(svgStates, svgOrder, maxStops);
  const gradientTransform = svgOrder.map((svgKey) => svgStates[svgKey].gradientTransform);

  const variants = {
    hovered: {
      gradientTransform,
      transition: { duration: 50, repeat: Infinity, ease: 'linear' as const },
    },
    notHovered: {
      gradientTransform,
      transition: { duration: 10, repeat: Infinity, ease: 'linear' as const },
    },
  };

  return (
    <svg
      className={className}
      width='1030'
      height='280'
      viewBox='0 0 1030 280'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
    >
      <rect width='1030' height='280' rx='140' fill={`url(#${gradientId})`} />
      <defs>
        <motion.radialGradient
          id={gradientId}
          cx='0'
          cy='0'
          r='1'
          gradientUnits='userSpaceOnUse'
          animate={isHovered ? variants.hovered : variants.notHovered}
        >
          {stopsAnimationArray.map((stopConfigs, index) => (
            <AnimatePresence key={index}>
              <motion.stop
                initial={{
                  offset: stopConfigs[0].offset,
                  stopColor: stopConfigs[0].stopColor,
                }}
                animate={{
                  offset: stopConfigs.map((config) => config.offset),
                  stopColor: stopConfigs.map((config) => config.stopColor),
                }}
                transition={{ duration: 0, ease: 'linear', repeat: Infinity }}
              />
            </AnimatePresence>
          ))}
        </motion.radialGradient>
      </defs>
    </svg>
  );
};

type LiquidProps = {
  isHovered: boolean;
  colors: Colors;
};

export const Liquid: React.FC<LiquidProps> = ({ isHovered, colors }) => {
  // Unique gradient ids so several Liquid buttons on one page never clash.
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <>
      {Array.from({ length: 7 }).map((_, index) => (
        <div
          key={index}
          className={`absolute ${
            index < 3 ? 'w-[443px] h-[121px]' : 'w-[756px] h-[207px]'
          } ${
            index === 0
              ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 mix-blend-difference'
              : index === 1
                ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-[164.971deg] mix-blend-difference'
                : index === 2
                  ? 'top-1/2 left-1/2 -translate-x-[53%] -translate-y-[53%] rotate-[-11.61deg] mix-blend-difference'
                  : index === 3
                    ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-[57%] rotate-[-179.012deg] mix-blend-difference'
                    : index === 4
                      ? 'top-1/2 left-1/2 -translate-x-[57%] -translate-y-1/2 rotate-[-29.722deg] mix-blend-difference'
                      : index === 5
                        ? 'top-1/2 left-1/2 -translate-x-[62%] -translate-y-[24%] rotate-[160.227deg] mix-blend-difference'
                        : 'top-1/2 left-1/2 -translate-x-[67%] -translate-y-[29%] rotate-180 mix-blend-hard-light'
          }`}
        >
          <GradientSvg
            className='w-full h-full'
            isHovered={isHovered}
            colors={colors}
            gradientId={`liquid-${uid}-${index}`}
          />
        </div>
      ))}
    </>
  );
};

'@

Write-Host "Step 2/3: ui/LiquidButton.tsx (theme red wrapper)" -ForegroundColor Cyan
Save (Join-Path $ui "LiquidButton.tsx") @'
import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Liquid, type Colors } from './button-1';

/** Original blue palette with R/B swapped -> Ampracore red theme (#A00000 family). */
export const AMPRA_LIQUID_COLORS: Colors = {
  color1: '#FFFFFF',
  color2: '#C5101E',
  color3: '#E28990',
  color4: '#FCFCFE',
  color5: '#FDF9F9',
  color6: '#E7B8B2',
  color7: '#CB2D0E',
  color8: '#E91700',
  color9: '#EF4347',
  color10: '#F47B7D',
  color11: '#FC060B',
  color12: '#EAC1C5',
  color13: '#DE0314',
  color14: '#F6BAB6',
  color15: '#EBBEC1',
  color16: '#CB0E29',
  color17: '#C04C3F',
};

interface LiquidButtonProps {
  children: React.ReactNode;
  type?: 'button' | 'submit' | 'reset';
  form?: string;
  disabled?: boolean;
  loading?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  className?: string;
}

export const LiquidButton: React.FC<LiquidButtonProps> = ({
  children,
  type = 'button',
  form,
  disabled = false,
  loading = false,
  onClick,
  className = '',
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const off = disabled || loading;

  return (
    <div
      className={`relative inline-block h-[52px] min-w-[210px] border-2 border-[#A00000] bg-white rounded-lg ${
        off ? 'opacity-60' : ''
      } ${className}`}
    >
      <div className='absolute w-[112.81%] h-[128.57%] top-[8.57%] left-1/2 -translate-x-1/2 filter blur-[19px] opacity-60 pointer-events-none'>
        <span className='absolute inset-0 rounded-lg bg-[#d9d9d9] filter blur-[6.5px]'></span>
        <div className='relative w-full h-full overflow-hidden rounded-lg'>
          <Liquid isHovered={isHovered} colors={AMPRA_LIQUID_COLORS} />
        </div>
      </div>
      <div className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[40%] w-[92.23%] h-[112.85%] rounded-lg bg-[#280101] filter blur-[7.3px] pointer-events-none'></div>
      <div className='relative w-full h-full overflow-hidden rounded-lg pointer-events-none'>
        <span className='absolute inset-0 rounded-lg bg-[#d9d9d9]'></span>
        <span className='absolute inset-0 rounded-lg bg-black'></span>
        <Liquid isHovered={isHovered} colors={AMPRA_LIQUID_COLORS} />
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={`absolute inset-0 rounded-lg border-solid border-[3px] mix-blend-overlay filter ${
              i <= 2 ? 'blur-[3px]' : i === 3 ? 'blur-[5px]' : 'blur-[4px]'
            }`}
          ></span>
        ))}
        <span className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[40%] w-[70.8%] h-[42.85%] rounded-lg filter blur-[15px] bg-[#600]'></span>
      </div>
      <button
        type={type}
        form={form}
        disabled={off}
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`absolute inset-0 z-10 rounded-lg bg-transparent flex items-center justify-center gap-2 px-6 text-white text-sm font-bold tracking-wide whitespace-nowrap ${
          off ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        {loading ? <Loader2 className='w-4 h-4 animate-spin' /> : null}
        <span>{children}</span>
      </button>
    </div>
  );
};

'@

Write-Host "Step 3/3: QuotationHeaderTabs.tsx" -ForegroundColor Cyan
Backup $hdr
$t = [IO.File]::ReadAllText($hdr)
$crlf = $t.Contains("`r`n")
$t = $t.Replace("`r`n", "`n")

if ($t.Contains("LiquidButton")) {
  Write-Host "Header already patched, skip." -ForegroundColor Yellow
} else {
  $a1 = 'import { QuotationDesignContext } from "./design/designContext";'
  $b1 = $a1 + "`n" + 'import { LiquidButton } from "../ui/LiquidButton";'

  $a2 = 'const hideHint = React.useContext(QuotationDesignContext) && !isEdit;'
  $b2 = 'const designOn = React.useContext(QuotationDesignContext);' + "`n  " + 'const hideHint = designOn && !isEdit;'

  $a3 = @'
          <button
            type="submit"
            form={formId}
            disabled={disabled || saving}
            className="q-create-btn w-full sm:w-auto min-h-[38px] px-6 py-2 text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{createActionLabel}</span>
          </button>
'@
  $b3 = @'
          {designOn ? (
            <LiquidButton
              type="submit"
              form={formId}
              disabled={disabled}
              loading={saving}
              className="w-full sm:w-auto"
            >
              {createActionLabel}
            </LiquidButton>
          ) : (
            <button
              type="submit"
              form={formId}
              disabled={disabled || saving}
              className="q-create-btn w-full sm:w-auto min-h-[38px] px-6 py-2 text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{createActionLabel}</span>
            </button>
          )}
'@
  foreach ($p in @(@($a1,$b1), @($a2,$b2), @($a3,$b3))) {
    if (-not $t.Contains($p[0])) { throw "Expected code nahi mila, header file badal chuki hai:`n$($p[0])" }
    $t = $t.Replace($p[0], $p[1])
  }
  if ($crlf) { $t = $t.Replace("`n", "`r`n") }
  [IO.File]::WriteAllText($hdr, $t, $utf8)
}

Write-Host "Done. Browser refresh karo: /app/quotations/add" -ForegroundColor Green
Write-Host "Backup: $bk" -ForegroundColor DarkGray