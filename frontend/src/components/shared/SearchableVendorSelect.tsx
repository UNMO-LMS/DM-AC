import React, { useState, useEffect, useRef } from "react";
import { Search, ChevronDown, X, Check } from "lucide-react";
import { VendorAvatar } from "./VendorAvatar";
import { AppAnchoredPanel } from "../ui/anchored-select";

export interface VendorOption {
  id: number | string;
  vendorName?: string | null;
  vendor_name?: string | null;
  name?: string | null;
  companyName?: string | null;
  company?: string | null;
  contactName?: string | null;
  emailAddress?: string | null;
  email?: string | null;
  profilePicture?: string | null;
  speciality?: string | null;
  vendorTags?: { id: number; label: string; color: string }[];
}

export interface SearchableVendorSelectProps {
  vendors: VendorOption[];
  value: number | string | null | undefined;
  onChange: (vendorId: number | null, vendor?: VendorOption | null) => void;
  placeholder?: string;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  /** Render dropdown in a portal (use inside modals / overflow-hidden parents). */
  dropdownPortal?: boolean;
  /** Flat trigger for quotation `q-field-box` (no inner border/height). */
  quotationField?: boolean;
}

export const getVendorDisplayName = (v: VendorOption): string => {
  return (
    v.vendorName ||
    v.vendor_name ||
    v.name ||
    v.companyName ||
    v.contactName ||
    `Vendor #${v.id}`
  );
};

export const SearchableVendorSelect: React.FC<SearchableVendorSelectProps> = ({
  vendors,
  value,
  onChange,
  placeholder = "Select vendor…",
  className = "",
  compact = false,
  disabled = false,
  allowClear = true,
  dropdownPortal: _dropdownPortal = false,
  quotationField = false,
}) => {
  void _dropdownPortal;
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedVendor = vendors.find((v) => String(v.id) === String(value));

  const filteredVendors = vendors.filter((v) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    const name = getVendorDisplayName(v).toLowerCase();
    const company = (v.company || "").toLowerCase();
    const email = (v.emailAddress || v.email || "").toLowerCase();
    const spec = (v.speciality || "").toLowerCase();
    const tagMatch = v.vendorTags?.some((t) => t.label.toLowerCase().includes(q));
    return (
      name.includes(q) ||
      company.includes(q) ||
      email.includes(q) ||
      spec.includes(q) ||
      tagMatch
    );
  });

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearch("");
    }
  }, [isOpen]);

  const handleSelect = (v: VendorOption) => {
    onChange(Number(v.id) || (v.id as any), v);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(null, null);
    setIsOpen(false);
  };

  const dropdownMenu = (
    <div className="bg-white overflow-hidden flex flex-col min-w-[240px] min-h-0">
      <div className="p-2 border-b border-gray-100 bg-gray-50/80 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor by name, email..."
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
              onChange(null, null);
              setIsOpen(false);
            }}
            className={`w-full text-left px-3 py-2 text-xs font-semibold rounded-xl flex items-center justify-between transition-colors ${
              !selectedVendor
                ? "bg-red-50 text-[#A00000]"
                : "text-gray-500 hover:bg-gray-50 hover:text-gray-800"
            }`}
          >
            <span>-- No Vendor --</span>
            {!selectedVendor && <Check className="w-3.5 h-3.5 text-[#A00000]" />}
          </button>
        )}

        {filteredVendors.length > 0 ? (
          filteredVendors.map((v) => {
            const isSelected = String(v.id) === String(value);
            const name = getVendorDisplayName(v);
            const sub = v.company || v.emailAddress || v.email || v.speciality;

            return (
              <button
                key={v.id}
                type="button"
                onClick={() => handleSelect(v)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                  isSelected
                    ? "bg-[#A00000]/10 text-[#A00000] font-bold"
                    : "hover:bg-gray-50 text-gray-800"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <VendorAvatar logoUrl={v.profilePicture} name={name} size="xs" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{name}</p>
                    {sub && (
                      <p className="text-[11px] text-gray-400 truncate font-normal">{sub}</p>
                    )}
                    {v.vendorTags && v.vendorTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {v.vendorTags.map((tag) => (
                          <span
                            key={tag.id}
                            className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white shadow-sm"
                            style={{ backgroundColor: tag.color || "#A00000" }}
                          >
                            {tag.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-[#A00000] shrink-0" />}
              </button>
            );
          })
        ) : (
          <div className="px-4 py-6 text-center text-xs text-gray-400">No vendors found</div>
        )}
      </div>
    </div>
  );

  const triggerClass = quotationField
    ? `w-full flex items-center justify-between gap-1 border-0 bg-transparent text-left cursor-pointer shadow-none p-0 min-h-0 h-auto focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed group q-vendor-field-trigger`
    : `w-full flex items-center justify-between gap-2 border border-gray-300 bg-white text-left transition-all cursor-pointer shadow-sm hover:bg-gray-50/60 hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/20 disabled:opacity-50 disabled:cursor-not-allowed group ${
        compact ? "h-8 px-2.5 rounded-lg text-xs" : "h-10 px-3.5 rounded-full text-sm"
      } ${isOpen ? "border-[#A00000] ring-2 ring-[#A00000]/20" : ""}`;

  return (
    <div
      ref={containerRef}
      className={`relative inline-block w-full ${quotationField ? "q-vendor-field-embed" : ""} ${className}`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={triggerClass}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {selectedVendor ? (
            <>
              {!quotationField ? (
                <VendorAvatar
                  logoUrl={selectedVendor.profilePicture}
                  name={getVendorDisplayName(selectedVendor)}
                  size="xs"
                />
              ) : null}
              <span
                className={
                  quotationField
                    ? "truncate q-field-input"
                    : "truncate font-bold text-gray-900"
                }
              >
                {getVendorDisplayName(selectedVendor)}
              </span>
            </>
          ) : (
            <span
              className={
                quotationField
                  ? "truncate q-field-input q-field-input--muted"
                  : "truncate text-gray-600 font-medium"
              }
            >
              {placeholder}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {allowClear && selectedVendor && !disabled && !quotationField && (
            <span
              onClick={handleClear}
              className="p-0.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 cursor-pointer"
              title="Clear vendor"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`shrink-0 text-gray-500 group-hover:text-gray-700 transition-transform duration-200 ${
              quotationField ? "w-3.5 h-3.5 text-[#94a3b8]" : "w-4 h-4"
            } ${isOpen ? "rotate-180 text-[#A00000]" : ""}`}
          />
        </div>
      </button>

      <AppAnchoredPanel
        anchorRef={containerRef}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        minPanelWidth={240}
        maxHeight={320}
        className="!p-0 border border-gray-200 shadow-xl rounded-2xl overflow-hidden"
      >
        {dropdownMenu}
      </AppAnchoredPanel>
    </div>
  );
};