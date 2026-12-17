import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  AlertTriangle, Clock, CreditCard, Loader2, Mail, MapPin, Phone, Truck, User, Wrench, X,
} from "lucide-react";
import { AnimatedSelect, type AnimatedSelectOption } from "../quotations/design/AnimatedSelect";
import type { Vendor } from "../../types/vendor.types";

type Props = {
  open: boolean;
  vendors: Vendor[];
  loadingVendors: boolean;
  initialVendorId: number | null;
  onClose: () => void;
  onConfirm: (vendorId: number) => Promise<void>;
};

const DIALOG_CSS = `
.sub-vendor .q-as-trigger { height: 40px; padding: 0 12px; font-size: 12px; }
.sub-vendor .q-as-value, .sub-vendor .q-as-search { line-height: 18px; }
.sub-scroll { scrollbar-width: thin; scrollbar-color: #e3b7bb transparent; }
`;

const EASE = [0.22, 1, 0.36, 1] as const;
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

export const SubcontractDialog: React.FC<Props> = ({
  open, vendors, loadingVendors, initialVendorId, onClose, onConfirm,
}) => {
  const [vendorId, setVendorId] = useState<number | null>(initialVendorId);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const listOpenRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setVendorId(initialVendorId);
    listOpenRef.current = false;
    setQuery("");
    setBusy(false);
  }, [open, initialVendorId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // dropdown khula ho to Escape sirf use band kare
      if (e.key !== "Escape" || busy || listOpenRef.current) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  const vendor = vendors.find((v) => Number(v.id) === Number(vendorId)) ?? null;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) =>
      [v.vendorName, v.vendorCode, v.speciality, v.emailAddress]
        .some((f) => String(f ?? "").toLowerCase().includes(q))
    );
  }, [vendors, query]);

  const options = useMemo<AnimatedSelectOption[]>(
    () =>
      filtered.map((v) => {
        const sub = [v.vendorCode, v.speciality, v.emailAddress].filter(Boolean).join(" \u00b7 ");
        return {
          value: String(v.id),
          label: v.vendorName,
          render: (
            <motion.div
              className="q-opt-customer"
              initial={{ opacity: 0, x: -10 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ amount: 0.5 }}
              transition={{ duration: 0.25, ease: EASE }}
            >
              <div className="min-w-0">
                <div className="q-opt-customer__name">{v.vendorName}</div>
                {sub ? <div className="q-opt-customer__sub">{sub}</div> : null}
              </div>
            </motion.div>
          ),
        };
      }),
    [filtered]
  );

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
      <style>{DIALOG_CSS}</style>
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
              className="flex max-h-[92dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-2xl bg-white shadow-[0_32px_80px_-20px_rgba(60,0,8,0.45)] ring-1 ring-black/5"
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.28, ease: EASE }}
            >
              <div className="relative border-b border-[#F1E4E5] bg-gradient-to-b from-[#FDF3F4] to-white px-5 pb-3 pt-4">
                <button type="button" onClick={onClose} disabled={busy} aria-label="Close"
                  className="absolute right-4 top-4 rounded-full p-1.5 text-gray-400 transition hover:bg-white hover:text-gray-700 active:scale-95 disabled:opacity-40">
                  <X className="h-4 w-4" />
                </button>
                <h2 id="subcontract-title" className="text-[17px] font-bold text-gray-900">Enable Job Subcontracting</h2>
                <p className="mt-1 text-[11px] leading-relaxed text-gray-500">
                  This job will be outsourced to an external vendor. Internal BOM and routing will be hidden.
                </p>
              </div>

              <div className="sub-scroll min-h-0 flex-1 overflow-y-auto scroll-smooth px-5 py-4">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500">Vendor selection</p>
                <div className="sub-vendor">
                  <AnimatedSelect
                    ariaLabel="Vendor"
                    value={vendorId != null ? String(vendorId) : undefined}
                    valueLabel={vendor?.vendorName}
                    options={options}
                    placeholder={loadingVendors ? "Loading vendors..." : "Search vendor"}
                    disabled={busy}
                    searchable
                    filterLocal={false}
                    searchValue={query}
                    onSearchChange={setQuery}
                    onOpenChange={(o) => {
                      // Escape listener ke baad flag update ho
                      window.setTimeout(() => { listOpenRef.current = o; }, 0);
                      if (!o) setQuery("");
                    }}
                    loading={loadingVendors}
                    shimmerOnOpenMs={500}
                    emptyText="No vendor found"
                    itemHeight={42}
                    onChange={(v) => setVendorId(Number(v))}
                  />
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  {vendor && (
                    <motion.div key={vendor.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}
                      className="mt-4 rounded-2xl border border-[#F1E4E5] bg-[#FDFAFA] p-4">
                      <p className="truncate text-xs font-bold text-gray-900">{vendor.vendorName}</p>
                      {details.length ? (
                        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {details.map(({ icon: Icon, label, value }, i) => (
                            <motion.div key={label} className="flex min-w-0 items-start gap-2"
                              initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }}
                              viewport={{ once: true }} transition={{ duration: 0.25, delay: i * 0.04, ease: EASE }}>
                              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A30D19]" />
                              <div className="min-w-0">
                                <dt className="text-[9px] uppercase tracking-wide text-gray-400">{label}</dt>
                                <dd className="break-words text-[10px] font-medium text-gray-800">{value}</dd>
                              </div>
                            </motion.div>
                          ))}
                        </dl>
                      ) : (
                        <p className="mt-2 text-[10px] text-gray-500">No contact details saved for this vendor.</p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[10px] text-amber-800">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  This same job becomes subcontracted (no new job). All remaining operations will be stopped.
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-5 py-3">
                <button type="button" onClick={onClose} disabled={busy}
                  className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-[11px] font-semibold text-gray-700 transition hover:bg-gray-100 active:scale-[0.98] disabled:opacity-50">
                  Cancel
                </button>
                <button type="button" onClick={confirm} disabled={!vendor || busy}
                  className="inline-flex min-w-[170px] items-center justify-center gap-2 rounded-xl bg-[#A30D19] px-4 py-2 text-[11px] font-semibold text-white shadow-md shadow-[#A30D19]/25 transition hover:bg-[#8A0E1A] hover:shadow-lg active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none">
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
