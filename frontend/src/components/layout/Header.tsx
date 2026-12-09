import React, { useEffect, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Search, Bell, Download, UserPlus, Menu } from "lucide-react";
import { api } from "../../lib/api";
import { ProfileDropdown } from "./ProfileDropdown";
import { EmployeeAvatar } from "../shared/EmployeeAvatar";
import { EntityAvatar } from "../shared/EntityAvatar";
import { DashboardGlobalSearch } from "../dashboard/DashboardGlobalSearch";
import { useChatOptional } from "../../contexts/ChatContext";
import { getItemImageSrc, getItemPreviewSource } from "../../lib/itemDetailUtils";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { NotificationDropdownPanel } from "../notifications/NotificationDropdownPanel";
import { openNotificationFromBell, viewAllNotificationsHref } from "../../lib/openNotificationFromBell";
import toast from "react-hot-toast";
import { DashboardReportDownloadButton } from "../reports/DashboardReportDownloadButton";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";

interface HeaderModule {
  parentCrumb: string;
  crumb: string;
  title: string;
  addLabel?: string;
  addPath?: string;
  previewPath: (id: number | string) => string;
  listApi?: string;
  listKey?: string;
  importApi?: string;
  importingLabel?: string;
  emptyLabel: string;
  nameOf: (x: any) => string;
  subOf: (x: any) => string;
  matches: (x: any, s: string) => boolean;
  showImport?: boolean;
  showSearch?: boolean;
  /** How to render the search-result avatar. Defaults to entity (initials / image, never employee presets). */
  avatarKind?: "person" | "entity";
  /** Resolve image URL for this entity (customer photo, item image, vendor logo, etc.). */
  avatarOf?: (x: any) => string | null | undefined;
  /** Secondary line under the title (left side). Defaults to email-ish fields when present. */
  metaOf?: (x: any) => string;
}

function personImage(x: any): string | null {
  const raw = x?.profilePicture || x?.profileImage || x?.avatarUrl || null;
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s || s.toLowerCase() === "null" || s.toLowerCase() === "undefined") return null;
  return s;
}

function HeaderSearchAvatar({ mod, item }: { mod: HeaderModule; item: any }) {
  const name = mod.nameOf(item) || "Unknown";
  const imageUrl = mod.avatarOf?.(item) || null;
  // Employees may store preset as avatarPresetId or avatar_preset_id depending on serializer.
  const presetId =
    item?.avatarPresetId ?? item?.avatar_preset_id ?? item?.avatarPreset ?? null;

  if (mod.avatarKind === "person") {
    return (
      <EmployeeAvatar
        name={name}
        avatarUrl={imageUrl}
        avatarPresetId={presetId != null ? String(presetId) : null}
        size="sm"
      />
    );
  }

  return (
    <EntityAvatar
      name={name}
      imageUrl={imageUrl}
      size="sm"
      shape="circle"
    />
  );
}

function headerSearchStatus(mod: HeaderModule, item: any): { label: string; active: boolean } {
  const raw =
    item?.status ??
    item?.approvalStatus ??
    item?.approval_status ??
    null;
  const value = raw != null ? String(raw).toLowerCase() : "";
  if (!value) {
    // Employees without an explicit status are treated as active accounts in directory search.
    if (mod.emptyLabel === "employees") return { label: "Active", active: true };
    return { label: "Inactive", active: false };
  }
  const active =
    value === "active" ||
    value === "approved" ||
    value === "sent" ||
    value === "answered";
  const label =
    value === "approved"
      ? "Active"
      : value === "blocked"
        ? "Blocked"
        : value === "pending"
          ? "Pending"
          : value === "rejected"
            ? "Rejected"
            : value.charAt(0).toUpperCase() + value.slice(1);
  return { label, active };
}

function headerSearchMeta(mod: HeaderModule, item: any): string {
  if (mod.metaOf) return mod.metaOf(item) || "—";
  return item.emailAddress || item.email || item.customer_email || "—";
}

/** Safe case-insensitive substring match across mixed field types. */
function fieldsMatch(fields: unknown[], s: string): boolean {
  return fields.some((f) => f != null && String(f).toLowerCase().includes(s));
}

const CUSTOMER_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Customers",
  title: "Customer Management",
  addLabel: "Add Customer",
  addPath: "/customers/add",
  previewPath: (id) => `/customers/?preview=${id}`,
  listApi: "/api/customers",
  listKey: "customers",
  importApi: "/api/customers/import",
  importingLabel: "Importing customers...",
  emptyLabel: "customers",
  avatarKind: "entity",
  avatarOf: (c) => personImage(c),
  metaOf: (c) => c.emailAddress || c.phoneNo || "—",
  nameOf: (c) => c.customerName,
  subOf: (c) => c.company || "No company",
  matches: (c, s) =>
    fieldsMatch(
      [c.customerName, c.company, c.phoneNo, c.emailAddress, c.industry, c.paymentTerms, c.shippingMethod, c.status, c.billingAddress],
      s
    ),
};

