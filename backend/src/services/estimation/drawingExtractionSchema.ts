import { z } from "zod";

const dimSchema = z.object({
  label: z.string(),
  value: z.string(),
  tolerance: z.string().nullable().optional(),
});

const threadSchema = z.object({
  spec: z.string(),
  type: z.enum(["internal", "external", "unknown"]).default("unknown"),
});

export const drawingExtractionSchema = z.object({
  partNumber: z.string().nullable(),
  title: z.string().nullable(),
  revision: z.string().nullable(),
  customer: z.string().nullable(),
  materialFamily: z.string().nullable(),
  materialGrade: z.string().nullable(),
  specificationSummary: z.string().nullable(),
  surfaceFinish: z.string().nullable(),
  generalTolerance: z.string().nullable(),
  scale: z.string().nullable(),
  units: z.string().nullable(),
  dimensions: z.array(dimSchema).default([]),
  threads: z.array(threadSchema).default([]),
  notes: z.array(z.string()).default([]),
  hasBomOnDrawing: z.boolean().default(false),
  hasRoutingOnDrawing: z.boolean().default(false),
  confidence: z.number().min(0).max(1).default(0.5),
  missingFields: z.array(z.string()).default([]),
  source: z.enum(["text", "ocr", "vision", "hybrid"]).default("text"),
});

export type DrawingExtraction = z.infer<typeof drawingExtractionSchema>;

/** JSON Schema for Ollama `format` parameter. */
export const drawingExtractionJsonSchema = {
  type: "object",
  properties: {
    partNumber: { type: ["string", "null"] },
    title: { type: ["string", "null"] },
    revision: { type: ["string", "null"] },
    customer: { type: ["string", "null"] },
    materialFamily: { type: ["string", "null"] },
    materialGrade: { type: ["string", "null"] },
    specificationSummary: { type: ["string", "null"] },
    surfaceFinish: { type: ["string", "null"] },
    generalTolerance: { type: ["string", "null"] },
    scale: { type: ["string", "null"] },
    units: { type: ["string", "null"] },
    dimensions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          value: { type: "string" },
          tolerance: { type: ["string", "null"] },
        },
        required: ["label", "value"],
      },
    },
    threads: {
      type: "array",
      items: {
        type: "object",
        properties: {
          spec: { type: "string" },
          type: { type: "string", enum: ["internal", "external", "unknown"] },
        },
        required: ["spec"],
      },
    },
    notes: { type: "array", items: { type: "string" } },
    hasBomOnDrawing: { type: "boolean" },
    hasRoutingOnDrawing: { type: "boolean" },
    confidence: { type: "number" },
    missingFields: { type: "array", items: { type: "string" } },
    source: { type: "string", enum: ["text", "ocr", "vision", "hybrid"] },
  },
  required: [
    "partNumber",
    "title",
    "revision",
    "materialFamily",
    "materialGrade",
    "confidence",
    "missingFields",
    "source",
  ],
} as const;

export function parseDrawingExtraction(
  raw: unknown
): { ok: true; data: DrawingExtraction } | { ok: false; error: string; issues?: string } {
  const result = drawingExtractionSchema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    error: "Extraction failed schema validation",
    issues: result.error.message,
  };
}

export function emptyExtraction(
  source: DrawingExtraction["source"] = "text",
  missing: string[] = ["partNumber", "title", "materialFamily"]
): DrawingExtraction {
  return {
    partNumber: null,
    title: null,
    revision: null,
    customer: null,
    materialFamily: null,
    materialGrade: null,
    specificationSummary: null,
    surfaceFinish: null,
    generalTolerance: null,
    scale: null,
    units: null,
    dimensions: [],
    threads: [],
    notes: [],
    hasBomOnDrawing: false,
    hasRoutingOnDrawing: false,
    confidence: 0,
    missingFields: missing,
    source,
  };
}
