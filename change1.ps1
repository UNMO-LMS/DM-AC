# change3.ps1 - Dashboard: avatars in Employees / Latest messages / Clock-ins, and "Balanced Floating" layout removed.
# Frontend only. Run from the Code2 folder:  .\change3.ps1     (no backups; nothing is written if a check fails)
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Lf([string]$s) { $s.Replace("`r`n", "`n") }
$dir = "frontend\src\components\dashboard"
$team = Join-Path $root "$dir\TeamCards.tsx"
if (-not (Test-Path -LiteralPath $team)) { Write-Host "Run this from the Code2 folder." -ForegroundColor Red; exit 1 }
if ([System.IO.File]::ReadAllText($team).Contains("change3: real avatars")) { Write-Host "Already applied, nothing to do." -ForegroundColor Yellow; exit 0 }

$steps = @(
@{ File = 'TeamCards.tsx'; Name = 'import'; Old = (Lf @'
import { ListBones } from "./CardSkeleton";

'@); New = (Lf @'
import { ListBones } from "./CardSkeleton";
import { BriefcaseBusiness, Users } from "lucide-react";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import type { Conversation } from "../../types/chat.types";
// change3: real avatars in the dashboard lists

'@) },
@{ File = 'TeamCards.tsx'; Name = 'row props'; Old = (Lf @'
lead: string; title: string; sub: ReactNode;
'@); New = (Lf @'
lead: ReactNode; title: string; sub: ReactNode;
'@) },
@{ File = 'TeamCards.tsx'; Name = 'row avatar box'; Old = (Lf @'
<span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-xs font-bold text-slate-800">{lead}</span>
'@); New = (Lf @'
<span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center">{lead}</span>
'@) },
@{ File = 'TeamCards.tsx'; Name = 'initials helper'; Old = (Lf @'
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

'@); New = (Lf @'
const AVATAR = "!w-9 !h-9";

function RoomAvatar({ room }: { room: Conversation }) {
  if (room.type === "group") {
    const Icon = /^job\b/i.test(room.displayName) ? BriefcaseBusiness : Users;
    return (
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#A00000] text-white">
        <Icon className="h-4 w-4" strokeWidth={1.8} />
      </span>
    );
  }
  const other = room.otherParticipants[0];
  return <EmployeeAvatar name={room.displayName} avatarUrl={other?.profileImage} avatarPresetId={other?.avatarPresetId} className={AVATAR} />;
}

'@) },
@{ File = 'TeamCards.tsx'; Name = 'employee avatar'; Old = (Lf @'
lead={initials(e.fullName)}
'@); New = (Lf @'
lead={<EmployeeAvatar name={e.fullName} avatarUrl={e.profileImage} avatarPresetId={e.avatarPresetId} className={AVATAR} />}
'@) },
@{ File = 'TeamCards.tsx'; Name = 'message avatar'; Old = (Lf @'
lead={initials(r.displayName)}
'@); New = (Lf @'
lead={<RoomAvatar room={r} />}
'@) },
@{ File = 'TeamCards.tsx'; Name = 'clock avatar'; Old = (Lf @'
lead={initials(r.fullName)}
'@); New = (Lf @'
lead={<EmployeeAvatar name={r.fullName || "Unknown"} className={AVATAR} />}
'@) },
@{ File = 'DashboardHero.tsx'; Name = 'import'; Old = (Lf @'
import { BalancedTop } from "./BalancedTop";

'@); New = "" },
@{ File = 'DashboardHero.tsx'; Name = 'layout pick'; Old = (Lf @'
const Free = layout === "balanced" ? BalancedTop : layout === "drift" ? DriftTop : PebblesTop;
'@); New = (Lf @'
const Free = layout === "drift" ? DriftTop : PebblesTop;
'@) },
@{ File = 'DashboardBoard.tsx'; Name = 'import'; Old = (Lf @'
import { BalancedSkeleton } from "./BalancedTop";

'@); New = "" },
@{ File = 'DashboardBoard.tsx'; Name = 'free list'; Old = (Lf @'
const FREE = ["pebbles", "drift", "balanced"];
'@); New = (Lf @'
const FREE = ["pebbles", "drift"];
'@) },
@{ File = 'DashboardBoard.tsx'; Name = 'template'; Old = (Lf @'
    top("balanced", "Balanced Floating", "light", 5, "1.5rem", [["hello", 12], ["shop", 12], ["attention", 12], ["kpis", 12]]),

'@); New = "" },
@{ File = 'DashboardBoard.tsx'; Name = 'default'; Old = (Lf @'
const t = TEMPLATES[zone].find((x) => x.id === "balanced") ?? TEMPLATES[zone][0];
'@); New = (Lf @'
const t = TEMPLATES[zone][0];
'@) },
@{ File = 'DashboardBoard.tsx'; Name = 'migration'; Old = (Lf @'
      if (!localStorage.getItem("ampra.dashboard.balanced")) {
        Object.assign(s.top, { template: "balanced", palette: 5, tone: "light", cards: {} });
        localStorage.setItem(KEY, JSON.stringify(s));
        localStorage.setItem("ampra.dashboard.balanced", "1");
      }

'@); New = (Lf @'
      // the removed "Balanced Floating" layout moves to Command
      if (s.top.template === "balanced") {
        const t = TEMPLATES.top[0];
        const mine = s.top.items.map(([id]: Item) => id);
        const other = s.bottom.items.map(([id]: Item) => id);
        Object.assign(s.top, { template: t.id, items: pack(withExtras(mine, t.id, other), t), palette: t.palette, tone: "light", cards: {} });
        localStorage.setItem(KEY, JSON.stringify(s));
      }

'@) },
@{ File = 'DashboardBoard.tsx'; Name = 'fresh top'; Old = (Lf @'
return { top: fresh("top", TOP), bottom:
'@); New = (Lf @'
return { top: fresh("top", [...TOP, ...EXTRA]), bottom:
'@) },
@{ File = 'DashboardBoard.tsx'; Name = 'store'; Old = (Lf @'
 localStorage.setItem(EXTRA_KEY, "1"); localStorage.setItem("ampra.dashboard.balanced", "1"); } catch
'@); New = (Lf @'
 localStorage.setItem(EXTRA_KEY, "1"); } catch
'@) },
@{ File = 'DashboardBoard.tsx'; Name = 'thumb class'; Old = (Lf @'
`dx-thumb ${t.id === "balanced" ? "dx-thumb-balanced" : t.id === "drift" ? "dx-thumb-drift" : "dx-thumb-free"}`
'@); New = (Lf @'
`dx-thumb ${t.id === "drift" ? "dx-thumb-drift" : "dx-thumb-free"}`
'@) },
@{ File = 'DashboardBoard.tsx'; Name = 'skeleton'; Old = (Lf @'
(saved.top.template === "balanced" ? <BalancedSkeleton /> : saved.top.template === "drift" ? <DriftSkeleton /> : <PebblesSkeleton />)
'@); New = (Lf @'
(saved.top.template === "drift" ? <DriftSkeleton /> : <PebblesSkeleton />)
'@) }
)

$text = @{}; $crlf = @{}; $bad = @()
foreach ($s in $steps) {
    if (-not $text.ContainsKey($s.File)) {
        $raw = [System.IO.File]::ReadAllText((Join-Path $root "$dir\$($s.File)"), $utf8)
        $crlf[$s.File] = $raw.Contains("`r`n")
        $text[$s.File] = Lf $raw
    }
    $count = $text[$s.File].Split([string[]]@($s.Old), [System.StringSplitOptions]::None).Length - 1
    if ($count -ne 1) { $bad += "$($s.File): $($s.Name) (found $count)"; continue }
    $text[$s.File] = $text[$s.File].Replace($s.Old, $s.New)
}
if ($bad.Count) {
    Write-Host "Code does not match, no file was changed:" -ForegroundColor Red
    $bad | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    exit 1
}
foreach ($f in $text.Keys) {
    $body = $text[$f]
    if ($crlf[$f]) { $body = $body.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText((Join-Path $root "$dir\$f"), $body, $utf8)
    Write-Host "  updated $f" -ForegroundColor Green
}
foreach ($f in "BalancedTop.tsx", "balanced.css") {
    $p = Join-Path $root "$dir\$f"
    if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p; Write-Host "  removed $f" -ForegroundColor Green }
}
Write-Host "Done. Refresh localhost:4000/app/dashboard" -ForegroundColor Cyan