const VENDOR_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Vendors",
  title: "Vendor Management",
  addLabel: "Add Vendor",
  addPath: "/vendors/add",
  previewPath: (id) => `/vendors/?preview=${id}`,
  listApi: "/api/vendors",
  listKey: "vendors",
  importApi: "/api/vendors/import",
  importingLabel: "Importing vendors...",
  emptyLabel: "vendors",
  avatarKind: "entity",
  avatarOf: (v) => personImage(v),
  metaOf: (v) => v.emailAddress || v.phoneNo || "—",
  nameOf: (v) => v.vendorName,
  subOf: (v) => v.speciality || "No speciality",
  matches: (v, s) =>
    fieldsMatch(
      [v.vendorName, v.vendorCode, v.speciality, v.phoneNo, v.emailAddress, v.paymentTerms, v.shippingMethod, v.status, v.billingAddress],
      s
    ),
};

const QUOTATION_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Quotations",
  title: "Quotation Management",
  addLabel: "Create Quotation",
  addPath: "/quotations/add",
  previewPath: (id) => `/quotations/edit/${id}`,
  listApi: "/api/quotations/all",
  listKey: "quotations",
  emptyLabel: "quotations",
  showImport: false,
  avatarOf: (q) => personImage(q.customer) || personImage(q),
  metaOf: (q) => q.status || "—",
  nameOf: (q) => q.quotation_number || q.quoteNumber || `QT-${q.id}`,
  subOf: (q) => q.customer_name || q.customer?.customerName || "No customer",
  matches: (q, s) =>
    fieldsMatch(
      [q.quotation_number, q.quoteNumber, q.customer_name, q.customer?.customerName, q.status, q._itemSearchText],
      s
    ),
};

const SALES_ORDER_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Sales Orders",
  title: "Sales Order Management",
  addLabel: "Create Sales Order",
  addPath: "/sales-orders/add",
  previewPath: (id) => `/sales-orders/edit/${id}`,
  listApi: "/api/sales-orders/all",
  listKey: "orders",
  emptyLabel: "sales orders",
  showImport: false,
  avatarOf: (o) => personImage(o.customer) || personImage(o),
  metaOf: (o) => o.status || "—",
  nameOf: (o) => o.sales_order_number || `SO-${o.id}`,
  subOf: (o) => o.customer_name || o.customer?.customerName || "No customer",
  matches: (o, s) =>
    fieldsMatch(
      [o.sales_order_number, o.customer_name, o.customer?.customerName, o.customer_email, o.status],
      s
    ),
};

const INVOICE_MODULE: HeaderModule = {
  parentCrumb: "Sales",
  crumb: "Invoices",
  title: "Invoice Management",
  addLabel: "",
  addPath: "",
  previewPath: () => `/invoices`,
  listApi: "/api/invoices",
  listKey: "invoices",
  emptyLabel: "invoices",
  showImport: false,
  showSearch: false,
  avatarOf: (inv) => personImage(inv.customer) || personImage(inv),
  metaOf: (inv) => inv.status || inv.sales_order_number || "—",
  nameOf: (inv) => inv.invoice_number || `INV-${inv.id}`,
  subOf: (inv) => inv.customer_name || "No customer",
  matches: (inv, s) =>
    fieldsMatch([inv.invoice_number, inv.customer_name, inv.sales_order_number, inv.status], s),
};

const PURCHASE_ORDER_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Purchase Orders",
  title: "Purchase Order Management",
  addLabel: "Create Purchase Order",
  addPath: "/purchase-orders/add",
  previewPath: (id) => `/purchase-orders/edit/${id}`,
  listApi: "/api/purchase-order/all",
  listKey: "data",
  emptyLabel: "purchase orders",
  showImport: false,
  avatarOf: (po) => personImage(po.vendor) || personImage(po),
  metaOf: (po) => po.status || "—",
  nameOf: (po) => po.poNumber || `PO-${po.id}`,
  subOf: (po) => po.vendor?.vendorName || "No vendor",
  matches: (po, s) =>
    fieldsMatch([po.poNumber, po.vendor?.vendorName, po.status], s),
};

const RFQ_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "RFQs",
  title: "RFQ Management",
  addLabel: "Create RFQ",
  addPath: "/rfqs/add",
  previewPath: (id) => `/rfqs/edit/${id}`,
  listApi: "/api/purchase-order/rfqs",
  listKey: "rfqs",
  emptyLabel: "RFQs",
  showImport: false,
  avatarOf: (r) =>
    getItemPreviewSource(r) ||
    getItemPreviewSource(r.item) ||
    getItemImageSrc(r.itemImage || r.item?.itemImage) ||
    personImage(r.vendor),
  metaOf: (r) => r.status || r.scope || "—",
  nameOf: (r) => r.rfqNumber || `RFQ#${r.id}`,
  subOf: (r) => r.scope === "item" ? "Item (Make)" : r.scope === "inventory" ? "Inventory (Buy)" : r.scope || "—",
  matches: (r, s) =>
    fieldsMatch([r.rfqNumber, r.scope, r.status, r.subject], s),
};

