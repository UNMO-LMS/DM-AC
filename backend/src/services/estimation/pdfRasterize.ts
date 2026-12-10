import fs from "fs";
import path from "path";
import os from "os";

/**
 * Rasterize first page of a PDF to PNG using Puppeteer (already in the project).
 * Returns absolute path to a temp PNG (caller may delete).
 */
export async function rasterizePdfFirstPage(
  pdfPath: string,
  opts: { maxWidth?: number } = {}
): Promise<{ pngPath: string; width: number; height: number }> {
  if (!fs.existsSync(pdfPath)) {
    throw new Error("PDF file not found for rasterize");
  }

  const puppeteer = await import("puppeteer");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "est-pdf-"));
  const pngPath = path.join(tmpDir, "page1.png");
  const maxWidth = opts.maxWidth ?? 1600;

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage();
    // Chrome PDF viewer: load file:// URL
    const fileUrl = `file://${path.resolve(pdfPath)}`;
    await page.setViewport({ width: maxWidth, height: Math.round(maxWidth * 1.414), deviceScaleFactor: 1 });
    await page.goto(fileUrl, { waitUntil: "networkidle0", timeout: 60000 }).catch(async () => {
      // Fallback: embed via HTML object
      const html = `<!DOCTYPE html><html><body style="margin:0;background:#fff">
        <embed src="${fileUrl}" type="application/pdf" width="${maxWidth}" height="${Math.round(maxWidth * 1.414)}" />
      </body></html>`;
      await page.setContent(html, { waitUntil: "load", timeout: 60000 });
    });
    await new Promise((r) => setTimeout(r, 800));
    await page.screenshot({ path: pngPath as `${string}.png`, type: "png", fullPage: true });
    const stat = fs.statSync(pngPath);
    if (!stat.size) {
      throw new Error("Rasterize produced empty image");
    }
    return { pngPath, width: maxWidth, height: Math.round(maxWidth * 1.414) };
  } finally {
    await browser.close().catch(() => undefined);
  }
}

export function pngToBase64(pngPath: string): string {
  return fs.readFileSync(pngPath).toString("base64");
}
