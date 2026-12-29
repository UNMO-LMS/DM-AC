# change2.ps1 - Quick Navigation: shaded icons, slow shimmer, fade animations (run after change1.ps1, no backups)
$ErrorActionPreference = 'Stop'
$root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$menuPath = Join-Path $root 'frontend\src\components\ui\morphing-create-menu.tsx'
$utf8 = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path -LiteralPath $menuPath)) { Write-Host "File not found: $menuPath (script Code2 folder mein rakhein)" -ForegroundColor Red; exit 1 }
$menu = [System.IO.File]::ReadAllText($menuPath, $utf8)

if ($menu.Contains('qn-launcher:v2')) { Write-Host 'Already applied. Kuch change nahi kiya.' -ForegroundColor Yellow; exit 0 }
if (-not $menu.Contains('qn-launcher:v1')) { Write-Host 'Pehle change1.ps1 chalayein. Kuch change nahi kiya.' -ForegroundColor Red; exit 1 }

$sha = [System.Security.Cryptography.SHA256]::Create()
$hash = ([System.BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($menu.Replace("`r`n", "`n"))))).Replace('-', '')
if ($hash -ne '786E2B421546DC2AC25436C60B19CDA89A0E5B8672C830DB6BAE88BB30EC2B1D') { Write-Host 'File change1 wale code se mukhtalif hai. Kuch change nahi kiya.' -ForegroundColor Red; exit 1 }

$newMenu = @'
// qn-launcher:v2 - Outlook style app launcher (shaded icons, slow shimmer, fade animations).
import { useEffect, useRef, useState, type CSSProperties, type ElementType } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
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

const CREATE_COLORS: Record<string, string> = {
  Vendor: "#b45309",
  Customer: "#db2777",
  Quotation: "#4f46e5",
  "Sales Order": "#0891b2",
  "Purchase Order": "#c2410c",
  "Contract Review": "#9333ea",
  Item: "#0f766e",
  Inventory: "#15803d",
  Inspection: "#16a34a",
  Event: "#0284c7",
};

const EASE = [0.22, 1, 0.36, 1] as const;

// Sirf transform/background-position animate hota hai, aur bohat slow.
const LAUNCHER_CSS = `
.qn-panel { scrollbar-width: none; }
.qn-panel::-webkit-scrollbar { display: none; }
.qn-icon { position: relative; overflow: hidden; background-size: 220% 220%; animation: qn-shade 12s ease-in-out infinite alternate; }
.qn-icon::after { content: ""; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, var(--qn-shine) 50%, transparent 70%); transform: translateX(-110%); animation: qn-shimmer 7s ease-in-out infinite; animation-delay: var(--qn-delay); pointer-events: none; }
@keyframes qn-shade { from { background-position: 0% 0%; } to { background-position: 100% 100%; } }
@keyframes qn-shimmer { 0% { transform: translateX(-110%); } 45%, 100% { transform: translateX(110%); } }
@media (prefers-reduced-motion: reduce) { .qn-icon, .qn-icon::after { animation: none; } }
`;

function LaunchTile({
  title,
  icon: Icon,
  color = "#64748b",
  solid = false,
  index,
  onClick,
}: {
  title: string;
  icon: ElementType;
  color?: string;
  solid?: boolean;
  index: number;
  onClick: () => void;
}) {
  const reduced = useReducedMotion();
  const delay = reduced ? 0 : Math.min(index, 14) * 0.025;
  const background = solid
    ? `linear-gradient(135deg, ${color} 0%, ${color}c2 35%, ${color} 65%, ${color}a6 100%)`
    : `linear-gradient(135deg, ${color}14 0%, ${color}30 35%, ${color}12 65%, ${color}29 100%)`;
  const style = {
    backgroundImage: background,
    color: solid ? "#ffffff" : color,
    boxShadow: solid ? `0 6px 14px -8px ${color}` : "none",
    "--qn-shine": solid ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.75)",
    "--qn-delay": `${(index % 5) * 0.35}s`,
  } as CSSProperties;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: reduced ? 0 : 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.32, delay, ease: EASE } }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      whileHover={reduced ? undefined : { y: -2, transition: { duration: 0.2, ease: EASE } }}
      whileTap={reduced ? undefined : { scale: 0.96 }}
      className="group flex h-[88px] cursor-pointer flex-col items-center justify-start gap-1.5 rounded-xl px-1 pt-2 text-center transition-colors duration-300 hover:bg-[#f6f7f9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0f6cbd]"
    >
      <span className="qn-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px]" style={style}>
        <Icon className="relative z-10 h-[22px] w-[22px] transition-transform duration-300 group-hover:scale-110" strokeWidth={1.75} />
      </span>
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.45, delay: delay + 0.08 } }}
        className="text-[12px] leading-tight text-[#424242] transition-colors duration-300 group-hover:text-[#111827]"
      >
        {title}
      </motion.span>
    </motion.button>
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
  const reduced = useReducedMotion();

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

      {createPortal(
        <AnimatePresence>
          {rect && (
            <motion.div
              key="qn-panel"
              ref={panelRef}
              role="dialog"
              aria-label={triggerLabel}
              initial={{ opacity: 0, y: reduced ? 0 : -8, scale: reduced ? 1 : 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.28, ease: EASE } }}
              exit={{ opacity: 0, y: reduced ? 0 : -6, transition: { duration: 0.2, ease: "easeIn" } }}
              className="qn-panel fixed z-[600] w-[500px] max-w-[calc(100vw-2rem)] origin-top-left overflow-y-auto rounded-2xl bg-white p-4 shadow-[0_16px_40px_-12px_rgba(15,23,42,0.28)]"
              style={{ left: rect.left, top, maxHeight: `calc(100vh - ${top + 8}px)` }}
            >
              <style>{LAUNCHER_CSS}</style>
              <p className="mb-1 px-1 text-[12px] font-semibold text-[#616161]">{hasUsage ? "Frequently used" : "Apps"}</p>
              <div className="grid grid-cols-5 gap-1">
                <AnimatePresence initial>
                  {shownApps.map((app, i) => (
                    <LaunchTile key={app.url} index={i} solid title={app.title} icon={app.icon} color={app.color} onClick={() => go(app.url)} />
                  ))}
                  {apps.length > 9 && (
                    <LaunchTile key="more-apps" index={9} title={allApps ? "Show less" : "More apps"} icon={Grip} onClick={() => setAllApps((v) => !v)} />
                  )}
                </AnimatePresence>
              </div>

              <div className="mx-1 my-2 h-px bg-gradient-to-r from-transparent via-[#e5e7eb] to-transparent" />

              <p className="mb-1 px-1 text-[12px] font-semibold text-[#616161]">Create new</p>
              <div className="grid grid-cols-5 gap-1">
                <AnimatePresence initial>
                  {shownCreate.map((item, i) => (
                    <LaunchTile key={item.title} index={i + 5} title={item.title} icon={item.icon ?? Plus} color={CREATE_COLORS[item.title]} onClick={() => go(item.url ?? "")} />
                  ))}
                  {createItems.length > 4 && (
                    <LaunchTile key="create-more" index={9} title={allCreate ? "Show less" : "Create more"} icon={CirclePlus} onClick={() => setAllCreate((v) => !v)} />
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

export default MorphingCreateMenu;
'@

$body = $newMenu.Replace("`r`n", "`n") + "`n"
if ($menu.Contains("`r`n")) { $body = $body.Replace("`n", "`r`n") }
[System.IO.File]::WriteAllText($menuPath, $body, $utf8)
Write-Host 'Done. Quick Navigation updated. Browser mein Ctrl+F5 karein.' -ForegroundColor Cyan