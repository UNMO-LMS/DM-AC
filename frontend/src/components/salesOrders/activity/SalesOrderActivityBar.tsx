import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, FileText, Settings, ShoppingCart, Activity as ActivityIcon } from "lucide-react";
import type {
  LinkedPurchaseOrder,
  LinkedQuotationSummary,
  SalesOrderJob,
} from "../../../types/salesOrder.types";
import { JobSourceTypeTag } from "../../jobs/JobSourceTypeTag";
import { RecordActivityList } from "../../ui/EditHistoryDropdown";

type TabId = "activity" | "quotations" | "jobs" | "purchaseOrders";

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: "activity", label: "Activity Log", icon: ActivityIcon },
  { id: "quotations", label: "Quotations", icon: FileText },
  { id: "jobs", label: "Jobs", icon: Settings },
  { id: "purchaseOrders", label: "Purchase Orders", icon: ShoppingCart },
];

function Badge({ active, count }: { active: boolean; count: number | null }) {
  if (count === null) return null;
  return (
    <span
      className={`text-xs px-2 py-0.5 rounded-full ${
        active ? "bg-white/20 text-white" : "bg-gray-200 text-gray-600"
      }`}
    >
      {count}
    </span>
  );
}

function TabButton({
  active,
  onClick,
  label,
  Icon,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  Icon: React.ElementType;
  count: number | null;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
        active ? "text-white" : "text-gray-500 hover:text-gray-700"
      }`}
      style={
        active
          ? {
              background: "linear-gradient(180deg, #A00000 0%, #8A0000 100%)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.15), 0 3px 8px rgba(160,0,0,0.35)",
            }
          : undefined
      }
    >
      <Icon className="w-4 h-4" />
      {label}
      <Badge active={active} count={count} />
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="text-sm text-gray-400 py-8 text-center">{text}</div>;
}

const money = (n: number) =>
  Number(n || 0).toLocaleString("en-GB", { style: "currency", currency: "GBP" });

export function SalesOrderActivityTabs({
  quotations,
  jobs,
  purchaseOrders,
  onAddItemsFromQuotation,
  onLinkQuotation,
  onUnlinkQuotation,
  entityType = "sales_order",
  entityId,
}: {
  quotations: LinkedQuotationSummary[];
  jobs: SalesOrderJob[];
  purchaseOrders: LinkedPurchaseOrder[];
  onAddItemsFromQuotation?: (quotation: LinkedQuotationSummary) => void;
  onLinkQuotation?: () => void;
  onUnlinkQuotation?: (quotation: LinkedQuotationSummary) => void;
  entityType?: string;
  entityId?: string | number;
}) {
  const [active, setActive] = useState<TabId>("activity");

  const counts = useMemo(
    () => ({
      activity: null,
      quotations: quotations.length,
      jobs: jobs.length,
      purchaseOrders: purchaseOrders.length,
    }),
    [quotations.length, jobs.length, purchaseOrders.length]
  );

  return (
    <div className="bg-white rounded-[24px] shadow-sm border border-gray-100 p-4">
      <div className="flex items-center gap-2 bg-gray-50 rounded-full p-1.5 w-fit mb-4 flex-wrap">
        {TABS.map(({ id, label, icon: Icon }) => (
          <TabButton
            key={id}
            active={active === id}
            onClick={() => setActive(id)}
            label={label}
            Icon={Icon}
            count={counts[id]}
          />
        ))}
      </div>

      {active === "activity" && (
        <RecordActivityList entityType={entityType} entityId={entityId} />
      )}

      {active === "quotations" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-gray-500 m-0">
              Multiple quotations can share this sales order. Add remaining lines anytime without
              opening the quotation.
            </p>
            {onLinkQuotation && (
              <button
                type="button"
                onClick={onLinkQuotation}
                className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold bg-[#A00000] text-white hover:bg-[#8A0000]"
              >
                + Link quotation
              </button>
            )}
          </div>

          {quotations.length === 0 ? (
            <Empty text="No quotations linked to this sales order yet." />
          ) : (
            quotations.map((q) => {
              const pending = q.pendingItemCount ?? 0;
              const items = q.items || [];
              return (
                <div
                  key={q.id}
                  className="border border-gray-100 rounded-2xl p-4 hover:bg-gray-50/80 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <Link
                        to={`/quotations/edit/${q.id}`}
                        className="text-sm font-semibold text-gray-900 hover:text-[#A00000] truncate block"
                      >
                        {q.quotation_number || `QT-${q.id}`}
                        {q.isPrimary ? (
                          <span className="ml-2 text-[10px] uppercase tracking-wider text-[#A00000] font-bold">
                            Primary
                          </span>
                        ) : null}
                      </Link>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {q.itemCount ?? items.length} line
                        {(q.itemCount ?? items.length) === 1 ? "" : "s"}
                        {pending > 0
                          ? ` · ${pending} not yet on this sales order`
                          : " · all lines on this sales order"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      <span className="text-xs px-3 py-1 rounded-full bg-gray-100 text-gray-600">
                        {q.status || "Open"}
                      </span>
                      {onAddItemsFromQuotation && pending > 0 && (
                        <button
                          type="button"
                          onClick={() => onAddItemsFromQuotation(q)}
                          className="text-xs font-bold px-3 py-1.5 rounded-full border border-[#A00000] text-[#A00000] hover:bg-[#FDF2F2]"
                        >
                          Add items ({pending})
                        </button>
                      )}
                      {onUnlinkQuotation && (
                        <button
                          type="button"
                          onClick={() => onUnlinkQuotation(q)}
                          className="text-xs font-bold px-3 py-1.5 rounded-full border border-gray-300 text-gray-700 hover:border-red-300 hover:text-red-700 hover:bg-red-50"
                        >
                          Unlink
                        </button>
                      )}
                    </div>
                  </div>

                  {items.length > 0 && (
                    <div className="mt-3 border-t border-gray-100 pt-3 space-y-1.5">
                      {items.map((line) => (
                        <div
                          key={line.id}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <span
                              className={`font-semibold ${
                                line.alreadyOnSo ? "text-gray-700" : "text-gray-900"
                              }`}
                            >
                              {line.item_title}
                            </span>
                            <span className="text-gray-500">
                              {" "}
                              · Qty {line.quantity} · {money(line.price)}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                              line.alreadyOnSo
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {line.alreadyOnSo ? "On SO" : "Not on SO"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {active === "jobs" && (
        <div className="space-y-3">
          {jobs.length === 0 ? (
            <Empty text="No associated jobs yet." />
          ) : (
            jobs.map((j) => (
              <a
                key={j.id}
                href={`/app/jobs/edit/${j.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block border border-gray-100 rounded-2xl p-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <JobSourceTypeTag job={j} />
                      <div className="text-sm font-semibold text-gray-900 truncate">
                        {j.job_number || `Job #${j.id}`}
                      </div>
                    </div>
                    {j.item_title && (
                      <div className="text-xs text-gray-500 truncate mt-1">{j.item_title}</div>
                    )}
                  </div>
                  <span className="text-xs px-3 py-1 rounded-full bg-gray-100 text-gray-600 shrink-0">
                    {j.status || "Open"}
                  </span>
                </div>
              </a>
            ))
          )}
        </div>
      )}

      {active === "purchaseOrders" && (
        <div className="space-y-3">
          {purchaseOrders.length === 0 ? (
            <Empty text="No purchase orders linked yet." />
          ) : (
            purchaseOrders.map((po) => (
              <Link
                key={po.id}
                to={`/purchase-orders/edit/${po.id}`}
                className="block border border-gray-100 rounded-2xl p-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="text-sm font-semibold text-gray-900">
                    {po.po_number || `PO-${po.id}`}
                  </div>
                  <span className="text-xs px-3 py-1 rounded-full bg-gray-100 text-gray-600">
                    {po.status || "Open"}
                  </span>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function SalesOrderActivityBar({
  salesOrderNumber,
  quotations,
  linkedJobs,
  linkedPurchaseOrders,
  onManualLinkJobClick,
  onManualLinkPoClick,
  onLinkQuotation,
  onAddItemsFromQuotation,
  onUnlinkQuotation,
  entityType,
  entityId,
}: {
  salesOrderNumber?: string | null;
  quotations: LinkedQuotationSummary[];
  linkedJobs: SalesOrderJob[];
  linkedPurchaseOrders: LinkedPurchaseOrder[];
  onManualLinkJobClick?: () => void;
  onManualLinkPoClick?: () => void;
  onLinkQuotation?: () => void;
  onAddItemsFromQuotation?: (quotation: LinkedQuotationSummary) => void;
  onUnlinkQuotation?: (quotation: LinkedQuotationSummary) => void;
  entityType?: string;
  entityId?: string | number;
}) {
  const [expanded, setExpanded] = useState(false);

  const quotationLabel = quotations.length
    ? quotations.map((q) => q.quotation_number || `QT-${q.id}`).join(", ")
    : "None";
  const jobsLabel = linkedJobs.length
    ? linkedJobs.map((j) => j.job_number || `#${j.id}`).join(", ")
    : "None";
  const poLabel = linkedPurchaseOrders.length
    ? linkedPurchaseOrders.map((p) => p.po_number || `PO-${p.id}`).join(", ")
    : "None";

  const hasAnything = Boolean(
    quotations.length || linkedJobs.length || linkedPurchaseOrders.length
  );

  const jobsNeedingSubcontractPo = useMemo(
    () =>
      linkedJobs.filter((j) => {
        if (typeof j.needsSubcontractPo === "boolean") {
          return j.needsSubcontractPo;
        }
        const subcontracted =
          j.sourceType === "subcontract_full" || !!j.is_fully_subcontracted;
        if (!subcontracted) return false;
        if (String(j.status || "").toLowerCase().includes("complet")) return false;
        return linkedPurchaseOrders.length === 0;
      }),
    [linkedJobs, linkedPurchaseOrders.length]
  );

  const collapsedText = useMemo(() => {
    if (!hasAnything) return `Sales Order ${salesOrderNumber || ""} · No linkage yet`.trim();
    return `Quotations: ${quotationLabel} | Jobs: ${jobsLabel} | PO(s): ${poLabel}`;
  }, [hasAnything, salesOrderNumber, quotationLabel, jobsLabel, poLabel]);

  return (
    <div className="mb-4">
      {jobsNeedingSubcontractPo.length > 0 && (
        <div className="mb-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm text-purple-950">
          <p className="font-bold text-purple-900">Subcontract purchase order required</p>
          <p className="text-xs text-purple-800 mt-1">
            {jobsNeedingSubcontractPo
              .map((j) => j.job_number || `Job #${j.id}`)
              .join(", ")}{" "}
            {jobsNeedingSubcontractPo.length === 1 ? "is" : "are"} fully subcontracted with no
            linked PO yet. Open the job and create a subcontract purchase order.
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between bg-black/40 border border-gray-700/50 backdrop-blur-md rounded-full px-6 py-3 text-white text-[13px] font-semibold hover:bg-black/55 transition-colors shadow-lg cursor-pointer"
      >
        <span className="truncate">{collapsedText}</span>
        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2">
            {onManualLinkJobClick && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onManualLinkJobClick();
                }}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#3b82f6] hover:bg-[#2563eb] text-white rounded-md text-xs font-bold transition shadow cursor-pointer"
              >
                <span className="text-sm">🔗</span> Link Job
              </div>
            )}
            {onManualLinkPoClick && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onManualLinkPoClick();
                }}
                className="flex items-center gap-1.5 px-3 py-1 bg-[#3b82f6] hover:bg-[#2563eb] text-white rounded-md text-xs font-bold transition shadow cursor-pointer"
              >
                <span className="text-sm">🔗</span> Link PO
              </div>
            )}
          </div>
          <span className="flex items-center gap-2 text-gray-200 text-sm pl-3 border-l border-gray-500/50">
            Activity
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </span>
        </div>
      </button>

      <div
        className="grid transition-[grid-template-rows] duration-300 ease-out"
        style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <div className="pt-4">
            <div className="bg-gradient-to-b from-black/10 to-transparent rounded-[28px] p-3">
              <SalesOrderActivityTabs
                quotations={quotations}
                jobs={linkedJobs}
                purchaseOrders={linkedPurchaseOrders}
                onAddItemsFromQuotation={onAddItemsFromQuotation}
                onLinkQuotation={onLinkQuotation}
                onUnlinkQuotation={onUnlinkQuotation}
                entityType={entityType}
                entityId={entityId}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