const GOODS_RECEIVED_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Goods Received",
  title: "Goods Receipt Management",
  addLabel: "Log Goods Receipt",
  addPath: "/goods-received/add",
  previewPath: (id) => `/goods-received/edit/${id}`,
  listApi: "/api/goods-receipts",
  listKey: "data",
  emptyLabel: "goods receipts",
  showImport: false,
  avatarOf: (g) => personImage(g.purchaseOrder?.vendor) || personImage(g.vendor),
  metaOf: (g) => g.status || g.lotNumber || "—",
  nameOf: (g) => g.grnNumber || `GRN#${g.id}`,
  subOf: (g) => g.purchaseOrder?.poNumber || g.purchaseOrder?.vendor?.vendorName || `PO-${g.poId}`,
  matches: (g, s) =>
    fieldsMatch(
      [g.grnNumber, g.lotNumber, g.purchaseOrder?.poNumber, g.purchaseOrder?.vendor?.vendorName, g.status],
      s
    ),
};

const ITEMS_V2_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Items 2",
  title: "Item Management",
  addLabel: "Add Item",
  addPath: "/items-v2?create=1",
  previewPath: (id) => `/items-v2/view/${id}`,
  listApi: "/api/items/all-with-inventory",
  listKey: "items",
  emptyLabel: "items",
  showImport: false,
  avatarOf: (i) => getItemPreviewSource(i) || getItemImageSrc(i.itemImage),
  metaOf: (i) => i.itemId || i.status || "—",
  nameOf: (i) => i.itemName || (i.itemId && !/^IT#?\d+$/i.test(String(i.itemId).trim()) ? i.itemId : null) || "—",
  subOf: (i) => i.item_type || i.itemSubtitle || "—",
  matches: (i, s) =>
    (i.item_type === "Make Sell" ||
      i.item_type === "Make Only" ||
      i.inventory_category === "Assemblies Component") &&
    fieldsMatch([i.itemName, i.itemId, i.itemSubtitle, i.item_type, i.inventory_category, i.status, ...(i.tags || [])], s),
};

const ITEMS_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Items",
  title: "Item Management",
  addLabel: "Add Item",
  addPath: "/items?create=1",
  previewPath: (id) => `/items/view/${id}`,
  listApi: "/api/items/all-with-inventory",
  listKey: "items",
  emptyLabel: "items",
  showImport: false,
  avatarOf: (i) => getItemPreviewSource(i) || getItemImageSrc(i.itemImage),
  metaOf: (i) => i.itemId || i.status || "—",
  nameOf: (i) => i.itemName || (i.itemId && !/^IT#?\d+$/i.test(String(i.itemId).trim()) ? i.itemId : null) || "—",
  subOf: (i) => i.item_type || i.itemSubtitle || "—",
  matches: (i, s) =>
    (i.item_type === "Make Sell" ||
      i.item_type === "Make Only" ||
      i.inventory_category === "Assemblies Component") &&
    fieldsMatch([i.itemName, i.itemId, i.itemSubtitle, i.item_type, i.inventory_category, i.status, ...(i.tags || [])], s),
};

const INVENTORY_V2_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Inventory 2",
  title: "Inventory Management",
  addLabel: "Add Inventory",
  addPath: "/inventory-v2?create=1",
  previewPath: (id) => `/inventory-v2/view/${id}`,
  listApi: "/api/items/all-with-inventory",
  listKey: "items",
  emptyLabel: "inventory",
  showImport: false,
  avatarOf: (i) => getItemPreviewSource(i) || getItemImageSrc(i.itemImage),
  metaOf: (i) => i.itemId || i.location || "—",
  nameOf: (i) => i.itemName || (i.itemId && !/^IT#?\d+$/i.test(String(i.itemId).trim()) ? i.itemId : null) || "—",
  subOf: (i) => `${i.inventory?.quantityOnHand ?? 0} on hand`,
  matches: (i, s) =>
    (i.item_type === "Buy Only" || i.item_type === "Buy Lot Tracked" || i.item_type === "Buy Sell") &&
    fieldsMatch([i.itemName, i.itemId, i.location, i.vendorName, i.item_type], s),
};

const INVENTORY_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Inventory",
  title: "Inventory Management",
  addLabel: "Add Inventory",
  addPath: "/inventory?create=1",
  previewPath: (id) => `/items/view/${id}?from=inventory`,
  listApi: "/api/items/all-with-inventory",
  listKey: "items",
  emptyLabel: "inventory",
  showImport: false,
  avatarOf: (i) => getItemPreviewSource(i) || getItemImageSrc(i.itemImage),
  metaOf: (i) => i.itemId || i.location || "—",
  nameOf: (i) => i.itemName || (i.itemId && !/^IT#?\d+$/i.test(String(i.itemId).trim()) ? i.itemId : null) || "—",
  subOf: (i) => `${i.inventory?.quantityOnHand ?? 0} on hand`,
  matches: (i, s) =>
    (i.item_type === "Buy Only" || i.item_type === "Buy Lot Tracked" || i.item_type === "Buy Sell") &&
    fieldsMatch([i.itemName, i.itemId, i.location, i.vendorName, i.item_type], s),
};

const PURCHASE_PLANNING_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Purchase Planning",
  title: "Purchase Planning",
  addLabel: "",
  addPath: "",
  previewPath: () => "",
  listApi: "/api/purchasing/recommendations",
  listKey: "recommendations",
  emptyLabel: "recommendations",
  showImport: false,
  avatarOf: (p) => getItemImageSrc(p.itemImage || p.item_image),
  metaOf: (p) => p.item_id || "—",
  nameOf: (p) => p.description || p.item_id || `Item ${p.id}`,
  subOf: (p) => p.vendor_name || "Multiple sources",
  matches: (p, s) => fieldsMatch([p.description, p.vendor_name, p.item_id], s),
};

