/** Shared enums for Dimensional Inspection (DB + API). */

export type DimensionalPlanVersionStatus = "draft" | "final";

export type DimensionalRowSource =
  | "printed"
  | "limit_stack"
  | "general_tolerance"
  | "note_derived"
  | "manual";

export type DimensionalRowConfidence = "high" | "medium" | "low" | "manual";

export type DimensionalExtractionRunStatus = "pending" | "running" | "completed" | "failed";

export type DimensionalExtractionMode = "text_layer" | "ocr_whole" | "click_ocr";

export type DimensionalDrawingAttachmentRef = {
  source: "item_file" | "so_attachment" | "cad_model" | "ballooning_upload";
  id?: number;
  path?: string;
};
