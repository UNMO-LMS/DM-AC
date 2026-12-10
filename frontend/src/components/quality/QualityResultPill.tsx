import React from "react";
import type { QualityReportResult } from "../../types/qualityReport.types";

const STYLES: Record<QualityReportResult, string> = {
  pass: "bg-[#D1FAE5] text-[#047857]",
  fail: "bg-[#FEE2E2] text-[#B91C1C]",
  conditional: "bg-[#FEF3C7] text-[#B45309]",
};

const LABELS: Record<QualityReportResult, string> = {
  pass: "Pass",
  fail: "Fail",
  conditional: "Conditional",
};

interface Props {
  result: QualityReportResult;
}

export const QualityResultPill: React.FC<Props> = ({ result }) => (
  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${STYLES[result]}`}>
    {LABELS[result]}
  </span>
);
