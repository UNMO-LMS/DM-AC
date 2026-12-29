# change1.ps1 - Sidebar 3x3 white dots + Outlook style Quick Navigation launcher (frontend only, no backups)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$menuPath = Join-Path $root 'frontend\src\components\ui\morphing-create-menu.tsx'
$sidePath = Join-Path $root 'frontend\src\components\layout\Sidebar.tsx'
$utf8 = New-Object System.Text.UTF8Encoding($false)

foreach ($p in @($menuPath, $sidePath)) {
    if (-not (Test-Path -LiteralPath $p)) { Write-Host "File not found: $p (script Code2 folder mein rakhein)" -ForegroundColor Red; exit 1 }
}

function Get-LfHash([string]$text) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $bytes = $utf8.GetBytes($text.Replace("`r`n", "`n"))
    return ([System.BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '')
}

$menu = [System.IO.File]::ReadAllText($menuPath, $utf8)
$side = [System.IO.File]::ReadAllText($sidePath, $utf8)

$oldTag = @'
<MorphingCreateMenu items={visibleMenu.find((m) => m.title === 'Quick Navigation')?.submenu ?? []} />
'@
$newTag = @'
<MorphingCreateMenu items={visibleMenu.find((m) => m.title === 'Quick Navigation')?.submenu ?? []} allowedUrls={visibleMenu.flatMap((m) => [m.url, ...(m.submenu ?? []).flatMap((s) => [s.url, ...(s.subsubmenu ?? []).map((ss) => ss.url)])]).filter((u): u is string => !!u)} />
'@

$menuDone = $menu.Contains('qn-launcher:v1')
$sideDone = $side.Contains($newTag)
if ($menuDone -and $sideDone) { Write-Host 'Already applied. Kuch change nahi kiya.' -ForegroundColor Yellow; exit 0 }

# Pehle dono files check, phir likhna
if (-not $menuDone -and (Get-LfHash $menu) -ne '61E056D75C38DF9C55B1845A7046D38F4704E6D4679C1DCF5B854E04D407BD9F') {
    Write-Host 'morphing-create-menu.tsx expected code se mukhtalif hai. Kuch change nahi kiya.' -ForegroundColor Red; exit 1
}
if (-not $sideDone -and ([regex]::Matches($side, [regex]::Escape($oldTag))).Count -ne 1) {
    Write-Host 'Sidebar.tsx mein expected line nahi mili. Kuch change nahi kiya.' -ForegroundColor Red; exit 1
}

$newMenu = @'
// qn-launcher:v1 - Outlook style app launcher (frequently used + create new).
import { useEffect, useRef, useState, type ElementType } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BadgeCheck, Boxes, Briefcase, Calendar, CirclePlus, ClipboardList, Clock, FileSignature, FileText,
  Grip, LayoutTemplate, MessageSquare, Package, Plus, ShoppingCart, TrendingUp, Truck, Users, UsersRound,
} from "lucide-react";

export type CreateMenuItem = { title: string; url?: string; icon?: ElementType };
type Tile = { title: string; url: string; icon: ElementType; color: string };

const APPS: Tile[] = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutTemplate, color: "#2563eb" },
  { title: "Quotations", url: "/quotations", icon: FileText, color: "#4f46e5" },
  { title: "Sales Orders", url: "/sales-orders", icon: ShoppingCart, color: "#0891b2" },
  { title: "Purchase Orders", url: "/purchase-orders", icon: ClipboardList, color: "#c2410c" },
  { title: "Jobs", url: "/jobs", icon: Briefcase, color: "#7c3aed" },
  { title: "Items", url: "/items", icon: Boxes, color: "#0f766e" },
  { title: "Inventory", url: "/inventory", icon: Package, color: "#15803d" },
  { title: "Customers", url: "/customers", icon: Users, color: "#db2777" },
  { title: "Calendar", url: "/calendar", icon: Calendar, color: "#0284c7" },
  { title: "Vendors", url: "/vendors", icon: Truck, color: "#b45309" },
  { title: "Contracts", url: "/contracts", icon: FileSignature, color: "#9333ea" },
  { title: "Invoices", url: "/invoices", icon: FileText, color: "#047857" },
  { title: "Estimation", url: "/estimation", icon: TrendingUp, color: "#0369a1" },
  { title: "RFQs", url: "/rfqs", icon: FileText, color: "#be123c" },
  { title: "Quality", url: "/quality-control", icon: BadgeCheck, color: "#16a34a" },
  { title: "Chat", url: "/chat", icon: MessageSquare, color: "#059669" },
  { title: "Employees", url: "/employees", icon: UsersRound, color: "#475569" },
  { title: "Clock-In", url: "/clock-in", icon: Clock, color: "#dc2626" },
];

const USAGE_KEY = "mrp:qn-usage";
const trimPath = (url: string) => url.replace(/\/+$/, "");

