# change1.ps1 - Naya "Reorder gate" (rollout control style) card, aur Machine rhythm card remove (sirf frontend)
# Code2 folder se:  powershell -ExecutionPolicy Bypass -File .\change1.ps1
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path $root 'frontend/src/components/dashboard'
$page = Join-Path $root 'frontend/src/pages/dashboard/DashboardOverview.tsx'
$board = Join-Path $dir 'DashboardBoard.tsx'
if (-not (Test-Path $page)) { throw 'DashboardOverview.tsx nahi mila. Script Code2 folder mein rakh kar chalayein.' }

function Edit-Once([string]$text, [string]$anchor, [string]$new) {
    $i = $text.IndexOf($anchor, [StringComparison]::Ordinal)
    if ($i -lt 0) { throw "Code nahi mila: $anchor (koi file change nahi hui)" }
    return $text.Remove($i, $anchor.Length).Insert($i, $new)
}

$css = @'
.rg-gate,.rg-gate *{box-sizing:border-box}
.rg-gate{position:relative;isolation:isolate;width:100%;padding:19px 20px 20px;background:radial-gradient(ellipse at 16% -30%,#303333 0%,#1b1d1c 36%,transparent 74%),linear-gradient(160deg,#181919,#0e0f10);box-shadow:inset 0 1px 0 #ffffff25,inset 0 0 0 1px #ffffff08,0 0 0 1px #0d0d0d,0 2px 4px #14161326,0 18px 30px -15px #12151055;border-radius:26px;color:#fafaf9;color-scheme:dark;font:500 13px/1.3 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:-.025em;font-variant-numeric:tabular-nums}
.rg-gate button{font:inherit;letter-spacing:inherit;display:flex;align-items:center;justify-content:center;gap:6px;color:#e4e5e3;background:linear-gradient(#2e3030,#262827);box-shadow:inset 0 0 0 1px #ffffff08,inset 0 1px 0 #ffffff10,0 2px 3px #0003;border:0;cursor:pointer;transition:filter .16s,transform .2s;padding:0;margin:0;white-space:nowrap}
.rg-gate button:hover{filter:brightness(1.16)}
.rg-gate button:active{transform:scale(.96)}
.rg-gate button:disabled{cursor:default;opacity:.65}
.rg-gate button:focus-visible,.rg-gate .rg-area:has(input:focus-visible){outline:2px solid #abfb98;outline-offset:3px}
.rg-gate .rg-header,.rg-gate .rg-stats,.rg-gate .rg-footer{display:flex;align-items:center}
.rg-gate .rg-header{height:28px;gap:9px}
.rg-gate .rg-header strong{font-size:15px;font-weight:550;letter-spacing:-.035em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rg-gate .rg-icon{display:grid;place-items:center;height:28px;width:28px;flex-shrink:0;border-radius:9px;background:linear-gradient(155deg,#4b573e,#262d22 80%);box-shadow:inset 0 1px 0 #caffac36,inset 0 0 0 1px #b3ed901f,0 2px 3px #1115;color:#b1ff8b}
.rg-gate .rg-copy,.rg-gate .rg-badge{margin-left:auto;border-radius:20px;font-size:11.5px;padding:0 11px;height:28px;flex-shrink:0;font-weight:500}
.rg-gate .rg-badge{display:flex;align-items:center;color:#b8ff8d;background:#aeff7212;box-shadow:inset 0 0 0 1px #aeff7217}
.rg-gate .rg-stats{justify-content:space-between;margin:24px 0 12px;gap:8px}
.rg-gate .rg-rate{font-size:54px;letter-spacing:-.085em;line-height:1;font-weight:480;font-variant-numeric:proportional-nums;margin-left:-2px}
.rg-gate .rg-rate span{color:#b1b3af;font-size:.69em;font-weight:450;letter-spacing:-.06em;margin-left:.07em}
.rg-gate .rg-users{text-align:right;min-width:0;overflow-wrap:anywhere}
.rg-gate .rg-users span{display:block;font-size:14px;letter-spacing:-.02em}
.rg-gate .rg-users small{display:block;color:#a3a69f;font-size:12px;margin-top:4px}
.rg-gate .rg-area{height:50px;position:relative;display:grid;align-items:center;border-radius:4px}
.rg-gate .rg-meter{height:34px;display:grid;grid-template-columns:repeat(50,minmax(0,1fr));gap:clamp(1.5px,.15vw,2.2px);pointer-events:none}
.rg-gate .rg-meter i,.rg-gate .rg-meter b{display:block;height:100%;border-radius:4px}
.rg-gate .rg-meter i{background:linear-gradient(#303331,#292a2a);box-shadow:inset 0 1px 1px #ffffff10,0 1px 1px #0004}
.rg-gate .rg-meter b{background:linear-gradient(#deffbc 0%,#9eff77 16%,#70f052 76%,#aff782);box-shadow:0 0 7px #7dff5855,0 0 17px #7aff454a;transition:opacity .14s,filter .18s}
.rg-gate .rg-tick{position:absolute;top:1px;height:48px;width:4px;border-radius:6px;margin-left:-2px;pointer-events:none;background:#fafdf7;box-shadow:0 0 0 1px #22302742,0 0 7px #c9ffb766,0 0 22px #a7ff7f66;transition:transform .2s}
.rg-gate .rg-area:hover .rg-tick{transform:scale(1.3,1.08)}
.rg-gate .rg-area input{cursor:ew-resize;position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0}
.rg-gate .rg-footer{gap:6px;margin-top:18px}
.rg-gate .rg-footer button{height:34px;border-radius:10px;flex:1;font-weight:500;font-size:12.5px}
.rg-gate .rg-footer button[aria-pressed="true"]{color:#b8ff8d;box-shadow:inset 0 0 0 1px #b8ff8d5c;background:#98ff6514}
.rg-gate .rg-footer .rg-apply{flex:1.8;background:linear-gradient(#c1ff9f,#9cf974);color:#162214;box-shadow:inset 0 1px 0 #ffffff6b,0 1px 5px #0003;font-weight:600}
.rg-gate .rg-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px;list-style:none;margin:14px 0 0;padding:0}
.rg-gate .rg-list a{display:flex;justify-content:space-between;gap:10px;padding:8px 11px;border-radius:10px;background:#ffffff08;box-shadow:inset 0 0 0 1px #ffffff0d;color:#e4e5e3;text-decoration:none}
.rg-gate .rg-list a:hover{background:#ffffff12;color:#fff}
.rg-gate .rg-list span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px}
.rg-gate .rg-list small{color:#b8ff8d;flex-shrink:0;font-size:12px}
@media(prefers-reduced-motion:reduce){.rg-gate *{transition:none!important}}
'@

$card = @'
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, PackageSearch } from "lucide-react";
import type { CatalogItem } from "../../types/item.types";
import "./reorderGate.css";

// Design: Release Gate / Feature Rollout (21st.dev). Slider = minimum stock ka kitna %
const KEY = "ampra.dashboard.reorderLevel";
const clamp = (n: number) => (Number.isFinite(n) ? Math.max(1, Math.min(100, Math.round(n))) : 100);
const fmt = (n: number) => n.toLocaleString("en-GB");

const onHandOf = (i: CatalogItem) => Number(i.inventory?.quantityOnHand ?? 0);
const minOf = (i: CatalogItem) => Number(i.minStockOnHand ?? i.minimum_stock_level ?? 0);
const nameOf = (i: CatalogItem) => i.itemName || i.itemTitle || i.itemId || "Item";

function savedLevel() {
  try {
    return clamp(Number(localStorage.getItem(KEY) ?? 100));
  } catch {
    return 100;
  }
}

export function ReorderGateCard({ items, failed }: { items: CatalogItem[] | null; failed: boolean }) {
  const [level, setLevel] = useState(savedLevel);
  const [draft, setDraft] = useState(level);
  const [copied, setCopied] = useState(false);
  const dirty = draft !== level;

  const tracked = (items ?? []).filter((i) => minOf(i) > 0);
  const matches = tracked
    .filter((i) => onHandOf(i) <= 0 || onHandOf(i) < (minOf(i) * draft) / 100)
    .sort((a, b) => onHandOf(a) / minOf(a) - onHandOf(b) / minOf(b) || minOf(b) - minOf(a));

  const preview = (value: number) => {
    setDraft(value);
    setCopied(false);
  };
  const apply = () => {
    setLevel(draft);
    try {
      localStorage.setItem(KEY, String(draft));
    } catch {
      /* storage blocked */
    }
  };
  const copy = () =>
    navigator.clipboard
      ?.writeText(matches.map((i) => `${i.itemId || ""}\t${nameOf(i)}\t${onHandOf(i)}\t${minOf(i)}`).join("\n"))
      .then(() => setCopied(true))
      .catch(() => setCopied(false));

  return (
    <section className="rg-gate" aria-label="Reorder level" aria-busy={!items && !failed}>
      <div className="rg-header">
        <span className="rg-icon">
          <PackageSearch size={16} />
        </span>
        <strong>Reorder gate</strong>
        {dirty ? (
          <span className="rg-badge">Draft</span>
        ) : (
          <button type="button" className="rg-copy" onClick={copy} disabled={!matches.length}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? "Copied" : "Copy list"}
          </button>
        )}
      </div>

      <div className="rg-stats" aria-live="polite" aria-atomic="true">
        <div className="rg-rate">
          {draft}
          <span>%</span>
        </div>
        <div className="rg-users">
          <span>{items ? `${fmt(matches.length)} items` : failed ? "Load nahi hua" : "Loading..."}</span>
          <small>{dirty ? `Saved at ${level}%` : `of ${fmt(tracked.length)} tracked, minimum ke ${draft}% se neeche`}</small>
        </div>
      </div>

      <div className="rg-area">
        <div className="rg-meter" aria-hidden="true">
          {Array.from({ length: 50 }, (_, n) => (
            <i key={n}>
              <b
                style={{
                  opacity: Math.max(0, Math.min(1, (draft - n * 2) / 2)),
                  filter: `hue-rotate(${(n - 20) * -0.64}deg) brightness(${0.73 + Math.min(1, (n * 2 + 2) / draft) * 0.34})`,
                }}
              />
            </i>
          ))}
        </div>
        <span className="rg-tick" style={{ left: `${draft}%` }} />
        <input
          type="range"
          aria-label="Percentage of minimum stock"
          aria-valuetext={`${draft}%, ${matches.length} items`}
          min={1}
          max={100}
          value={draft}
          onChange={(e) => preview(e.currentTarget.valueAsNumber)}
          onKeyDown={(e) => {
            if (e.key === "Escape") preview(level);
            if (e.key === "Enter" && dirty) apply();
          }}
        />
      </div>

      {dirty ? (
        <div className="rg-footer">
          <button type="button" onClick={() => preview(level)}>Reset</button>
          <button type="button" className="rg-apply" onClick={apply}>Apply {draft}%</button>
        </div>
      ) : (
        <div className="rg-footer" role="group" aria-label="Level presets">
          {[10, 25, 50, 100].map((value) => (
            <button type="button" key={value} aria-pressed={value === level} onClick={() => preview(value)}>
              {value}%
            </button>
          ))}
        </div>
      )}

      {matches.length > 0 && (
        <ul className="rg-list">
          {matches.slice(0, 6).map((i) => (
            <li key={i.id}>
              <Link to={`/items/view/${i.id}?from=inventory`}>
                <span>{nameOf(i)}</span>
                <small>{fmt(onHandOf(i))} / {fmt(minOf(i))}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
'@

$p = [IO.File]::ReadAllText($page, $utf8).Replace("`r`n", "`n")
$d = [IO.File]::ReadAllText($board, $utf8).Replace("`r`n", "`n")
if (-not $p.Contains('ReorderGateCard')) {
    $p = Edit-Once $p 'import React, { useEffect, useMemo, useState } from "react";' "import React, { useEffect, useMemo, useState } from `"react`";`nimport { ReorderGateCard } from `"../../components/dashboard/ReorderGateCard`";"
    $p = Edit-Once $p '<DashWidget id="revenue" span={6}>' "<DashWidget id=`"gate`" span={12}>`n          <ReorderGateCard items={stockItems} failed={stockFailed} />`n</DashWidget>`n<DashWidget id=`"revenue`" span={6}>"
}
if (-not $p.Contains('const [stockItems')) { throw 'Stock health card pehle lagayein (stockItems nahi mila).' }
if (-not $d.Contains('"gate"')) {
    $d = Edit-Once $d '"stock", ' '"stock", "gate", '
}
# Machine rhythm card hatao
$p = [regex]::Replace($p, '(?m)^import \{ ShopBeatCard \} from "[^"]+";\n', '')
$p = [regex]::Replace($p, '<DashWidget id="beat" span=\{12\}>\s*<ShopBeatCard />\s*</DashWidget>\n', '')
$d = $d.Replace('"beat", ', '')
if ($p.Contains('ShopBeatCard')) { throw 'Machine rhythm card ka code alag hai (koi file change nahi hui).' }

[IO.File]::WriteAllText((Join-Path $dir 'ReorderGateCard.tsx'), $card.Replace("`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText((Join-Path $dir 'reorderGate.css'), $css.Replace("`r`n", "`n") + "`n", $utf8)
[IO.File]::WriteAllText($page, $p, $utf8)
[IO.File]::WriteAllText($board, $d, $utf8)
$beat = Join-Path $dir 'ShopBeatCard.tsx'
if (Test-Path $beat) { Remove-Item $beat; Write-Host 'removed: ShopBeatCard.tsx' }
Write-Host 'Ho gaya. Dashboard refresh karein.' -ForegroundColor Green