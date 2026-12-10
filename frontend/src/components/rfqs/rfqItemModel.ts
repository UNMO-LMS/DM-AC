export interface RfqPoint {
  x: number;
  y: number;
}

export type RfqTextAlign = "left" | "center" | "right";

export type RfqShapeFill = "none" | "highlight" | "solid";

export type RfqTextBg = "none" | "solid";

export type RfqDrawShapeType = "text" | "rect" | "ellipse" | "line" | "arrow" | "polygon" | "freehand";

export interface RfqDrawShape {
  id: string;
  type: RfqDrawShapeType;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  points: RfqPoint[];
  text: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: RfqTextAlign;
  strokeWidth: number;
  fill: RfqShapeFill;
  textBg: RfqTextBg;
  textBgColor: string;
}

export interface RfqItemDrawing {
  name: string;
  path: string;
  annotatedPath?: string | null;
  shapes: RfqDrawShape[];
  /** Copied from the item record, or uploaded on this RFQ line. */
  source?: "item" | "upload";
}

export interface RfqItem {
  itemId: number;
  itemName: string;
  category: string;
  targetPrice: number | null;
  leadTime: string;
  inStock: number;
  qty: number;
  total: number | null;
  description: string;
  unit: string;
  material: string;
  specifications: string;
  itemImage: string | null;
  /** Every file on this line. `drawing` is the one open in the preview. */
  attachments: RfqItemDrawing[];
  drawing: RfqItemDrawing | null;
  /** Item-detail documents have already been copied onto this line. */
  itemDocumentsLoaded?: boolean;
}

export interface RfqShareFile {
  name: string;
  path: string;
  itemName?: string;
}

const SHAPE_TYPES = new Set<RfqDrawShapeType>([
  "text",
  "rect",
  "ellipse",
  "line",
  "arrow",
  "polygon",
  "freehand",
]);

