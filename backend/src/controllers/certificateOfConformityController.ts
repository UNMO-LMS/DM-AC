import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { CertificateOfConformity, type CocLineSnapshot } from "../entity/CertificateOfConformity";
import { DespatchNote } from "../entity/DespatchNote";
import { Invoice } from "../entity/Invoice";
import { User } from "../entity/User";
import { SalesOrder } from "../entity/SalesOrder";
import {
  formatShipmentIndexSuffix,
  getDespatchNoteItemsSnapshot,
  normalizeSalesOrderDocToken,
  resolveOrderUsesShipmentDocumentSuffix,
} from "../services/salesOrderShipmentService";
import { generateCertificateOfConformityPdf } from "../utils/certificateOfConformityPdf";
import {
  cocNumberPrefix,
  cocSuffixFromDespatchNumber,
  composeCocNumber,
} from "../utils/cocNumber";

function bool(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}

/** COC-SO-0101 or COC-SO-0101-1, COC-SO-0101-2 when partial / multi-shipment. */
export function formatCocNumber(
  soNumber: string,
  orderId: number,
  seq: number,
  useShipmentSuffix = true
): string {
  const token = normalizeSalesOrderDocToken(soNumber, orderId);
  return `COC-${token}${formatShipmentIndexSuffix(seq, useShipmentSuffix)}`;
}

export function formatCocDropdownLabel(
  soNumber: string,
  orderId: number,
  seq: number,
  useShipmentSuffix = true
): string {
  return formatCocNumber(soNumber, orderId, seq, useShipmentSuffix);
}

function shipmentSequence(note: { shipmentSeq?: number | null }, index: number): number {
  const seq = Number(note.shipmentSeq);
  if (Number.isFinite(seq) && seq > 0) return Math.trunc(seq);
  return index + 1;
}

function displayPersonRole(user: { designation?: string | null; role?: string | null } | null): string {
  const title = String(user?.designation || "").trim();
  if (title) return title;
  switch (String(user?.role || "").trim().toLowerCase()) {
    case "director":
      return "Director";
    case "admin":
      return "Admin";
    case "machinist":
      return "Machinist";
    case "accountant":
      return "Accountant";
    default: {
      const role = String(user?.role || "").trim();
      return role ? role.charAt(0).toUpperCase() + role.slice(1) : "";
    }
  }
}

async function loggedInApprover(req: Request): Promise<{ name: string; role: string }> {
  const actorId = Number((req as any).userId);
  if (!actorId) return { name: "", role: "" };
  const user = await AppDataSource.getRepository(User).findOne({
    where: { id: actorId },
    select: ["id", "fullName", "role", "designation"],
  });
  return {
    name: String(user?.fullName || "").trim(),
    role: displayPersonRole(user),
  };
}

function dateOnly(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const dd = String(value.getDate()).padStart(2, "0");
    const mm = String(value.getMonth() + 1).padStart(2, "0");
    return `${value.getFullYear()}-${mm}-${dd}`;
  }
  const raw = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

function formatUkDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const raw = String(value).slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function parseLines(raw: string | null): CocLineSnapshot[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function ensureTable() {
  await AppDataSource.query(`
    CREATE TABLE IF NOT EXISTS certificates_of_conformity (
      id INT NOT NULL AUTO_INCREMENT,
      sales_order_id INT NOT NULL,
      despatch_note_id INT NOT NULL,
      invoice_id INT NULL,
      coc_number VARCHAR(100) NOT NULL,
      customer_name VARCHAR(255) NULL,
      customer_po VARCHAR(255) NULL,
      po_line_no VARCHAR(255) NULL,
      lines_json TEXT NULL,
      deviation_ref VARCHAR(255) NULL,
      deviation_description TEXT NULL,
      material_certification TINYINT(1) NOT NULL DEFAULT 0,
      treatment_cocs TINYINT(1) NOT NULL DEFAULT 0,
      material_allocation TINYINT(1) NOT NULL DEFAULT 0,
      part_identification TINYINT(1) NOT NULL DEFAULT 0,
      inspection_report TINYINT(1) NOT NULL DEFAULT 0,
      testing TINYINT(1) NOT NULL DEFAULT 0,
      qc_role VARCHAR(100) NOT NULL DEFAULT 'Quality Manager',
      qc_name VARCHAR(255) NULL,
      qc_date DATE NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'issued',
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY UQ_COC_DESPATCH_NOTE (despatch_note_id),
      KEY IDX_COC_SALES_ORDER (sales_order_id)
    )
  `);
}

function toDto(row: CertificateOfConformity, despatchNumber?: string | null, invoiceNumber?: string | null) {
  return {
    id: row.id,
    salesOrderId: row.salesOrderId,
    despatchNoteId: row.despatchNoteId,
    despatchNumber: despatchNumber || null,
    invoiceId: row.invoiceId,
    invoiceNumber: invoiceNumber || null,
    cocNumber: row.cocNumber,
    customerName: row.customerName,
    customerPo: row.customerPo,
    poLineNo: row.poLineNo,
    deviationRef: row.deviationRef,
    deviationDescription: row.deviationDescription,
    materialCertification: Boolean(row.materialCertification),
    treatmentCocs: Boolean(row.treatmentCocs),
    materialAllocation: Boolean(row.materialAllocation),
    partIdentification: Boolean(row.partIdentification),
    inspectionReport: Boolean(row.inspectionReport),
    testing: Boolean(row.testing),
    qcRole: row.qcRole,
    qcName: row.qcName,
    qcDate: dateOnly(row.qcDate),
    status: row.status || "issued",
  };
}

export async function listCertificates(req: Request, res: Response) {
  try {
    await ensureTable();
    const salesOrderId = Number(req.params.id);
    const certRepo = AppDataSource.getRepository(CertificateOfConformity);
    const dnRepo = AppDataSource.getRepository(DespatchNote);
    const invRepo = AppDataSource.getRepository(Invoice);

    const [certs, notes, invoices, order, approver] = await Promise.all([
      certRepo.find({ where: { salesOrderId }, order: { id: "ASC" } }),
      dnRepo.find({ where: { salesOrderId }, order: { id: "ASC" } }),
      invRepo.find({ where: { salesOrderId } }),
      AppDataSource.getRepository(SalesOrder).findOne({
        where: { id: salesOrderId },
        select: ["id", "sales_order_number"],
      }),
      loggedInApprover(req),
    ]);
    const soNumber = order?.sales_order_number || `SO-${salesOrderId}`;
    const orderedNotes = [...notes].sort((a, b) => {
      const sa = Number(a.shipmentSeq) || 0;
      const sb = Number(b.shipmentSeq) || 0;
      if (sa !== sb) return sa - sb;
      return a.id - b.id;
    });
    const seqByNote = new Map(orderedNotes.map((n, index) => [n.id, shipmentSequence(n, index)]));
    const dnById = new Map(notes.map((n) => [n.id, n]));
    const invByDn = new Map(invoices.filter((i) => i.despatchNoteId).map((i) => [Number(i.despatchNoteId), i]));
    const covered = new Set(certs.map((c) => c.despatchNoteId));
    const useShipmentSuffix = await resolveOrderUsesShipmentDocumentSuffix(
      AppDataSource.manager,
      salesOrderId,
      order ?? { id: salesOrderId }
    );

    return res.json({
      ok: true,
      approver,
      certificates: certs.map((c) => {
        const dn = dnById.get(c.despatchNoteId);
        const inv = c.invoiceId ? invoices.find((i) => i.id === c.invoiceId) : invByDn.get(c.despatchNoteId);
        return toDto(c, dn?.despatchNumber, inv?.invoiceNumber);
      }),
      eligible: orderedNotes
        .filter((n) => !covered.has(n.id) && invByDn.has(n.id))
        .map((n) => {
          const seq = seqByNote.get(n.id) || 1;
          const prefix = cocNumberPrefix(soNumber, salesOrderId);
          const defaultCocSuffix =
            cocSuffixFromDespatchNumber(n.despatchNumber || "") ||
            (useShipmentSuffix ? formatShipmentIndexSuffix(seq, true) : "");
          return {
            despatchNoteId: n.id,
            despatchNumber: n.despatchNumber,
            invoiceNumber: invByDn.get(n.id)?.invoiceNumber || null,
            shipmentSeq: seq,
            multipleDespatchNotes: useShipmentSuffix,
            useShipmentDocumentSuffix: useShipmentSuffix,
            cocNumberPrefix: prefix,
            defaultCocSuffix,
            cocNumber: composeCocNumber(prefix, defaultCocSuffix),
            dropdownLabel: formatCocDropdownLabel(soNumber, salesOrderId, seq, useShipmentSuffix),
          };
        }),
    });
  } catch (err: any) {
    console.error("[listCertificates]", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to load certificates" });
  }
}

export async function createCertificate(req: Request, res: Response) {
  try {
    await ensureTable();
    const salesOrderId = Number(req.params.id);
    const despatchNoteId = Number(req.body?.despatchNoteId);
    if (!Number.isFinite(despatchNoteId)) {
      return res.status(400).json({ ok: false, message: "Choose a dispatch note." });
    }

    const dnRepo = AppDataSource.getRepository(DespatchNote);
    const dn = await dnRepo.findOne({ where: { id: despatchNoteId, salesOrderId } });
    if (!dn) return res.status(404).json({ ok: false, message: "Dispatch note not found on this sales order." });

    const certRepo = AppDataSource.getRepository(CertificateOfConformity);
    const existing = await certRepo.findOne({ where: { despatchNoteId } });
    if (existing) {
      return res.status(409).json({ ok: false, message: "This dispatch note already has a certificate." });
    }

    const invoice = await AppDataSource.getRepository(Invoice).findOne({ where: { despatchNoteId } });
    if (!invoice) {
      return res.status(422).json({
        ok: false,
        message: "Create the invoice for this dispatch note first. The certificate is optional after that.",
      });
    }
    const order = await AppDataSource.getRepository(SalesOrder).findOne({
      where: { id: salesOrderId },
      select: ["id", "sales_order_number"],
    });
    const soNumber = order?.sales_order_number || `SO-${salesOrderId}`;
    const orderedNotes = [...(await dnRepo.find({ where: { salesOrderId }, order: { id: "ASC" } }))].sort((a, b) => {
      const sa = Number(a.shipmentSeq) || 0;
      const sb = Number(b.shipmentSeq) || 0;
      if (sa !== sb) return sa - sb;
      return a.id - b.id;
    });
    const noteIndex = Math.max(0, orderedNotes.findIndex((n) => n.id === dn.id));
    const seq = shipmentSequence(dn, noteIndex);
    const useShipmentSuffix = await resolveOrderUsesShipmentDocumentSuffix(
      AppDataSource.manager,
      salesOrderId,
      order ?? { id: salesOrderId }
    );
    const prefix = cocNumberPrefix(soNumber, salesOrderId);
    const defaultSuffix =
      cocSuffixFromDespatchNumber(dn.despatchNumber || "") ||
      (useShipmentSuffix ? formatShipmentIndexSuffix(seq, true) : "");
    const cocNumber = composeCocNumber(prefix, defaultSuffix);
    const approver = await loggedInApprover(req);
    const snapshot = (await getDespatchNoteItemsSnapshot(despatchNoteId)) as Array<{
      productCode?: string;
      description?: string;
      poLine?: string | number;
      batchRef?: string;
      quantity?: number;
    }>;
    const lines: CocLineSnapshot[] = snapshot.map((row) => ({
      qty: Number(row.quantity) || 0,
      partNo: String(row.productCode || row.description || "").trim(),
      rev: "",
      batchRef: String(row.batchRef || ""),
      poLine: row.poLine != null ? String(row.poLine) : "",
    }));
    const poLineNo =
      String(req.body?.poLineNo || "").trim() ||
      lines.map((l) => l.poLine).filter(Boolean).join(", ");

    const complianceSelected = [
      req.body?.materialCertification,
      req.body?.treatmentCocs,
      req.body?.materialAllocation,
      req.body?.partIdentification,
      req.body?.inspectionReport,
      req.body?.testing,
    ].some((v) => bool(v));
    if (!complianceSelected) {
      return res.status(400).json({
        ok: false,
        message: "Select at least one Compliance & Traceability control before issuing the certificate.",
      });
    }

    const row = certRepo.create({
      salesOrderId,
      despatchNoteId,
      invoiceId: invoice.id,
      cocNumber,
      customerName: dn.customerName,
      customerPo: dn.customerPo,
      poLineNo: poLineNo || null,
      linesJson: JSON.stringify(lines),
      deviationRef: String(req.body?.deviationRef || "").trim() || null,
      deviationDescription: String(req.body?.deviationDescription || "").trim() || null,
      materialCertification: bool(req.body?.materialCertification),
      treatmentCocs: bool(req.body?.treatmentCocs),
      materialAllocation: bool(req.body?.materialAllocation),
      partIdentification: bool(req.body?.partIdentification),
      inspectionReport: bool(req.body?.inspectionReport),
      testing: bool(req.body?.testing),
      qcRole: approver.role || "Quality Manager",
      qcName: approver.name || null,
      qcDate: String(req.body?.qcDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
      status: "issued",
    });
    await certRepo.save(row);
    return res.json({
      ok: true,
      certificate: toDto(row, dn.despatchNumber, invoice?.invoiceNumber),
    });
  } catch (err: any) {
    console.error("[createCertificate]", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to create certificate" });
  }
}

export async function downloadCertificatePdf(req: Request, res: Response) {
  try {
    await ensureTable();
    const salesOrderId = Number(req.params.id);
    const certId = Number(req.params.certId);
    const row = await AppDataSource.getRepository(CertificateOfConformity).findOne({
      where: { id: certId, salesOrderId },
    });
    if (!row) return res.status(404).json({ ok: false, message: "Certificate not found." });

    let revisionNo: string | null = null;
    let revisionDate: string | null = null;
    if (row.despatchNoteId) {
      const dn = await AppDataSource.getRepository(DespatchNote).findOne({
        where: { id: Number(row.despatchNoteId) },
      });
      if (dn) {
        revisionNo =
          (dn.revisionNo != null && String(dn.revisionNo).trim()) ||
          (dn.version != null ? String(dn.version).padStart(2, "0") : null);
        if (dn.updatedAt) {
          const d = new Date(dn.updatedAt);
          if (!Number.isNaN(d.getTime())) {
            const dd = String(d.getDate()).padStart(2, "0");
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const yy = String(d.getFullYear()).slice(-2);
            revisionDate = `${dd}/${mm}/${yy}`;
          }
        }
      }
    }

    const pdf = await generateCertificateOfConformityPdf({
      cocNumber: row.cocNumber,
      customerName: row.customerName || "",
      customerPo: row.customerPo || "",
      poLineNo: row.poLineNo || "",
      lines: parseLines(row.linesJson),
      deviationRef: row.deviationRef || "",
      deviationDescription: row.deviationDescription || "",
      materialCertification: Boolean(row.materialCertification),
      treatmentCocs: Boolean(row.treatmentCocs),
      materialAllocation: Boolean(row.materialAllocation),
      partIdentification: Boolean(row.partIdentification),
      inspectionReport: Boolean(row.inspectionReport),
      testing: Boolean(row.testing),
      qcRole: row.qcRole || "Quality Manager",
      qcName: row.qcName || "",
      qcDate: formatUkDate(row.qcDate),
      revisionNo,
      revisionDate,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${row.cocNumber}.pdf"`);
    return res.send(pdf);
  } catch (err: any) {
    console.error("[downloadCertificatePdf]", err);
    return res.status(500).json({ ok: false, message: err?.message || "Failed to build certificate PDF" });
  }
}
