import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { EmployeeAvatar } from "./EmployeeAvatar";
import type { Employee } from "../../types/employee.types";

export interface SearchableEmployeeSelectProps {
  employees: Employee[];
  /** Stored display name (matches GRN `receivedBy` string column). */
  value: string;
  onChange: (name: string, employee?: Employee | null) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  allowClear?: boolean;
  /** Prefer portal inside modals / overflow-hidden parents. */
  dropdownPortal?: boolean;
  loading?: boolean;
  /** Override trigger styling so it matches form inputs. */
  triggerClassName?: string;
}

export const SearchableEmployeeSelect: React.FC<SearchableEmployeeSelectProps> = ({
  employees,
  value,
  onChange,
  placeholder = "Search employee…",
  className = "",
  disabled = false,
  allowClear = true,
  dropdownPortal = false,
  loading = false,
  triggerClassName,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [portalStyle, setPortalStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => {
    const v = String(value || "").trim().toLowerCase();
    if (!v) return null;
    return (
      employees.find((e) => e.fullName.trim().toLowerCase() === v) ||
      employees.find((e) => (e.email || "").trim().toLowerCase() === v) ||
      null
    );
  }, [employees, value]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        (e.email || "").toLowerCase().includes(q) ||
        (e.role || "").toLowerCase().includes(q) ||
        (e.designation || "").toLowerCase().includes(q)
    );
  }, [employees, search]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideContainer = containerRef.current?.contains(target);
      const insideDropdown = dropdownRef.current?.contains(target);
      if (!insideContainer && !insideDropdown) setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    } else {
      setSearch("");
    }
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !dropdownPortal || !containerRef.current) return;
    const updatePosition = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const maxHeight = Math.min(280, window.innerHeight - rect.bottom - 16);
      setPortalStyle({
        position: "fixed",
        top: rect.bottom + 6,
        left: rect.left,
        width: rect.width,
        maxHeight: Math.max(160, maxHeight),
        zIndex: 9999,
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, dropdownPortal]);

  const displayLabel = selected?.fullName || String(value || "").trim();

  const dropdownMenu = (
    <div
      ref={dropdownRef}
      className={`bg-white border border-gray-200 rounded-2xl shadow-xl overflow-hidden flex flex-col min-w-[240px] ${
        dropdownPortal ? "" : "absolute left-0 right-0 top-full mt-1.5 z-[150]"
      }`}
      style={dropdownPortal ? portalStyle : undefined}
    >
      <div className="p-2 border-b border-gray-100 bg-gray-50/80 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, role…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-[#A00000] focus:ring-1 focus:ring-[#A00000]/20 font-medium text-gray-900"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="max-h-56 overflow-y-auto p-1 divide-y divide-gray-50 flex-1 min-h-0">
        {allowClear && (
          <button
            type="button"
            onClick={() => {
              onChange("", null);
              setIsOpen(false);
            }}
            className={`w-full text-left px-3 py-2 text-xs font-semibold rounded-xl flex items-center justify-between transition-colors ${
              !displayLabel
                ? "bg-red-50 text-[#A00000]"
                : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"
            }`}
          >
            <span>— Not selected —</span>
            {!displayLabel && <Check className="w-3.5 h-3.5 text-[#A00000]" />}
          </button>
        )}

        {loading ? (
          <div className="px-4 py-6 text-center text-xs text-gray-400">Loading employees…</div>
        ) : filtered.length > 0 ? (
          filtered.map((e) => {
            const isSelected =
              displayLabel.trim().toLowerCase() === e.fullName.trim().toLowerCase();
            return (
              <button
                key={e.id}
                type="button"
                onClick={() => {
                  onChange(e.fullName, e);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                  isSelected
                    ? "bg-[#A00000]/10 text-[#A00000] font-bold"
                    : "hover:bg-gray-50 text-gray-800"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <EmployeeAvatar
                    name={e.fullName}
                    avatarUrl={e.profileImage}
                    avatarPresetId={e.avatarPresetId}
                    size="xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{e.fullName}</p>
                    <p className="text-[11px] text-gray-400 truncate font-normal">
                      {[e.role, e.email].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-[#A00000] shrink-0" />}
              </button>
            );
          })
        ) : (
          <div className="px-4 py-6 text-center text-xs text-gray-400">No employees found</div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className={`relative inline-block w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={triggerClassName ?? "w-full flex items-center justify-between gap-2 h-[42px] px-3 rounded-xl border border-gray-200 bg-white text-left text-sm transition-all cursor-pointer shadow-sm hover:bg-gray-50/60 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-50"}
      >
        <span className={`truncate ${displayLabel ? "text-gray-900 font-medium" : "text-gray-400"}`}>
          {displayLabel || placeholder}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {allowClear && displayLabel && !disabled ? (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange("", null);
              }}
              className="p-0.5 text-gray-400 hover:text-gray-700"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          ) : null}
          <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </span>
      </button>

      {isOpen && !disabled
        ? dropdownPortal
          ? createPortal(dropdownMenu, document.body)
          : dropdownMenu
        : null}
    </div>
  );
};
