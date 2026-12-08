export interface NotificationItemLike {
  id: number | string;
  message: string;
  createdAt?: string;
  actionUrl?: string;
  isRead?: boolean;
  type?: string;
  meta?: Record<string, unknown> | null;
}

export interface CategoryInfo {
  id: string;
  label: string;
  badge: {
    label: string;
    className: string;
  };
}

export type NotificationPillVariant =
  | "urgency"
  | "sales_order"
  | "purchase_order"
  | "quotation"
  | "dispatch"
  | "job"
  | "contract"
  | "quality"
  | "customer"
  | "vendor"
  | "invoice"
  | "rfq"
  | "goods"
  | "item"
  | "scheduling"
  | "chat"
  | "employee"
  | "general";

export interface NotificationPill {
  label: string;
  variant: NotificationPillVariant;
}

const PILL_CLASS: Record<NotificationPillVariant, string> = {
  urgency: "bg-[#fffbeb] border-[rgba(253,230,138,0.6)] text-[#b45309]",
  sales_order: "bg-[#e9f9ff] border-[rgba(151,191,234,0.46)] text-[#0e57a4]",
  purchase_order: "bg-[#eff6ff] border-[rgba(147,197,253,0.55)] text-[#1d4ed8]",
  quotation: "bg-[#fffbeb] border-[rgba(253,230,138,0.6)] text-[#b45309]",
  dispatch: "bg-[#ecfeff] border-[rgba(103,232,249,0.55)] text-[#0e7490]",
  job: "bg-[rgba(155,242,215,0.2)] border-[rgba(5,150,105,0.29)] text-[#059669]",
  contract: "bg-[#eef2ff] border-[rgba(199,210,254,0.65)] text-[#4338ca]",
  quality: "bg-[#fef2f2] border-[rgba(254,202,202,0.65)] text-[#b91c1c]",
  customer: "bg-[#f0fdfa] border-[rgba(153,246,228,0.65)] text-[#0f766e]",
  vendor: "bg-[#ecfeff] border-[rgba(103,232,249,0.55)] text-[#0e7490]",
  invoice: "bg-[#f5f3ff] border-[rgba(221,214,254,0.65)] text-[#6d28d9]",
  rfq: "bg-[#fff7ed] border-[rgba(254,215,170,0.65)] text-[#c2410c]",
  goods: "bg-[#f7fee7] border-[rgba(190,242,100,0.55)] text-[#4d7c0f]",
  item: "bg-[#fdf2f8] border-[rgba(251,207,232,0.65)] text-[#be185d]",
  scheduling: "bg-[#f0f9ff] border-[rgba(186,230,253,0.65)] text-[#0369a1]",
  chat: "bg-[#fff1f2] border-[rgba(254,205,211,0.65)] text-[#be123c]",
  employee: "bg-[#fdf4ff] border-[rgba(245,208,254,0.65)] text-[#a21caf]",
  general: "bg-[#f8fafc] border-[rgba(226,232,240,0.9)] text-[#475569]",
};

export function notificationPillClassName(variant: NotificationPillVariant): string {
  return PILL_CLASS[variant] ?? PILL_CLASS.general;
}

