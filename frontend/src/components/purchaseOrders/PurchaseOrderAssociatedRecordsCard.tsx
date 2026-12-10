import React, { useMemo } from "react";
import {
  QuotationAssociatedRecordsCard,
  type AssociatedRecordItem,
} from "../quotations/QuotationAssociatedRecordsCard";

const ALLOWED_TYPES = new Set([
  "sales order",
  "purchase order",
  "quotation",
  "dispatch note",
  "invoice no",
  "invoice",
]);

function isAllowedAssociatedType(type: string): boolean {
  const normalized = String(type || "").trim().toLowerCase();
  if (!normalized) return false;
  return ALLOWED_TYPES.has(normalized);
}

type Props = {
  records?: AssociatedRecordItem[];
  quotationId?: number | string;
  refreshKey?: number;
  defaultCollapsed?: boolean;
  headerActions?: React.ReactNode;
  overlayContent?: React.ReactNode;
  onRecordClick?: (item: AssociatedRecordItem) => void;
};

/**
 * Associated records for purchase orders — only Sales Order, Purchase Order, and Quotation.
 */
export const PurchaseOrderAssociatedRecordsCard: React.FC<Props> = ({
  records,
  quotationId,
  refreshKey = 0,
  defaultCollapsed = true,
  headerActions,
  overlayContent,
  onRecordClick,
}) => {
  const hasExternalRecords = records !== undefined;
  const filteredRecords = useMemo(() => {
    if (!records) return [];
    return records.filter((r) => isAllowedAssociatedType(r.type));
  }, [records]);

  return (
    <QuotationAssociatedRecordsCard
      quotationId={hasExternalRecords ? undefined : quotationId}
      records={hasExternalRecords ? filteredRecords : undefined}
      refreshKey={refreshKey}
      defaultCollapsed={defaultCollapsed}
      title="Associated Records"
      headerActions={headerActions}
      overlayContent={overlayContent}
      newBadgeAllRecordTypes
      openRecordLinksInNewTab
      onRecordClick={onRecordClick}
    />
  );
};