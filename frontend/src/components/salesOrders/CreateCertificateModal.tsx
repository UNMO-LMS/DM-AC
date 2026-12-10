import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Package, X } from "lucide-react";
import toast from "react-hot-toast";
import type { CocEligibleShipment } from "../../api/certificateOfConformityService";
import { cocSuffixFromDespatchNumber, composeCocNumber } from "../../lib/cocNumber";
type Checks = {
  materialCertification: boolean;
  treatmentCocs: boolean;
  materialAllocation: boolean;
  partIdentification: boolean;
  inspectionReport: boolean;
  testing: boolean;
};

const EMPTY_CHECKS: Checks = {
  materialCertification: false,
  treatmentCocs: false,
  materialAllocation: false,
  partIdentification: false,
  inspectionReport: false,
  testing: false,
};

const CHECKS = [
  ["materialCertification", "Material Certification"],
  ["treatmentCocs", "Treatment CoCs"],
  ["materialAllocation", "Material Allocation"],
  ["partIdentification", "Part Identification"],
  ["inspectionReport", "Inspection Report"],
  ["testing", "Testing"],
] as const;

function defaultSuffixForShipment(row: CocEligibleShipment): string {
  if (row.defaultCocSuffix != null && row.defaultCocSuffix !== "") {
    return row.defaultCocSuffix;
  }
  const fromDn = cocSuffixFromDespatchNumber(row.despatchNumber);
  if (fromDn) return fromDn;
  const seq = Number(row.shipmentSeq);
  const usesSuffix = row.useShipmentDocumentSuffix ?? row.multipleDespatchNotes;
  if (usesSuffix && Number.isFinite(seq) && seq >= 1) return `-${seq}`;
  return "";
}

