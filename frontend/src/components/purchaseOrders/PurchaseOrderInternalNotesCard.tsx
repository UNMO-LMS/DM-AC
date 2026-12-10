import { forwardRef, useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { CommentPanel } from "../ui/CommentPanel";
import type { CommentPanelHandle } from "../ui/CommentPanel/types";
import { QuotationInternalNotesCard } from "../quotations/QuotationInternalNotesCard";

type Props = {
  isEdit: boolean;
  entityId?: number;
  readOnly?: boolean;
  pendingComments?: string[];
  onPendingCommentsChange?: (comments: string[]) => void;
  onCountChange?: (count: number) => void;
};

export const PurchaseOrderInternalNotesCard = forwardRef<CommentPanelHandle, Props>(
  function PurchaseOrderInternalNotesCard(
    {
      isEdit,
      entityId,
      readOnly = false,
      pendingComments,
      onPendingCommentsChange,
      onCountChange,
    },
    ref
  ) {
    const [collapsed, setCollapsed] = useState(false);

    if (isEdit && entityId) {
      return (
        <div className="q-quotation-card" id="posec-comments">
          <QuotationCollapsibleCardHeader
            collapsed={collapsed}
            onToggle={() => setCollapsed(!collapsed)}
            ariaLabel={collapsed ? "Expand Comments" : "Collapse Comments"}
          >
            <h2 className="q-card-title">Comments</h2>
          </QuotationCollapsibleCardHeader>
          <div
            className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
          >
            <div className="q-quotation-card__body-inner">
              <div className="q-quotation-card__body">
                <CommentPanel
                  ref={ref}
                  entityId={entityId}
                  entityType="purchase_order"
                  variant="sidebar"
                  onCountChange={onCountChange}
                />
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div id="posec-comments">
        <QuotationInternalNotesCard
          readOnly={readOnly}
          defaultCollapsed={false}
          pendingComments={pendingComments}
          onPendingCommentsChange={onPendingCommentsChange}
        />
      </div>
    );
  }
);
