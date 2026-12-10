# change15.ps1 - BOM / Routing: smooth drag-to-reorder animation for BOM rows (spring, lifted row while dragging)
#   Step 1) NEW frontend/src/components/quotations/BomReorderRow.tsx : motion Reorder wrappers (uses the "motion" package, already installed)
#   Step 2) frontend/src/index.css (append once)                    : grab cursor / row positioning
#   Step 3) QuotationBomRoutingOverlay.tsx                          : BOM <ul>/<li> now use the reorder wrappers; the grip handle starts the drag.
#           The old HTML5 drag code and its unused helpers are removed (strict TS: noUnusedLocals).
#   Order is still kept in local state exactly like before (no new API call, no backend change).
#   Run AFTER change14.ps1.  Safe to re-run.  FRONTEND ONLY.  Run from the repo root (Code2):  .\change15.ps1   (or -WhatIf)
# NOTE: pure ASCII file on purpose.
param([switch]$WhatIf)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding $false

function Read-Lf([string]$path) {
    $t = [System.IO.File]::ReadAllText($path, $utf8)
    $eol = if ($t.Contains("`r`n")) { "`r`n" } else { "`n" }
    return @{ Text = $t.Replace("`r`n", "`n"); Eol = $eol }
}
function Write-Back([string]$path, [string]$lf, [string]$eol) {
    $out = if ($eol -eq "`r`n") { $lf.Replace("`n", "`r`n") } else { $lf }
    [System.IO.File]::WriteAllText($path, $out, $utf8)
}
function Apply-Rx([string]$text, [string]$pattern, [string]$replacement, [string]$what, [int]$expected) {
    $rx = New-Object System.Text.RegularExpressions.Regex($pattern)
    $n = $rx.Matches($text).Count
    if ($n -ne $expected) { throw "Anchor check failed ($what): expected $expected match(es), found $n" }
    Write-Host "ok  $what" -ForegroundColor Green
    return $rx.Replace($text, $replacement)
}

# ------------------------------------------------------------------ Step 1: BomReorderRow.tsx
Write-Host "== Step 1: components/quotations/BomReorderRow.tsx ==" -ForegroundColor Cyan
$relNew  = 'frontend/src/components/quotations/BomReorderRow.tsx'
$pathNew = Join-Path $root $relNew
$newSrc = @'
import React, { createContext, useContext } from "react";
import {
  Reorder,
  motion,
  useDragControls,
  useReducedMotion,
  type DragControls,
} from "motion/react";

/**
 * Smooth drag-to-reorder for the BOM list (spring layout animation, lifted row while dragging).
 * Only the grip handle starts a drag, so quantity inputs / clicks keep working.
 * Order is kept in local state exactly like before (no new API calls).
 */

const SPRING = { type: "spring", stiffness: 520, damping: 34, mass: 0.45 } as const;
const INSTANT = { duration: 0 } as const;
const LIFT = {
  scale: 1.012,
  zIndex: 20,
  boxShadow:
    "0 16px 32px -18px rgba(42, 0, 0, 0.5), 0 2px 6px rgba(42, 0, 0, 0.12)",
} as const;

const DragControlsContext = createContext<DragControls | null>(null);

type GroupProps = {
  values: any[];
  onReorder: (next: any[]) => void;
  className?: string;
  children: React.ReactNode;
};

export const BomReorderGroup: React.FC<GroupProps> = ({
  values,
  onReorder,
  className,
  children,
}) => (
  <Reorder.Group
    as="ul"
    axis="y"
    values={values}
    onReorder={onReorder}
    className={className}
  >
    {children}
  </Reorder.Group>
);

type RowProps = {
  value: any;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLLIElement>;
  onMouseEnter?: React.MouseEventHandler<HTMLLIElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLLIElement>;
  onReorderStart?: () => void;
  [key: `data-${string}`]: string | undefined;
};

