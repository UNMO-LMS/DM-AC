import React, { useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { PO_REQUIRED_DOC_OPTIONS } from "../../lib/poRequiredDocumentation";

type Props = {
  requiredDocumentation: string[];
  readOnly?: boolean;
  defaultCollapsed?: boolean;
  onChange: (next: string[]) => void;
};

export const PurchaseOrderRequiredDocsCard: React.FC<Props> = ({
  requiredDocumentation,
  readOnly = false,
  defaultCollapsed = true,
  onChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const toggle = (key: string, checked: boolean) => {
    if (readOnly) return;
    onChange(
      checked
        ? [...requiredDocumentation, key]
        : requiredDocumentation.filter((k) => k !== key)
    );
  };

  return (
    <div className="q-quotation-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={
          collapsed ? "Expand Required Documentation" : "Collapse Required Documentation"
        }
      >
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="q-card-title">Required Documentation (per line)</h2>
          {requiredDocumentation.length > 0 ? (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-[#8B0000]">
              {requiredDocumentation.length} selected
            </span>
          ) : null}
        </div>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PO_REQUIRED_DOC_OPTIONS.map((opt) => {
                const checked = requiredDocumentation.includes(opt.key);
                return (
                  <label
                    key={opt.key}
                    className="flex items-start gap-2.5 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-[11px] font-semibold text-gray-800 cursor-pointer hover:border-[#A00000]/40"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[#A00000]"
                      checked={checked}
                      disabled={readOnly}
                      onChange={(e) => toggle(opt.key, e.target.checked)}
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};