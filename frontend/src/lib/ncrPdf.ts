import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import React from "react";
import { createRoot } from "react-dom/client";
import { NcrPdfDocument } from "../components/jobs/ncr/NcrPdfDocument";
import type { JobNcrFormData } from "../types/ncr.types";

/**
 * Renders the paginated SI-QC-012-01 Non Conformity Report offscreen
 * and captures each A4 page 1:1 to match the Live PDF Preview.
 */
export async function downloadNcrPdf(data: JobNcrFormData): Promise<void> {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-10000px";
  host.style.top = "0";
  host.style.width = "794px";
  host.style.background = "#ffffff";
  host.style.zIndex = "-1";
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(React.createElement(NcrPdfDocument, { data, previewMode: false }));
    await new Promise((resolve) => setTimeout(resolve, 180));
    const imgs = Array.from(host.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.onload = () => res();
              img.onerror = () => res();
            })
      )
    );

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const pageEls = Array.from(host.querySelectorAll<HTMLElement>("[data-ncr-page]"));

    for (let i = 0; i < pageEls.length; i++) {
      if (i > 0) pdf.addPage();
      const pageEl = pageEls[i];
      const canvas = await html2canvas(pageEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        width: 794,
        height: 1123,
      });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, pageWidthMm, pageHeightMm);
    }

    const safeName = (data.ncrNo || data.jobNo || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "-");
    pdf.save(`NCR-${safeName}.pdf`);
  } finally {
    root.unmount();
    host.remove();
  }
}
