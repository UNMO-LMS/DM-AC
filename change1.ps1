# change2.ps1 - Bottom-left profile menu ka color sidebar jaisa (dark + red). Sirf frontend.
# change1.ps1 pehle chal chuka hona chahiye.
# Chalayein (Code2 folder se):  powershell -ExecutionPolicy Bypass -File .\change2.ps1
# Wapas lene ke liye:           powershell -ExecutionPolicy Bypass -File .\change2.ps1 -Undo
param([switch]$Undo)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$root = (Get-Location).Path

$oldDrop = @'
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

  // Sidebar wala menu sidebar jaisa dark, top-right wala light.
  const dark = !!renderTrigger;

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
          className={`w-64 rounded-3xl border p-1.5 text-left ${
            dark
              ? "fixed z-[100000] border-[#ff2a2a]/30 bg-[#0a0000] shadow-[0_0_18px_rgba(255,42,42,0.22)]"
              : "absolute right-0 top-full z-[10050] mt-2 border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-8px_rgba(0,0,0,0.25)]"
          }`}
        >
          <div className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${dark ? "bg-white/10" : "bg-zinc-50"}`}>
            <span className="relative shrink-0">
              <EmployeeAvatar
                name={user?.fullName || "User"}
                avatarUrl={avatarSrc}
                avatarPresetId={user?.avatarPresetId || null}
                size="sm"
                pending={loading && !user}
              />
              <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 bg-emerald-500 ${dark ? "border-[#0a0000]" : "border-zinc-50"}`} />
            </span>
            <span className="min-w-0">
              <span className={`block truncate text-sm font-semibold ${dark ? "text-white" : "text-zinc-800"}`}>{user?.fullName || "User"}</span>
              <span className={`block truncate text-xs ${dark ? "text-white/60" : "text-zinc-500"}`}>{user?.email || ""}</span>
            </span>
          </div>

          <div className="mt-1" onMouseLeave={() => setActive(-1)}>
            {items.map((item, index) => {
              const Icon = item.icon;
              const isActive = active === index;
              return (
                <React.Fragment key={item.id}>
                  {item.danger && <div role="separator" className={`mx-2 my-1 h-px ${dark ? "bg-white/10" : "bg-zinc-100"}`} />}
                  <button
                    type="button"
                    role="menuitem"
                    autoFocus={openedByKeyboard && index === 0}
                    onMouseEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onClick={item.onSelect}
                    className={`relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium outline-none ${
                      item.danger
                        ? dark ? "text-[#ff6b6b]" : "text-rose-600"
                        : dark
                          ? isActive ? "text-white" : "text-white/80"
                          : isActive ? "text-zinc-900" : "text-zinc-600"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId={highlightId}
                        transition={{ type: "spring", stiffness: 500, damping: 38 }}
                        className={`absolute inset-0 rounded-xl ${dark ? "bg-[#ff2a2a]/20" : item.danger ? "bg-rose-50" : "bg-zinc-100"}`}
                      />
                    )}
                    <Icon
                      className={`relative h-4 w-4 ${
                        item.danger
                          ? dark ? "text-[#ff6b6b]" : "text-rose-500"
                          : dark
                            ? isActive ? "text-white" : "text-white/60"
                            : isActive ? "text-zinc-700" : "text-zinc-400"
                      }`}
                    />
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
$from = $oldDrop; $to = $newDrop
if ($Undo) { $from = $newDrop; $to = $oldDrop }

$current = $drop.Text.TrimEnd()
if ($current -ceq (ConvertTo-Lf $to).TrimEnd()) {
    Write-Host 'Pehle se laga hua hai, kuch change nahi hua.' -ForegroundColor Yellow
    return
}
if ($current -cne (ConvertTo-Lf $from).TrimEnd()) {
    throw 'ProfileDropdown.tsx expected halat mein nahi (kya change1.ps1 chalaya tha?). Koi file change nahi ki gayi.'
}
$text = (ConvertTo-Lf $to) + "`n"
if ($drop.Crlf) { $text = $text.Replace("`n", "`r`n") }
[IO.File]::WriteAllText($drop.Path, $text, $utf8)
if ($Undo) { Write-Host 'Undo ho gaya.' -ForegroundColor Green } else { Write-Host 'Done! Ctrl+F5 karein.' -ForegroundColor Green }