export function formatNotificationTimeAgo(dateStr?: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function daysUntilDate(iso?: string): number | null {
  if (!iso) return null;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return null;
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.floor((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function urgencyLabelFromDueDate(dueDate?: string): string | null {
  const diff = daysUntilDate(dueDate);
  if (diff == null) return null;
  if (diff < 0) return "Overdue";
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due in 1 day";
  return `Due in ${diff} days`;
}

export function detectNotificationCategory(notif: NotificationItemLike): CategoryInfo {
  const type = (notif.type || "").toLowerCase();
  const message = (notif.message || "").toLowerCase();
  const meta = (notif.meta || {}) as Record<string, unknown>;
  const actionUrl = (notif.actionUrl || "").toLowerCase();
  const entityType = String(meta.entityType || "").toLowerCase();
  const entityName = String(meta.entityName || "").toLowerCase();

  if (
    type.includes("quotation") ||
    entityType.includes("quotation") ||
    entityName.includes("quotation") ||
    meta.quotationId != null ||
    message.includes("quotation") ||
    actionUrl.includes("quotation")
  ) {
    return {
      id: "quotations",
      label: "Quotations",
      badge: { label: "QUOTATION", className: "bg-amber-50 text-amber-700 border-amber-200" },
    };
  }

  if (
    type.includes("despatch") ||
    type.includes("dispatch") ||
    type.includes("delivery_note") ||
    entityType.includes("despatch") ||
    entityType.includes("dispatch") ||
    meta.despatchNoteId != null ||
    message.includes("dispatch note") ||
    message.includes("delivery note") ||
    actionUrl.includes("opendespatchnote")
  ) {
    return {
      id: "dispatch_notes",
      label: "Dispatch Notes",
      badge: { label: "DISPATCH NOTE", className: "bg-cyan-50 text-cyan-700 border-cyan-200" },
    };
  }

  if (
    type.includes("sales_order") ||
    type.includes("salesorder") ||
    type.includes("so_") ||
    type === "sales-order-item-due" ||
    entityType.includes("sales_order") ||
    entityName.includes("sales order") ||
    meta.salesOrderId != null ||
    message.includes("sales order") ||
    message.includes("so-") ||
    actionUrl.includes("sales-order")
  ) {
    return {
      id: "sales_orders",
      label: "Sales Orders",
      badge: { label: "SALES ORDER", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    };
  }

  if (
    type.includes("purchase_order") ||
    type.includes("purchaseorder") ||
    type.includes("po_") ||
    entityType.includes("purchase_order") ||
    entityName.includes("purchase order") ||
    meta.purchaseOrderId != null ||
    message.includes("purchase order") ||
    message.includes("po#") ||
    actionUrl.includes("purchase-order")
  ) {
    return {
      id: "purchase_orders",
      label: "Purchase Orders",
      badge: { label: "PO", className: "bg-blue-50 text-blue-700 border-blue-200" },
    };
  }

  if (
    type.includes("job") ||
    type.includes("task") ||
    type.includes("operation") ||
    entityType.includes("job") ||
    entityName.includes("job") ||
    meta.jobId != null ||
    message.includes("job") ||
    actionUrl.includes("/jobs")
  ) {
    return {
      id: "jobs",
      label: "Jobs",
      badge: { label: "JOB", className: "bg-purple-50 text-purple-700 border-purple-200" },
    };
  }

  if (
    type.includes("contract") ||
    entityType.includes("contract") ||
    entityName.includes("contract") ||
    meta.contractId != null ||
    message.includes("contract") ||
    actionUrl.includes("contract")
  ) {
    return {
      id: "contracts",
      label: "Contracts",
      badge: { label: "CONTRACT", className: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    };
  }

  if (
    type.includes("quality") ||
    type.includes("inspection") ||
    entityType.includes("quality") ||
    entityName.includes("quality") ||
    meta.inspectionId != null ||
    message.includes("quality") ||
    message.includes("inspection") ||
    actionUrl.includes("quality")
  ) {
    return {
      id: "quality_control",
      label: "Quality Control",
      badge: { label: "QUALITY", className: "bg-red-50 text-red-700 border-red-200" },
    };
  }

  if (
    type.includes("customer") ||
    entityType.includes("customer") ||
    entityName.includes("customer") ||
    meta.customerId != null ||
    message.includes("customer") ||
    actionUrl.includes("customer")
  ) {
    return {
      id: "customers",
      label: "Customers",
      badge: { label: "CUSTOMER", className: "bg-teal-50 text-teal-700 border-teal-200" },
    };
  }

  if (
    type.includes("vendor") ||
    entityType.includes("vendor") ||
    entityName.includes("vendor") ||
    meta.vendorId != null ||
    message.includes("vendor") ||
    actionUrl.includes("vendor")
  ) {
    return {
      id: "vendors",
      label: "Vendors",
      badge: { label: "VENDOR", className: "bg-cyan-50 text-cyan-700 border-cyan-200" },
    };
  }

  if (
    type.includes("invoice") ||
    entityType.includes("invoice") ||
    entityName.includes("invoice") ||
    meta.invoiceId != null ||
    message.includes("invoice") ||
    actionUrl.includes("invoice")
  ) {
    return {
      id: "invoices",
      label: "Invoices",
      badge: { label: "INVOICE", className: "bg-violet-50 text-violet-700 border-violet-200" },
    };
  }

  if (
    type.includes("rfq") ||
    entityType.includes("rfq") ||
    entityName.includes("rfq") ||
    meta.rfqId != null ||
    message.includes("rfq") ||
    actionUrl.includes("rfq")
  ) {
    return {
      id: "rfqs",
      label: "RFQs",
      badge: { label: "RFQ", className: "bg-orange-50 text-orange-700 border-orange-200" },
    };
  }

  if (
    type.includes("goods") ||
    type.includes("receipt") ||
    type.includes("grn") ||
    message.includes("goods received") ||
    message.includes("receipt") ||
    actionUrl.includes("goods-received")
  ) {
    return {
      id: "goods_received",
      label: "Goods Received",
      badge: { label: "GOODS", className: "bg-lime-50 text-lime-700 border-lime-200" },
    };
  }

  if (
    type.includes("item") ||
    type.includes("inventory") ||
    entityType.includes("item") ||
    meta.itemId != null ||
    message.includes("item") ||
    message.includes("stock") ||
    actionUrl.includes("item") ||
    actionUrl.includes("inventory")
  ) {
    return {
      id: "items",
      label: "Items & Inventory",
      badge: { label: "ITEM", className: "bg-pink-50 text-pink-700 border-pink-200" },
    };
  }

  if (
    type.includes("schedule") ||
    type.includes("machine") ||
    meta.assignmentId != null ||
    meta.machineId != null ||
    message.includes("schedule") ||
    message.includes("machine") ||
    actionUrl.includes("scheduling")
  ) {
    return {
      id: "scheduling",
      label: "Scheduling",
      badge: { label: "SCHEDULE", className: "bg-sky-50 text-sky-700 border-sky-200" },
    };
  }

  if (
    type.includes("chat") ||
    meta.roomId != null ||
    message.includes("chat") ||
    actionUrl.includes("chat")
  ) {
    return {
      id: "chat",
      label: "Chat",
      badge: { label: "CHAT", className: "bg-rose-50 text-rose-700 border-rose-200" },
    };
  }

  if (
    type.includes("employee") ||
    type.includes("leave") ||
    type.includes("attendance") ||
    meta.absenceId != null ||
    meta.employeeId != null ||
    message.includes("employee") ||
    message.includes("leave")
  ) {
    return {
      id: "employees",
      label: "Employees",
      badge: { label: "EMPLOYEE", className: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200" },
    };
  }

  const label = entityName || (type ? type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "General");
  const badgeLabel = (entityType || type || "GENERAL").toUpperCase().replace(/_/g, " ");
  return {
    id: entityType || type || "general",
    label,
    badge: { label: badgeLabel, className: "bg-gray-50 text-gray-600 border-gray-200" },
  };
}

export function getNotificationPill(notif: NotificationItemLike): NotificationPill {
  const type = (notif.type || "").toLowerCase();
  const meta = (notif.meta || {}) as Record<string, unknown>;
  const cat = detectNotificationCategory(notif);

  if (type === "sales-order-item-due" || type.includes("due")) {
    const due =
      urgencyLabelFromDueDate(String(meta.dueDate || "")) ||
      urgencyLabelFromDueDate(String(meta.shipByDate || "")) ||
      "Due soon";
    return { label: due, variant: "urgency" };
  }

  if (cat.id === "jobs" || type.includes("job") || type.includes("operation") || type.includes("routing")) {
    const jobNum =
      meta.jobNumber ||
      meta.jobNo ||
      (meta.jobId != null ? `# ${meta.jobId}` : null) ||
      (meta.entityName && String(meta.entityName).toLowerCase().includes("job")
        ? String(meta.entityName)
        : null);
    return {
      label: jobNum ? `Job ${jobNum}`.replace("Job Job", "Job") : "Job",
      variant: "job",
    };
  }

  if (cat.id === "sales_orders") return { label: "Sales Order", variant: "sales_order" };
  if (cat.id === "purchase_orders") return { label: "Purchase Order", variant: "purchase_order" };
  if (cat.id === "quotations") return { label: "Quotation", variant: "quotation" };
  if (cat.id === "dispatch_notes") return { label: "Dispatch Note", variant: "dispatch" };
  if (cat.id === "contracts") return { label: "Contract", variant: "contract" };
  if (cat.id === "quality_control") return { label: "Quality", variant: "quality" };
  if (cat.id === "customers") return { label: "Customer", variant: "customer" };
  if (cat.id === "vendors") return { label: "Vendor", variant: "vendor" };
  if (cat.id === "invoices") return { label: "Invoice", variant: "invoice" };
  if (cat.id === "rfqs") return { label: "RFQ", variant: "rfq" };
  if (cat.id === "goods_received") return { label: "Goods Received", variant: "goods" };
  if (cat.id === "items") return { label: "Item", variant: "item" };
  if (cat.id === "scheduling") return { label: "Scheduling", variant: "scheduling" };
  if (cat.id === "chat" || type === "machine_chat") return { label: "Chat", variant: "chat" };
  if (cat.id === "employees" || type === "leave") return { label: "Employee", variant: "employee" };
  if (type === "comment") return { label: "Comment", variant: "general" };
  if (type === "mention") return { label: "Mention", variant: "general" };
  if (type === "your_turn") return { label: "Your turn", variant: "scheduling" };
  if (type === "handoff" || type === "job_handoff") return { label: "Handoff", variant: "job" };
  if (type === "section_ready") return { label: "Section ready", variant: "contract" };
  if (type === "workflow_task") return { label: "Task", variant: "general" };
  if (type === "quality_inspection") return { label: "Quality", variant: "quality" };
  if (type.includes("first_off")) return { label: "First off", variant: "quality" };
  if (type.includes("tool_break")) return { label: "Tool break", variant: "job" };
  if (type.includes("machine_problem")) return { label: "Machine", variant: "job" };
  if (type.startsWith("profile_")) return { label: "Profile", variant: "employee" };
  if (type === "accounting_sync_error") return { label: "Sync error", variant: "urgency" };
  if (type === "system_notice") return { label: "System", variant: "general" };
  if (type === "customer" || type === "vendor") {
    return {
      label: type === "customer" ? "Customer" : "Vendor",
      variant: type === "customer" ? "customer" : "vendor",
    };
  }
  if (type === "next_task_ready" || type === "operation_finished" || type === "setup_complete") {
    return { label: "Job", variant: "job" };
  }
  if (type === "time_appeal") return { label: "Time appeal", variant: "employee" };
  if (type === "job_leave_reroute") return { label: "Scheduling", variant: "scheduling" };
  if (type.includes("document_tag") || type === "tag_violation") return { label: "Workflow tag", variant: "general" };
  if (type === "status_transition") return { label: "Status", variant: "general" };
  if (type.includes("free_issue")) return { label: "Free issue", variant: "item" };

  return { label: cat.label, variant: "general" };
}

/** Backend messages often prefix 🔔 etc.; Figma rows use SI + pill only. Keep ⚠️ / 🛑 unless urgency pill already shows. */
export function stripDecorativeNotificationEmojis(
  html: string,
  options?: { stripUrgencyEmoji?: boolean }
): string {
  if (!html) return html;
  let out = html;
  out = out.replace(
    /^(\s*(?:<[^>]+>\s*)*)((?:🔔|📦|✅|🎉|⏳|📊)\s*)+/u,
    "$1"
  );
  if (options?.stripUrgencyEmoji) {
    out = out.replace(/^(\s*(?:<[^>]+>\s*)*)⚠️\s*/u, "$1");
  }
  return out;
}

export function getNotificationSecondaryLine(notif: NotificationItemLike): string {
  const type = (notif.type || "").toLowerCase();
  const message = (notif.message || "").toLowerCase();

  if (type === "sales-order-item-due" || message.includes("have you completed or progressed")) {
    return "Have you completed or progressed this item?";
  }
  if (type === "comment") return "Open the record to read the new comment.";
  if (type === "mention") return "Open the record to see where you were mentioned.";
  if (type === "your_turn") return "It's your turn to complete the next step.";
  if (type === "handoff" || type === "job_handoff") return "Review the handoff details.";
  if (type === "section_ready") return "Open the contract section to continue.";
  if (type === "workflow_task") return "Open the task to continue.";
  if (type.startsWith("profile_")) return "Review your profile request.";
  if (type === "accounting_sync_error") return "Check accounting integration settings.";
  if (type === "system_notice") return "Review the system message.";
  if (type === "status_transition") return "Open the record to review the status change.";
  if (type.includes("document_tag") || type === "tag_violation") return "Review tagging on this record.";
  if (type === "time_appeal") return "Review the time appeal.";
  if (type === "job_leave_reroute") return "Review scheduling changes on the job.";
  if (type === "quality_inspection") return "Review the quality inspection.";
  if (type.includes("machine_problem")) return "Review the machine issue on the shop floor.";
  if (type === "next_task_ready") return "Open the job to start the next operation.";
  if (type === "operation_finished") return "Review operation completion details.";
  if (type === "machine_chat") return "Open chat to view the message.";
  if (type.includes("invoice")) return "Review the invoice details.";
  if (type.includes("despatch") || type.includes("dispatch")) return "Review the dispatch note.";
  if (type.includes("job") || type.includes("operation")) return "Open the job to take action.";
  if (type === "leave" || type.includes("absence")) return "View your calendar for details.";
  if (type.includes("maintenance")) return "Review machine maintenance details.";
  if (type.includes("first_off")) return "Review first-off inspection status.";
  if (type.includes("tool_break")) return "Review shop-floor tool status.";
  if (type.includes("free_issue")) return "Review material allocation on the job.";

  const afterQuestion = notif.message.split("?").slice(1).join("?").trim();
  if (afterQuestion) return afterQuestion.replace(/<[^>]+>/g, "").trim();

  return "Tap to open the related record.";
}

/** Splits HTML message into Figma-style primary + secondary when the body repeats the prompt. */
export function getNotificationMessageParts(notif: NotificationItemLike): {
  primaryHtml: string;
  secondary: string | null;
} {
  const pill = getNotificationPill(notif);
  const stripUrgencyEmoji = pill.variant === "urgency";

  const finish = (primaryHtml: string, secondary: string | null) => ({
    primaryHtml: stripDecorativeNotificationEmojis(primaryHtml, { stripUrgencyEmoji }),
    secondary,
  });

  const secondary = getNotificationSecondaryLine(notif);
  if (!secondary) return finish(notif.message, null);

  const lower = notif.message.toLowerCase();
  const secLower = secondary.toLowerCase();
  const idx = lower.lastIndexOf(secLower);
  if (idx > 20) {
    return finish(
      notif.message.slice(0, idx).replace(/\s*[.?!]?\s*$/, "."),
      secondary
    );
  }

  const qIdx = lower.lastIndexOf("?");
  if (qIdx > 20 && secondary.includes("?")) {
    const questionStart = lower.lastIndexOf("have you ");
    if (questionStart > 20) {
      return finish(
        notif.message.slice(0, questionStart).replace(/\s*[.?!]?\s*$/, "."),
        secondary
      );
    }
  }

  return finish(notif.message, secondary);
}
