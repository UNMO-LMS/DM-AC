/** Chrome header/footer band height in SI PDF templates (see siPdfChrome). */
export const SI_PDF_CHROME_BAND_MM = 16;

/** Extra gap below the red header before body text (~5px at 96dpi). Applies on every page. */
export const SI_PDF_REPORT_BODY_TOP_CLEARANCE_PX = 5;
export const SI_PDF_REPORT_BODY_TOP_CLEARANCE_MM =
  (SI_PDF_REPORT_BODY_TOP_CLEARANCE_PX / 96) * 25.4;

export const SI_PDF_REPORT_MARGIN_TOP_MM =
  SI_PDF_CHROME_BAND_MM + SI_PDF_REPORT_BODY_TOP_CLEARANCE_MM;
export const SI_PDF_REPORT_MARGIN_BOTTOM_MM = SI_PDF_CHROME_BAND_MM;

export const siPdfReportPageMargins = {
  top: `${SI_PDF_REPORT_MARGIN_TOP_MM}mm`,
  right: "0mm",
  bottom: `${SI_PDF_REPORT_MARGIN_BOTTOM_MM}mm`,
  left: "0mm",
} as const;
