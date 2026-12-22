import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Building2,
  Edit,
  Factory,
  FileText,
  MessageSquare,
  ShieldCheck,
  Truck,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { AccentCard } from "../../components/quotations/AccentCard";
import { PreviewRow } from "../../components/reviews/ReviewFields";
import { contractService } from "../../api/contractService";
import { api } from "../../lib/api";
import type { ContractDetailResponse } from "../../types/contract.types";
import { ContractStatusPill } from "../../components/contracts/ContractStatusPill";
import { QuotationDocuments, type QuotationFile } from "../quotations/QuotationDocuments";
import { CommentDrawer } from "../../components/ui/CommentDrawer";

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";

function ReviewCard({
  accent,
  title,
  icon,
  rows,
}: {
  accent: string;
  title: string;
  icon: React.ReactNode;
  rows: { label: string; value?: string | number | null }[];
}) {
  return (
    <AccentCard accentColor={accent} title={title} icon={icon}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
        {rows.map((r) => (
          <PreviewRow key={r.label} label={r.label} value={r.value} />
        ))}
      </div>
    </AccentCard>
  );
}

export const ContractReviewPreview: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ContractDetailResponse | null>(null);
  const [showComments, setShowComments] = useState(false);
  const [commentCount, setCommentCount] = useState(0);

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
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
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
  const commercial = reviews.commercial || {};
  const production = reviews.production || {};
  const quality = reviews.quality || {};
  const supply = reviews.supplyChain || {};

  return (
    <DashboardLayout hideHeader>
      <div className="p-6 max-w-[1400px] mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-[32px] font-bold text-gray-900">Contract Review</h1>
            <p className="text-lg text-gray-600 mt-1">
              {c.contractNo} · <span className="text-[#A00000]">{c.customerName}</span>
            </p>
            <div className="flex items-center gap-4 mt-2 text-sm text-gray-500 flex-wrap">
              <span>Part: {c.partNo || "—"}</span>
              <span>Order: {c.orderNo || "—"}</span>
              <span>Promise Delivery Date: {fmtDate(c.date)}</span>
              <ContractStatusPill status={c.status} />
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowComments(true)}
              className="relative flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-gray-700 bg-white border border-gray-200 rounded-full hover:bg-gray-50 transition-colors"
              aria-label="Open comments"
            >
              <MessageSquare className="w-4 h-4" />
              Comments
              {commentCount > 0 ? (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-[#A00000] rounded-full">
                  {commentCount}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => navigate(`/contracts/edit/${c.id}`)}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#A00000] text-white rounded-full text-sm font-semibold hover:bg-[#8A0E1A]"
            >
              <Edit className="w-4 h-4" />
              Edit Review
            </button>
          </div>
        </div>

        <AccentCard accentColor="#A00000" title="Contract Details" icon={<FileText className="w-5 h-5 text-[#A00000]" />}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
            <PreviewRow label="Customer" value={c.customerName} />
            <PreviewRow label="Part No" value={c.partNo} />
            <PreviewRow label="Order No" value={c.orderNo} />
            <PreviewRow label="Promise Delivery Date" value={fmtDate(c.date)} />
            <PreviewRow label="Approved By" value={c.approvedBy} />
            <PreviewRow label="Final Approval" value={fmtDate(c.finalApprovalDate)} />
            <PreviewRow label="Cancellation" value={c.cancellation} />
            <PreviewRow label="Supplementary Info" value={c.supplementaryInfo} />
          </div>
          
          {(() => {
            let parsed: QuotationFile[] = [];
            try {
              if (Array.isArray(c.attachments)) {
                parsed = c.attachments.map(a => typeof a === 'string' ? { name: a.split('/').pop() || a, path: a } : a as any);
              } else if (typeof c.attachments === 'string') {
                const raw = JSON.parse(c.attachments);
                if (Array.isArray(raw)) parsed = raw.map(a => typeof a === 'string' ? { name: a.split('/').pop() || a, path: a } : a as any);
              }
            } catch(e) {}
            
            if (parsed.length > 0) {
              return (
                <div className="mt-6">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Attachments</label>
                  <QuotationDocuments files={parsed} onChange={() => {}} readOnly />
                </div>
              );
            }
            return null;
          })()}
        </AccentCard>

        <ReviewCard
          accent="#2563EB"
          title="Commercial Review"
          icon={<Building2 className="w-5 h-5 text-[#2563EB]" />}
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

        <ReviewCard
          accent="#7C3AED"
          title="Production Review"
          icon={<Factory className="w-5 h-5 text-[#7C3AED]" />}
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

        <ReviewCard
          accent="#059669"
          title="Quality Review"
          icon={<ShieldCheck className="w-5 h-5 text-[#059669]" />}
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

        <ReviewCard
          accent="#D97706"
          title="Supply Chain Review"
          icon={<Truck className="w-5 h-5 text-[#D97706]" />}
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
