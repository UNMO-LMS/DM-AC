import React, { useEffect, useMemo, useState } from "react";
import { ItemTabSkeleton } from "./ItemTabSkeleton";
import { Link } from "react-router-dom";
import { FileText, Download, Filter, Search, ChevronDown, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { BoxedPager } from "../../ui/pagination";
import { itemService } from "../../../api/itemService";
import { formatItemCurrency, formatItemDate, itemStatusColor } from "../../../lib/itemDetailUtils";
import { exportToCsv } from "../../../lib/exportCsv";
import { bucketOf } from "../../../hooks/useSalesOrders";
import type { CatalogItem } from "../../../types/item.types";
import { FileUpload } from "../../forms/FileUpload";
import type { AttachedFile } from "../../forms/FileUpload";
import toast from "react-hot-toast";

interface Props {
  item: CatalogItem;
}

export { ItemDetailBomTab } from "./ItemDetailBomTab";
export { ItemDetailRoutingTab } from "./ItemDetailRoutingTab";

const ORDER_COLUMNS: { key: keyof OrderRow; label: string; right?: boolean }[] = [
  { key: "number", label: "Order #" },
  { key: "party", label: "Party" },
  { key: "status", label: "Status" },
  { key: "sortDate", label: "Order Date" },
  { key: "sortDelivery", label: "Delivery" },
  { key: "qty", label: "Qty", right: true },
  { key: "reservedQty", label: "Reserved Qty", right: true },
  { key: "sortLine", label: "Line Total", right: true },
  { key: "sortTotal", label: "Order Total", right: true },
];

type OrderRow = {
  id: number;
  number: string;
  party: string;
  status: string;
  rawStatus?: string;
  date: string;
  delivery: string;
  qty: number;
  reservedQty?: number;
  lineTotal: string;
  orderTotal: string;
  link: string;
  sortDate: number;
  sortDelivery: number;
  sortLine: number;
  sortTotal: number;
};

export const ItemDetailSalesTab: React.FC<Props> = ({ item }) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await itemService.getSalesOrders(item.id);
        if (!cancelled) setOrders(data);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  if (loading) return <Loading />;

  const rows: OrderRow[] = orders.map((o) => ({
    id: o.salesOrderItemId || o.id,
    number: o.salesOrderNumber || `SO-${o.id}`,
    party: o.customerName,
    status: o.displayStatus || o.status,
    rawStatus: o.status,
    date: formatItemDate(o.orderDate),
    delivery: formatItemDate(o.deliveryDate),
    qty: o.itemQuantity,
    reservedQty: o.reservedQuantity ?? 0,
    lineTotal: formatItemCurrency(o.itemTotal),
    orderTotal: formatItemCurrency(o.orderTotal),
    link: `/sales-orders/edit/${o.id}`,
    sortDate: new Date(o.orderDate || 0).getTime() || 0,
    sortDelivery: new Date(o.deliveryDate || 0).getTime() || 0,
    sortLine: Number(o.itemTotal ?? 0),
    sortTotal: Number(o.orderTotal ?? 0),
  }));

  return (
    <OrderTable
      title="Sales Orders"
      subtitle="Sales orders linked to this item."
      emptyTitle="No sales orders"
      emptySubtitle="No sales orders found for this item."
      rows={rows}
      exportName={`item-${item.id}-sales`}
      showToolbar
    />
  );
};

export const ItemDetailPurchasingTab: React.FC<Props> = ({ item }) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await itemService.getPurchaseOrders(item.id);
        if (!cancelled) setOrders(data);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  if (loading) return <Loading />;
  if (!orders.length) return <EmptyState title="No purchase orders" subtitle="No purchase orders found for this item." />;

  return (
    <OrderTable
      title={`Purchase Orders (${orders.length})`}
      rows={orders.map((o) => ({
        id: o.id,
        number: o.poNumber || `PO-${o.id}`,
        party: o.vendorName,
        status: o.status,
        date: formatItemDate(o.orderDate || o.createdDate),
        delivery: formatItemDate(o.expectedReceiveDate || o.deliveryDate),
        qty: o.itemQuantity ?? o.orderQuantity,
        lineTotal: formatItemCurrency(o.itemTotal ?? o.lineTotal),
        orderTotal: formatItemCurrency(o.orderTotal ?? o.totalAmount),
        link: `/purchase-orders/edit/${o.id}`,
        sortDate: new Date(o.orderDate || o.createdDate || 0).getTime() || 0,
        sortDelivery: new Date(o.expectedReceiveDate || o.deliveryDate || 0).getTime() || 0,
        sortLine: Number(o.itemTotal ?? o.lineTotal ?? 0),
        sortTotal: Number(o.orderTotal ?? o.totalAmount ?? 0),
      }))}
    />
  );
};

