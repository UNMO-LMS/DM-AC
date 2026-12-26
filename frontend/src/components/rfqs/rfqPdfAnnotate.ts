import { degrees, PDFDocument, type PDFImage, type PDFPage } from "pdf-lib";
import { drawShapes } from "./rfqDrawingCanvas";
import type { RfqDrawShape } from "./rfqItemModel";

function stampPageOverlay(page: PDFPage, image: PDFImage) {
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  const { x, y, width, height } = page.getCropBox();
  if (rotation === 90) {
    page.drawImage(image, {
      x: x + width,
      y,
      width: height,
      height: width,
      rotate: degrees(90),
    });
    return;
  }
  if (rotation === 180) {
    page.drawImage(image, {
      x: x + width,
      y: y + height,
      width,
      height,
      rotate: degrees(180),
    });
    return;
  }
  if (rotation === 270) {
    page.drawImage(image, {
      x,
      y: y + height,
      width: height,
      height: width,
      rotate: degrees(270),
    });
    return;
  }
  page.drawImage(image, { x, y, width, height });
}

export async function renderAnnotationOverlay(
  shapes: RfqDrawShape[],
  width: number,
  height: number,
): Promise<Uint8Array> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not export the drawing.");
  if (document.fonts?.ready) await document.fonts.ready;
  drawShapes(ctx, shapes, null);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not export the drawing.");
  return new Uint8Array(await blob.arrayBuffer());
}

export async function applyMarksToPdf(
  source: ArrayBuffer,
  overlays: Uint8Array | Map<number, Uint8Array>
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(source.slice(0), { ignoreEncryption: true });
  const pages = pdf.getPages();
  if (!pages.length) throw new Error("The PDF has no pages.");
  if (overlays instanceof Uint8Array) {
    const image = await pdf.embedPng(overlays);
    stampPageOverlay(pages[0], image);
  } else {
    for (const [pageNum, overlayPng] of overlays.entries()) {
      const target = pages[pageNum - 1];
      if (!target) continue;
      const image = await pdf.embedPng(overlayPng);
      stampPageOverlay(target, image);
    }
  }
  return pdf.save();
}

export function markedPdfFileName(originalName: string): string {
  const stem = (originalName || "drawing").replace(/\.[^.]+$/i, "").trim() || "drawing";
  return `${stem}.pdf`;
}

export function pdfFileFromBytes(bytes: Uint8Array, fileName: string): File {
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new File([copy], fileName, { type: "application/pdf" });
}
