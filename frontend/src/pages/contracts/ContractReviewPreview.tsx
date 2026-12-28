import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, MessageSquare } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { contractService } from "../../api/contractService";
import { api } from "../../lib/api";
import type { ContractDetailResponse } from "../../types/contract.types";
import { ContractStatusPill } from "../../components/contracts/ContractStatusPill";
import { QuotationDocuments, type QuotationFile } from "../quotations/QuotationDocuments";
import { CommentDrawer } from "../../components/ui/CommentDrawer";
import { QuotationDesignProvider } from "../../components/quotations/design/QuotationDesignProvider";
import { QuotationTextField } from "../../components/quotations/design/QuotationTextField";
import { QuotationCollapsibleCardHeader } from "../../components/quotations/QuotationCollapsibleCardHeader";
import { ShinyButton } from "../../components/ui/shiny-button";

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

const fmtVal = (v?: string | number | boolean | null): string => {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
};

function ContractReviewCard({
  title,
  rows,
  defaultCollapsed = false,
}: {
  title: string;
  rows: { label: string; value?: string | number | boolean | null }[];
  defaultCollapsed?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  return (
    <div className="q-quotation-card">
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        ariaLabel={collapsed ? `Expand ${title}` : `Collapse ${title}`}
      >
        <h2 className="q-card-title">{title}</h2>
      </QuotationCollapsibleCardHeader>
      <div
        className={`q-quotation-card__body-wrap ${
          collapsed ? "q-quotation-card__body-wrap--collapsed" : ""
        }`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
              {rows.map((r) => (
                <QuotationTextField
                  key={r.label}
                  id={`cr-${title.toLowerCase().replace(/\s+/g, "-")}-${r.label
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")}`}
                  label={r.label}
                  value={fmtVal(r.value)}
                  locked
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export const ContractReviewPreview: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ContractDetailResponse | null>(null);
  const [showComments, setShowComments] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [detailsCollapsed, setDetailsCollapsed] = useState(false);

  useEffect(() => {
    if (!id) return;
    contractService
      .getById(id)
      .then(setData)
      .catch((err) => toast.error(err?.response?.data?.message || "Failed to load contract"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    api
      .get(`/api/contract-comments/${id}`)
      .then((res) => {
        const roots = res.data?.comments ?? [];
        const count = (nodes: any[]): number =>
          nodes.reduce((sum, n) => sum + 1 + count(n.replies || []), 0);
        setCommentCount(count(roots));
      })
      .catch(() => setCommentCount(0));
  }, [id]);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full min-h-[60vh] p-12">
          <div className="animate-spin rounded-full h-11 w-11 border-b-2 border-[#9E0000]" />
        </div>
      </DashboardLayout>
    );
  }

  if (!data) {
    return (
      <DashboardLayout hideHeader>
        <div className="p-12 text-center text-gray-500">Contract not found.</div>
      </DashboardLayout>
    );
  }

  const { contract: c, reviews } = data;
  const isApproved = String(c.status || "").trim().toLowerCase() === "approved";
  const commercial = reviews.commercial || {};
  const production = reviews.production || {};
  const quality = reviews.quality || {};
  const supply = reviews.supplyChain || {};

  let parsedAttachments: QuotationFile[] = [];
  try {
    if (Array.isArray(c.attachments)) {
      parsedAttachments = c.attachments.map((a) =>
        typeof a === "string" ? { name: a.split("/").pop() || a, path: a } : (a as any)
      );
    } else if (typeof c.attachments === "string") {
      const raw = JSON.parse(c.attachments);
      if (Array.isArray(raw)) {
        parsedAttachments = raw.map((a) =>
          typeof a === "string" ? { name: a.split("/").pop() || a, path: a } : (a as any)
        );
      }
    }
  } catch {
    parsedAttachments = [];
  }

  return (
    <DashboardLayout hideHeader>
      <QuotationDesignProvider>
        <div
          id="quotation-form"
          className="w-full px-3 sm:px-6 pt-3 pb-8 sm:pt-4 sm:pb-10 max-w-full overflow-x-clip"
        >
          {/* Sticky Header Bar matching QuotationHeaderTabs */}
          <div className="sticky top-0 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[#e2e8f0] bg-[#F8FAFC]/95 backdrop-blur-sm">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="q-page-title">{c.contractNo || `Contract #${c.id}`}</h1>
                <ContractStatusPill status={c.status} />
              </div>
              <p className="q-page-subtitle mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="q-page-subtitle-em">{c.customerName || "—"}</span>
                <span aria-hidden>·</span>
                <span>Part: {c.partNo || "—"}</span>
                <span aria-hidden>·</span>
                <span>Order: {c.orderNo || "—"}</span>
                <span aria-hidden>·</span>
                <span>Promise Delivery: {fmtDate(c.date)}</span>
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap justify-start sm:justify-end">
              <button
                type="button"
                onClick={() => navigate("/contracts")}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#cbd5e1] bg-white text-[13px] font-medium text-[#334155] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setShowComments(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#cbd5e1] bg-white text-[13px] font-medium text-[#334155] hover:bg-slate-50 transition-colors cursor-pointer"
                aria-label="Open comments"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Comments</span>
                {commentCount > 0 ? (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-[#A00000] rounded-full">
                    {commentCount}
                  </span>
                ) : null}
              </button>
              {!isApproved && (
                <ShinyButton type="button" onClick={() => navigate(`/contracts/edit/${c.id}`)}>
                  Edit Review
                </ShinyButton>
              )}
            </div>
          </div>

          {/* 2-Column Quotation-Style Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full max-w-full">
            <div className="space-y-6 min-w-0">
              <div className="q-quotation-card">
                <QuotationCollapsibleCardHeader
                  collapsed={detailsCollapsed}
                  onToggle={() => setDetailsCollapsed((v) => !v)}
                  ariaLabel={detailsCollapsed ? "Expand contract details" : "Collapse contract details"}
                >
                  <h2 className="q-card-title">Contract Details</h2>
                </QuotationCollapsibleCardHeader>
                <div
                  className={`q-quotation-card__body-wrap ${
                    detailsCollapsed ? "q-quotation-card__body-wrap--collapsed" : ""
                  }`}
                >
                  <div className="q-quotation-card__body-inner">
                    <div className="q-quotation-card__body space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
                        <QuotationTextField
                          id="cr-detail-customer"
                          label="Customer"
                          value={fmtVal(c.customerName)}
                          locked
                        />
                        <QuotationTextField
                          id="cr-detail-part"
                          label="Part No"
                          value={fmtVal(c.partNo)}
                          locked
                        />
                        <QuotationTextField
                          id="cr-detail-order"
                          label="Order No"
                          value={fmtVal(c.orderNo)}
                          locked
                        />
                        <QuotationTextField
                          id="cr-detail-date"
                          label="Promise Delivery Date"
                          value={fmtDate(c.date)}
                          locked
                        />
                        <QuotationTextField
                          id="cr-detail-approved-by"
                          label="Approved By"
                          value={fmtVal(c.approvedBy)}
                          locked
                        />
                        <QuotationTextField
                          id="cr-detail-final-approval"
                          label="Final Approval"
                          value={fmtDate(c.finalApprovalDate)}
                          locked
                        />
                        <QuotationTextField
                          id="cr-detail-cancellation"
                          label="Cancellation"
                          value={fmtVal(c.cancellation)}
                          locked
                        />
                        <QuotationTextField
                          id="cr-detail-supplementary"
                          label="Supplementary Info"
                          value={fmtVal(c.supplementaryInfo)}
                          locked
                        />
                      </div>

                      {parsedAttachments.length > 0 && (
                        <div className="pt-2 border-t border-slate-100">
                          <p className="text-[11px] font-semibold text-slate-500 mb-2">Attachments</p>
                          <QuotationDocuments files={parsedAttachments} onChange={() => {}} readOnly />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <ContractReviewCard
                title="Commercial Review"
                rows={[
                  { label: "Done Before", value: commercial.doneBefore },
                  { label: "PO Match", value: commercial.poMatch },
                  { label: "Drawing Match", value: commercial.drawingMatch },
                  { label: "Drawing Supplied", value: commercial.drawingSupplied },
                  { label: "Revision No", value: commercial.revisionNo },
                  { label: "Parts In Stock", value: commercial.partsInStock },
                  { label: "Inspection Required", value: commercial.inspectionRequired },
                  { label: "Reviewed By", value: commercial.reviewedBy },
                  { label: "Complete", value: commercial.isCompleted },
                  { label: "Notes", value: commercial.notes },
                ]}
              />

              <ContractReviewCard
                title="Production Review"
                rows={[
                  { label: "Routing Required", value: production.routingRequired },
                  { label: "Routing Correct", value: production.routingCorrect },
                  { label: "Programme Available", value: production.programmeAvailable },
                  { label: "Customer Req Met", value: production.customerReqMet },
                  { label: "Capacity / Lead Time", value: production.capacityGivenLeadTime },
                  { label: "Coating Required", value: production.coatingRequired },
                  { label: "Testing Required", value: production.testingRequired },
                  { label: "Raw Material Size", value: production.rawMaterialSize },
                  { label: "Special Tooling", value: production.specialTolling },
                  { label: "Sub-Con Operations", value: production.subConOperationsRequired },
                  { label: "Reviewed By", value: production.reviewedBy },
                  { label: "Complete", value: production.isCompleted },
                  { label: "Notes", value: production.notes },
                ]}
              />
            </div>

            <div className="space-y-6 min-w-0">
              <ContractReviewCard
                title="Quality Review"
                rows={[
                  { label: "Additional Docs", value: quality.additionalDocs },
                  { label: "Additional Specs", value: quality.additionalSpecs },
                  { label: "Docs Received", value: quality.docsReceived },
                  { label: "Equipment Available", value: quality.equipmentAvailable },
                  { label: "Inspection Report Required", value: quality.inspectionReportRequired },
                  { label: "Inspection Required", value: quality.inspectionRequired },
                  { label: "100% Inspection", value: quality.require100Inspection },
                  { label: "Plating/Coating Specs", value: quality.platingCoatingSpecsRequired },
                  { label: "Testing Specs", value: quality.testingSpecsRequired },
                  { label: "Risk Flag", value: quality.riskFlag },
                  { label: "Marking Details", value: quality.markingDetails },
                  { label: "Reviewed By", value: quality.reviewedBy },
                  { label: "Complete", value: quality.isCompleted },
                  { label: "Notes", value: quality.notes },
                ]}
              />

              <ContractReviewCard
                title="Supply Chain Review"
                rows={[
                  { label: "Supplier Available", value: supply.supplierAvailable },
                  { label: "Cost Verified", value: supply.costVerified },
                  { label: "Logistics Clear", value: supply.logisticsClear },
                  { label: "Supply Lead Time", value: supply.supplyLeadTime },
                  { label: "Contracts Check", value: supply.contractsCheck },
                  { label: "Item Codes OK", value: supply.itemCodesOk },
                  { label: "Warehouse Available", value: supply.warehouseAvailable },
                  { label: "Material From Stock", value: supply.materialAvailableFromStock },
                  { label: "Approved Suppliers", value: supply.approvedSuppliersAvailable },
                  { label: "Quotations Received", value: supply.quotationsReceived },
                  { label: "Reviewed By", value: supply.reviewedBy },
                  { label: "Complete", value: supply.isCompleted },
                  { label: "Notes", value: supply.notes },
                ]}
              />
            </div>
          </div>
        </div>
      </QuotationDesignProvider>

      {c.id ? (
        <CommentDrawer
          open={showComments}
          entityId={c.id}
          entityType="contract"
          title="Contract comments"
          onClose={() => setShowComments(false)}
          onCountChange={setCommentCount}
        />
      ) : null}
    </DashboardLayout>
  );
};
