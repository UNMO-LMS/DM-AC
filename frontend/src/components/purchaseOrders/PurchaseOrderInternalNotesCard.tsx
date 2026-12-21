import { forwardRef, useState } from "react";
import { QuotationCollapsibleCardHeader } from "../quotations/QuotationCollapsibleCardHeader";
import { CommentPanel } from "../ui/CommentPanel";
import type { CommentPanelHandle } from "../ui/CommentPanel/types";

type Props = {
  isEdit: boolean;
  entityId?: number;
  readOnly?: boolean;
  pendingComments?: string[];
  onPendingCommentsChange?: (comments: string[]) => void;
  pendingReactions?: Record<number, string>;
  onPendingReactionsChange?: (reactions: Record<number, string>) => void;
  pendingFiles?: Record<number, File>;
  onPendingFilesChange?: (files: Record<number, File>) => void;
  onCountChange?: (count: number) => void;
};

/** Quotation / Sales Order jaisa Comments card (richSidebar) - create (draft) aur edit dono mein. */
export const PurchaseOrderInternalNotesCard = forwardRef<CommentPanelHandle, Props>(
  function PurchaseOrderInternalNotesCard(
    {
      isEdit,
      entityId,
      readOnly = false,
      pendingComments,
      onPendingCommentsChange,
      pendingReactions,
      onPendingReactionsChange,
      pendingFiles,
      onPendingFilesChange,
      onCountChange,
    },
    ref
  ) {
    const [collapsed, setCollapsed] = useState(false);
    const saved = Boolean(isEdit && entityId);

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
                entityId={saved ? Number(entityId) : 0}
                entityType="purchase_order"
                variant="sidebar"
                readOnly={readOnly}
                draftMode={!saved}
                draftComments={pendingComments}
                onDraftCommentsChange={onPendingCommentsChange}
                draftReactions={pendingReactions}
                onDraftReactionsChange={onPendingReactionsChange}
                draftFiles={pendingFiles}
                onDraftFilesChange={onPendingFilesChange}
                richSidebar
                onCountChange={onCountChange}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }
);