const OrderTable = ({
  title,
  subtitle,
  emptyTitle,
  emptySubtitle,
  rows,
  exportName,
  showToolbar = false,
}: {
  title: string;
  subtitle?: string;
  emptyTitle?: string;
  emptySubtitle?: string;
  rows: OrderRow[];
  exportName?: string;
  showToolbar?: boolean;
}) => {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);

  const statusOptions = [
    { value: "all", label: "All Statuses" },
    { value: "pending", label: "Pending" },
    { value: "reserved", label: "Reserved" },
    { value: "inProgress", label: "In Progress" },
    { value: "shipped", label: "Shipped" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
  ];

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  /** Prefer fulfillment display status so Reserved/Shipped are not folded into In Progress/Completed. */
  const orderBucket = (r: OrderRow) => {
    const display = String(r.status || "").trim().toLowerCase();
    if (["shipped", "delivered", "deliver"].includes(display)) return "shipped";
    if (display === "reserved") return "reserved";
    return bucketOf(r.rawStatus || r.status);
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && orderBucket(r) !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return [r.number, r.party, r.status, r.date, r.delivery]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [rows, search, statusFilter]);

  const [sort, setSort] = useState<{ key: keyof OrderRow; asc: boolean } | null>(null);
  const [pageSize, setPageSize] = useState(10);

  // sort na chuna ho to server wali tarteeb rehti hai
  const sorted = sort
    ? [...filtered].sort((a, b) => {
        const x = a[sort.key] ?? "";
        const y = b[sort.key] ?? "";
        const result =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
        return sort.asc ? result : -result;
      })
    : filtered;

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const pageRows = sorted.slice(start, start + pageSize);
  const from = sorted.length === 0 ? 0 : start + 1;
  const to = start + pageRows.length;
  // zyada pages hon to sirf current ke aas paas 5 number
  const firstPage = Math.max(1, Math.min(safePage - 2, totalPages - 4));
  const pageItems = Array.from({ length: Math.min(5, totalPages) }, (_, i) => ({ label: firstPage + i, targetPage: firstPage + i }));
  const cell = (key: keyof OrderRow, extra = "") =>
    `border-r border-slate-200 last:border-r-0 px-4 py-3 ${sort?.key === key ? "bg-[#A00000]/[0.05]" : ""} ${extra}`;

  const handleExport = () => {
    if (!filtered.length) {
      toast.error("No rows to export");
      return;
    }
    exportToCsv(exportName || "orders", filtered, [
      { header: "Order #", value: (r) => r.number },
      { header: "Party", value: (r) => r.party || "" },
      { header: "Status", value: (r) => r.status || "" },
      { header: "Order Date", value: (r) => r.date },
      { header: "Delivery", value: (r) => r.delivery },
      { header: "Qty", value: (r) => r.qty ?? 0 },
      { header: "Reserved Qty", value: (r) => r.reservedQty ?? 0 },
      { header: "Line Total", value: (r) => r.lineTotal },
      { header: "Order Total", value: (r) => r.orderTotal },
    ]);
    toast.success(`Exported ${filtered.length} order(s)`);
  };

  if (!rows.length && emptyTitle) {
    return <EmptyState title={emptyTitle} subtitle={emptySubtitle || ""} />;
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col min-h-[300px]">
      {showToolbar && (
        <>
          <div className="px-3.5 py-2.5 min-h-[57px] flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-[rgba(160,0,0,0.12)] bg-[linear-gradient(90deg,rgba(160,0,0,0.09)_0%,rgba(160,0,0,0.03)_100%)]">
            <div className="flex items-center gap-2">
              <h3 className="text-[16px] leading-6 font-semibold text-[#0F172A]">{title}</h3>
              {subtitle ? (
                <span className="group relative inline-flex">
                  <button
                    type="button"
                    aria-label={`About ${title}`}
                    aria-describedby="orders-info"
                    className="flex size-5 items-center justify-center rounded-full border border-[#A00000]/40 bg-white font-serif text-xs font-bold italic text-[#A00000] hover:bg-[#A00000] hover:text-white focus-visible:ring-2 focus-visible:ring-[#A00000]/30"
                  >
                    i
                  </button>
                  <span
                    id="orders-info"
                    role="tooltip"
                    className="pointer-events-none invisible absolute left-1/2 top-full z-20 mt-2 w-60 -translate-x-1/2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-normal leading-5 text-white opacity-0 shadow-lg transition-opacity duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
                  >
                    {subtitle}
                  </span>
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFilterOpen((o) => !o)}
                  className="flex items-center gap-2 px-4 py-1.5 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <Filter className="w-4 h-4" />
                  {statusFilter === "all"
                    ? "Filter"
                    : statusOptions.find((o) => o.value === statusFilter)?.label || statusFilter}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${filterOpen ? "rotate-180" : ""}`} />
                </button>
                {filterOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-100 rounded-xl shadow-lg z-20 overflow-hidden max-h-64 overflow-y-auto">
                    {statusOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setStatusFilter(opt.value);
                          setFilterOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 text-sm border-b border-gray-50 last:border-0 hover:bg-gray-50 ${
                          statusFilter === opt.value
                            ? "text-[#A00000] font-bold bg-red-50/50"
                            : "text-gray-700"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center gap-2 px-4 py-1.5 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-lg hover:bg-gray-50 transition-colors"
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>
          </div>
          <div className="px-3.5 py-2.5 border-b border-[#CBD5E1]">
            <div className="relative w-full max-w-md">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Quick Search"
                className="block w-full pl-3 pr-10 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#A00000]/15 focus:border-[#A00000] bg-white"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-gray-400" />
              </div>
            </div>
          </div>
        </>
      )}
        {!showToolbar && (
          <div className="px-6 py-4 border-b border-gray-100">
            <h3 className="text-lg font-semibold text-[#1F192F]">{title}</h3>
          </div>
        )}
        <div className="ledger-scroll overflow-x-auto min-w-0 max-w-full">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-slate-50 border-b border-[#CBD5E1]">
              <tr>
                {ORDER_COLUMNS.map(({ key, label, right }) => {
                  const active = sort?.key === key;
                  const Icon = !active ? ArrowUpDown : sort?.asc ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={key}
                      aria-sort={active ? (sort?.asc ? "ascending" : "descending") : "none"}
                      className={`border-r border-slate-200 last:border-r-0 p-0 ${active ? "bg-[#A00000]/10 shadow-[inset_0_-2px_0_#A00000]" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSort({ key, asc: active ? !sort?.asc : true });
                          setPage(1);
                        }}
                        className={`flex w-full items-center gap-1.5 whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase hover:text-[#A00000] ${
                          right ? "justify-end" : "justify-start"
                        } ${active ? "text-[#A00000]" : "text-slate-500"}`}
                      >
                        {label}
                        <Icon className={`size-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-gray-500">
                    No matching orders.
                  </td>
                </tr>
              ) : (
                pageRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 cursor-pointer">
                    <td className={cell("number")}>
                      <Link to={r.link} className="font-semibold text-[#1F192F] hover:text-[#BF0B1B]">
                        {r.number}
                      </Link>
                    </td>
                    <td className={cell("party", "whitespace-nowrap")}>{r.party || "—"}</td>
                    <td className={cell("status")}>
                      <span
                        className="px-2 py-1 rounded text-xs font-medium text-white"
                        style={{ background: itemStatusColor(r.status) }}
                      >
                        {r.status || "Pending"}
                      </span>
                    </td>
                    <td className={cell("sortDate", "text-gray-600")}>{r.date}</td>
                    <td className={cell("sortDelivery", "text-gray-600")}>{r.delivery}</td>
                    <td className={cell("qty", "text-right tabular-nums")}>{r.qty ?? 0}</td>
                    <td className={cell("reservedQty", "text-right font-bold text-amber-700 tabular-nums")}>{r.reservedQty ?? 0}</td>
                    <td className={cell("sortLine", "text-right font-semibold tabular-nums")}>{r.lineTotal}</td>
                    <td className={cell("sortTotal", "text-right font-semibold tabular-nums")}>{r.orderTotal}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 bg-white rounded-b-xl px-6 py-3 md:flex-row">
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <span>
              Showing {from}-{to} of {filtered.length} Orders
            </span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-sm"
            >
              {[10, 25, 50].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>
          <BoxedPager page={safePage} total={totalPages} items={pageItems} onPage={setPage} />
        </div>
    </div>
  );
};

export const ItemDetailCertificationsTab: React.FC<Props> = ({ item }) => {
  const [certs, setCerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await itemService.getConsolidatedCertifications(item.id);
        const list = data?.certifications ?? data?.items ?? (Array.isArray(data) ? data : []);
        if (!cancelled) setCerts(list);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [notes, setNotes] = useState("");

  const handleUpload = async () => {
    if (!files.length) return;
    setUploading(true);
    try {
      for (const f of files) {
        await itemService.uploadCertification(item.id, f.file, notes);
      }
      toast.success("Certifications uploaded successfully");
      setFiles([]);
      setNotes("");
      const data = await itemService.getConsolidatedCertifications(item.id);
      setCerts(data?.certifications ?? data?.items ?? (Array.isArray(data) ? data : []));
    } catch (err: any) {
      toast.error(err.message || "Failed to upload");
    } finally {
      setUploading(false);
    }
  };

  if (loading) return <Loading tab="certifications" />;

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-[#1F192F]">Certifications ({certs.length})</h3>
        </div>
        {!certs.length ? (
          <EmptyState title="No certifications" subtitle="No certification documents linked to this item." />
        ) : (
          <ul className="divide-y divide-gray-100">
            {certs.map((c: any, i: number) => (
              <li key={i} className="px-6 py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {(c.url || c.path) && /\.(jpg|jpeg|png|gif|webp)$/i.test(c.url || c.path) ? (
                    <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden shrink-0 border border-gray-200">
                      <img src={`/${(c.url || c.path).replace(/^\//, "")}`} alt="preview" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 border border-gray-200">
                      <FileText className="w-5 h-5 text-gray-400" />
                    </div>
                  )}
                  <div>
                    <div className="font-medium text-gray-900">{c.name || c.title || c.type || `Certification ${i + 1}`}</div>
                    {c.notes && <p className="text-xs text-gray-500 mt-1">{c.notes}</p>}
                  </div>
                </div>
                {c.url || c.path ? (
                  <a
                    href={`/${(c.url || c.path).replace(/^\//, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold text-[#BF0B1B] hover:underline"
                  >
                    View
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h4 className="text-sm font-semibold text-gray-900 mb-4">Upload New Certification</h4>
        <FileUpload
          files={files}
          onFilesSelect={(newFiles) => setFiles([...files, ...newFiles])}
          onFileRemove={(index) => setFiles(files.filter((_, i) => i !== index))}
        />
        {files.length > 0 && (
          <div className="mt-4 flex flex-col gap-3">
            <input
              type="text"
              placeholder="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
            <button
              type="button"
              onClick={handleUpload}
              disabled={uploading}
              className="px-4 py-2 bg-[#A00000] text-white rounded-lg text-sm font-semibold hover:bg-[#8A0E1A] disabled:opacity-50"
            >
              {uploading ? "Uploading..." : "Upload Certification"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const Loading = ({ tab = "sales" }: { tab?: string }) => <ItemTabSkeleton tab={tab} />;

const EmptyState = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
    <h3 className="text-base font-semibold text-gray-700 mb-2">{title}</h3>
    <p className="text-sm text-gray-500">{subtitle}</p>
  </div>
);
