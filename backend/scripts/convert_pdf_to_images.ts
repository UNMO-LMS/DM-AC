import path from "path";
import fs from "fs";
import puppeteer from "puppeteer";

const launchBrowser = async () => {
  const args = ["--no-sandbox", "--disable-setuid-sandbox"];
  const attempts: Parameters<typeof puppeteer.launch>[0][] = [];
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    attempts.push({ headless: true, args, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH });
  }
  attempts.push({ headless: true, args });
  attempts.push({ headless: true, args, channel: "chrome" });

  let lastErr: unknown;
  for (const opts of attempts) {
    try {
      return await puppeteer.launch(opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
};

async function convertPdfToImage() {
  const outDir = path.resolve(__dirname, "../output");
  const previewDir = path.join(outDir, "preview");
  if (!fs.existsSync(previewDir)) {
    fs.mkdirSync(previewDir, { recursive: true });
  }

  const pdfFiles = [
    "Test-OrderAcknowledgement-SO-11047.pdf",
    "Test-Quotation-QT-78708.pdf",
    "Test-PurchaseOrder-PO10238.pdf"
  ];

  const browser = await launchBrowser();
  try {
    for (const pdfName of pdfFiles) {
      const pdfPath = path.join(outDir, pdfName);
      if (!fs.existsSync(pdfPath)) continue;

      const page = await browser.newPage();
      await page.setViewport({ width: 1200, height: 1600, deviceScaleFactor: 2 });
      
      const fileUrl = `file:///${pdfPath.replace(/\\/g, "/")}`;
      await page.goto(fileUrl, { waitUntil: "networkidle0" });
      
      const baseName = path.basename(pdfName, ".pdf");
      const pngPath = path.join(previewDir, `${baseName}.png`);
      await page.screenshot({ path: pngPath, fullPage: true });
      console.log(`Saved screenshot for ${pdfName} to ${pngPath}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

convertPdfToImage().catch(console.error);
