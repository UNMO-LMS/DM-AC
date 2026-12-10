import type { RfqDrawShape, RfqPoint, RfqShapeFill } from "./rfqItemModel";

export interface RfqBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function shapeFont(shape: RfqDrawShape): string {
  const style = `${shape.italic ? "italic " : ""}${shape.bold ? "700 " : "400 "}`;
  return `${style}${shape.fontSize}px ${shape.fontFamily}, sans-serif`;
}

export function positiveBox(shape: Pick<RfqDrawShape, "x" | "y" | "w" | "h">): RfqBox {
  let { x, y, w, h } = shape;
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  return { x, y, w, h };
}

export function textBox(ctx: CanvasRenderingContext2D, shape: RfqDrawShape): RfqBox {
  ctx.font = shapeFont(shape);
  const measured = ctx.measureText(shape.text || " ").width;
  const w = Math.max(measured, 120);
  const h = shape.fontSize * 1.35;
  return { x: shape.x, y: shape.y - shape.fontSize, w, h };
}

function lineEnds(shape: RfqDrawShape): [RfqPoint, RfqPoint] {
  if (shape.points.length >= 2) {
    return [shape.points[0], shape.points[shape.points.length - 1]];
  }
  return [
    { x: shape.x, y: shape.y },
    { x: shape.x + shape.w, y: shape.y + shape.h },
  ];
}

export function shapeBounds(ctx: CanvasRenderingContext2D, shape: RfqDrawShape): RfqBox {
  if (shape.type === "text") return textBox(ctx, shape);
  if (shape.type === "rect" || shape.type === "ellipse") return positiveBox(shape);
  const pts = shape.points.length ? shape.points : lineEnds(shape);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, w: Math.max(8, maxX - minX), h: Math.max(8, maxY - minY) };
}