function readUsage(): Record<string, number> {
  try {
    return JSON.parse(window.localStorage.getItem(USAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function recordUse(url: string) {
  try {
    const usage = readUsage();
    usage[url] = (usage[url] || 0) + 1;
    window.localStorage.setItem(USAGE_KEY, JSON.stringify(usage));
  } catch {
    /* storage band ho to usage yaad nahi rahega */
  }
}

// Har page apna Sidebar mount karta hai, is liye aakhri path yahan yaad rakhte hain.
let lastPath = "";

/** 3x3 static white circles (no animation). */
function DotsIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">
      {[4, 12, 20].flatMap((cy) => [4, 12, 20].map((cx) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.6" />))}
    </svg>
  );
}

function LaunchTile({ title, icon: Icon, color, onClick }: { title: string; icon: ElementType; color?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[92px] cursor-pointer flex-col items-center justify-start gap-2 rounded-md px-1 pt-3 text-center hover:bg-[#f3f2f1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0f6cbd]"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]"
        style={color ? { background: `linear-gradient(135deg, ${color} 0%, ${color}b3 100%)`, color: "#ffffff" } : { color: "#424242" }}
      >
        <Icon className={color ? "h-[22px] w-[22px]" : "h-8 w-8"} strokeWidth={color ? 1.8 : 1.4} />
      </span>
      <span className="text-[12px] leading-tight text-[#424242]">{title}</span>
    </button>
  );
}

export function MorphingCreateMenu({
  items,
  allowedUrls,
  triggerLabel = "Quick Navigation",
}: {
  items: CreateMenuItem[];
  allowedUrls: string[];
  triggerLabel?: string;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [allApps, setAllApps] = useState(false);
  const [allCreate, setAllCreate] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const open = rect !== null;

  // Sidebar ya menu se jo page khule, us ki ginti (Frequently used ke liye).
  useEffect(() => {
    const path = trimPath(pathname);
    if (path === lastPath) return;
    lastPath = path;
    const known = [...APPS.map((a) => a.url), ...items.map((i) => i.url ?? "")];
    if (known.includes(path)) recordUse(path);
  }, [pathname, items]);

  useEffect(() => {
    if (!open) return;
    const close = () => setRect(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      triggerRef.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (items.length === 0) return null;

  const usage = open ? readUsage() : {};
  const byUse = <T extends { url?: string }>(list: T[]) =>
    [...list].sort((a, b) => (usage[b.url ?? ""] || 0) - (usage[a.url ?? ""] || 0));
  const apps = byUse(APPS.filter((a) => allowedUrls.some((u) => trimPath(u) === a.url)));
  const createItems = byUse(items);
  const shownApps = allApps ? apps : apps.slice(0, 9);
  const shownCreate = allCreate ? createItems : createItems.slice(0, 4);
  const hasUsage = apps.some((a) => usage[a.url]);
  const top = rect ? rect.bottom + 6 : 0;

  const go = (url: string) => {
    setRect(null);
    if (url.includes("?")) recordUse(url);
    if (url.startsWith("/calendar?") && window.location.pathname.endsWith("/calendar")) {
      window.dispatchEvent(new CustomEvent("mrp:open-create-event"));
    } else {
      navigate(url);
    }
  };

  return (
    <div className="sb-item relative px-4">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={triggerLabel}
        title={triggerLabel}
        onClick={() => {
          setAllApps(false);
          setAllCreate(false);
          setRect(open ? null : triggerRef.current?.getBoundingClientRect() ?? null);
        }}
        className={`sb-content flex w-full cursor-pointer items-center rounded-[7px] border border-transparent px-4 py-[7px] text-[15px] font-medium text-white ${open ? "bg-white/15" : ""}`}
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center">
          <DotsIcon />
        </span>
        <span className="sb-fade ml-4 flex-1 whitespace-nowrap text-left tracking-wide">{triggerLabel}</span>
      </button>

      {rect &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={triggerLabel}
            className="fixed z-[600] w-[500px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-[#e1dfdd] bg-white p-4 shadow-[0_8px_28px_rgba(0,0,0,0.22)]"
            style={{ left: rect.left, top, maxHeight: `calc(100vh - ${top + 8}px)` }}
          >
            <p className="mb-1 px-1 text-[12px] font-semibold text-[#616161]">{hasUsage ? "Frequently used" : "Apps"}</p>
            <div className="grid grid-cols-5 gap-1">
              {shownApps.map((app) => (
                <LaunchTile key={app.url} title={app.title} icon={app.icon} color={app.color} onClick={() => go(app.url)} />
              ))}
              {apps.length > 9 && (
                <LaunchTile title={allApps ? "Show less" : "More apps"} icon={Grip} onClick={() => setAllApps((v) => !v)} />
              )}
            </div>

            <div className="mx-1 my-3 h-px bg-[#e1dfdd]" />

            <p className="mb-1 px-1 text-[12px] font-semibold text-[#616161]">Create new</p>
            <div className="grid grid-cols-5 gap-1">
              {shownCreate.map((item) => (
                <LaunchTile key={item.title} title={item.title} icon={item.icon ?? Plus} onClick={() => go(item.url ?? "")} />
              ))}
              {createItems.length > 4 && (
                <LaunchTile title={allCreate ? "Show less" : "Create more"} icon={CirclePlus} onClick={() => setAllCreate((v) => !v)} />
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export default MorphingCreateMenu;
'@

if (-not $menuDone) {
    $body = $newMenu.Replace("`r`n", "`n") + "`n"
    if ($menu.Contains("`r`n")) { $body = $body.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText($menuPath, $body, $utf8)
    Write-Host '[1/2] Launcher (ui/morphing-create-menu.tsx) updated' -ForegroundColor Green
}
if (-not $sideDone) {
    [System.IO.File]::WriteAllText($sidePath, $side.Replace($oldTag, $newTag), $utf8)
    Write-Host '[2/2] Sidebar.tsx updated' -ForegroundColor Green
}
Write-Host 'Done. Browser mein Ctrl+F5 karein.' -ForegroundColor Cyan