export function CreateCertificateModal({
  open,
  eligible,
  approverName,
  approverRole,
  saving,
  embedded = false,
  onClose,
  onComplete,
}: {
  open: boolean;
  eligible: CocEligibleShipment[];
  approverName: string;
  approverRole: string;
  saving: boolean;
  embedded?: boolean;
  onClose: () => void;
  onComplete: (payload: Checks & {
    despatchNoteId: number;
    qcDate: string;
    cocNumber: string;
  }) => void;
}) {
  const [despatchNoteId, setDespatchNoteId] = useState<number | null>(null);
  const [checks, setChecks] = useState<Checks>(EMPTY_CHECKS);
  const [qcDate, setQcDate] = useState(() => new Date().toISOString().slice(0, 10));

  const eligibleDispatchIds = useMemo(
    () => eligible.map((row) => row.despatchNoteId).join(","),
    [eligible]
  );

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (justOpened) {
      setChecks(EMPTY_CHECKS);
      setQcDate(new Date().toISOString().slice(0, 10));
      const first = eligible[0];
      setDespatchNoteId(first?.despatchNoteId ?? null);
      return;
    }
    setDespatchNoteId((current) => {
      if (current != null && eligible.some((row) => row.despatchNoteId === current)) {
        return current;
      }
      return eligible[0]?.despatchNoteId ?? null;
    });
    // `eligible` read when dispatch id list changes; avoid resetting checks on referential churn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, eligibleDispatchIds]);

  const selected = eligible.find((row) => row.despatchNoteId === despatchNoteId) || eligible[0];

  const cocPrefix = useMemo(() => {
    if (selected?.cocNumberPrefix) return selected.cocNumberPrefix;
    const full = selected?.cocNumber || "";
    const suf = defaultSuffixForShipment(selected || ({} as CocEligibleShipment));
    if (suf && full.endsWith(suf)) return full.slice(0, full.length - suf.length);
    return full;
  }, [selected]);

  const cocSuffix = useMemo(
    () => (selected ? defaultSuffixForShipment(selected) : ""),
    [selected]
  );

  const composedCocNumber = useMemo(
    () => composeCocNumber(cocPrefix, cocSuffix),
    [cocPrefix, cocSuffix]
  );

  const hasComplianceSelection = useMemo(
    () => Object.values(checks).some(Boolean),
    [checks]
  );

  if (!open) return null;

  const toggle = (key: keyof Checks) => setChecks((prev) => ({ ...prev, [key]: !prev[key] }));

  const fieldClass = embedded ? "so-dispatch-field" : "so-coc-stacked-field";
  const labelClass = embedded ? "so-dispatch-field__label" : "so-coc-stacked-field__label";
  const selectClass = embedded ? "so-dispatch-field__input w-full" : "so-coc-stacked-field__select";
  const sectionClass = embedded ? "so-inline-coc-section" : "q-quotation-card q-quotation-card--flush border border-gray-100";

  const formBody = (
    <div className={embedded ? "so-inline-coc-form__body" : "p-5 space-y-4 overflow-y-auto"}>
      {eligible.length === 0 ? (
        <p className="m-0 text-xs text-gray-500">No dispatch notes are ready for a certificate yet.</p>
      ) : (
        <>
          <div className={fieldClass}>
            <span className={labelClass}>CoC number</span>
            <div
              className={embedded ? "so-dispatch-field__value m-0" : "so-coc-stacked-field__value"}
              aria-label="COC number preview"
            >
              <span>{cocPrefix || "—"}</span>
              <span className="text-[#9E0B14]">{cocSuffix || ""}</span>
            </div>
          </div>
          <div className={fieldClass}>
            <label className={labelClass} htmlFor="so-coc-dispatch-select">
              Dispatch note
            </label>
            <select
              id="so-coc-dispatch-select"
              value={selected?.despatchNoteId ?? ""}
              onChange={(e) => setDespatchNoteId(Number(e.target.value))}
              className={selectClass}
              aria-label="Select dispatch note for COC suffix"
            >
              {eligible.map((row) => {
                const suffix = defaultSuffixForShipment(row);
                const dnPart = row.despatchNumber || "Dispatch note";
                const invPart = row.invoiceNumber ? ` · ${row.invoiceNumber}` : "";
                return (
                  <option key={row.despatchNoteId} value={row.despatchNoteId}>
                    {suffix || "—"} · {dnPart}
                    {invPart}
                  </option>
                );
              })}
            </select>
          </div>
        </>
      )}

      <div className={sectionClass}>
        {embedded ? (
          <p className="so-inline-coc-section__title m-0">Compliance &amp; traceability</p>
        ) : (
          <div className="px-3 py-2 border-b border-gray-100 bg-[#FFF1F2]/60">
            <span className="text-[11px] font-bold text-gray-800">Compliance &amp; traceability</span>
          </div>
        )}
        <div
          className={
            embedded
              ? "so-inline-coc-form__checks so-inline-coc-form__checks--embedded"
              : "so-inline-coc-form__checks p-3 grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs text-gray-800"
          }
        >
          {CHECKS.map(([key, label]) => (
            <label key={key} className="so-inline-coc-form__check flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(checks[key])}
                onChange={(e) => {
                  e.stopPropagation();
                  toggle(key);
                }}
                onClick={(e) => e.stopPropagation()}
                className="so-inline-coc-form__checkbox h-3.5 w-3.5 shrink-0 rounded border border-gray-300 accent-[#9E0B14]"
              />
              <span className="so-inline-coc-form__check-label select-none">{label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className={sectionClass}>
        {embedded ? (
          <p className="so-inline-coc-section__title m-0">QC approval</p>
        ) : (
          <div className="px-3 py-2 border-b border-gray-100 bg-[#FFF1F2]/60">
            <span className="text-[11px] font-bold text-gray-800">QC approval</span>
          </div>
        )}
        {embedded ? (
          <div className="so-inline-coc-qc">
            <div className="so-inline-coc-qc__cell">
              <span className="so-inline-coc-qc__label">Role</span>
              <span className="so-inline-coc-qc__value">{approverRole || "—"}</span>
            </div>
            <div className="so-inline-coc-qc__cell">
              <span className="so-inline-coc-qc__label">Name</span>
              <span className="so-inline-coc-qc__value">{approverName || "—"}</span>
            </div>
            <div className="so-inline-coc-qc__cell">
              <label className="so-inline-coc-qc__label" htmlFor="so-coc-qc-date">
                Date
              </label>
              <input
                id="so-coc-qc-date"
                type="date"
                value={qcDate}
                onChange={(e) => setQcDate(e.target.value)}
                className="so-inline-coc-qc__date"
              />
            </div>
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] text-gray-500 border-b border-gray-100">
                <th className="px-3 py-2 font-semibold w-[28%]">Role</th>
                <th className="px-3 py-2 font-semibold">Name</th>
                <th className="px-3 py-2 font-semibold w-[34%]">Date</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-3 py-2.5 text-gray-900">{approverRole || "—"}</td>
                <td className="px-3 py-2.5 text-gray-900">{approverName || "—"}</td>
                <td className="px-3 py-2.5">
                  <input
                    type="date"
                    value={qcDate}
                    onChange={(e) => setQcDate(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 px-2 py-1 text-xs"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  );

  const formFooter = embedded ? (
    <div className="so-inline-coc-form__footer">
      <button type="button" onClick={onClose} className="so-inline-form__cancel">
        Cancel
      </button>
      <button
        type="button"
        disabled={saving || !selected || !composedCocNumber || !hasComplianceSelection}
        onClick={() => {
          if (!selected) return;
          if (!hasComplianceSelection) {
            toast.error("Select at least one compliance & traceability control.");
            return;
          }
          onComplete({
            despatchNoteId: selected.despatchNoteId,
            cocNumber: composedCocNumber,
            ...checks,
            qcDate,
          });
        }}
        className="so-inline-form__submit"
      >
        {saving ? "Saving…" : "Complete"}
      </button>
    </div>
  ) : (
    <div className="flex items-center justify-end pt-1 px-5 pb-5 gap-3">
      <button
        type="button"
        disabled={saving || !selected || !composedCocNumber || !hasComplianceSelection}
        onClick={() => {
          if (!selected) return;
          if (!hasComplianceSelection) {
            toast.error("Select at least one Compliance & Traceability control.");
            return;
          }
          onComplete({
            despatchNoteId: selected.despatchNoteId,
            cocNumber: composedCocNumber,
            ...checks,
            qcDate,
          });
        }}
        className="rounded-full bg-[#9F1239] text-white px-7 py-2.5 text-sm font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
      >
        {saving ? "Saving…" : "Complete"}
      </button>
    </div>
  );

  if (embedded) {
    return (
      <div className="so-inline-coc-form q-quotation-card q-quotation-card--flush">
        <div className="so-inline-form__head so-inline-coc-form__head">
          <h3 className="so-inline-form__title q-card-title-lg m-0">Certificate of conformity</h3>
          <button type="button" onClick={onClose} className="so-inline-form__close" aria-label="Close CoC form">
            <X className="w-4 h-4" />
          </button>
        </div>
        {formBody}
        {formFooter}
      </div>
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/40">
      <div className="w-full max-w-[640px] max-h-[calc(100vh-2rem)] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 shrink-0 bg-gradient-to-r from-[#9F1239] to-[#7F1D1D] text-white px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Package className="w-5 h-5 shrink-0" />
            <h2 className="m-0 text-[16px] font-semibold truncate">Create Certificate of Conformity</h2>
          </div>
          <button type="button" onClick={onClose} className="text-white/90 hover:text-white" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        {formBody}
        {formFooter}
      </div>
    </div>,
    document.body
  );
}