const RASTER_EXT = /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)(?:[?#]|$)/i;

export function isRasterDrawingPath(path: string, name?: string | null): boolean {
  const filePath = (path || "").split(/[?#]/)[0];
  return RASTER_EXT.test(filePath) || RASTER_EXT.test(name || "");
}

export function isDrawableFile(path: string, name?: string | null): boolean {
  const filePath = (path || "").split(/[?#]/)[0];
  const pdf = /\.pdf$/i;
  return isRasterDrawingPath(path, name) || pdf.test(filePath) || pdf.test(name || "");
}

function attachmentPath(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object") return "";
  const record = value as { path?: unknown; filePath?: unknown };
  return String(record.path || record.filePath || "").trim();
}

function attachmentName(value: unknown, path: string): string {
  if (value && typeof value === "object") {
    const record = value as { name?: unknown; fileName?: unknown };
    const named = String(record.name || record.fileName || "").trim();
    if (named) return named;
  }
  return path.split("/").pop() || "Document";
}

/** Documents stored on the item (item detail), ready to sit on an RFQ line. */
export function drawingsFromCatalogItem(source?: {
  attachments?: Array<string | { name?: string; path?: string; filePath?: string; fileName?: string }> | string | null;
  itemImage?: string | null;
  itemName?: string | null;
}): RfqItemDrawing[] {
  let raw: unknown[] = [];
  const attachments = source?.attachments;
  if (Array.isArray(attachments)) raw = attachments;
  else if (typeof attachments === "string" && attachments.trim()) {
    try {
      const parsed = JSON.parse(attachments);
      raw = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      raw = attachments.split(",").map((part) => part.trim()).filter(Boolean);
    }
  }

  const drawings: RfqItemDrawing[] = [];
  const seen = new Set<string>();
  const push = (pathValue: string, name: string) => {
    const path = pathValue.trim();
    const key = path.toLowerCase();
    if (!path || seen.has(key)) return;
    seen.add(key);
    drawings.push({ name: name || path.split("/").pop() || "Document", path, annotatedPath: null, shapes: [], source: "item" });
  };

  for (const entry of raw) {
    const path = attachmentPath(entry);
    if (path) push(path, attachmentName(entry, path));
  }

  const image = source?.itemImage?.trim() || "";
  const imageIsDocument = Boolean(image) && !/\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)(?:[?#]|$)/i.test(image.split(/[?#]/)[0]);
  if (imageIsDocument) push(image, source?.itemName?.trim() || image.split("/").pop() || "Document");

  return drawings;
}

export function rfqItemFiles(item: Pick<RfqItem, "attachments" | "drawing"> | null | undefined): RfqItemDrawing[] {
  if (!item) return [];
  if (item.attachments?.length) return item.attachments;
  return item.drawing?.path ? [item.drawing] : [];
}

export function rfqItemDetailDefaults(source?: {
  description?: string | null;
  unit_of_measure?: string | null;
  material?: string | null;
  material_grade_spec?: string | null;
  specifications?: string | null;
  itemImage?: string | null;
  itemName?: string | null;
  attachments?: Array<string | { name?: string; path?: string; filePath?: string; fileName?: string }> | string | null;
}): Pick<RfqItem, "description" | "unit" | "material" | "specifications" | "itemImage" | "drawing" | "attachments" | "itemDocumentsLoaded"> {
  const specifications = source?.specifications?.trim() || source?.material_grade_spec?.trim() || "";
  const attachments = drawingsFromCatalogItem(source);
  return {
    description: source?.description?.trim() || "",
    unit: source?.unit_of_measure?.trim() || "",
    material: source?.material?.trim() || "",
    specifications: specifications === "As per drawing" ? "" : specifications,
    itemImage: source?.itemImage?.trim() || null,
    attachments,
    drawing: attachments[0] ?? null,
    itemDocumentsLoaded: true,
  };
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeRfqDrawShape(raw: unknown): RfqDrawShape | null {
  if (!raw || typeof raw !== "object") return null;
  const shape = raw as Partial<RfqDrawShape>;
  if (!shape.type || !SHAPE_TYPES.has(shape.type)) return null;
  const points = Array.isArray(shape.points)
    ? shape.points
        .map((p) => ({ x: num((p as RfqPoint)?.x), y: num((p as RfqPoint)?.y) }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    : [];
  const align = shape.align === "center" || shape.align === "right" ? shape.align : "left";
  const fill = shape.fill === "highlight" || shape.fill === "solid" ? shape.fill : "none";
  return {
    id: String(shape.id || `s_${Math.random().toString(36).slice(2, 10)}`),
    type: shape.type,
    color: typeof shape.color === "string" && shape.color ? shape.color : "#111111",
    x: num(shape.x),
    y: num(shape.y),
    w: num(shape.w),
    h: num(shape.h),
    points,
    text: typeof shape.text === "string" ? shape.text : "",
    fontFamily: typeof shape.fontFamily === "string" && shape.fontFamily ? shape.fontFamily : "Poppins",
    fontSize: Math.min(400, Math.max(8, num(shape.fontSize, 14))),
    bold: Boolean(shape.bold),
    italic: Boolean(shape.italic),
    underline: Boolean(shape.underline),
    align,
    strokeWidth: Math.max(0.5, num(shape.strokeWidth, 2)),
    fill,
    textBg: shape.textBg === "solid" ? "solid" : "none",
    textBgColor: typeof shape.textBgColor === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(shape.textBgColor) ? shape.textBgColor : "#ffffff",
  };
}

export function parseRfqItemDrawing(raw: unknown): RfqItemDrawing | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Partial<RfqItemDrawing>;
  const path = typeof record.path === "string" ? record.path.trim() : "";
  if (!path) return null;
  const shapes = Array.isArray(record.shapes)
    ? record.shapes.map(normalizeRfqDrawShape).filter((s): s is RfqDrawShape => Boolean(s))
    : [];
  const source = record.source === "item" || record.source === "upload" ? record.source : undefined;
  return {
    name: String(record.name || path.split("/").pop() || "Drawing"),
    path,
    annotatedPath: typeof record.annotatedPath === "string" && record.annotatedPath ? record.annotatedPath : null,
    shapes,
    source,
  };
}

export function parseRfqItemAttachments(raw: unknown): RfqItemDrawing[] {
  if (!raw || typeof raw !== "object") return [];
  const record = raw as { attachments?: unknown; drawing?: unknown };
  const fromList = Array.isArray(record.attachments)
    ? record.attachments.map(parseRfqItemDrawing).filter((file): file is RfqItemDrawing => Boolean(file))
    : [];
  const single = parseRfqItemDrawing(record.drawing);
  if (!single) return fromList;
  const key = single.path.toLowerCase();
  if (fromList.some((file) => file.path.toLowerCase() === key)) return fromList;
  return [single, ...fromList];
}

export function collectRfqShareFiles(items: RfqItem[], legacy: RfqShareFile[]): RfqShareFile[] {
  const out: RfqShareFile[] = [];
  const seen = new Set<string>();
  const push = (file: RfqShareFile) => {
    const path = file.path?.trim();
    if (!path || seen.has(path)) return;
    seen.add(path);
    out.push({ ...file, path });
  };

  for (const item of items) {
    for (const drawing of rfqItemFiles(item)) {
      if (!drawing.path) continue;
      if (drawing.annotatedPath) {
        const storedName = drawing.annotatedPath.split("/").pop() || drawing.name || item.itemName;
        const markedIsPdf = /\.pdf$/i.test(drawing.annotatedPath);
        const sourceName = drawing.name || item.itemName;
        const name = markedIsPdf
          ? /\.pdf$/i.test(sourceName)
            ? sourceName
            : `${sourceName.replace(/\.[^.]+$/i, "") || item.itemName}.pdf`
          : storedName;
        push({
          name,
          path: drawing.annotatedPath,
          itemName: item.itemName,
        });
        continue;
      }
      push({
        name: drawing.name || item.itemName,
        path: drawing.path,
        itemName: item.itemName,
      });
    }
  }

  for (const file of legacy) push(file);
  return out;
}
