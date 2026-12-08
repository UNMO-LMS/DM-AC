import { createRoot } from "react-dom/client";
import { createElement } from "react";
import { flushSync } from "react-dom";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { DashboardReportSheet } from "../../components/reports/DashboardReportSheet";
import type { DashboardReport } from "./types";
import { prepareReportLogos } from "./prepareLogos";

function waitForImages(node: HTMLElement) {
  const images = Array.from(node.querySelectorAll("img"));
  return Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          img.onload = () => resolve();
          img.onerror = () => resolve();
        })
    )
  );
}

const CAPTURE_SCALE = 1.5;

function paintSheet(node: HTMLElement) {
  return html2canvas(node, {
    scale: CAPTURE_SCALE,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    width: node.offsetWidth,
    height: node.offsetHeight,
    windowWidth: node.offsetWidth,
    windowHeight: node.offsetHeight,
    imageTimeout: 0,
  });
}

function addCanvasPage(pdf: jsPDF, canvas: HTMLCanvasElement, first: boolean) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const naturalHeight = (canvas.height * pageWidth) / canvas.width;
  const height = Math.min(naturalHeight, pageHeight);
  const width = (canvas.width * height) / canvas.height;
  const x = Math.max(0, (pageWidth - width) / 2);
  if (!first) pdf.addPage();
  const imgData = canvas.toDataURL("image/jpeg", 0.94);
  pdf.addImage(imgData, "JPEG", x, 0, width, height, undefined, "FAST");
}

/** Each sheet page becomes one PDF page. Captured with high-DPI fidelity and fast JPEG compression. */
async function downloadReportPdf(
  pages: HTMLElement[],
  filename: string,
  onProgress?: (current: number, total: number) => void
) {
  const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4", compress: true });

  for (let index = 0; index < pages.length; index += 1) {
    onProgress?.(index + 1, pages.length);
    // Yield to the browser so the progress UI update renders immediately
    await new Promise((resolve) => setTimeout(resolve, 0));
    const canvas = await paintSheet(pages[index]);
    addCanvasPage(pdf, canvas, index === 0);
  }
  pdf.save(filename);
}

/** Paint the shared sheet off-screen and download it as a single-page PDF. */
export async function downloadDashboardReport(
  report: DashboardReport,
  onProgress?: (current: number, total: number) => void
) {
  const logos = await prepareReportLogos();
  if (document.fonts?.ready) await document.fonts.ready;
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.position = "fixed";
  host.style.left = "0";
  host.style.top = "0";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(createElement(DashboardReportSheet, { report, ...logos }));
    });
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)));
    });
    const sheet = host.querySelector("[data-dashboard-report]") as HTMLElement | null;
    const pages = Array.from(host.querySelectorAll("[data-dashboard-report-page]")) as HTMLElement[];
    if (!sheet || pages.length === 0) throw new Error("Report sheet did not render");
    await waitForImages(sheet);
    await downloadReportPdf(pages, report.fileName, onProgress);
  } finally {
    root.unmount();
    host.remove();
  }
}
