import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Settings, ShoppingCart, Receipt, Activity as ActivityIcon } from "lucide-react";
import { RecordActivityList } from "../../ui/EditHistoryDropdown";

type TabId = "activity" | "quotations" | "salesOrders" | "jobs" | "purchaseOrders";

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: "activity", label: "Activity Log", icon: ActivityIcon },
  { id: "quotations", label: "Quotations", icon: FileText },
  { id: "salesOrders", label: "Sales Orders", icon: ShoppingCart },
  { id: "jobs", label: "Jobs", icon: Settings },
  { id: "purchaseOrders", label: "Purchase Orders", icon: Receipt },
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

export function CustomerActivityTabs({
  quotationNumber,
  salesOrder,
  jobs,
  purchaseOrders,
  entityType = "quotation",
  entityId,
}: {
  quotationNumber?: string | null;
  salesOrder?: any;
  jobs: { id: number }[];
  purchaseOrders: { id: number; po_number?: string }[];
  entityType?: string;
  entityId?: string | number;
}) {
  const [active, setActive] = useState<TabId>("activity");

  const counts = useMemo(
    () => ({
      activity: null,
      quotations: quotationNumber ? 1 : 0,
      salesOrders: salesOrder ? 1 : 0,
      jobs: jobs.length,
      purchaseOrders: purchaseOrders.length,
    }),
    [quotationNumber, salesOrder, jobs.length, purchaseOrders.length]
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
          {quotationNumber ? (
            <div className="border border-gray-100 rounded-2xl p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-gray-900 truncate">{quotationNumber}</div>
                <div className="text-xs text-gray-500">Current quotation</div>
              </div>
              <span className="text-xs px-3 py-1 rounded-full bg-gray-100 text-gray-600">Open</span>
            </div>
          ) : (
            <Empty text="No quotation context available." />
          )}
        </div>
      )}

      {active === "salesOrders" && (
        <div className="space-y-3">
          {salesOrder ? (
            <a
              href={`/sales-orders/edit/${salesOrder.id}`}
              className="block border border-gray-100 rounded-2xl p-4 hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-gray-900 truncate">
                    {salesOrder.sales_order_number || `SO-${salesOrder.id}`}
                  </div>
                  <div className="text-xs text-gray-500 truncate">Linked sales order</div>
                </div>
                <span className="text-xs px-3 py-1 rounded-full bg-gray-100 text-gray-600">
                  {salesOrder.status || "Active"}
                </span>
              </div>
            </a>
          ) : (
            <Empty text="No sales order linked to this quotation yet." />
          )}
        </div>
      )}

      {active === "jobs" && (
        <div className="space-y-3">
          {jobs.length === 0 ? (
            <Empty text="No jobs linked to this quotation yet." />
          ) : (
            jobs.map((j) => (
              <Link
                key={j.id}
                to={`/jobs/edit/${j.id}`}
                className="block border border-gray-100 rounded-2xl p-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="text-sm font-semibold text-gray-900">Job #{j.id}</div>
                  <span className="text-xs px-3 py-1 rounded-full bg-gray-100 text-gray-600">Open</span>
                </div>
                <div className="text-xs text-gray-500 mt-2">View job details</div>
              </Link>
            ))
          )}
        </div>
      )}

      {active === "purchaseOrders" && (
        <div className="space-y-3">
          {purchaseOrders.length === 0 ? (
            <Empty text="No purchase orders linked to this quotation yet." />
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
                  <span className="text-xs px-3 py-1 rounded-full bg-gray-100 text-gray-600">Open</span>
                </div>
                <div className="text-xs text-gray-500 mt-2">View purchase order details</div>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}

