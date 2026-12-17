/** Resolve where a notification click should navigate, based on viewer role. */
export function resolveNotificationHref(
  notif: {
    actionUrl?: string | null;
    type?: string | null;
    message?: string | null;
    meta?: Record<string, unknown> | null;
  },
  role?: string | null
): string | null {
  const meta = notif.meta || {};
  const assignmentId = meta.assignmentId != null ? String(meta.assignmentId) : null;
  const rawActionUrl =
    (typeof notif.actionUrl === "string" && notif.actionUrl) ||
    (typeof meta.actionUrl === "string" && meta.actionUrl) ||
    null;

  if (role === "machinist") {
    if (assignmentId) return `/app/machinist-portal/jobs/${encodeURIComponent(assignmentId)}`;
    if (rawActionUrl && rawActionUrl.includes("machinist-portal")) {
      const clean = rawActionUrl.startsWith("/") ? rawActionUrl : `/${rawActionUrl}`;
      return clean.startsWith("/app") ? clean : `/app${clean}`;
    }
    if (notif.type === "machine_chat" || meta.roomId) return "/app/machinist-portal/chat";
    if (notif.type === "leave" || meta.absenceId != null || meta.leaveId != null) {
      const absId = meta.absenceId || meta.leaveId;
      return absId != null
        ? `/app/machinist-portal/calendar?absenceId=${encodeURIComponent(String(absId))}`
        : "/app/machinist-portal/calendar";
    }
    return "/app/machinist-portal/dashboard";
  }

  const isDeleted =
    meta.action === "deleted" ||
    Boolean(notif.message && /\bdeleted\b/i.test(notif.message));

  const salesOrderIdForLink = meta.salesOrderId ?? meta.entityId;
  const despatchNoteIdForLink =
    meta.despatchNoteId != null && Number.isFinite(Number(meta.despatchNoteId))
      ? Number(meta.despatchNoteId)
      : null;
  const shouldOpenDespatchNoteOnSo =
    despatchNoteIdForLink != null &&
    despatchNoteIdForLink > 0 &&
    salesOrderIdForLink != null &&
    (meta.openDespatchNote === true ||
      meta.action === "dispatch_note_created" ||
      notif.type === "despatch_note" ||
      notif.type === "dispatch_note");

  if (!isDeleted && shouldOpenDespatchNoteOnSo) {
    return `/app/sales-orders/edit/${encodeURIComponent(String(salesOrderIdForLink))}?openDespatchNote=${encodeURIComponent(String(despatchNoteIdForLink))}`;
  }

  const invoiceIdForLink =
    meta.invoiceId != null && Number.isFinite(Number(meta.invoiceId)) ? Number(meta.invoiceId) : null;
  const shouldOpenInvoiceOnSo =
    invoiceIdForLink != null &&
    invoiceIdForLink > 0 &&
    salesOrderIdForLink != null &&
    (meta.openInvoice === true ||
      meta.action === "invoice_raised" ||
      notif.type === "sales_invoice");

  if (!isDeleted && shouldOpenInvoiceOnSo) {
    return `/app/sales-orders/edit/${encodeURIComponent(String(salesOrderIdForLink))}?openInvoice=${encodeURIComponent(String(invoiceIdForLink))}`;
  }

  const formatAppUrl = (path: string): string => {
    if (!path) return "/app/dashboard";
    if (path.startsWith("/app/")) return path;
    if (path.startsWith("/app?")) return path;
    if (path.startsWith("/")) return `/app${path}`;
    return `/app/${path}`;
  };

  // 1. Try parsing rawActionUrl if provided
  if (rawActionUrl) {
    try {
      const dummyUrl = new URL(rawActionUrl, "http://localhost");
      const params: Record<string, string> = {};
      dummyUrl.searchParams.forEach((val, key) => {
        params[key] = val;
      });
      const viewParam = params.view || "";
      const idParam =
        params.id ||
        params.purchaseOrderId ||
        params.salesOrderId ||
        params.quotationId ||
        params.jobId ||
        params.itemId ||
        params.contractId ||
        params.customerId ||
        params.inspectionId ||
        params.absenceId ||
        params.eventId;

      if (viewParam) {
        if (viewParam.includes("purchase-order") || viewParam.includes("create-purchase-order")) {
          return isDeleted ? "/app/purchase-orders" : (idParam ? `/app/purchase-orders/edit/${encodeURIComponent(idParam)}` : "/app/purchase-orders");
        }
        if (viewParam.includes("sales-order") || viewParam.includes("create-sales-order")) {
          return isDeleted ? "/app/sales-orders" : (idParam ? `/app/sales-orders/edit/${encodeURIComponent(idParam)}` : "/app/sales-orders");
        }
        if (viewParam.includes("quotation") || viewParam.includes("create-quotation")) {
          return isDeleted ? "/app/quotations" : (idParam ? `/app/quotations/edit/${encodeURIComponent(idParam)}` : "/app/quotations");
        }
        if (viewParam.includes("edit-job") || viewParam.includes("job-detail") || viewParam.includes("jobs")) {
          return isDeleted ? "/app/jobs" : (idParam ? `/app/jobs/edit/${encodeURIComponent(idParam)}` : "/app/jobs");
        }
        if (viewParam.includes("item-detail") || viewParam.includes("items")) {
          return isDeleted ? "/app/items" : (idParam ? `/app/items/view/${encodeURIComponent(idParam)}` : "/app/items");
        }
        if (viewParam.includes("contract")) {
          return isDeleted ? "/app/contracts" : (idParam ? `/app/contracts/view/${encodeURIComponent(idParam)}` : "/app/contracts");
        }
        if (viewParam.includes("customer")) {
          return isDeleted ? "/app/customers" : (idParam ? `/app/customers/edit/${encodeURIComponent(idParam)}` : "/app/customers");
        }
        if (viewParam.includes("quality")) {
          return isDeleted ? "/app/quality-control" : (idParam ? `/app/quality-control/view/${encodeURIComponent(idParam)}` : "/app/quality-control");
        }
        if (viewParam.includes("calendar")) {
          return idParam ? `/app/calendar?absenceId=${encodeURIComponent(idParam)}` : "/app/calendar";
        }
        if (viewParam.includes("scheduling")) return "/app/scheduling";
        if (viewParam.includes("chat")) return "/app/chat";
      }

      if (!rawActionUrl.includes("index.html") && !rawActionUrl.includes("?view=")) {
        return formatAppUrl(rawActionUrl);
      }
    } catch {
      if (!rawActionUrl.includes("index.html") && !rawActionUrl.includes("?view=")) {
        return formatAppUrl(rawActionUrl);
      }
    }
  }

  // 2. Inspect meta entity IDs and types
  const entityType = String(meta.entityType || notif.type || "").toLowerCase();

  if (
    entityType.includes("purchase_order") ||
    entityType.includes("purchaseorder") ||
    meta.purchaseOrderId != null ||
    meta.poId != null ||
    meta.source === "purchase_order"
  ) {
    const poId = meta.purchaseOrderId ?? meta.poId ?? meta.entityId;
    return isDeleted ? "/app/purchase-orders" : (poId ? `/app/purchase-orders/edit/${encodeURIComponent(String(poId))}` : "/app/purchase-orders");
  }

  if (
    entityType.includes("sales_order") ||
    entityType.includes("salesorder") ||
    meta.salesOrderId != null ||
    meta.source === "sales_order"
  ) {
    const soId = meta.salesOrderId ?? meta.entityId;
    if (!isDeleted && soId && invoiceIdForLink && invoiceIdForLink > 0 && shouldOpenInvoiceOnSo) {
      return `/app/sales-orders/edit/${encodeURIComponent(String(soId))}?openInvoice=${encodeURIComponent(String(invoiceIdForLink))}`;
    }
    return isDeleted ? "/app/sales-orders" : (soId ? `/app/sales-orders/edit/${encodeURIComponent(String(soId))}` : "/app/sales-orders");
  }

  if (entityType.includes("quotation") || meta.quotationId != null || meta.source === "quotation") {
    const qId = meta.quotationId ?? meta.entityId;
    return isDeleted ? "/app/quotations" : (qId ? `/app/quotations/edit/${encodeURIComponent(String(qId))}` : "/app/quotations");
  }

  if (entityType.includes("job") || meta.jobId != null) {
    const jobId = meta.jobId || meta.entityId;
    return isDeleted ? "/app/jobs" : (jobId ? `/app/jobs/edit/${encodeURIComponent(String(jobId))}` : "/app/jobs");
  }

  if (entityType.includes("customer") || meta.customerId != null) {
    const cId = meta.customerId || meta.entityId;
    return isDeleted ? "/app/customers" : (cId ? `/app/customers/edit/${encodeURIComponent(String(cId))}` : "/app/customers");
  }

  if (entityType.includes("vendor_nda") || notif.type === "vendor_nda" || meta.vendorId != null) {
    const vId = meta.vendorId ?? meta.entityId;
    if (vId != null && Number.isFinite(Number(vId))) {
      if (meta.action === "nda_submitted") {
        return `/app/vendors/edit/${encodeURIComponent(String(vId))}/nda-review`;
      }
      return `/app/vendors/edit/${encodeURIComponent(String(vId))}`;
    }
  }

  if (entityType.includes("contract") || meta.contractId != null) {
    const ctId = meta.contractId || meta.entityId;
    return isDeleted ? "/app/contracts" : (ctId ? `/app/contracts/view/${encodeURIComponent(String(ctId))}` : "/app/contracts");
  }

  if (entityType.includes("item") || meta.itemId != null) {
    const itemId = meta.itemId || meta.entityId;
    return isDeleted ? "/app/items" : (itemId ? `/app/items/view/${encodeURIComponent(String(itemId))}` : "/app/items");
  }

  if (entityType.includes("quality") || meta.inspectionId != null) {
    const insId = meta.inspectionId || meta.entityId;
    return isDeleted ? "/app/quality-control" : (insId ? `/app/quality-control/view/${encodeURIComponent(String(insId))}` : "/app/quality-control");
  }

  if (
    entityType.includes("leave") ||
    entityType.includes("absence") ||
    entityType.includes("holiday") ||
    meta.absenceId != null ||
    meta.leaveId != null
  ) {
    const absId = meta.absenceId || meta.leaveId;
    if (absId) {
      return `/app/calendar?absenceId=${encodeURIComponent(String(absId))}`;
    }
    return "/app/calendar";
  }

  if (
    entityType.includes("calendar") ||
    entityType.includes("event") ||
    meta.eventId != null
  ) {
    const evId = meta.eventId || meta.entityId;
    if (evId) {
      return `/app/calendar?event=${encodeURIComponent(String(evId))}`;
    }
    return "/app/calendar";
  }

  if (
    entityType.includes("employee") ||
    entityType.includes("attendance") ||
    meta.employeeId != null ||
    meta.userId != null ||
    meta.attendanceId != null
  ) {
    const empId = meta.employeeId || meta.userId;
    if (empId) return `/app/employees/${encodeURIComponent(String(empId))}`;
    return "/app/employees/attendance";
  }

  if (meta.assignmentId) {
    return "/app/scheduling";
  }

  if (meta.roomId || entityType.includes("chat")) {
    return "/app/chat";
  }

  // 3. Fallback: Check message string patterns if meta had no specific entity ID
  const msg = (notif.message || "").toLowerCase();
  const idFromMsg = (patterns: RegExp[]) => {
    for (const re of patterns) {
      const m = msg.match(re);
      if (m?.[1] && /^\d+$/.test(m[1])) return m[1];
    }
    return null;
  };
  if (msg.includes("purchase order") || msg.includes("po#")) {
    const poId =
      meta.purchaseOrderId ?? meta.poId ?? meta.entityId ?? idFromMsg([/purchase order\s+#?(\d+)/i, /purchase order\s+(\d+)/i, /po#?\s*(\d+)/i]);
    return poId ? `/app/purchase-orders/edit/${encodeURIComponent(String(poId))}` : "/app/purchase-orders";
  }
  if (msg.includes("sales order") || msg.includes("so-")) {
    const soId =
      meta.salesOrderId ?? meta.entityId ?? idFromMsg([/sales order\s+#?(\d+)/i, /sales order\s+(\d+)/i, /so-?\s*(\d+)/i]);
    return soId ? `/app/sales-orders/edit/${encodeURIComponent(String(soId))}` : "/app/sales-orders";
  }
  if (msg.includes("quotation") || msg.includes("qt-")) {
    const qId =
      meta.quotationId ?? meta.entityId ?? idFromMsg([/quotation\s+#?(\d+)/i, /quotation\s+(\d+)/i, /qt-?\s*(\d+)/i]);
    return qId ? `/app/quotations/edit/${encodeURIComponent(String(qId))}` : "/app/quotations";
  }
  if (msg.includes("job")) {
    return "/app/jobs";
  }
  if (msg.includes("customer")) {
    return "/app/customers";
  }

  const vendorId = meta.vendorId != null ? Number(meta.vendorId) : null;
  if (
    (notif.type === "vendor_nda" || msg.includes("nda submitted") || msg.includes("nda for")) &&
    vendorId != null &&
    Number.isFinite(vendorId) &&
    vendorId > 0
  ) {
    if (meta.action === "nda_submitted") {
      return `/app/vendors/edit/${vendorId}/nda-review`;
    }
    return `/app/vendors/edit/${vendorId}`;
  }
  if (
    msg.includes("holiday") ||
    msg.includes("leave") ||
    msg.includes("absence") ||
    msg.includes("vacation") ||
    msg.includes("time off") ||
    msg.includes("time-off")
  ) {
    return "/app/calendar";
  }
  if (
    msg.includes("attendance") ||
    msg.includes("clock-in") ||
    msg.includes("clock in") ||
    msg.includes("clocked in") ||
    msg.includes("clock out")
  ) {
    return "/app/employees/attendance";
  }
  if (msg.includes("employee")) {
    return "/app/employees";
  }

  return "/app/dashboard";
}
