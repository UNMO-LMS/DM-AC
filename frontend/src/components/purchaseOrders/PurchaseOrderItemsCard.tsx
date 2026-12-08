import React, { useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";

type Props = {
  title?: string;
  children: React.ReactNode;
  headerActions?: React.ReactNode;
  collapsedSubtitle?: string;
  defaultCollapsed?: boolean;
  expanded?: boolean;
  onExpandedChange?: (open: boolean) => void;
};

export const PurchaseOrderItemsCard: React.FC<Props> = ({
  title = "PO Items",
  children,
  headerActions,
  collapsedSubtitle,
  defaultCollapsed = false,
  expanded,
  onExpandedChange,
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(defaultCollapsed);
  const collapsed = expanded != null ? !expanded : internalCollapsed;

  const setCollapsed = (next: boolean) => {
    if (onExpandedChange) onExpandedChange(!next);
    else setInternalCollapsed(next);
  };

  return (
    <div className="q-quotation-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? `Expand ${title}` : `Collapse ${title}`}
        trailing={headerActions}
      >
        <div className="min-w-0 flex-1">
          <h2 className="q-card-title">{title}</h2>
          {collapsed && collapsedSubtitle ? (
            <p className="text-[11px] text-gray-500 mt-0.5 truncate">{collapsedSubtitle}</p>
          ) : null}
        </div>
      </QuotationCollapsibleCardHeader>
      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">{children}</div>
        </div>
      </div>
    </div>
  );
};