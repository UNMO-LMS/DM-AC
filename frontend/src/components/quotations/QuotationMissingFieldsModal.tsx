import React, { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";

export interface MissingFieldItem {
  key: string;
  label: string;
}

interface QuotationMissingFieldsPanelProps {
  isOpen: boolean;
  missingFields: MissingFieldItem[];
  onOk: () => void;
  onProceedAnyway: () => void;
  onFieldClick?: (field: MissingFieldItem) => void;
}

/**
 * Compact inline actions bar (replaces the blocking modal + long field list).
 * Missing fields are highlighted on the relevant quotation cards instead.
 */
export const QuotationMissingFieldsModal: React.FC<QuotationMissingFieldsPanelProps> = ({
  isOpen,
  missingFields,
  onOk,
  onProceedAnyway,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !panelRef.current) return;
    panelRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isOpen]);

  if (!isOpen || missingFields.length === 0) return null;

  const count = missingFields.length;

  return (
    <div
      ref={panelRef}
      className="q-missing-fields-panel q-missing-fields-panel--compact"
      role="region"
      aria-labelledby="q-missing-fields-title"
    >
      <div className="q-missing-fields-panel__icon" aria-hidden>
        <AlertTriangle className="w-4 h-4 text-[#dc2626]" strokeWidth={2.2} />
      </div>

      <div className="q-missing-fields-panel__body">
        <div className="q-missing-fields-panel__head">
          <h3 id="q-missing-fields-title" className="q-missing-fields-panel__title">
            Complete Required Fields
          </h3>
          <p className="q-missing-fields-panel__subtitle">
            {count} missing field{count === 1 ? "" : "s"} highlighted on the cards below. Complete
            them to proceed, or continue without filling them.
          </p>
        </div>

        <div className="q-missing-fields-panel__actions">
          <button type="button" onClick={onOk} className="q-missing-fields-panel__btn-ok">
            OK
          </button>
          <button
            type="button"
            onClick={onProceedAnyway}
            className="q-missing-fields-panel__btn-proceed"
          >
            Proceed anyway
          </button>
        </div>
      </div>
    </div>
  );
};
