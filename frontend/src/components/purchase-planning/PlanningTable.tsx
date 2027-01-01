import type { MouseEvent, ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { DataTable, type ColumnDef } from "../ui/DataTable";
import { AttachmentPreview } from "../shared/AttachmentPreview";
import { SalesOrderCountBadge } from "./SalesOrderCountBadge";
import { ProcurementBadge } from "./PlanningTypeLegend";
import { getItemPreviewSource } from "../../lib/itemDetailUtils";
import { resolveItemSecondaryDescription } from "../../lib/catalogItemDisplay";
import { openPlanningPurchaseOrderDraft } from "../../lib/planningPurchaseOrderDraft";
import { exportToCsv } from "../../lib/exportCsv";
import type { DemandLine } from "../../types/purchasePlanning.types";
import "./planningTable.css";

type Row = DemandLine & { id: number };

const qty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const soCount = (line: DemandLine) => new Set(line.linkedSalesOrders.map((o) => o.soId)).size;
// Row click se panel khulta hai, is liye buttons ka click yahin rok do
const stop = (e: MouseEvent) => e.stopPropagation();
const muted = (n: number, extra = "") => <span className={n > 0 ? extra : "text-gray-400"}>{qty(n)}</span>;

const PILL = "inline-flex h-6 items-center justify-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold";

function actionCell(line: Row): ReactNode {
  if (line.netRequiredQty <= 0) return <span className={`${PILL} border border-[#86EFAC] bg-[#F0FDF4] text-[#16A34A]`}>Covered</span>;
  if (line.procurementAction === "manufacture")
    return <span className={`${PILL} border border-purple-100 bg-purple-50 text-purple-700`}>Plan production</span>;
  const orders = soCount(line);
  return (
    <button
      type="button"
      onClick={() => openPlanningPurchaseOrderDraft(line)}
      className={`${PILL} cursor-pointer bg-[#A90000] text-white transition-colors hover:bg-[#850000]`}
    >
      {line.isBatchable ? `Batch ${orders} ${orders === 1 ? "order" : "orders"}` : "Create PO"}
    </button>
  );
}

const material: ColumnDef<Row> = {
  header: "Material",
  className: "pp-c-name",
  truncateCell: false,
  sortValue: (l) => l.itemName,
  cell: (line) => {
    const preview = getItemPreviewSource({ itemImage: line.itemImage });
    const description =
      line.itemSubtitle?.trim() ||
      resolveItemSecondaryDescription({ itemName: line.itemName, itemSubtitle: line.itemSubtitle });
    return (
      <div className="flex min-w-0 items-center gap-3">
        <div className="min-w-0">
          <div className="font-semibold break-words">{line.itemName}</div>
          {description ? <div className="text-xs text-gray-500 line-clamp-1">{description}</div> : null}
          {line.needsManualReview ? (
            <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#B45309]">
              <AlertTriangle className="h-3 w-3" />
              Manual review
            </span>
          ) : null}
        </div>
        <div className="fp-thumb flex shrink-0 items-center justify-center overflow-hidden border">
          {preview ? (
            <AttachmentPreview
              path={preview}
              name={line.itemName}
              className="h-full w-full justify-center"
              thumbnailClassName="h-8 w-12 object-contain"
              showName={false}
              showHoverPreview
              compact
            />
          ) : (
            <span className="text-[10px] font-bold uppercase text-gray-400">Img</span>
          )}
        </div>
      </div>
    );
  },
};

const type: ColumnDef<Row> = {
  header: "Type",
  className: "pp-c-type",
  truncateCell: false,
  cell: (l) => <ProcurementBadge action={l.procurementAction} itemType={l.itemType} />,
};
const total: ColumnDef<Row> = { header: "Total Required", sortValue: (l) => l.totalRequiredQty, cell: (l) => qty(l.totalRequiredQty) };
const onHand: ColumnDef<Row> = { header: "On Hand", sortValue: (l) => l.onHandQty, cell: (l) => muted(l.onHandQty) };
const incoming: ColumnDef<Row> = {
  header: "Incoming",
  sortValue: (l) => l.incomingQty,
  cell: (l) => muted(l.incomingQty, "font-semibold text-[#2563EB]"),
};
const net: ColumnDef<Row> = {
  header: "Net Required",
  sortValue: (l) => l.netRequiredQty,
  cell: (l) => muted(l.netRequiredQty, "font-bold text-[#B00000]"),
};
const orders: ColumnDef<Row> = {
  header: "Sales Orders",
  truncateCell: false,
  sortValue: soCount,
  cell: (l) =>
    soCount(l) > 0 ? (
      <div className="w-fit" onClick={stop}>
        <SalesOrderCountBadge count={soCount(l)} orders={l.linkedSalesOrders} />
      </div>
    ) : (
      <span className="text-gray-400">-</span>
    ),
};
const action: ColumnDef<Row> = {
  header: "Action",
  className: "pp-c-action",
  truncateCell: false,
  cell: (l) => (
    <div className="w-fit" onClick={stop}>
      {actionCell(l)}
    </div>
  ),
};

const ALL_COLUMNS = [material, type, total, onHand, incoming, net, orders, action];
// Panel khula ho to sirf zaroori columns, baaki detail panel mein hain
const SPLIT_COLUMNS = [material, net, orders, action];

export function PlanningTable({
  lines,
  selectedId,
  onRowClick,
}: {
  lines: DemandLine[];
  selectedId: number | null;
  onRowClick: (itemId: number) => void;
}) {
  const split = selectedId != null;
  const rows: Row[] = lines.map((line) => ({ ...line, id: line.itemId }));

  return (
    <DataTable<Row>
      visualVariant="catalog-v2"
      compactToolbar={split}
      connectedDetailPanel={split}
      catalogSplitEmbedded
      boxedPagination
      tableLayout="fixed"
      selectable={false}
      title="Materials"
      description={`${rows.length} entries`}
      data={rows}
      columns={split ? SPLIT_COLUMNS : ALL_COLUMNS}
      onRowClick={(row) => onRowClick(row.id)}
      activeRowId={selectedId}
      searchPlaceholder="Search material, SKU, or spec..."
      searchPredicate={(l, term) =>
        `${l.itemName} ${l.itemSubtitle ?? ""} ${l.itemType ?? ""}`.toLowerCase().includes(term.trim().toLowerCase())
      }
      filterOptions={[
        { label: "All Statuses", value: "all" },
        { label: "Needs action", value: "action" },
        { label: "Covered", value: "covered" },
      ]}
      filterPredicate={(l, value) => (value === "action" ? l.netRequiredQty > 0 : l.netRequiredQty <= 0)}
      sortOptions={[
        { label: "Net Required High-Low", value: "recent" },
        { label: "Net Required Low-High", value: "net_asc" },
        { label: "Material A-Z", value: "name" },
      ]}
      sortPredicate={(a, b, value) =>
        value === "name"
          ? a.itemName.localeCompare(b.itemName)
          : (value === "net_asc" ? -1 : 1) * (b.netRequiredQty - a.netRequiredQty)
      }
      disableCsvDatePrompt
      onExport={(data) =>
        exportToCsv(`purchase-planning-${new Date().toISOString().slice(0, 10)}`, data, [
          { header: "Material", value: (l) => l.itemName },
          { header: "Total Required", value: (l) => qty(l.totalRequiredQty) },
          { header: "On Hand", value: (l) => qty(l.onHandQty) },
          { header: "Incoming", value: (l) => qty(l.incomingQty) },
          { header: "Net Required", value: (l) => qty(l.netRequiredQty) },
        ])
      }
    />
  );
}
