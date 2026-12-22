# change1.ps1 - Bottom-left sidebar profile par bhi top-right jaisa dropdown (naya design). Sirf frontend.
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change1.ps1
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change1.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path

$oldDrop = @'
import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, User as UserIcon, LogOut, Repeat } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { notifyAuthLogout } from "../../lib/profileSync";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

export const ProfileDropdown: React.FC = () => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { user, loading } = useCurrentUser();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    try {
      await api.post("/api/auth/logout", {});
    } catch (err) {
      console.error(err);
    } finally {
      notifyAuthLogout();
      navigate("/login", { replace: true });
    }
  };

  const handleProfileClick = () => {
    setIsProfileOpen(false);
    navigate("/profile");
  };

  const handleSwitchToMachinist = () => {
    setIsProfileOpen(false);
    navigate("/machinist-portal/dashboard");
  };

  const avatarSrc = user?.profileImage || user?.avatarUrl || null;

  return (
    <div className={`relative ${isProfileOpen ? "z-[10050]" : "z-30"}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsProfileOpen(!isProfileOpen)}
        className="flex items-center space-x-2.5 p-1 rounded-full hover:bg-gray-50 transition-colors duration-200 focus:outline-none"
      >
        <EmployeeAvatar
          name={user?.fullName || "User"}
          avatarUrl={avatarSrc}
          avatarPresetId={user?.avatarPresetId || null}
          size="sm"
          pending={loading && !user}
        />
        <ChevronDown className={`h-[18px] w-[18px] text-gray-400 transition-transform duration-200 ${isProfileOpen ? 'rotate-180' : ''}`} strokeWidth={2.5} />
      </button>

      {/* Dropdown Menu */}
      {isProfileOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-2xl border border-gray-100 py-1 origin-top-right animate-in fade-in zoom-in-95 duration-200 z-[10050]">
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-sm font-bold text-gray-900">{user?.fullName || 'John Doe'}</p>
            <p className="text-xs font-medium text-gray-500 truncate">{user?.email || 'admin@mrpsystem.com'}</p>
          </div>
          <div className="py-1">
            <button type="button" onClick={handleProfileClick} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center">
              <UserIcon className="w-4 h-4 mr-2 text-gray-400" />
              Profile
            </button>
            {user?.alsoMachinistApproved && (user?.role === "admin" || user?.role === "director" || user?.role === "machinist") && (
              <button
                type="button"
                onClick={handleSwitchToMachinist}
                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center"
              >
                <Repeat className="w-4 h-4 mr-2 text-gray-400" />
                Switch to Machinist
              </button>
            )}
          </div>
          <div className="py-1 border-t border-gray-100">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center font-medium"
            >
              <LogOut className="w-4 h-4 mr-2 text-red-500" />
              Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
'@

$newDrop = @'
import React, { useState, useRef, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, ChevronRight, User as UserIcon, LogOut, Repeat } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { notifyAuthLogout } from "../../lib/profileSync";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";

interface ProfileDropdownProps {
  /** Custom trigger (sidebar bottom-left). Diya ho to menu button ke upar khulta hai. */
  renderTrigger?: (state: { isOpen: boolean; toggle: (event: React.MouseEvent<HTMLElement>) => void }) => React.ReactNode;
  /** Menu se koi item chunne par (mobile drawer band karne ke liye). */
  onNavigate?: () => void;
}

interface MenuItem {
  id: string;
  label: string;
  icon: React.ElementType;
  danger?: boolean;
  onSelect: () => void;
}

export const ProfileDropdown: React.FC<ProfileDropdownProps> = ({ renderTrigger, onNavigate }) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, bottom: 0 });
  const [active, setActive] = useState(-1);
  const [openedByKeyboard, setOpenedByKeyboard] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const highlightId = useId();
  const navigate = useNavigate();
  const { user, loading } = useCurrentUser();

  const closeMenu = () => {
    setIsProfileOpen(false);
    setActive(-1);
  };

  useEffect(() => {
    if (!isProfileOpen) return;
    const close = () => {
      setIsProfileOpen(false);
      setActive(-1);
    };
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (dropdownRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      dropdownRef.current?.querySelector("button")?.focus();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", close);
    };
  }, [isProfileOpen]);

  const toggle = (event: React.MouseEvent<HTMLElement>) => {
    if (isProfileOpen) {
      closeMenu();
      return;
    }
    if (renderTrigger) {
      const rect = event.currentTarget.getBoundingClientRect();
      setPosition({ left: rect.left, bottom: window.innerHeight - rect.top + 8 });
    }
    // Enter/Space se khola ho to pehle item par focus jaye (detail 0 = keyboard).
    setOpenedByKeyboard(event.detail === 0);
    setIsProfileOpen(true);
  };

  const handleLogout = async () => {
    try {
      await api.post("/api/auth/logout", {});
    } catch (err) {
      console.error(err);
    } finally {
      onNavigate?.();
      notifyAuthLogout();
      navigate("/login", { replace: true });
    }
  };

  const goTo = (path: string) => {
    closeMenu();
    onNavigate?.();
    navigate(path);
  };

  const canSwitchToMachinist =
    !!user?.alsoMachinistApproved && (user.role === "admin" || user.role === "director" || user.role === "machinist");

  const items: MenuItem[] = [
    { id: "profile", label: "Profile", icon: UserIcon, onSelect: () => goTo("/profile") },
    ...(canSwitchToMachinist
      ? [{ id: "machinist", label: "Switch to Machinist", icon: Repeat, onSelect: () => goTo("/machinist-portal/dashboard") }]
      : []),
    { id: "logout", label: "Logout", icon: LogOut, danger: true, onSelect: handleLogout },
  ];

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      closeMenu();
      return;
    }
    const last = items.length - 1;
    let next: number;
    if (event.key === "ArrowDown") next = active >= last ? 0 : active + 1;
    else if (event.key === "ArrowUp") next = active <= 0 ? last : active - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[next]?.focus();
  };

  const avatarSrc = user?.profileImage || user?.avatarUrl || null;
  const offsetY = renderTrigger ? 6 : -6;

  const menu = (
    <AnimatePresence>
      {isProfileOpen && (
        <motion.div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Account"
          onKeyDown={handleMenuKeyDown}
          initial={{ opacity: 0, y: offsetY, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: offsetY, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 420, damping: 30 }}
          style={{ ...(renderTrigger ? position : {}), transformOrigin: renderTrigger ? "bottom left" : "top right" }}
          className={`w-64 rounded-3xl border border-zinc-200/80 bg-white p-1.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-8px_rgba(0,0,0,0.25)] ${
            renderTrigger ? "fixed z-[100000]" : "absolute right-0 top-full z-[10050] mt-2"
          }`}
        >
          <div className="flex items-center gap-3 rounded-2xl bg-zinc-50 px-3 py-2.5">
            <span className="relative shrink-0">
              <EmployeeAvatar
                name={user?.fullName || "User"}
                avatarUrl={avatarSrc}
                avatarPresetId={user?.avatarPresetId || null}
                size="sm"
                pending={loading && !user}
              />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-zinc-50 bg-emerald-500" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-zinc-800">{user?.fullName || "User"}</span>
              <span className="block truncate text-xs text-zinc-500">{user?.email || ""}</span>
            </span>
          </div>

          <div className="mt-1" onMouseLeave={() => setActive(-1)}>
            {items.map((item, index) => {
              const Icon = item.icon;
              const isActive = active === index;
              return (
                <React.Fragment key={item.id}>
                  {item.danger && <div role="separator" className="mx-2 my-1 h-px bg-zinc-100" />}
                  <button
                    type="button"
                    role="menuitem"
                    autoFocus={openedByKeyboard && index === 0}
                    onMouseEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onClick={item.onSelect}
                    className={`relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium outline-none ${
                      item.danger ? "text-rose-600" : isActive ? "text-zinc-900" : "text-zinc-600"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId={highlightId}
                        transition={{ type: "spring", stiffness: 500, damping: 38 }}
                        className={`absolute inset-0 rounded-xl ${item.danger ? "bg-rose-50" : "bg-zinc-100"}`}
                      />
                    )}
                    <Icon className={`relative h-4 w-4 ${item.danger ? "text-rose-500" : isActive ? "text-zinc-700" : "text-zinc-400"}`} />
                    <span className="relative flex-1">{item.label}</span>
                    {!item.danger && (
                      <ChevronRight
                        className={`relative h-3.5 w-3.5 text-zinc-400 transition-all ${isActive ? "translate-x-0 opacity-100" : "-translate-x-1 opacity-0"}`}
                      />
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (renderTrigger) {
    // Portal: sidebar ka overflow-hidden menu ko kaat na de.
    return (
      <div ref={dropdownRef}>
        {renderTrigger({ isOpen: isProfileOpen, toggle })}
        {createPortal(menu, document.body)}
      </div>
    );
  }

  return (
    <div className={`relative ${isProfileOpen ? "z-[10050]" : "z-30"}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={toggle}
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={isProfileOpen}
        aria-controls={menuId}
        className="flex items-center space-x-2.5 p-1 rounded-full hover:bg-gray-50 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/70"
      >
        <EmployeeAvatar
          name={user?.fullName || "User"}
          avatarUrl={avatarSrc}
          avatarPresetId={user?.avatarPresetId || null}
          size="sm"
          pending={loading && !user}
        />
        <ChevronDown className={`h-[18px] w-[18px] text-gray-400 transition-transform duration-200 ${isProfileOpen ? "rotate-180" : ""}`} strokeWidth={2.5} />
      </button>

      {menu}
    </div>
  );
};
'@

$oldImport = @'
import { EmployeeAvatar } from '../shared/EmployeeAvatar';
'@

$newImport = @'
import { EmployeeAvatar } from '../shared/EmployeeAvatar';
import { ProfileDropdown } from './ProfileDropdown';
'@

$oldButton = @'
function SidebarProfileButton({
  user,
  labelClassName = '',
  onClick,
}: {
  user: CurrentUser | null;
  labelClassName?: string;
  onClick?: () => void;
}) {
  const { pathname } = useLocation();
  const isActive = pathname === '/profile';
  const name = user?.fullName || 'User';

  return (
    <Link
      to="/profile"
      onClick={onClick}
      title={`${name} - Profile`}
      aria-label="Open profile"
      aria-current={isActive ? 'page' : undefined}
      className={`flex w-full items-center overflow-hidden rounded-full p-2 transition-colors hover:bg-white/10 ${isActive ? 'bg-white/10' : ''}`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center">
        <EmployeeAvatar
          name={name}
          avatarUrl={user?.profileImage || user?.avatarUrl || null}
          avatarPresetId={user?.avatarPresetId || null}
          size="sm"
          pending={!user}
        />
      </span>
      <span className={`ml-3 flex min-w-0 flex-col text-left ${labelClassName}`}>
        <span className="truncate text-[14px] font-semibold leading-tight text-white">{name}</span>
        <span className="truncate text-[12px] capitalize leading-tight text-white/60">{user?.role || 'Profile'}</span>
      </span>
    </Link>
  );
}
'@

$newButton = @'
function SidebarProfileButton({
  user,
  labelClassName = '',
  onClick,
}: {
  user: CurrentUser | null;
  labelClassName?: string;
  onClick?: () => void;
}) {
  const { pathname } = useLocation();
  const isActive = pathname === '/profile';
  const name = user?.fullName || 'User';

  return (
    <ProfileDropdown
      onNavigate={onClick}
      renderTrigger={({ isOpen, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          title={name}
          aria-label="Open profile menu"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          className={`flex w-full cursor-pointer items-center overflow-hidden rounded-full p-2 transition-colors hover:bg-white/10 ${isActive || isOpen ? 'bg-white/10' : ''}`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center">
            <EmployeeAvatar
              name={name}
              avatarUrl={user?.profileImage || user?.avatarUrl || null}
              avatarPresetId={user?.avatarPresetId || null}
              size="sm"
              pending={!user}
            />
          </span>
          <span className={`ml-3 flex min-w-0 flex-1 flex-col text-left ${labelClassName}`}>
            <span className="truncate text-[14px] font-semibold leading-tight text-white">{name}</span>
            <span className="truncate text-[12px] capitalize leading-tight text-white/60">{user?.role || 'Profile'}</span>
          </span>
          <ChevronDown
            className={`mr-1 h-4 w-4 shrink-0 text-white/60 transition-transform duration-200 ${isOpen ? '' : 'rotate-180'} ${labelClassName}`}
          />
        </button>
      )}
    />
  );
}
'@

function ConvertTo-Lf([string]$text) { return $text.Replace("`r`n", "`n") }

function Read-Source([string]$relative) {
    $path = Join-Path $root $relative
    if (-not (Test-Path -LiteralPath $path)) { throw "File nahi mili: $path (Code2 folder se chalayein)" }
    $raw = [IO.File]::ReadAllText($path, $utf8)
    return @{ Path = $path; Crlf = $raw.Contains("`r`n"); Text = (ConvertTo-Lf $raw) }
}

function Update-Block($file, [string]$from, [string]$to, [string]$label) {
    $from = ConvertTo-Lf $from
    $to = ConvertTo-Lf $to
    # Naya block pehle se laga ho to skip (import wala naya block purane ko bhi apne andar rakhta hai).
    if ($file.Text.Contains($to)) { Write-Host "  Skip (pehle se hai): $label" -ForegroundColor Yellow; return }
    $first = $file.Text.IndexOf($from, [StringComparison]::Ordinal)
    if ($first -lt 0 -or $first -ne $file.Text.LastIndexOf($from, [StringComparison]::Ordinal)) {
        throw "Code match nahi hua: $label. Koi file change nahi ki gayi."
    }
    $file.Text = $file.Text.Replace($from, $to)
    Write-Host "  OK: $label" -ForegroundColor Green
}

$drop = Read-Source 'frontend/src/components/layout/ProfileDropdown.tsx'
$side = Read-Source 'frontend/src/components/layout/Sidebar.tsx'

$dropFrom = $oldDrop; $dropTo = $newDrop
if ($Undo) { $dropFrom = $newDrop; $dropTo = $oldDrop }

# Module 1: ProfileDropdown (poori file). Sirf tab badlegi jab wo bilkul expected halat mein ho.
Write-Host 'Module 1: ProfileDropdown.tsx'
$current = $drop.Text.TrimEnd()
if ($current -ceq (ConvertTo-Lf $dropTo).TrimEnd()) {
    Write-Host '  Skip (pehle se hai)' -ForegroundColor Yellow
} elseif ($current -ceq (ConvertTo-Lf $dropFrom).TrimEnd()) {
    $drop.Text = (ConvertTo-Lf $dropTo) + "`n"
    Write-Host '  OK: menu design' -ForegroundColor Green
} else {
    throw 'ProfileDropdown.tsx aap ke paas repo se alag hai. Koi file change nahi ki gayi.'
}

# Module 2: Sidebar (bottom-left button)
Write-Host 'Module 2: Sidebar.tsx'
if ($Undo) {
    $side.Text = $side.Text.Replace((ConvertTo-Lf $newImport), (ConvertTo-Lf $oldImport))
    Write-Host '  OK: import' -ForegroundColor Green
    Update-Block $side $newButton $oldButton 'profile button'
} else {
    Update-Block $side $oldImport $newImport 'import'
    Update-Block $side $oldButton $newButton 'profile button'
}

# Dono modules match ho gaye, ab likho.
foreach ($file in @($drop, $side)) {
    $text = $file.Text
    if ($file.Crlf) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($file.Path, $text, $utf8)
}
if ($Undo) { Write-Host 'Undo ho gaya.' -ForegroundColor Green } else { Write-Host 'Done! Ctrl+F5 karein.' -ForegroundColor Green }