export const BomReorderRow: React.FC<RowProps> = ({
  value,
  disabled = false,
  className,
  children,
  onReorderStart,
  ...rest
}) => {
  const controls = useDragControls();
  const reduced = useReducedMotion() === true;
  return (
    <DragControlsContext.Provider value={controls}>
      <Reorder.Item
        as="li"
        value={value}
        drag={disabled ? false : "y"}
        dragListener={false}
        dragControls={controls}
        transition={reduced ? INSTANT : SPRING}
        whileDrag={reduced ? undefined : LIFT}
        onDragStart={() => onReorderStart?.()}
        className={className}
        {...rest}
      >
        {children}
      </Reorder.Item>
    </DragControlsContext.Provider>
  );
};

type HandleProps = {
  as?: "div" | "button";
  className?: string;
  title?: string;
  children: React.ReactNode;
};

export const BomDragHandle: React.FC<HandleProps> = ({
  as = "div",
  className,
  title,
  children,
}) => {
  const controls = useContext(DragControlsContext);
  const props: Record<string, unknown> = {
    className,
    title,
    style: { touchAction: "none" },
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      controls?.start(e);
    },
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  };
  if (as === "button") props.type = "button";
  return React.createElement(as, props, children);
};

/** Scroll container of the overlay: tells motion about its scroll offset so dragging stays accurate when scrolled. */
export const BomScrollBody: React.FC<React.ComponentProps<typeof motion.div>> = (
  props,
) => <motion.div layoutScroll {...props} />;
'@
if (Test-Path -LiteralPath $pathNew) {
    Write-Host "already exists  $relNew" -ForegroundColor DarkGray
} elseif ($WhatIf) {
    Write-Host "WOULD create  $relNew" -ForegroundColor Yellow
} else {
    [System.IO.File]::WriteAllText($pathNew, ($newSrc.Replace("`r`n", "`n") + "`n"), $utf8)
    Write-Host "created  $relNew" -ForegroundColor Green
}

# ------------------------------------------------------------------ Step 2: index.css
Write-Host "== Step 2: index.css ==" -ForegroundColor Cyan
$relCss  = 'frontend/src/index.css'
$pathCss = Join-Path $root $relCss
if (-not (Test-Path -LiteralPath $pathCss)) { throw "File not found: $relCss" }
$cssBlock = @'
/* change15-bom-reorder: smooth drag-to-reorder for BOM rows (motion spring) */
.q-bom-routing-overlay .q-bom-routing-overlay__bom-row {
  position: relative;
}

