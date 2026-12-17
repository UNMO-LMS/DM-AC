import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  AlertTriangle, Check, ChevronDown, Clock, CreditCard, Factory, Loader2,
  Mail, MapPin, Phone, Search, Truck, User, Wrench, X,
} from "lucide-react";
import type { Vendor } from "../../types/vendor.types";

type Props = {
  open: boolean;
  vendors: Vendor[];
  loadingVendors: boolean;
  initialVendorId: number | null;
  onClose: () => void;
  onConfirm: (vendorId: number) => Promise<void>;
};

const EASE = [0.22, 1, 0.36, 1] as const;
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

export const SubcontractDialog: React.FC<Props> = ({
  open, vendors, loadingVendors, initialVendorId, onClose, onConfirm,
}) => {
  const [vendorId, setVendorId] = useState<number | null>(initialVendorId);
  const [listOpen, setListOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [busy, setBusy] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setVendorId(initialVendorId);
    setListOpen(false);
    setQuery("");
    setBusy(false);
    const t = window.setTimeout(() => triggerRef.current?.focus(), 50);
    return () => window.clearTimeout(t);
  }, [open, initialVendorId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || busy) return;
      if (listOpen) setListOpen(false);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, listOpen, onClose]);

  const vendor = vendors.find((v) => Number(v.id) === Number(vendorId)) ?? null;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) =>
      [v.vendorName, v.vendorCode, v.speciality, v.emailAddress]
        .some((f) => String(f ?? "").toLowerCase().includes(q))
    );
  }, [vendors, query]);

  const pick = (v: Vendor) => {
    setVendorId(Number(v.id));
    setListOpen(false);
    setQuery("");
    triggerRef.current?.focus();
  };

  const onSearchKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (e.key === "Enter" && filtered[cursor]) { e.preventDefault(); pick(filtered[cursor]); }
  };

  const confirm = async () => {
    if (!vendor || busy) return;
    setBusy(true);
    try {
      await onConfirm(Number(vendor.id));
    } finally {
      setBusy(false);
    }
  };

  const lead = vendor?.leadTimeDays ?? vendor?.lead_time_days;
  const details = vendor
    ? [
        { icon: User, label: "Contact", value: vendor.pointOfContact || vendor.pointsOfContact },
        { icon: Phone, label: "Phone", value: vendor.phoneNo },
        { icon: Mail, label: "Email", value: vendor.emailAddress },
        { icon: Wrench, label: "Speciality", value: vendor.speciality },
        { icon: Clock, label: "Lead time", value: lead != null ? `${lead} days` : null },
        { icon: CreditCard, label: "Payment terms", value: vendor.paymentTerms },
        { icon: Truck, label: "Shipping", value: vendor.shippingMethod },
        { icon: MapPin, label: "Address", value: vendor.address },
      ].filter((d) => typeof d.value === "string" && /[A-Za-z0-9]/.test(d.value) && !d.value.trim().startsWith("["))
    : [];

  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-[#1c0a0c]/40 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
          >
            <motion.div
              role="dialog" aria-modal="true" aria-labelledby="subcontract-title"
              className="flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_32px_80px_-20px_rgba(60,0,8,0.45)] ring-1 ring-black/5"
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.28, ease: EASE }}
            >
              <div className="relative border-b border-[#F1E4E5] bg-gradient-to-b from-[#FDF3F4] to-white px-7 pb-5 pt-6">
                <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
                  className="absolute right-4 top-4 rounded-full p-1.5 text-gray-400 transition hover:bg-white hover:text-gray-700 active:scale-95 disabled:opacity-40">
                  <X className="h-4 w-4" />
                </button>
                <motion.div
                  className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#C11220] to-[#7A0009] text-white shadow-lg shadow-[#A30D19]/30"
                  initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={{ delay: 0.08, duration: 0.35, ease: EASE }}
                >
                  <motion.span animate={{ y: [0, -3, 0] }} transition={{ delay: 0.45, duration: 0.6 }}>
                    <Factory className="h-7 w-7" strokeWidth={1.8} />
                  </motion.span>
                </motion.div>
                <h2 id="subcontract-title" className="text-[19px] font-bold text-gray-900">Enable Job Subcontracting</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-gray-500">
                  This job will be outsourced to an external vendor. Internal BOM and routing will be hidden.
                </p>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-7 py-5">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Vendor selection</p>
                <button ref={triggerRef} type="button" disabled={busy || loadingVendors}
                  aria-haspopup="listbox" aria-expanded={listOpen}
                  onClick={() => { setListOpen((o) => !o); setCursor(0); }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-gray-200 bg-white px-3.5 py-3 text-left transition hover:border-[#A30D19]/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#A30D19]/15 active:scale-[0.99]">
                  {loadingVendors ? (
                    <><Loader2 className="h-5 w-5 animate-spin text-[#A30D19]" /><span className="flex-1 text-sm text-gray-500">Loading vendors...</span></>
                  ) : vendor ? (
                    <>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#FCEDEE] text-xs font-bold text-[#A30D19]">{initials(vendor.vendorName)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-gray-900">{vendor.vendorName}</span>
                        <span className="block truncate text-xs text-gray-500">{vendor.vendorCode || vendor.speciality || "Vendor"}</span>
                      </span>
                    </>
                  ) : (
                    <span className="flex-1 text-sm text-gray-400">Choose a vendor...</span>
                  )}
                  <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 ${listOpen ? "rotate-180" : ""}`} />
                </button>

                <AnimatePresence initial={false}>
                  {listOpen && (
                    <motion.div key="list" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: EASE }} className="overflow-hidden">
                      <div className="mt-2 rounded-2xl border border-gray-200 p-2 shadow-lg">
                        <label className="flex items-center gap-2 rounded-xl bg-gray-50 px-3">
                          <Search className="h-4 w-4 text-gray-400" />
                          <input autoFocus value={query} onKeyDown={onSearchKey}
                            onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
                            placeholder="Search name, code or speciality" aria-label="Search vendors"
                            className="w-full border-0 bg-transparent py-2 text-sm outline-none" />
                        </label>
                        <ul role="listbox" className="mt-1 max-h-48 overflow-y-auto">
                          {filtered.map((v, i) => (
                            <li key={v.id} role="option" aria-selected={Number(v.id) === Number(vendorId)}>
                              <button type="button" onClick={() => pick(v)} onMouseEnter={() => setCursor(i)}
                                ref={(el) => { if (i === cursor) el?.scrollIntoView?.({ block: "nearest" }); }}
                                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${i === cursor ? "bg-[#FCEDEE]" : ""}`}>
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gray-100 text-[11px] font-bold text-gray-600">{initials(v.vendorName)}</span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[13px] font-semibold text-gray-900">{v.vendorName}</span>
                                  <span className="block truncate text-[11px] text-gray-500">{[v.vendorCode, v.speciality, v.emailAddress].filter(Boolean).join(" \u00b7 ")}</span>
                                </span>
                                {Number(v.id) === Number(vendorId) && <Check className="h-4 w-4 text-[#A30D19]" />}
                              </button>
                            </li>
                          ))}
                          {filtered.length === 0 && <li className="py-4 text-center text-xs text-gray-500">No vendor found.</li>}
                        </ul>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence mode="wait" initial={false}>
                  {vendor && !listOpen && (
                    <motion.div key={vendor.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}
                      className="mt-4 rounded-2xl border border-[#F1E4E5] bg-[#FDFAFA] p-4">
                      <p className="truncate text-sm font-bold text-gray-900">{vendor.vendorName}</p>
                      {details.length ? (
                        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {details.map(({ icon: Icon, label, value }) => (
                            <div key={label} className="flex min-w-0 items-start gap-2">
                              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A30D19]" />
                              <div className="min-w-0">
                                <dt className="text-[10px] uppercase tracking-wide text-gray-400">{label}</dt>
                                <dd className="break-words text-xs font-medium text-gray-800">{value}</dd>
                              </div>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="mt-2 text-xs text-gray-500">No contact details saved for this vendor.</p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  This same job becomes subcontracted (no new job). All remaining operations will be stopped.
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-7 py-4">
                <button type="button" onClick={onClose} disabled={busy}
                  className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-[13px] font-semibold text-gray-700 transition hover:bg-gray-100 active:scale-[0.98] disabled:opacity-50">
                  Cancel
                </button>
                <button type="button" onClick={confirm} disabled={!vendor || busy}
                  className="inline-flex min-w-[200px] items-center justify-center gap-2 rounded-xl bg-[#A30D19] px-5 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-[#A30D19]/25 transition hover:bg-[#8A0E1A] hover:shadow-lg active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy ? "Submitting..." : "Confirm Subcontracting"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
};
