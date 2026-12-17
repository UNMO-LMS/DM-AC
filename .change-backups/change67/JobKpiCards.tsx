import React from "react";
import { fmtJobCurrency } from "../../lib/jobUtils";
import type { JobDetail } from "../../types/job.types";
import { useJobCostSummary } from "../../hooks/useJobCostSummary";
import { CountUpValue } from "../ui/CountUpValue";
import materialCostIcon from "../../assets/jobs/materialcost.svg";
import laborCostIcon from "../../assets/jobs/laborcost.svg";
import totalCostIcon from "../../assets/jobs/totalcost.svg";
import marginIcon from "../../assets/jobs/margin.svg";
import revenueIcon from "../../assets/jobs/revenue.svg";

interface Props {
  job: JobDetail;
}

const KPI_ICON_BACKGROUNDS = {
  material: "bg-[#A000001A]",
  labor: "bg-[#27AE6033]",
  total: "bg-[#F39C1233]",
  margin: "bg-[#2D7DD233]",
  revenue: "bg-[#F6DEFF]",
} as const;

const KpiCard: React.FC<{
  label: string;
  value: string;
  estimate: string;
  iconSrc: string;
  iconBg: string;
  editable?: boolean;
  editValue?: string;
  onEdit?: (v: string) => void;
  animatedValue?: number;
}> = ({ label, value, estimate, iconSrc, iconBg, editable, editValue, onEdit, animatedValue }) => (
  <div className="job-kpi-card min-w-0">
    <div className="flex items-start justify-between gap-2">
      <p className="job-kpi-card-label">{label}</p>
      <div className={`job-kpi-card-icon-wrap shrink-0 ${iconBg}`}>
        <img src={iconSrc} alt="" className="w-5 h-5" aria-hidden />
      </div>
    </div>
    {editable && onEdit ? (
      <input
        type="number"
        step="0.01"
        value={editValue ?? ""}
        onChange={(e) => onEdit(e.target.value)}
        className="job-kpi-card-value bg-transparent border-b border-gray-200 focus:border-[#A00000] outline-none w-full mt-1"
      />
    ) : (
      <p className="job-kpi-card-value truncate mt-1">
        {animatedValue != null ? <CountUpValue target={animatedValue} /> : value}
      </p>
    )}
    <p className="job-kpi-card-estimate mt-1">{estimate}</p>
  </div>
);

export const JobKpiCards: React.FC<Props> = ({ job }) => {
  const summary = useJobCostSummary(job);
  const isFullySubcontracted =
    !!job.is_fully_subcontracted || job.sourceType === "subcontract_full";

  if (isFullySubcontracted) {
    const subconCost =
      summary.subcontractCost > 0 ? summary.subcontractCost : summary.totalCost;
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <KpiCard
          label="Total Subcon Cost"
          value={fmtJobCurrency(subconCost)}
          estimate={
            subconCost > 0
              ? "From linked subcontract purchase order(s)"
              : "Create PO — cost appears when the order is saved"
          }
          iconSrc={revenueIcon}
          iconBg={KPI_ICON_BACKGROUNDS.revenue}
          animatedValue={subconCost > 0 ? subconCost : undefined}
        />
        <KpiCard
          label="Margin"
          value={fmtJobCurrency(summary.margin)}
          estimate="Revenue − subcon cost"
          iconSrc={marginIcon}
          iconBg={KPI_ICON_BACKGROUNDS.margin}
          animatedValue={summary.margin}
        />
      </div>
    );
  }

  const visibleCardsCount = [
    summary.showMaterialCostCard,
    summary.showLaborCostCard,
    summary.showTotalCostCard,
    summary.showMarginCard,
    summary.showRevenueCard,
  ].filter(Boolean).length;

  if (visibleCardsCount === 0) return null;

  const gridColsClass =
    visibleCardsCount === 1
      ? "grid-cols-1"
      : visibleCardsCount === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : visibleCardsCount === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : visibleCardsCount === 4
            ? "grid-cols-2 lg:grid-cols-4"
            : "grid-cols-2 lg:grid-cols-5";

  const totalCostEstimate =
    summary.showMaterialCostCard && summary.showLaborCostCard
      ? summary.subcontractCost > 0
        ? "Material + Labor + Subcontract PO"
        : "Material + Labor"
      : summary.subcontractCost > 0
        ? "Includes Subcontract PO"
        : summary.showLaborCostCard
          ? "Internal Labor Cost"
          : "Production Cost";

  return (
    <div className={`grid ${gridColsClass} gap-3`}>
      {summary.showMaterialCostCard && (
        <KpiCard
          label="Material Cost"
          value={fmtJobCurrency(summary.materialCost)}
          estimate="From BOM"
          iconSrc={materialCostIcon}
          iconBg={KPI_ICON_BACKGROUNDS.material}
          animatedValue={summary.materialCost}
        />
      )}
      {summary.showLaborCostCard && (
        <KpiCard
          label="Labor Cost"
          value={fmtJobCurrency(summary.laborCost)}
          estimate={summary.laborCostEstimateLabel}
          iconSrc={laborCostIcon}
          iconBg={KPI_ICON_BACKGROUNDS.labor}
          animatedValue={summary.laborCost}
        />
      )}
      {summary.showTotalCostCard && (
        <KpiCard
          label="Total Cost"
          value={fmtJobCurrency(summary.totalCost)}
          estimate={totalCostEstimate}
          iconSrc={totalCostIcon}
          iconBg={KPI_ICON_BACKGROUNDS.total}
          animatedValue={summary.totalCost}
        />
      )}
      {summary.showMarginCard && (
        <KpiCard
          label="Margin"
          value={fmtJobCurrency(summary.margin)}
          estimate="Revenue − Total cost"
          iconSrc={marginIcon}
          iconBg={KPI_ICON_BACKGROUNDS.margin}
          animatedValue={summary.margin}
        />
      )}
      {summary.showRevenueCard && (
        <KpiCard
          label="Revenue (Item Price)"
          value={fmtJobCurrency(summary.revenue)}
          estimate={`Qty: ${job.item_quantity ?? job.total_order ?? 0}`}
          iconSrc={revenueIcon}
          iconBg={KPI_ICON_BACKGROUNDS.revenue}
          animatedValue={summary.revenue}
        />
      )}
    </div>
  );
};