function distToSegment(p: RfqPoint, a: RfqPoint, b: RfqPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function pointInPolygon(p: RfqPoint, points: RfqPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 0.00001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function nearPolyline(p: RfqPoint, points: RfqPoint[], threshold: number): boolean {
  for (let i = 1; i < points.length; i++) {
    if (distToSegment(p, points[i - 1], points[i]) <= threshold) return true;
  }
  return false;
}

export function hitTestShape(ctx: CanvasRenderingContext2D, shape: RfqDrawShape, p: RfqPoint): boolean {
  if (shape.type === "text") {
    if (!shape.text.trim()) return false;
    const box = textBox(ctx, shape);
    const pad = 16;
    return p.x >= box.x - pad && p.x <= box.x + box.w + pad && p.y >= box.y - pad && p.y <= box.y + box.h + pad;
  }
  if (shape.type === "rect" || shape.type === "ellipse") {
    const box = positiveBox(shape);
    if (shape.type === "rect") {
      return p.x >= box.x - 6 && p.x <= box.x + box.w + 6 && p.y >= box.y - 6 && p.y <= box.y + box.h + 6;
    }
    const rx = Math.max(box.w / 2, 1);
    const ry = Math.max(box.h / 2, 1);
    const nx = (p.x - (box.x + box.w / 2)) / rx;
    const ny = (p.y - (box.y + box.h / 2)) / ry;
    return nx * nx + ny * ny <= 1.2;
  }
  if (shape.type === "line" || shape.type === "arrow") {
    const [a, b] = lineEnds(shape);
    return distToSegment(p, a, b) <= Math.max(10, (shape.strokeWidth || 2) * 4);
  }
  if (shape.points.length < 2) return false;
  if (shape.type === "polygon" && pointInPolygon(p, shape.points)) return true;
  return nearPolyline(p, shape.points, Math.max(10, (shape.strokeWidth || 2) * 4));
}

export function hitTestShapes(
  ctx: CanvasRenderingContext2D,
  shapes: RfqDrawShape[],
  p: RfqPoint
): RfqDrawShape | null {
  for (let i = shapes.length - 1; i >= 0; i--) {
    if (hitTestShape(ctx, shapes[i], p)) return shapes[i];
  }
  return null;
}

function fillPaint(color: string, fill: RfqShapeFill | undefined): string | null {
  if (fill !== "highlight" && fill !== "solid") return null;
  if (fill === "solid") return color;
  const hex = color.replace("#", "").trim();
  const full = hex.length === 3 ? hex.split("").map((part) => part + part).join("") : hex;
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value) || full.length !== 6) return color;
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red}, ${green}, ${blue}, 0.28)`;
}

function paintClosed(ctx: CanvasRenderingContext2D, shape: RfqDrawShape, trace: () => void) {
  const paint = fillPaint(shape.color, shape.fill);
  trace();
  if (paint) {
    ctx.fillStyle = paint;
    ctx.fill();
  }
  ctx.stroke();
}

function strokeShape(ctx: CanvasRenderingContext2D, shape: RfqDrawShape) {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  ctx.lineWidth = Math.max(shape.strokeWidth || 2, 1.5);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (shape.type === "rect") {
    const box = positiveBox(shape);
    paintClosed(ctx, shape, () => {
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
    });
  } else if (shape.type === "ellipse") {
    const box = positiveBox(shape);
    paintClosed(ctx, shape, () => {
      ctx.beginPath();
      ctx.ellipse(box.x + box.w / 2, box.y + box.h / 2, Math.max(box.w / 2, 0.5), Math.max(box.h / 2, 0.5), 0, 0, Math.PI * 2);
    });
  } else if (shape.type === "line" || shape.type === "arrow") {
    const [a, b] = lineEnds(shape);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (shape.type === "arrow") {
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const len = Math.max(14, (shape.strokeWidth || 2) * 6);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - len * Math.cos(angle - Math.PI / 6), b.y - len * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(b.x - len * Math.cos(angle + Math.PI / 6), b.y - len * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }
  } else if (shape.type === "polygon" || shape.type === "freehand") {
    if (shape.points.length > 1) {
      if (shape.type === "polygon") {
        paintClosed(ctx, shape, () => {
          ctx.beginPath();
          ctx.moveTo(shape.points[0].x, shape.points[0].y);
          for (let i = 1; i < shape.points.length; i++) ctx.lineTo(shape.points[i].x, shape.points[i].y);
          ctx.closePath();
        });
      } else {
        ctx.beginPath();
        ctx.moveTo(shape.points[0].x, shape.points[0].y);
        for (let i = 1; i < shape.points.length; i++) ctx.lineTo(shape.points[i].x, shape.points[i].y);
        ctx.stroke();
      }
    }
  } else if (shape.type === "text" && shape.text) {
    ctx.font = shapeFont(shape);
    ctx.textBaseline = "alphabetic";
    const box = textBox(ctx, shape);
    let tx = shape.x;
    if (shape.align === "center") tx = shape.x + box.w / 2;
    if (shape.align === "right") tx = shape.x + box.w;
    ctx.textAlign = shape.align;
    if (shape.textBg === "solid") {
      const width = ctx.measureText(shape.text).width;
      const padX = Math.max(4, shape.fontSize * 0.28);
      const padY = Math.max(2, shape.fontSize * 0.16);
      let left = shape.x;
      if (shape.align === "center") left = tx - width / 2;
      if (shape.align === "right") left = tx - width;
      ctx.fillStyle = shape.textBgColor || "#ffffff";
      ctx.fillRect(left - padX, shape.y - shape.fontSize - padY, width + padX * 2, shape.fontSize + padY * 2 + 2);
      ctx.fillStyle = shape.color;
    }
    ctx.fillText(shape.text, tx, shape.y);
    if (shape.underline) {
      const width = ctx.measureText(shape.text).width;
      let start = shape.x;
      if (shape.align === "center") start = tx - width / 2;
      if (shape.align === "right") start = tx - width;
      ctx.beginPath();
      ctx.moveTo(start, shape.y + 3);
      ctx.lineTo(start + width, shape.y + 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawShapes(
  ctx: CanvasRenderingContext2D,
  shapes: RfqDrawShape[],
  selectedId: string | null,
  hiddenId?: string | null
) {
  for (const shape of shapes) {
    if (hiddenId && shape.id === hiddenId) continue;
    strokeShape(ctx, shape);
    if (shape.id === selectedId) {
      const box = shapeBounds(ctx, shape);
      ctx.save();
      ctx.strokeStyle = "#E11D48";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(box.x - 6, box.y - 6, box.w + 12, box.h + 12);
      ctx.restore();
    }
  }
}

export function drawPolygonDraft(ctx: CanvasRenderingContext2D, points: RfqPoint[], color: string, strokeWidth = 2) {
  if (!points.length) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(strokeWidth, 1.5);
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function translateShape(shape: RfqDrawShape, dx: number, dy: number): RfqDrawShape {
  return {
    ...shape,
    x: shape.x + dx,
    y: shape.y + dy,
    points: shape.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  };
}

export function normalizeClosedShape(shape: RfqDrawShape): RfqDrawShape {
  if (shape.type !== "rect" && shape.type !== "ellipse") return shape;
  const box = positiveBox(shape);
  return { ...shape, ...box };
}