const CONTRACT_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Contracts",
  title: "Contract Review",
  addLabel: "New Contract Review",
  addPath: "/contracts/add",
  previewPath: (id) => `/contracts/view/${id}`,
  listApi: "/api/contracts/all",
  listKey: "contracts",
  emptyLabel: "contract reviews",
  showImport: false,
  avatarOf: (c) => personImage(c.customer) || personImage(c),
  metaOf: (c) => c.status || c.partNo || "—",
  nameOf: (c) => c.contractNo || `CR-${c.id}`,
  subOf: (c) => c.customerName || "No customer",
  matches: (c, s) => fieldsMatch([c.contractNo, c.customerName, c.partNo, c.orderNo, c.status], s),
};

const QUALITY_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Quality Control",
  title: "Quality Control",
  addLabel: "New Inspection",
  addPath: "/quality-control/create",
  previewPath: (id) => `/quality-control/view/${id}`,
  listApi: "/api/quality/inspection/all",
  listKey: "data",
  emptyLabel: "inspections",
  showImport: false,
  avatarOf: (i) =>
    getItemPreviewSource(i) ||
    getItemPreviewSource(i.item) ||
    getItemImageSrc(i.itemImage || i.item?.itemImage),
  metaOf: (i) => i.status || i.itemNumber || "—",
  nameOf: (i) => i.inspectionNumber || `QI-${i.id}`,
  subOf: (i) => i.inspectionType || i.inspectorName || "—",
  matches: (i, s) =>
    fieldsMatch([i.inspectionNumber, i.inspectionType, i.inspectorName, i.itemNumber, i.status], s),
};

const EMPLOYEE_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Employees",
  title: "Employee Directory",
  addLabel: "Add Employee",
  addPath: "event:mrp:open-add-employee",
  previewPath: (id) => `/employees/${id}`,
  listApi: "/api/users/all",
  listKey: "users",
  emptyLabel: "employees",
  showImport: false,
  avatarKind: "person",
  avatarOf: (e) => personImage(e),
  metaOf: (e) => e.email || e.role || "—",
  nameOf: (e) => e.fullName || `User #${e.id}`,
  subOf: (e) => e.designation || e.role || "—",
  matches: (e, s) => fieldsMatch([e.fullName, e.email, e.designation, e.role], s),
};

const CALENDAR_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Calendar",
  title: "Calendar",
  addLabel: "Create Event",
  addPath: "/calendar?create=true",
  previewPath: () => "/calendar",
  listApi: "/api/calendar-events/all",
  listKey: "events",
  emptyLabel: "events",
  showImport: false,
  avatarOf: (e) => personImage(e.assignedUser) || personImage(e),
  metaOf: (e) => e.type || "event",
  nameOf: (e) => e.title || `Event #${e.id}`,
  subOf: (e) => e.type || "event",
  matches: (e, s) => fieldsMatch([e.title, e.description, e.type, e.location], s),
};

const SCHEDULING_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Scheduling",
  title: "Machine Scheduling",
  addLabel: "",
  addPath: "",
  previewPath: () => "/scheduling",
  listApi: "/api/scheduling/assignments/all",
  listKey: "assignments",
  emptyLabel: "assignments",
  showImport: false,
  avatarOf: (a) =>
    getItemPreviewSource(a.item) ||
    getItemPreviewSource({ itemImage: a.item_image }) ||
    getItemImageSrc(a.item?.itemImage || a.item_image) ||
    personImage(a.operator),
  metaOf: (a) => a.operation_name || String(a.job_id || "—"),
  nameOf: (a) => a.item?.item_title || `Assignment #${a.id}`,
  subOf: (a) => a.machine_name || a.operation_name || "—",
  matches: (a, s) =>
    fieldsMatch(
      [a.machine_name, a.item?.item_title, a.operation_name, a.job_id, a.sales_order?.customer_name],
      s
    ),
};

const JOBS_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Jobs",
  title: "Jobs Management",
  addLabel: undefined,
  addPath: undefined,
  previewPath: (id) => `/jobs/edit/${id}`,
  listApi: "/api/jobs/all",
  listKey: "jobs",
  emptyLabel: "jobs",
  showImport: false,
  avatarOf: (j) =>
    getItemPreviewSource(j.catalog_item) ||
    getItemPreviewSource({ itemImage: j.item_image }) ||
    getItemImageSrc(j.item_image || j.itemImage || j.item?.itemImage),
  metaOf: (j) => j.status || j.customer_name || "—",
  nameOf: (j) => j.job_number || `Job #${j.id}`,
  subOf: (j) => j.item_title || j.customer_name || "—",
  matches: (j, s) =>
    fieldsMatch([j.job_number, j.id, j.item_title, j.customer_name, j.sales_order_number, j.status], s),
};

