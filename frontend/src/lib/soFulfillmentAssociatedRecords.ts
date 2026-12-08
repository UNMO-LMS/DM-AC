import type { AssociatedRecordItem } from "../components/quotations/QuotationAssociatedRecordsCard";
import type { DespatchNoteData } from "../api/despatchNoteService";
import type { Invoice } from "../types/invoice.types";
import type { CertificateOfConformityDto } from "../api/certificateOfConformityService";

function normalizeFulfillmentStatus(
  raw: string | null | undefined,
  opts?: { forceIssued?: boolean; isDraft?: boolean }
): string {
  if (opts?.isDraft) return "Draft";
  if (opts?.forceIssued) return "Issued";
  const s = String(raw || "").trim().toLowerCase();
  if (!s || s === "draft") return "Draft";
  if (s === "issued" || s === "paid" || s === "sent") return "Issued";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatSoAssocDate(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function buildFulfillmentAssociatedRecords(opts: {
  despatchNotes?: DespatchNoteData[];
  invoices?: Invoice[];
  certificates?: CertificateOfConformityDto[];
  /** When set, only dispatch notes touching these SO line ids. */
  salesOrderItemId?: number | null;
  despatchNoteLineItems?: Record<number, number[]>;
}): AssociatedRecordItem[] {
  const {
    despatchNotes = [],
    invoices = [],
    certificates = [],
    salesOrderItemId = null,
    despatchNoteLineItems = {},
  } = opts;

  let dns = despatchNotes;
  if (salesOrderItemId != null) {
    const lineId = Number(salesOrderItemId);
    dns = dns.filter((dn) => {
      const dnId = Number(dn.id);
      if (!dnId) return false;
      const lines = despatchNoteLineItems[dnId] || [];
      return lines.some((id) => Number(id) === lineId);
    });
  }

  const scopedDnIds = new Set(
    dns.map((dn) => Number(dn.id)).filter((id) => Number.isFinite(id) && id > 0)
  );

  const rows: AssociatedRecordItem[] = [];
  for (const dn of dns) {
    const dnId = Number(dn.id);
    rows.push({
      record: dn.despatchNumber || (dnId ? `DN-${dnId}` : "Dispatch note"),
      type: "Dispatch Note",
      status: normalizeFulfillmentStatus(null, { isDraft: Boolean(dn.isDraft), forceIssued: !dn.isDraft }),
      lastModified: formatSoAssocDate(dn.updatedAt || dn.createdAt),
      createdAt: dn.createdAt || dn.updatedAt || null,
      link: dnId ? `__despatch__:${dnId}` : undefined,
    });
  }

  for (const inv of invoices) {
    if (salesOrderItemId != null) {
      const dnId = Number((inv as { despatch_note_id?: number | null }).despatch_note_id);
      if (!dnId || !scopedDnIds.has(dnId)) continue;
    }
    const invId = Number(inv.id);
    const invStatus = (inv as { status?: string }).status;
    const xeroLinked = Boolean((inv as { xero_linked?: boolean }).xero_linked);
    rows.push({
      record: inv.invoice_number || (invId ? `INV-${invId}` : "Invoice"),
      type: "Invoice",
      status: normalizeFulfillmentStatus(invStatus, {
        forceIssued: String(invStatus || "").toLowerCase() !== "draft" || xeroLinked,
      }),
      lastModified: formatSoAssocDate((inv as { updated_at?: string }).updated_at || inv.created_at),
      createdAt: (inv as { created_at?: string }).created_at || (inv as { updated_at?: string }).updated_at || null,
      link: invId ? `__invoice__:${invId}` : undefined,
    });
  }

  for (const cert of certificates) {
    if (salesOrderItemId != null) {
      const dnId = Number((cert as { despatchNoteId?: number }).despatchNoteId);
      if (!dnId || !scopedDnIds.has(dnId)) continue;
    }
    const certId = Number(cert.id);
    rows.push({
      record: cert.cocNumber || (certId ? `COC-${certId}` : "CoC"),
      type: "CoC",
      status: normalizeFulfillmentStatus(cert.status, { forceIssued: true }),
      lastModified: formatSoAssocDate(cert.qcDate),
      createdAt: cert.qcDate || null,
      link: certId ? `__coc__:${certId}` : undefined,
    });
  }

  return rows;
}

export function mergeAssociatedRecords(
  primary: AssociatedRecordItem[],
  secondary: AssociatedRecordItem[]
): AssociatedRecordItem[] {
  const seen = new Set<string>();
  const merged: AssociatedRecordItem[] = [];
  for (const r of [...primary, ...secondary]) {
    const key = `${r.type}::${r.record}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(r);
  }
  return merged;
}

export async function downloadCocPdf(salesOrderId: number, certId: number, fileName: string) {
  const { certificateOfConformityService } = await import("../api/certificateOfConformityService");
  const blob = await certificateOfConformityService.downloadPdf(salesOrderId, certId);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}