.q-bom-routing-overlay .q-bom-routing-overlay__bom-drag,
.q-bom-routing-overlay .q-bom-routing-overlay__bom-card-drag {
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.q-bom-routing-overlay .q-bom-routing-overlay__bom-drag:active,
.q-bom-routing-overlay .q-bom-routing-overlay__bom-card-drag:active {
  cursor: grabbing;
}

.q-bom-routing-overlay .q-bom-routing-overlay__bom-drag:hover {
  color: #a00000;
}
/* end change15-bom-reorder */
'@
$f = Read-Lf $pathCss
if ($f.Text.Contains('change15-bom-reorder')) {
    Write-Host "already applied  $relCss" -ForegroundColor DarkGray
} elseif ($WhatIf) {
    Write-Host "WOULD append reorder block to  $relCss" -ForegroundColor Yellow
} else {
    $new = $f.Text.TrimEnd("`n") + "`n" + $cssBlock.Replace("`r`n", "`n") + "`n"
    Write-Back $pathCss $new $f.Eol
    Write-Host "patched  $relCss" -ForegroundColor Green
}

# ------------------------------------------------------------------ Step 3: QuotationBomRoutingOverlay.tsx
Write-Host "== Step 3: QuotationBomRoutingOverlay.tsx ==" -ForegroundColor Cyan
$relTsx  = 'frontend/src/components/quotations/QuotationBomRoutingOverlay.tsx'
$pathTsx = Join-Path $root $relTsx
if (-not (Test-Path -LiteralPath $pathTsx)) { throw "File not found: $relTsx" }
$f = Read-Lf $pathTsx
$work = $f.Text

if ($work.Contains('BomReorderRow')) {
    Write-Host "already applied  $relTsx" -ForegroundColor DarkGray
} else {
    # 3a) import
    $impOld = 'import { QuotationBomRoutingSkeleton } from "./QuotationBomRoutingSkeleton";'
    $i = $work.IndexOf($impOld)
    if ($i -lt 0) { throw "Anchor not found (import) in $relTsx :`n$impOld" }
    $impNew = $impOld + "`n" + 'import { BomDragHandle, BomReorderGroup, BomReorderRow, BomScrollBody } from "./BomReorderRow";'
    $work = $work.Substring(0, $i) + $impNew + $work.Substring($i + $impOld.Length)
    Write-Host "ok  import" -ForegroundColor Green

    # 3b) remove old HTML5 drag state + helper (they become unused)
    $work = Apply-Rx $work '\n[ \t]*const \[bomDragIndex, setBomDragIndex\] = useState<number \| null>\(null\);' '' 'remove bomDragIndex state' 1
    $work = Apply-Rx $work '\n\n?[ \t]*const reorderBomRows = \(fromIndex: number, toIndex: number\) => \{[\s\S]*?\n  \};\n' "`n" 'remove reorderBomRows helper' 1

    # 3c) scroll container -> motion (layoutScroll)
    $work = Apply-Rx $work '<div(\s+)className="q-bom-routing-overlay__body"' '<BomScrollBody${1}className="q-bom-routing-overlay__body"' 'body scroller open' 1
    $work = Apply-Rx $work '\)\}(\s*)</div>(\s*\{!loading \? \(\s*<footer)' ')}${1}</BomScrollBody>${2}' 'body scroller close' 1

    # 3d) list + rows
    $work = Apply-Rx $work '<ul className="q-bom-routing-overlay__bom-list">' '<BomReorderGroup className="q-bom-routing-overlay__bom-list" values={bomRows} onReorder={setBomRows}>' 'list open' 1
    $work = Apply-Rx $work '\}\)\}(\s*)</ul>' '})}${1}</BomReorderGroup>' 'list close' 1
    $work = Apply-Rx $work 'bomRows\.map\(\(row, idx\) => \{' 'bomRows.map((row) => {' 'map param' 1

    $liOpen = '<li(\s+)key=\{String\(rowId\)\}[\s\S]*?setBomDragIndex\(null\);\s*\}\}\s*>'
    $liNew  = '<BomReorderRow${1}key={String(rowId)}${1}value={row}${1}disabled={readOnly}${1}className={`q-bom-routing-overlay__bom-row${rowEngaged ? " q-bom-routing-overlay__bom-row--active" : ""}`}${1}data-plumb-id="article-item-1-80001-sub-assembly-1"${1}data-testid="bom-routing-row"${1}onClick={() => setActiveBomRowId(rowId)}${1}onMouseEnter={() => setHoveredBomRowId(rowId)}${1}onMouseLeave={() => setHoveredBomRowId((prev) => (String(prev) === String(rowId) ? null : prev))}${1}onReorderStart={() => setActiveBomRowId(rowId)}${1}>'
    $work = Apply-Rx $work $liOpen $liNew 'row open' 1
    $work = Apply-Rx $work '</li>(\s*\);\s*\}\)\}\s*</BomReorderGroup>)' '</BomReorderRow>${1}' 'row close' 1

    # 3e) grip handles (desktop div + mobile button)
    $work = Apply-Rx $work '<div(\s+)className="q-bom-routing-overlay__bom-drag"[\s\S]*?onClick=\{\(e\) => e\.stopPropagation\(\)\}(\s*)>([\s\S]*?)</div>' '<BomDragHandle${1}className="q-bom-routing-overlay__bom-drag"${1}title="Drag to reorder"${2}>${3}</BomDragHandle>' 'desktop grip' 1
    $work = Apply-Rx $work '<button(\s+)type="button"(\s+)className="q-bom-routing-overlay__bom-card-drag"[\s\S]*?onClick=\{\(e\) => e\.stopPropagation\(\)\}(\s*)>([\s\S]*?)</button>' '<BomDragHandle${1}as="button"${2}className="q-bom-routing-overlay__bom-card-drag"${2}title="Drag to reorder"${3}>${4}</BomDragHandle>' 'mobile grip' 1

    if ($WhatIf) {
        Write-Host "WOULD patch  $relTsx" -ForegroundColor Yellow
    } else {
        Write-Back $pathTsx $work $f.Eol
        Write-Host "patched  $relTsx" -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "Done. Refresh, open BOM / Routing, drag a row by its grip handle." -ForegroundColor Cyan