const LOGBOOK_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Visitor Logbook",
  title: "Visitor Logbook",
  addLabel: "New Visitor",
  addPath: "/logbook/add",
  previewPath: (id) => `/logbook/${id}`,
  emptyLabel: "visitors",
  showImport: false,
  showSearch: false,
  nameOf: (v) => v.visitorName || `Visitor #${v.id}`,
  subOf: (v) => v.company || "—",
  matches: (_v, _s) => false,
};

const DASHBOARD_MODULE: HeaderModule = {
  parentCrumb: "System",
  crumb: "Dashboard",
  title: "Dashboard Overview",
  previewPath: () => "#",
  emptyLabel: "",
  showSearch: true,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const INTEGRATIONS_MODULE: HeaderModule = {
  parentCrumb: "Settings",
  crumb: "Integrations",
  title: "Integrations & APIs",
  previewPath: () => "#",
  emptyLabel: "",
  showSearch: false,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const SETUP_MODULE: HeaderModule = {
  parentCrumb: "Settings",
  crumb: "Setup",
  title: "Setup",
  previewPath: () => "#",
  emptyLabel: "",
  showSearch: false,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const PDF_SETUP_MODULE: HeaderModule = {
  parentCrumb: "Settings",
  crumb: "PDF Setup",
  title: "PDF Document Setup & Customizer",
  previewPath: () => "#",
  emptyLabel: "",
  showSearch: false,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const SETTINGS_TAGS_MODULE: HeaderModule = {
  parentCrumb: "Settings",
  crumb: "Workflow Tags",
  title: "Workflow Tag Management",
  previewPath: () => "#",
  emptyLabel: "",
  showSearch: false,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const EMAIL_SETTINGS_MODULE: HeaderModule = {
  parentCrumb: "Settings",
  crumb: "Email Settings",
  title: "Email Settings",
  previewPath: () => "#",
  emptyLabel: "",
  showSearch: false,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const PROFILE_MODULE: HeaderModule = {
  parentCrumb: "Settings",
  crumb: "Profile",
  title: "User Profile",
  previewPath: () => "#",
  emptyLabel: "",
  showSearch: false,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const NOTIFICATIONS_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Notifications",
  title: "Notifications",
  previewPath: () => "#",
  emptyLabel: "notifications",
  showSearch: false,
  showImport: false,
  nameOf: () => "",
  subOf: () => "",
  matches: () => false,
};

const CHAT_MODULE: HeaderModule = {
  parentCrumb: "Dashboard",
  crumb: "Chat",
  title: "Team Chat",
  previewPath: (_id) => `#`,
  listApi: "/api/users/all",
  listKey: "users",
  emptyLabel: "users",
  showSearch: true,
  showImport: false,
  avatarKind: "person",
  avatarOf: (u) => personImage(u),
  metaOf: (u) => u.email || u.role || "—",
  nameOf: (u) => u.fullName || `User #${u.id}`,
  subOf: (u) => u.role || u.designation || "Employee",
  matches: (u, s) => fieldsMatch([u.fullName, u.email, u.role], s),
};

/** Exported for route/header wiring tests (Inventory 1 vs 2 add button). */
export function resolveHeaderModule(pathname: string): HeaderModule {
  if (pathname.startsWith("/chat")) return CHAT_MODULE;
  if (pathname.startsWith("/vendors")) return VENDOR_MODULE;
  if (pathname.startsWith("/quotations")) return QUOTATION_MODULE;
  if (pathname.startsWith("/sales-orders")) return SALES_ORDER_MODULE;
  if (pathname.startsWith("/invoices")) return INVOICE_MODULE;
  if (pathname.startsWith("/purchase-orders")) return PURCHASE_ORDER_MODULE;
  if (pathname.startsWith("/rfqs")) return RFQ_MODULE;
  if (pathname.startsWith("/goods-received")) return GOODS_RECEIVED_MODULE;
  if (pathname.startsWith("/contracts")) return CONTRACT_MODULE;
  if (pathname.startsWith("/quality-control")) return QUALITY_MODULE;
  if (pathname.startsWith("/employees")) return EMPLOYEE_MODULE;
  if (pathname.startsWith("/team")) return EMPLOYEE_MODULE;
  if (pathname.startsWith("/calendar")) return CALENDAR_MODULE;
  if (pathname.startsWith("/scheduling")) return SCHEDULING_MODULE;
  if (pathname.startsWith("/jobs")) return JOBS_MODULE;
  if (pathname.startsWith("/purchase-planning")) return PURCHASE_PLANNING_MODULE;
  if (pathname.startsWith("/inventory-v2")) return INVENTORY_V2_MODULE;
  if (pathname.startsWith("/inventory")) return INVENTORY_MODULE;
  if (pathname.startsWith("/items-v2")) return ITEMS_V2_MODULE;
  if (pathname.startsWith("/items")) return ITEMS_MODULE;
  if (pathname.startsWith("/logbook")) return LOGBOOK_MODULE;
  if (pathname.startsWith("/dashboard")) return DASHBOARD_MODULE;
  if (pathname.startsWith("/integrations")) return INTEGRATIONS_MODULE;
  if (pathname.startsWith("/settings/email-notifications") || pathname.startsWith("/email-notifications")) return EMAIL_SETTINGS_MODULE;
  if (pathname.startsWith("/settings/setup")) return SETUP_MODULE;
  if (pathname.startsWith("/settings/pdf-setup") || pathname.startsWith("/pdf-setup")) return PDF_SETUP_MODULE;
  if (pathname.startsWith("/settings/tags") || pathname.startsWith("/workflow-tags")) return SETTINGS_TAGS_MODULE;
  if (pathname.startsWith("/settings")) return SETTINGS_TAGS_MODULE;
  if (pathname.startsWith("/profile")) return PROFILE_MODULE;
  if (pathname.startsWith("/notifications")) return NOTIFICATIONS_MODULE;
  return CUSTOMER_MODULE;
}

const JOB_COMPLETE_PROMPT_SEEN_KEY = "mrp:job-complete-prompt-seen";

function readSeenJobCompleteIds(): Set<number> {
  if (typeof window === "undefined") return new Set<number>();

  try {
    const raw = window.sessionStorage.getItem(JOB_COMPLETE_PROMPT_SEEN_KEY);
    if (!raw) return new Set<number>();

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set<number>();

    return new Set(parsed.filter((value): value is number => Number.isFinite(Number(value))));
  } catch {
    return new Set<number>();
  }
}

function persistSeenJobCompleteIds(ids: Set<number>) {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(JOB_COMPLETE_PROMPT_SEEN_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage failures so the popup flow still works.
  }
}

export const Header: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const chat = useChatOptional();
  const { user } = useCurrentUser();
  const mod = resolveHeaderModule(location.pathname);

  const isDashboard = location.pathname.startsWith("/dashboard");
  const isJobDetail = /\/jobs\/edit\/\d+/.test(location.pathname);
  const isItemDetail = /\/items\/view\/\d+/.test(location.pathname);
  const pageTitle = isJobDetail ? "Job Details" : isItemDetail ? "Item Details" : mod.title;
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const shownJobCompleteIds = useRef<Set<number>>(readSeenJobCompleteIds());

  const [searchQuery, setSearchQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [allEntities, setAllEntities] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);

  const applyNotifications = (list: any[]) => {
    setNotifications(list);
    for (const n of list) {
      const notificationId = Number(n?.id);
      if (
        n?.meta?.show_popup &&
        n?.meta?.action === "all_operations_complete" &&
        Number.isFinite(notificationId) &&
        !shownJobCompleteIds.current.has(notificationId)
      ) {
        shownJobCompleteIds.current.add(notificationId);
        persistSeenJobCompleteIds(shownJobCompleteIds.current);
        break;
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        // Clear stale results from the previous module immediately.
        setAllEntities([]);
        setSuggestions([]);
        setSearchQuery("");
        setShowSuggestions(false);

        const [notifRes, listRes] = await Promise.all([
          api.get("/api/notifications").catch(() => ({ data: {} })),
          mod.listApi ? api.get(mod.listApi).catch(() => ({ data: {} })) : Promise.resolve({ data: {} }),
        ]);

        if (cancelled) return;

        if (notifRes.data?.notifications) {
          applyNotifications(notifRes.data.notifications);
          setUnreadCount(notifRes.data.unreadCount || 0);
        }
        if (mod.listKey) {
          const raw = listRes.data?.[mod.listKey];
          const list = Array.isArray(raw)
            ? raw
            : Array.isArray(listRes.data?.data)
              ? listRes.data.data
              : [];
          setAllEntities(list);
        }
      } catch (err) {
        console.error("Failed to fetch header data", err);
      }
    };
    fetchData();
    const interval = window.setInterval(() => {
      api
        .get("/api/notifications/unread")
        .then((res) => {
          if (Array.isArray(res.data?.notifications)) {
            setUnreadCount(res.data.unreadCount ?? res.data.notifications.length);
          }
        })
        .catch(() => undefined);
    }, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [mod.listApi, mod.listKey]);

  useEffect(() => {
    if (!isNotifOpen) return;
    api.get("/api/notifications")
      .then((res) => {
        if (res.data?.notifications) {
          applyNotifications(res.data.notifications);
          setUnreadCount(res.data.unreadCount || 0);
        }
      })
      .catch(() => undefined);
  }, [isNotifOpen]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }
    const s = searchQuery.toLowerCase();
    try {
      setSuggestions(allEntities.filter((x) => {
        try {
          return mod.matches(x, s);
        } catch {
          return false;
        }
      }));
    } catch {
      setSuggestions([]);
    }
  }, [searchQuery, allEntities, mod]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
      const target = event.target as Node;
      const inDesktop = Boolean(desktopSearchRef.current?.contains(target));
      const inMobile = Boolean(mobileSearchRef.current?.contains(target));
      if (!inDesktop && !inMobile) {
        setShowSuggestions(false);
        setIsMobileSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isMobileSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isMobileSearchOpen]);

  const handleAdd = () => {
    if (!mod.addPath) return;
    if (mod.addPath.startsWith("event:")) {
      const eventName = mod.addPath.slice("event:".length);
      const onDirectory =
        location.pathname === "/employees" || location.pathname === "/employees/";
      if (onDirectory) {
        window.dispatchEvent(new CustomEvent(eventName));
      } else {
        window.location.href = `/employees?add=1`;
      }
      return;
    }
    if (location.pathname.startsWith("/calendar") || mod.addPath.startsWith("/calendar")) {
      if (location.pathname.startsWith("/calendar")) {
        window.dispatchEvent(new CustomEvent("mrp:open-create-event"));
        return;
      }
    }
    window.location.href = mod.addPath;
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !mod.importApi) return;

    if (!file.name.endsWith('.csv')) {
      toast.error("Please upload a valid CSV file");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      toast.loading(mod.importingLabel || "Importing...", { id: "import-toast" });
      const res = await fetch(mod.importApi, {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      const data = await res.json();
      if (data.success) {
        if (data.count === 0 && data.errors?.length > 0) {
          toast.error(data.message, { id: "import-toast", duration: 5000 });
        } else if (data.errors?.length > 0) {
          // Partial success
          toast.success(data.message, { id: "import-toast", duration: 6000 });
          // Optional: You could log data.errors to console or show them in a modal
          console.warn("Import skipped rows:", data.errors);
        } else {
          toast.success(data.message, { id: "import-toast" });
        }

        setTimeout(() => window.location.reload(), 1500);
      } else {
        toast.error(data.message || "Import failed", { id: "import-toast" });
      }
    } catch (err) {
      console.error("Import error:", err);
      toast.error("An error occurred during import", { id: "import-toast" });
    }

    e.target.value = '';
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post("/api/notifications/mark-all-read", {});
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

  const viewAllHref = viewAllNotificationsHref(user?.role);

  const notificationDropdownPanel =
    isNotifOpen ? (
      <NotificationDropdownPanel
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkAllRead={() => void handleMarkAllRead()}
        onSelect={(notif) =>
          openNotificationFromBell({
            notif,
            userRole: user?.role,
            navigate,
            chat,
            onClose: () => setIsNotifOpen(false),
            setNotifications,
            setUnreadCount,
          })
        }
        onViewAll={() => {
          setIsNotifOpen(false);
          window.location.href = viewAllHref;
        }}
      />
    ) : null;

  const isFullScreen = typeof document !== "undefined" && !!document.fullscreenElement;
  if (isFullScreen) return null;

  return (
    <header className="sticky top-0 left-0 right-0 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 px-3.5 sm:px-6 py-3 shrink-0 bg-white/50 backdrop-blur-lg shadow-[0px_2px_10px_rgba(0,0,0,0.04)] z-50">
      {/* Top Header Row: Title & Mobile Header Controls */}
      <div className="flex items-center justify-between gap-3 w-full sm:w-auto flex-1 min-w-0">
        {/* Left Title Area */}
        <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          {/* Mobile Hamburger Menu Button */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("mrp:open-mobile-sidebar"))}
            className="lg:hidden p-2 rounded-xl text-gray-700 hover:bg-gray-100 hover:text-[#A00000] transition-colors shrink-0 border border-gray-200 shadow-sm bg-white"
            aria-label="Open mobile menu"
          >
            <Menu className="w-5 h-5 stroke-[2.5]" />
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">
              <span>{mod.parentCrumb}</span>
              <span>/</span>
              <span className="text-[#A00000]">{mod.crumb}</span>
            </div>
            <div className="flex items-center gap-3">
              <h1 className="text-[17px] sm:text-[22px] font-bold text-[#0F172A] leading-tight truncate">
                <TextGenerateEffect key={pageTitle} as="span" className="max-w-full truncate align-bottom" staggerDuration={0.07} transition={{ duration: 0.45 }}>{pageTitle}</TextGenerateEffect>
              </h1>
            </div>
          </div>
        </div>

        {/* Right Top Icons (Notifications & Profile on Mobile) */}
        <div className="flex items-center gap-3 shrink-0 sm:hidden">
          {(isDashboard || (mod.showSearch !== false && mod.listApi)) && (
            <button
              type="button"
              onClick={() => {
                setIsMobileSearchOpen((prev) => !prev);
                setShowSuggestions(true);
              }}
              className="p-1 rounded-xl text-gray-700 hover:text-[#A00000] transition-colors shrink-0 border border-gray-200 shadow-sm bg-white"
              aria-label="Open search"
            >
              <Search className="h-6 w-6" strokeWidth={2.5} />
            </button>
          )}
          <DashboardReportDownloadButton />
          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className="relative p-1 text-[#A00000] hover:text-[#8A0E1A] transition-colors flex items-center justify-center"
            >
              <Bell className="h-6 w-6" strokeWidth={2.5} />
              {unreadCount > 0 && (
                <span className="absolute top-0 right-0 flex items-center justify-center h-[16px] min-w-[16px] px-1 rounded-full bg-[#A00000] text-[10px] font-bold text-white ring-2 ring-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Notifications Dropdown */}
            {notificationDropdownPanel}
          </div>

          {/* Profile Dropdown */}
          <div className="pl-1">
            <ProfileDropdown />
          </div>
        </div>
      </div>

      {isDashboard ? (
        <div className={`relative w-full sm:hidden mt-3 ${isMobileSearchOpen ? "block" : "hidden"}`}>
          <DashboardGlobalSearch variant="header" />
        </div>
      ) : (mod.showSearch !== false && mod.listApi) ? (
        <div className={`relative w-full sm:hidden mt-3 ${isMobileSearchOpen ? "block" : "hidden"}`} ref={mobileSearchRef}>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            className="block w-full pl-6 pr-12 py-2.5 bg-white border-none shadow-[0_2px_8px_rgba(0,0,0,0.08)] rounded-full text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200 transition-all"
            placeholder="Search..."
          />
          <div className="absolute inset-y-0 right-0 pr-5 flex items-center pointer-events-none">
            <Search className="h-[18px] w-[18px] text-gray-400" strokeWidth={2.5} />
          </div>
          {showSuggestions && searchQuery.trim().length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="max-h-[320px] overflow-y-auto">
                {suggestions.length > 0 ? (
                  suggestions.map((x: any) => (
                    <button
                      key={x.id}
                      onClick={async () => {
                        setShowSuggestions(false);
                        setSearchQuery("");
                        if (location.pathname.startsWith("/chat") && chat) {
                          await chat.startDirectChat(x.id);
                        } else {
                          window.location.href = mod.previewPath(x.id);
                        }
                      }}
                      className="w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-gray-50 flex items-center gap-3 transition-colors last:border-b-0"
                    >
                      <div className="shrink-0 w-8 h-8 rounded-full overflow-hidden border border-gray-100 bg-gray-100 flex items-center justify-center">
                        <HeaderSearchAvatar mod={mod} item={x} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-center mb-0.5">
                          <span className="font-semibold text-gray-900 text-[13px] truncate">{mod.nameOf(x)}</span>
                          {(() => {
                            const st = headerSearchStatus(mod, x);
                            return (
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wide ml-2 shrink-0 ${st.active ? "bg-[#EAF5F0] text-[#059669]" : "bg-gray-100 text-gray-600"
                                  }`}
                              >
                                {st.label}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="text-[11px] text-gray-500 flex items-center justify-between">
                          <span className="truncate max-w-[60%]">{headerSearchMeta(mod, x)}</span>
                          <span className="truncate text-right">{mod.subOf(x)}</span>
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="px-4 py-6 text-center text-gray-500 text-sm">
                    No {mod.emptyLabel} found matching "{searchQuery}"
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Desktop Search Bar & Desktop Action Controls */}
      <div className="hidden sm:flex items-center gap-2 sm:gap-4 flex-1 min-w-0 max-w-full justify-end">
        {/* Global Search Bar */}
        <div className="relative flex-1 min-w-[140px] md:min-w-[220px] lg:min-w-[280px] max-w-[500px]">
          <DashboardGlobalSearch variant="header" />
        </div>

        {/* Add Entity Button */}
        {mod.addPath && mod.addLabel && (
          <a
            href={mod.addPath}
            className="flex items-center shrink-0 whitespace-nowrap px-6 py-2.5 bg-[#A00000] text-white rounded-full text-[14px] font-semibold hover:bg-[#8A0E1A] transition-colors shadow-[inset_4px_4px_12px_5px_#FF000096]"
            onClick={(e) => {
              e.preventDefault();
              handleAdd();
            }}
          >
            <UserPlus className="w-4 h-4 mr-2" strokeWidth={2.5} />
            <span>{mod.addLabel}</span>
          </a>
        )}

        {/* Import CSV Button */}
        {mod.showImport !== false && mod.importApi && (
          <>
            <input
              type="file"
              accept=".csv"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              onClick={handleImportClick}
              className="flex items-center px-4 py-2 bg-gray-200 rounded-[10px] text-[14px] font-semibold text-gray-700 hover:bg-gray-300 transition-colors"
            >
              <Download className="w-4 h-4 mr-2" strokeWidth={2.5} />
              <span>Import</span>
            </button>
          </>
        )}

        <div className="flex items-center gap-3">
          <DashboardReportDownloadButton />
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className="relative p-1 text-[#A00000] hover:text-[#8A0E1A] transition-colors flex items-center justify-center"
            >
              <Bell className="h-6 w-6" strokeWidth={2.5} />
              {unreadCount > 0 && (
                <span className="absolute top-0 right-0 flex items-center justify-center h-[16px] min-w-[16px] px-1 rounded-full bg-[#A00000] text-[10px] font-bold text-white ring-2 ring-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notificationDropdownPanel}
          </div>

          <div className="pl-1">
            <ProfileDropdown />
          </div>
        </div>
      </div>

      {/* Mobile Action Row (Visible only on < sm when Add or Import exist) */}
      {((mod.addPath && mod.addLabel) || (mod.showImport !== false && mod.importApi)) && (
        <div className="sm:hidden flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          {mod.addPath && mod.addLabel && (
            <a
              href={mod.addPath}
              className="flex items-center justify-center px-4 py-2 bg-[#A00000] text-white rounded-xl text-xs font-bold hover:bg-[#8A0E1A] transition-colors shadow-sm"
              onClick={(e) => {
                e.preventDefault();
                handleAdd();
              }}
            >
              <UserPlus className="w-3.5 h-3.5 mr-1.5" strokeWidth={2.5} />
              <span>{mod.addLabel}</span>
            </a>
          )}

          {mod.showImport !== false && mod.importApi && (
            <>
              <input
                type="file"
                accept=".csv"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                onClick={handleImportClick}
                className="flex items-center justify-center px-3.5 py-2 bg-gray-100 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-200 transition-colors"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" strokeWidth={2.5} />
                <span>Import</span>
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
};
