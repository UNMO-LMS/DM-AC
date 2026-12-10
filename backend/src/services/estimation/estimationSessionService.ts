import fs from "fs";
import path from "path";
import { AppDataSource } from "../../config/data-source";
import { EstimationSession } from "../../entity/EstimationSession";
import { getEstimationTextModel, isEstimationAiEnabled } from "../../config/estimationConfig";
import { ollamaService } from "../ollamaService";
import { DrawingExtraction } from "./drawingExtractionSchema";
import { extractDrawingFromPdf } from "./drawingExtractionService";
import {
  computeEstimateCost,
  EstimateBomLine,
  EstimateCostResult,
  EstimateRoutingOp,
  listMissingEstimatePrices,
} from "./computeEstimateCost";

function sessionRepo() {
  return AppDataSource.getRepository(EstimationSession);
}

export function toPublicSession(s: EstimationSession) {
  return {
    id: s.id,
    fileName: s.fileName,
    fileMime: s.fileMime,
    fileSize: s.fileSize,
    fileUrl: s.filePath ? `/uploads/${s.filePath.replace(/^\/+/, "")}` : null,
    itemName: s.itemName,
    specification: s.specification,
    quantity: s.quantity,
    material: s.material,
    grade: s.grade,
    extraction: s.extraction,
    extractionConfirmed: s.extractionConfirmed,
    confirmedFields: s.confirmedFields,
    proposedBom: s.proposedBom || [],
    proposedRouting: s.proposedRouting || [],
    costResult: s.costResult,
    chatMessages: s.chatMessages || [],
    status: s.status,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export async function createEstimationSession(input: {
  userId: number;
  fileName: string;
  relativePath: string;
  fileMime: string;
  fileSize: number;
  itemName?: string;
  specification?: string;
  quantity?: number;
  material?: string;
}): Promise<EstimationSession> {
  const qty = Math.max(1, Number(input.quantity) || 1);
  const row = sessionRepo().create({
    userId: input.userId,
    fileName: input.fileName,
    filePath: input.relativePath,
    fileMime: input.fileMime,
    fileSize: input.fileSize,
    itemName: input.itemName?.trim() || null,
    specification: input.specification?.trim() || null,
    quantity: qty,
    material: input.material?.trim() || null,
    grade: null,
    extraction: null,
    extractionConfirmed: false,
    confirmedFields: null,
    proposedBom: [],
    proposedRouting: [],
    costResult: null,
    chatMessages: [
      {
        role: "assistant",
        content: "Drawing received. Click Scan quote to extract title-block fields, or ask me anything.",
        at: new Date().toISOString(),
      },
    ],
    status: "draft",
  });
  return sessionRepo().save(row);
}

export async function getEstimationSession(
  id: number,
  userId: number
): Promise<EstimationSession | null> {
  return sessionRepo().findOne({ where: { id, userId } });
}

export async function updateEstimationForm(
  id: number,
  userId: number,
  patch: Partial<{
    itemName: string;
    specification: string;
    quantity: number;
    material: string;
    grade: string;
  }>
): Promise<EstimationSession | null> {
  const s = await getEstimationSession(id, userId);
  if (!s) return null;
  if (patch.itemName !== undefined) s.itemName = patch.itemName;
  if (patch.specification !== undefined) s.specification = patch.specification;
  if (patch.quantity !== undefined) s.quantity = Math.max(1, Number(patch.quantity) || 1);
  if (patch.material !== undefined) s.material = patch.material;
  if (patch.grade !== undefined) s.grade = patch.grade;
  // Changing qty after cost: clear cost so client recalculates
  if (patch.quantity !== undefined) s.costResult = null;
  return sessionRepo().save(s);
}

export async function runScanQuote(
  id: number,
  userId: number,
  absolutePdfPath: string
): Promise<{ session: EstimationSession; message: string; ok: boolean }> {
  const s = await getEstimationSession(id, userId);
  if (!s) throw new Error("Session not found");

  const result = await extractDrawingFromPdf(absolutePdfPath);
  if (!result.ok || !result.extraction) {
    const msg =
      result.message ||
      "Couldn’t read the drawing. Please fill fields manually or re-upload.";
    appendChat(s, "assistant", msg);
    await sessionRepo().save(s);
    return { session: s, message: msg, ok: false };
  }

  const ex = result.extraction;
  s.extraction = ex as unknown as Record<string, unknown>;
  s.extractionConfirmed = false;

  // Refresh fields that are empty, a title-block label, or still equal to the previous scan.
  // A value the user typed (different from the last extraction) is left alone.
  const previous = (s.extraction || {}) as Partial<DrawingExtraction>;
  const stillScanned = (current: string | null | undefined, previousValue: unknown) =>
    !current || current === previousValue;
  const materialIsLabel = /^(sheet|size|scale|title|drawing|type|rev|revision)$/i.test(
    String(s.material || "")
  );
  if (stillScanned(s.itemName, previous.title) && ex.title) s.itemName = ex.title;
  if (stillScanned(s.specification, previous.specificationSummary) && ex.specificationSummary) {
    s.specification = ex.specificationSummary;
  }
  if ((stillScanned(s.material, previous.materialFamily) || materialIsLabel) && ex.materialFamily) {
    s.material = ex.materialFamily;
  }
  if (stillScanned(s.grade, previous.materialGrade) && ex.materialGrade) s.grade = ex.materialGrade;

  // Propose BOM/routing when drawing has none
  if (!ex.hasBomOnDrawing) {
    s.proposedBom = defaultBomProposal(ex, s.material);
  }
  if (!ex.hasRoutingOnDrawing) {
    s.proposedRouting = defaultRoutingProposal(ex);
  }

  const summary = formatExtractionSummary(ex, s);
  appendChat(s, "assistant", summary);
  s.status = "scanned";
  await sessionRepo().save(s);
  return { session: s, message: summary, ok: true };
}

function defaultBomProposal(ex: DrawingExtraction, material: string | null): EstimateBomLine[] {
  const mat = material || ex.materialFamily || "Material stock";
  return [
    {
      name: `${mat} bar/billet (stock)`,
      qtyPerUnit: 1,
      unitPrice: 0,
      isMaterial: true,
      includeCost: true,
    },
  ];
}

function defaultRoutingProposal(ex: DrawingExtraction): EstimateRoutingOp[] {
  const ops: EstimateRoutingOp[] = [
    {
      operationName: "CNC Turning",
      machineType: "Lathe",
      setupTimeMinutes: 45,
      runtimePerUnitMinutes: 12,
      hourlyCostPerHour: 0,
      firstOffRequired: true,
      firstOffDurationMinutes: 30,
    },
  ];
  if (ex.threads?.length) {
    ops.push({
      operationName: "Thread / finish",
      machineType: "Lathe",
      setupTimeMinutes: 15,
      runtimePerUnitMinutes: 5,
      hourlyCostPerHour: 0,
      firstOffRequired: false,
    });
  }
  return ops;
}

function formatExtractionSummary(ex: DrawingExtraction, s: EstimationSession): string {
  const lines = [
    "I’ve read the drawing. Please confirm these fields before we calculate cost:",
    `• Part / drawing: ${ex.partNumber || "—"}`,
    `• Title: ${ex.title || s.itemName || "—"}`,
    `• Revision: ${ex.revision || "—"}`,
    `• Material: ${s.material || ex.materialFamily || "—"}`,
    `• Grade: ${s.grade || ex.materialGrade || "(not on drawing — please provide)"}`,
    `• Tolerances: ${ex.generalTolerance || "—"}`,
    `• Threads: ${ex.threads?.map((t) => t.spec).join(", ") || "—"}`,
    `• Surface finish: ${ex.surfaceFinish || "—"}`,
    `• Scale: ${ex.scale || "—"}`,
    `• Sizes: ${
      ex.dimensions?.length
        ? ex.dimensions
            .slice(0, 12)
            .map((d) => d.value)
            .join(", ")
        : "—"
    }`,
    "",
    ex.hasBomOnDrawing
      ? "BOM found on drawing."
      : "No BOM on drawing — I’ve proposed stock. Edit it if needed.",
    ex.hasRoutingOnDrawing
      ? "Routing found on drawing."
      : "No routing on drawing — I’ve proposed operations. Edit times/rates before costing.",
    "",
    "Reply **confirm** (or use Confirm extraction) when material, grade, tolerances, and threads look right. I will not invent prices or rates.",
  ];
  return lines.join("\n");
}

function appendChat(s: EstimationSession, role: string, content: string) {
  const msgs = Array.isArray(s.chatMessages) ? [...s.chatMessages] : [];
  msgs.push({ role, content, at: new Date().toISOString() });
  s.chatMessages = msgs.slice(-80);
}

export async function confirmExtraction(
  id: number,
  userId: number,
  fields?: {
    material?: string;
    grade?: string | null;
    tolerances?: string;
    threads?: string;
    acceptUnknownGrade?: boolean;
  }
): Promise<EstimationSession | null> {
  const s = await getEstimationSession(id, userId);
  if (!s) return null;
  if (fields?.material != null) s.material = fields.material;
  if (fields?.grade !== undefined) s.grade = fields.grade;
  const ex = (s.extraction || {}) as Partial<DrawingExtraction>;
  const gradeOk =
    Boolean(s.grade) ||
    Boolean(fields?.acceptUnknownGrade) ||
    Boolean(ex.materialGrade);
  if (!gradeOk && (s.material || ex.materialFamily) && !/\d{3,}/.test(String(s.material || ""))) {
    // Still allow confirm if user explicitly accepts unknown grade
    if (!fields?.acceptUnknownGrade) {
      appendChat(
        s,
        "assistant",
        `Material family is "${s.material || ex.materialFamily}" but no grade was given. Provide a grade (e.g. 2205) or confirm with acceptUnknownGrade.`
      );
      await sessionRepo().save(s);
      return s;
    }
  }
  s.confirmedFields = {
    material: s.material || ex.materialFamily || null,
    grade: s.grade || ex.materialGrade || null,
    tolerances: fields?.tolerances || ex.generalTolerance || null,
    threads: fields?.threads || ex.threads?.map((t) => t.spec).join(", ") || null,
  };
  s.extractionConfirmed = true;
  appendChat(s, "assistant", "Extraction confirmed. Provide BOM prices and hourly rates, then ask me to calculate cost.");
  return sessionRepo().save(s);
}

export async function updateBomRouting(
  id: number,
  userId: number,
  bom?: EstimateBomLine[],
  routing?: EstimateRoutingOp[]
): Promise<EstimationSession | null> {
  const s = await getEstimationSession(id, userId);
  if (!s) return null;
  if (bom) s.proposedBom = bom;
  if (routing) s.proposedRouting = routing;
  s.costResult = null;
  return sessionRepo().save(s);
}

export async function calculateSessionCost(
  id: number,
  userId: number,
  quantityOverride?: number
): Promise<{
  ok: boolean;
  session: EstimationSession;
  cost?: EstimateCostResult;
  missing?: ReturnType<typeof listMissingEstimatePrices>;
  message: string;
}> {
  const s = await getEstimationSession(id, userId);
  if (!s) throw new Error("Session not found");
  if (quantityOverride != null) {
    s.quantity = Math.max(1, Number(quantityOverride) || 1);
  }
  const bom = (s.proposedBom || []) as EstimateBomLine[];
  const routing = (s.proposedRouting || []) as EstimateRoutingOp[];
  const missing = listMissingEstimatePrices({
    bom,
    routing,
    extractionConfirmed: s.extractionConfirmed,
  });
  if (missing.length) {
    const message =
      "Cannot calculate yet. Missing: " + missing.map((m) => m.reason).join("; ");
    appendChat(s, "assistant", message);
    await sessionRepo().save(s);
    return { ok: false, session: s, missing, message };
  }
  const cost = computeEstimateCost({ quantity: s.quantity, bom, routing });
  s.costResult = cost as unknown as Record<string, unknown>;
  s.status = "costed";
  const message = [
    `Cost for qty ${cost.quantity}:`,
    `• Setup: £${cost.setupCost.toFixed(2)}`,
    `• First-off: £${cost.firstOffCost.toFixed(2)}`,
    `• Unit runtime: £${cost.unitRuntimeCost.toFixed(2)}`,
    `• Unit BOM: £${cost.unitBomCost.toFixed(2)}`,
    `• BOM total: £${cost.bomCost.toFixed(2)}`,
    `• Routing total: £${cost.routingCost.toFixed(2)}`,
    `• **Line total: £${cost.totalCost.toFixed(2)}**`,
    "",
    "Ask what-if (e.g. quantity 20) and I’ll recalculate with the same rates — I never invent money.",
  ].join("\n");
  appendChat(s, "assistant", message);
  await sessionRepo().save(s);
  return { ok: true, session: s, cost, message };
}

export async function handleEstimationChat(
  id: number,
  userId: number,
  message: string
): Promise<{ reply: string; session: EstimationSession }> {
  const s = await getEstimationSession(id, userId);
  if (!s) throw new Error("Session not found");
  const text = String(message || "").trim();
  appendChat(s, "user", text);

  const lower = text.toLowerCase();

  // Tool-like deterministic handlers (prefer over LLM for money / confirm)
  if (/^(confirm|confirmed|looks good|approve extraction)\b/i.test(text)) {
    const acceptUnknown = /unknown grade|no grade|accept/i.test(text);
    await confirmExtraction(id, userId, { acceptUnknownGrade: acceptUnknown });
    const refreshed = (await getEstimationSession(id, userId))!;
    const last = refreshed.chatMessages?.[refreshed.chatMessages.length - 1];
    return { reply: last?.content || "Confirmed.", session: refreshed };
  }

  const qtyMatch = text.match(/(?:qty|quantity)\s*(?:of|=|:)?\s*(\d+)/i) || text.match(/what if\s+(\d+)/i);
  if (qtyMatch && (lower.includes("cost") || lower.includes("what if") || lower.includes("recalc"))) {
    const result = await calculateSessionCost(id, userId, parseInt(qtyMatch[1], 10));
    return { reply: result.message, session: result.session };
  }

  if (/\b(calculate|calc|compute)\b.*\b(cost|price|total)\b/i.test(text) || /^calculate(\s+cost)?$/i.test(text)) {
    const result = await calculateSessionCost(id, userId);
    return { reply: result.message, session: result.session };
  }

  if (/\b(missing|what do you need|prices?|rates?)\b/i.test(lower)) {
    const missing = listMissingEstimatePrices({
      bom: (s.proposedBom || []) as EstimateBomLine[],
      routing: (s.proposedRouting || []) as EstimateRoutingOp[],
      extractionConfirmed: s.extractionConfirmed,
    });
    const reply =
      missing.length === 0
        ? "Nothing missing for cost — say calculate cost when ready."
        : "Still needed:\n" + missing.map((m) => `• ${m.reason}`).join("\n");
    appendChat(s, "assistant", reply);
    await sessionRepo().save(s);
    return { reply, session: s };
  }

  // Parse simple "rate 45" / "material price 12.5"
  const priceBom = text.match(/(?:material|stock|bom)\s*(?:price|cost)?\s*[:=]?\s*£?\s*([\d.]+)/i);
  if (priceBom) {
    const bom = ([...(s.proposedBom || [])] as EstimateBomLine[]).map((b, i) =>
      i === 0 ? { ...b, unitPrice: parseFloat(priceBom[1]) } : b
    );
    s.proposedBom = bom;
    const reply = `Set BOM line 1 unit price to £${priceBom[1]}.`;
    appendChat(s, "assistant", reply);
    await sessionRepo().save(s);
    return { reply, session: s };
  }
  const rateMatch = text.match(/(?:hourly\s*)?rate\s*[:=]?\s*£?\s*([\d.]+)/i);
  if (rateMatch) {
    const rate = parseFloat(rateMatch[1]);
    const routing = ((s.proposedRouting || []) as EstimateRoutingOp[]).map((r) => ({
      ...r,
      hourlyCostPerHour: rate,
    }));
    s.proposedRouting = routing;
    const reply = `Set all operation hourly rates to £${rate}/h.`;
    appendChat(s, "assistant", reply);
    await sessionRepo().save(s);
    return { reply, session: s };
  }

  // LLM explain / general — with session context; forbid inventing money
  let reply: string;
  if (isEstimationAiEnabled() && s.costResult) {
    const llm = await ollamaService.chat(
      [
        {
          role: "system",
          content: `You are the Estimation assistant. Explain ONLY using the costResult and session JSON. Never invent or recalculate money — if quantity changes are requested, tell the user to ask "calculate cost quantity N". Be concise.`,
        },
        {
          role: "user",
          content: `Session:\n${JSON.stringify(summarizeForPrompt(s))}\n\nUser: ${text}`,
        },
      ],
      { model: getEstimationTextModel() }
    );
    reply = llm.ok && llm.content ? llm.content : "I can explain the last cost result or recalculate if you give quantity and rates.";
  } else if (isEstimationAiEnabled()) {
    const llm = await ollamaService.chat(
      [
        {
          role: "system",
          content: `Estimation assistant for PDF drawings. Never invent prices, rates, or totals. Ask for missing grade/prices. User already set quantity=${s.quantity}, material=${s.material || "(none)"}. Do not re-ask those if set. Suggest confirm extraction before costing.`,
        },
        {
          role: "user",
          content: `Context:\n${JSON.stringify(summarizeForPrompt(s))}\n\nUser: ${text}`,
        },
      ],
      { model: getEstimationTextModel() }
    );
    reply =
      llm.ok && llm.content
        ? llm.content
        : "Tell me when to scan, confirm extraction, set prices/rates, or calculate cost.";
  } else {
    reply =
      "AI is disabled. Use Scan quote, Confirm extraction, set BOM prices / hourly rates, then Calculate cost via the API.";
  }

  appendChat(s, "assistant", reply);
  await sessionRepo().save(s);
  return { reply, session: s };
}

function summarizeForPrompt(s: EstimationSession) {
  return {
    itemName: s.itemName,
    quantity: s.quantity,
    material: s.material,
    grade: s.grade,
    extractionConfirmed: s.extractionConfirmed,
    confirmedFields: s.confirmedFields,
    extraction: s.extraction,
    proposedBom: s.proposedBom,
    proposedRouting: s.proposedRouting,
    costResult: s.costResult,
  };
}

export function resolveEstimationAbsolutePath(relativePath: string): string {
  const { getUploadsRoot } = require("../../utils/uploadsPath") as typeof import("../../utils/uploadsPath");
  const root = getUploadsRoot();
  const cleaned = relativePath.replace(/^\/+/, "").replace(/^uploads\//, "");
  return path.join(root, cleaned);
}

export function assertPdfUpload(file: Express.Multer.File, maxMb: number): void {
  if (!file) throw Object.assign(new Error("No file uploaded"), { status: 400 });
  const mime = (file.mimetype || "").toLowerCase();
  const ext = path.extname(file.originalname || "").toLowerCase();
  if (mime !== "application/pdf" && ext !== ".pdf") {
    throw Object.assign(new Error("Only PDF drawings are supported in v1"), { status: 400 });
  }
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    throw Object.assign(new Error(`PDF exceeds maximum size of ${maxMb} MB`), { status: 413 });
  }
  if (file.size === 0) {
    throw Object.assign(new Error("PDF is empty"), { status: 400 });
  }
  if (!fs.existsSync(file.path)) {
    throw Object.assign(new Error("Upload failed"), { status: 400 });
  }
}
