import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Building2,
  CheckCircle,
  Factory,
  FileText,
  Settings2,
  ShieldCheck,
  Truck,
} from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { FormHeroShell, heroPillClass } from "../../components/forms/FormHeroShell";
import { contractService } from "../../api/contractService";
import { api } from "../../lib/api";
import { sortBySearchRelevance } from "../../utils/searchRelevance";
import { DEFAULT_CONTRACT_REVIEW_TEMPLATE } from "../../lib/defaultContractReviewTemplate";
import { ContractSchemaEditorModal } from "../../components/modals/ContractSchemaEditorModal";
import { DynamicReviewSection } from "../../components/reviews/DynamicReviewSection";
import { FormSection } from "../../components/forms/FormSection";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { WorkflowPageTagsBanner } from "../../components/shared/WorkflowPageTagsBanner";
import { DocumentWorkflowTagsPanel } from "../../components/shared/DocumentWorkflowTagsPanel";
import { ReviewGrid, TextAreaField, TextField } from "../../components/reviews/ReviewFields";
import {
  emptyCommercialReview,
  emptyProductionReview,
  emptyQualityReview,
  emptySupplyChainReview,
  type ContractCommercialReview,
  type ContractPayload,
  type ContractProductionReview,
  type ContractQualityReview,
  type ContractSupplyChainReview,
  type YesNo,
} from "../../types/contract.types";
import { showConfirmModal } from "../../components/ui/ConfirmModal";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { QuotationDocuments, type QuotationFile } from "../quotations/QuotationDocuments";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useEmployees } from "../../hooks/useEmployees";
import { useCustomerList } from "../../hooks/useCustomers";
import { ContractQuotationLinkFields } from "../../components/contracts/ContractQuotationLinkFields";
import { ContractStandaloneLinkFields } from "../../components/contracts/ContractStandaloneLinkFields";
import {
  deriveContractStatusFromReviews,
  deriveSectionWorkflowStatus,
  hasAnyCoreSectionRejected,
  SECTION_REJECTION_CONFIRM,
  sectionWorkflowStyle,
  workflowStatesFromReviews,
  CONTRACT_CORE_REVIEW_SECTION_KEYS,
  type ContractCoreReviewSectionKey,
} from "../../components/contracts/contractSectionWorkflow";
import { quotationService } from "../../api/quotationService";
import { salesOrderService } from "../../api/salesOrderService";
import type { ContractQuotationContext } from "../../types/contract.types";
import {
  countUnansweredChecklistFields,
  getUnansweredChecklistFieldIds,
  isDynamicChecklistComplete,
} from "../../lib/contractReviewSectionProgress";

export const ContractForm: React.FC = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const { user } = useCurrentUser();
  const currentUserName = user?.fullName || user?.email || "";
  const { employees } = useEmployees();
  const { customers } = useCustomerList();
  const [isDirty, setIsDirty] = useState(false);
  const isDirtyRef = useRef(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
  const customerWrapRef = useRef<HTMLDivElement | null>(null);
  const [partNo, setPartNo] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [supplementaryInfo, setSupplementaryInfo] = useState("");
  const [finalApprovalDate, setFinalApprovalDate] = useState("");
  const [approvedBy, setApprovedBy] = useState("");
  const [quotationId, setQuotationId] = useState<number | null>(null);
  const [salesOrderId, setSalesOrderId] = useState<number | null>(null);
  const [salesOrderItemId, setSalesOrderItemId] = useState<number | null>(null);
  const [quotationContext, setQuotationContext] = useState<ContractQuotationContext | null>(null);
  const [customerPoMode, setCustomerPoMode] = useState<YesNo>("No");
  const [customerRfq, setCustomerRfq] = useState("");

  const [commercial, setCommercial] = useState<ContractCommercialReview>(emptyCommercialReview());
  const [production, setProduction] = useState<ContractProductionReview>(emptyProductionReview());
  const [quality, setQuality] = useState<ContractQualityReview>(emptyQualityReview());
  const [supplyChain, setSupplyChain] = useState<ContractSupplyChainReview>(emptySupplyChainReview());
  const [attachments, setAttachments] = useState<QuotationFile[]>([]);
  const [templateSchema, setTemplateSchema] = useState<any>(DEFAULT_CONTRACT_REVIEW_TEMPLATE);
  const [templateVersionId, setTemplateVersionId] = useState<number | null>(null);
  const [commercialDynamic, setCommercialDynamic] = useState<Record<string, any>>({});
  const [productionDynamic, setProductionDynamic] = useState<Record<string, any>>({});
  const [qualityDynamic, setQualityDynamic] = useState<Record<string, any>>({});
  const [supplyChainDynamic, setSupplyChainDynamic] = useState<Record<string, any>>({});
  const [isCompleted, setIsCompleted] = useState(false);
  const [customSchema, setCustomSchema] = useState<any>(null);
  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [checklistFieldErrors, setChecklistFieldErrors] = useState<
    Partial<Record<ContractCoreReviewSectionKey, Set<string>>>
  >({});

  const contractId = isEdit && id ? Number(id) : null;

  const reviewerOptions = [...employees.map((employee) => employee.fullName)];
  const customerSuggestions = customerName.trim()
    ? sortBySearchRelevance(
        customers.filter(
          (customer) =>
            customer.customerName.toLowerCase().includes(customerName.toLowerCase()) ||
            (customer.company && customer.company.toLowerCase().includes(customerName.toLowerCase()))
        ),
        customerName.trim(),
        (c) => [
          { text: c.customerName, weight: 1.0 },
          { text: c.company, weight: 0.8 },
        ]
      )
    : [];
  const reviewSelectClass =
    "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]";
  const renderReviewedBySelect = (value: string, onChange: (value: string) => void) => {
    const extraOptions = new Set<string>(reviewerOptions);
    if (value) extraOptions.add(value);
    if (currentUserName) extraOptions.add(currentUserName);

    return (
      <div>
        <label className="block text-sm font-semibold text-gray-700">Reviewed By</label>
        <select
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          className={reviewSelectClass}
        >
          <option value="" disabled>
            {reviewerOptions.length ? "Select reviewer" : "No reviewers available"}
          </option>
          {Array.from(extraOptions).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const refreshQuotationContext = useCallback(async (qid: number | null) => {
    if (!qid) {
      setQuotationContext(null);
      return;
    }
    try {
      const q = await quotationService.getById(qid);
      const isRejected = String(q.status || "").toLowerCase() === "rejected";
      setQuotationContext({
        quotationId: qid,
        quotationNumber: q.quotation_number ?? null,
        quotationStatus: q.status ?? null,
        isRejected,
        isReadOnly: isRejected,
      });
    } catch {
      /* keep prior context */
    }
  }, []);

  useEffect(() => {
    if (quotationId) refreshQuotationContext(quotationId);
  }, [quotationId, refreshQuotationContext]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && quotationId) {
        refreshQuotationContext(quotationId);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [quotationId, refreshQuotationContext]);

  const contractDetailsComplete = useMemo(() => {
    const base = Boolean(customerId && customerName.trim() && date);
    if (!base) return false;
    if (customerPoMode === "Yes") {
      return Boolean(orderNo.trim() && partNo.trim());
    }
    return Boolean((quotationId || salesOrderItemId) && partNo.trim());
  }, [customerId, customerName, quotationId, salesOrderItemId, partNo, date, orderNo, customerPoMode]);

  const attachmentsSectionDone = attachments.length > 0;
  const effectiveFinalApprover = (approvedBy || currentUserName || "").trim();
  const finalSectionDone = Boolean(effectiveFinalApprover && finalApprovalDate);

  const mergedSectionStates = useMemo(
    () =>
      workflowStatesFromReviews(
        { commercial, production, quality, supplyChain },
        { attachmentsDone: attachmentsSectionDone, finalDone: finalSectionDone }
      ),
    [commercial, production, quality, supplyChain, attachmentsSectionDone, finalSectionDone]
  );

  const quotationLocked = Boolean(quotationContext?.isReadOnly) && customerPoMode !== "Yes";
  const sectionRejectionActive = hasAnyCoreSectionRejected(mergedSectionStates, {
    commercial,
    production,
    quality,
    supplyChain,
  });
  // Rejected sections lock only after save (isCompleted from server), not while drafting rejection.
  const historicalLock = quotationLocked || isCompleted;
  const formReadOnly = historicalLock;
  const fieldsReadOnly = formReadOnly;
  const saveDisabled = saving || quotationLocked || (isCompleted && !sectionRejectionActive);

  const schemaKeyForSection = (
    key: ContractCoreReviewSectionKey
  ): "commercial" | "production" | "quality" | "supplyChain" =>
    key === "supply_chain" ? "supplyChain" : key;

  const checklistCompleteForSection = (key: ContractCoreReviewSectionKey) => {
    const schemaKey = schemaKeyForSection(key);
    const schema = templateSchema?.[schemaKey];
    const values =
      schemaKey === "commercial"
        ? commercialDynamic
        : schemaKey === "production"
          ? productionDynamic
          : schemaKey === "quality"
            ? qualityDynamic
            : supplyChainDynamic;
    return isDynamicChecklistComplete(schema, values);
  };

  const allRequiredQuestionsAnswered = useMemo(
    () => CONTRACT_CORE_REVIEW_SECTION_KEYS.every((key) => checklistCompleteForSection(key)),
    [
      templateSchema,
      commercialDynamic,
      productionDynamic,
      qualityDynamic,
      supplyChainDynamic,
    ]
  );

  const dynamicValuesForSchemaKey = (schemaKey: "commercial" | "production" | "quality" | "supplyChain") => {
    if (schemaKey === "commercial") return commercialDynamic;
    if (schemaKey === "production") return productionDynamic;
    if (schemaKey === "quality") return qualityDynamic;
    return supplyChainDynamic;
  };

  const setDynamicValuesForSchemaKey = (
    schemaKey: "commercial" | "production" | "quality" | "supplyChain",
    next: Record<string, unknown>
  ) => {
    if (schemaKey === "commercial") setCommercialDynamic(next);
    else if (schemaKey === "production") setProductionDynamic(next);
    else if (schemaKey === "quality") setQualityDynamic(next);
    else setSupplyChainDynamic(next);
  };

  const handleChecklistDynamicChange = (
    sectionKey: ContractCoreReviewSectionKey,
    schemaKey: "commercial" | "production" | "quality" | "supplyChain",
    next: Record<string, unknown>
  ) => {
    setDynamicValuesForSchemaKey(schemaKey, next);
    const errorIds = checklistFieldErrors[sectionKey];
    if (errorIds?.size) {
      const stillMissing = new Set(
        getUnansweredChecklistFieldIds(templateSchema?.[schemaKey], next)
      );
      const pruned = new Set(errorIds);
      for (const id of errorIds) {
        if (!stillMissing.has(id)) pruned.delete(id);
      }
      setChecklistFieldErrors((prev) => {
        if (pruned.size === 0) {
          const { [sectionKey]: _, ...rest } = prev;
          return rest;
        }
        return { ...prev, [sectionKey]: pruned };
      });
    }
    setIsDirty(true);
    isDirtyRef.current = true;
  };

  const handleSectionAcceptedChange = (
    sectionKey: ContractCoreReviewSectionKey,
    apply: (isCompleted: YesNo | undefined) => void,
    v: YesNo | undefined
  ) => {
    if (v === "Yes" && !checklistCompleteForSection(sectionKey)) {
      const schemaKey = schemaKeyForSection(sectionKey);
      const values = dynamicValuesForSchemaKey(schemaKey);
      const missingIds = getUnansweredChecklistFieldIds(templateSchema?.[schemaKey], values);
      setChecklistFieldErrors((prev) => ({ ...prev, [sectionKey]: new Set(missingIds) }));
      const missing = missingIds.length;
      toast.error(
        missing === 1
          ? "Answer the remaining required question in this section before accepting it."
          : `Answer all ${missing} required questions in this section before accepting it.`
      );
      return;
    }
    if (v === "No") {
      showConfirmModal({
        title: SECTION_REJECTION_CONFIRM.title,
        message: SECTION_REJECTION_CONFIRM.message,
        confirmText: "Yes, reject section",
        cancelText: "Cancel",
        type: "danger",
        onConfirm: () => {
          apply("No");
          setIsDirty(true);
          isDirtyRef.current = true;
        },
      });
      return;
    }
    if (v === "Yes") {
      setChecklistFieldErrors((prev) => {
        const { [sectionKey]: _, ...rest } = prev;
        return rest;
      });
    }
    apply(v);
    setIsDirty(true);
    isDirtyRef.current = true;
  };

  const checklistSubtitle = (schemaKey: "commercial" | "production" | "quality" | "supplyChain", values: Record<string, unknown>) => {
    const schema = templateSchema?.[schemaKey];
    const missing = countUnansweredChecklistFields(schema, values);
    if (missing === 0) return undefined;
    return `${missing} required question${missing === 1 ? "" : "s"} still unanswered`;
  };

  const sectionStatusChip = (
    review?: { isCompleted?: string | null },
    sectionDone?: boolean,
    sectionKey?: ContractCoreReviewSectionKey
  ) => {
    const checklistOk = sectionKey ? checklistCompleteForSection(sectionKey) : true;
    const status = deriveSectionWorkflowStatus(review, sectionDone, null, checklistOk);
    const { badge, label, icon: Icon } = sectionWorkflowStyle(status);
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${badge}`}
      >
        <Icon className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  };

  const sectionCardClass = (
    review?: { isCompleted?: string | null },
    sectionDone?: boolean,
    sectionKey?: ContractCoreReviewSectionKey
  ) => {
    const checklistOk = sectionKey ? checklistCompleteForSection(sectionKey) : true;
    return sectionWorkflowStyle(deriveSectionWorkflowStatus(review, sectionDone, null, checklistOk)).card;
  };

  useEffect(() => {
    if (!id) {
      // Fetch the active template schema for new contracts
      api.get("/api/contract-templates/active").then(res => {
        if (res.data?.schema) {
          setTemplateSchema(res.data.schema);
          setTemplateVersionId(res.data.id);
        }
      }).catch(console.error);

      const qidParam = searchParams.get("quotationId");
      const soIdParam = searchParams.get("salesOrderId");
      const soItemParam = searchParams.get("salesOrderItemId");
      const partParam = searchParams.get("partNo");
      const customerParam = searchParams.get("customerName");
      if (customerParam) {
        setCustomerName(decodeURIComponent(customerParam));
      }
      if (partParam) {
        setPartNo(decodeURIComponent(partParam));
      }
      if (soItemParam) {
        const soItemId = Number(soItemParam);
        const soId = soIdParam ? Number(soIdParam) : NaN;
        if (Number.isFinite(soItemId)) {
          setSalesOrderItemId(soItemId);
          if (Number.isFinite(soId)) setSalesOrderId(soId);
          const loadSoId = Number.isFinite(soId) ? soId : null;
          if (loadSoId) {
            salesOrderService
              .getById(loadSoId)
              .then((o) => {
                setOrderNo(o.sales_order_number || String(loadSoId));
                if (!customerParam) {
                  setCustomerName(o.customer?.customerName || o.customer_name || "");
                }
                const match = customers.find(
                  (c) =>
                    c.id === o.customer_id ||
                    (o.customer_name &&
                      c.customerName.trim().toLowerCase() === o.customer_name.trim().toLowerCase())
                );
                if (match) setCustomerId(match.id);
                if (o.quotation?.id) setQuotationId(o.quotation.id);
              })
              .catch(() => {
                /* keep URL params */
              });
          }
        }
      } else if (qidParam) {
        const qid = Number(qidParam);
        if (Number.isFinite(qid)) {
          setQuotationId(qid);
          quotationService
            .getById(qid)
            .then((q) => {
              setOrderNo(q.quotation_number || String(qid));
              if (!customerParam) {
                setCustomerName(q.customer_name || q.customer?.customerName || "");
              }
              const match = customers.find(
                (c) =>
                  c.id === q.customer_id ||
                  c.id === q.customer?.id ||
                  (q.customer_name &&
                    c.customerName.trim().toLowerCase() === q.customer_name.trim().toLowerCase())
              );
              if (match) setCustomerId(match.id);
            })
            .catch(() => {
              /* keep URL params */
            });
        }
      }
      return;
    }
    setLoading(true);
    contractService
      .getById(id)
      .then(({ contract, reviews }) => {
        setCustomerName(contract.customerName || "");
        const matchingCustomer = customers.find((c) => c.customerName === contract.customerName);
        setCustomerId(matchingCustomer?.id ?? null);
        setPartNo(contract.partNo || "");
        setOrderNo(contract.orderNo || "");
        setDate(contract.date ? String(contract.date).split("T")[0] : "");
        setSupplementaryInfo(contract.supplementaryInfo || "");
        setFinalApprovalDate(contract.finalApprovalDate ? String(contract.finalApprovalDate).split("T")[0] : "");
        setApprovedBy(contract.approvedBy || "");
        setQuotationId(
          contract.quotationId ??
            contract.quotation_id ??
            contract.quotationContext?.quotationId ??
            null
        );
        setSalesOrderId(contract.salesOrderId ?? contract.sales_order_id ?? null);
        setSalesOrderItemId(contract.salesOrderItemId ?? contract.sales_order_item_id ?? null);
        setQuotationContext(contract.quotationContext ?? null);
        setCustomerPoMode(contract.has_customer_po === "Yes" ? "Yes" : "No");
        setCustomerRfq(contract.customer_rfq || "");
        const isApprovedOrCompleted =
          (contract.is_completed || String(contract.status || "").toLowerCase() === "approved") &&
          String(contract.status || "").toLowerCase() !== "pending";
        setIsCompleted(isApprovedOrCompleted);
        setCustomSchema(contract.cr_custom_schema || null);

        // Load the template schema it was saved with or the active one
        if (contract.cr_custom_schema) {
          setTemplateSchema(contract.cr_custom_schema);
        } else if (contract.cr_template_version_id) {
          api.get(`/api/contract-templates/${contract.cr_template_version_id}`)
            .then(res => setTemplateSchema(res.data.schema))
            .catch(err => {
              console.error(err);
              api.get("/api/contract-templates/active").then(res => setTemplateSchema(res.data.schema)).catch(console.error);
            });
        } else {
          api.get("/api/contract-templates/active").then(res => setTemplateSchema(res.data.schema)).catch(console.error);
        }

        const savedStates = ((contract.sectionWorkflowStates || (contract as any).section_workflow_states) || {}) as Record<string, string>;
        const isContractRejectedOverall = String(contract.status || "").toLowerCase() === "rejected" || contract.cancellation === "Yes";

        const normalizeRev = (rev: any, sectionKey: string) => {
          if (!rev) return rev;
          if (rev.isCompleted === "Yes") return { ...rev, isCompleted: "Yes" as YesNo };
          if (savedStates[sectionKey] === "rejected" || (isContractRejectedOverall && rev.isCompleted === "No")) {
            return { ...rev, isCompleted: "No" as YesNo };
          }
          return { ...rev, isCompleted: undefined };
        };

        setCommercial({ ...emptyCommercialReview(), ...normalizeRev(reviews.commercial, "commercial") });
        setProduction({ ...emptyProductionReview(), ...normalizeRev(reviews.production, "production") });
        setQuality({ ...emptyQualityReview(), ...normalizeRev(reviews.quality, "quality") });
        setSupplyChain({ ...emptySupplyChainReview(), ...normalizeRev(reviews.supplyChain, "supply_chain") });
        setTemplateVersionId(contract.cr_template_version_id || null);
        setCommercialDynamic(contract.commercial_dynamic_responses || {});
        setProductionDynamic(contract.production_dynamic_responses || {});
        setQualityDynamic(contract.quality_dynamic_responses || {});
        setSupplyChainDynamic(contract.supply_chain_dynamic_responses || {});

        let parsed: QuotationFile[] = [];
        try {
          if (Array.isArray(contract.attachments)) {
            parsed = contract.attachments.map(a => typeof a === 'string' ? { name: a.split('/').pop() || a, path: a } : a as any);
          } else if (typeof contract.attachments === 'string') {
            const raw = JSON.parse(contract.attachments);
            if (Array.isArray(raw)) parsed = raw.map(a => typeof a === 'string' ? { name: a.split('/').pop() || a, path: a } : a as any);
          }
        } catch (e) { }
        setAttachments(parsed);
      })
      .catch((err) => toast.error(err?.response?.data?.message || "Failed to load contract"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    const trimmedName = customerName.trim();
    if (!trimmedName) {
      setCustomerId(null);
      return;
    }

    const matchingCustomer = customers.find(
      (c) => c.customerName.trim().toLowerCase() === trimmedName.toLowerCase()
    );

    if (matchingCustomer) {
      setCustomerId(matchingCustomer.id);
      setShowCustomerSuggestions(false);
    } else {
      setCustomerId(null);
    }
  }, [customers, customerName]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (customerWrapRef.current && !customerWrapRef.current.contains(e.target as Node)) {
        setShowCustomerSuggestions(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Autofill Reviewed By with the signed-in user for each review section when empty.
  useEffect(() => {
    if (!currentUserName) return;
    setCommercial((prev) => (prev.reviewedBy?.trim() ? prev : { ...prev, reviewedBy: currentUserName }));
    setProduction((prev) => (prev.reviewedBy?.trim() ? prev : { ...prev, reviewedBy: currentUserName }));
    setQuality((prev) => (prev.reviewedBy?.trim() ? prev : { ...prev, reviewedBy: currentUserName }));
    setSupplyChain((prev) => (prev.reviewedBy?.trim() ? prev : { ...prev, reviewedBy: currentUserName }));
    setApprovedBy((prev) => (prev?.trim() ? prev : currentUserName));
  }, [currentUserName, loading]);

  const linkedQuotationId = customerPoMode === "Yes" ? null : quotationId;

  const buildPayload = (): ContractPayload => {
    const finalApprover = (approvedBy || currentUserName || "").trim();
    const rejectedBySection = hasAnyCoreSectionRejected(mergedSectionStates, {
      commercial,
      production,
      quality,
      supplyChain,
    });

    if (quotationContext?.isRejected || rejectedBySection) {
      return {
        customerName,
        customerId: customerId ?? undefined,
        partNo,
        orderNo,
        quotationId: salesOrderItemId ? null : linkedQuotationId,
        salesOrderId: salesOrderId ?? undefined,
        salesOrderItemId: salesOrderItemId ?? undefined,
        has_customer_po: customerPoMode,
        customer_rfq: customerPoMode === "Yes" ? customerRfq.trim() || null : null,
        sectionWorkflowStates: mergedSectionStates,
        date,
        supplementaryInfo,
        finalApprovalDate: finalApprovalDate || undefined,
        approvedBy: finalApprover,
        cancellation: "Yes",
        status: "Rejected",
        attachments: attachments.map((a) => a.path),
        commercial,
        production,
        quality,
        supplyChain,
        cr_template_version_id: templateVersionId,
        commercial_dynamic_responses: commercialDynamic,
        production_dynamic_responses: productionDynamic,
        quality_dynamic_responses: qualityDynamic,
        supply_chain_dynamic_responses: supplyChainDynamic,
        cr_custom_schema: customSchema,
        is_completed: true,
      };
    }
    const derivedStatus = deriveContractStatusFromReviews(
      { commercial, production, quality, supplyChain },
      { approvedBy: finalApprover, finalApprovalDate },
      mergedSectionStates,
      allRequiredQuestionsAnswered
    );
    const allCoreApproved = derivedStatus === "Approved";
    return {
    customerName,
    customerId: customerId ?? undefined,
    partNo,
    orderNo,
    quotationId: salesOrderItemId ? null : linkedQuotationId,
    salesOrderId: salesOrderId ?? undefined,
    salesOrderItemId: salesOrderItemId ?? undefined,
    has_customer_po: customerPoMode,
    customer_rfq: customerPoMode === "Yes" ? customerRfq.trim() || null : null,
    sectionWorkflowStates: mergedSectionStates,
    date,
    supplementaryInfo,
    finalApprovalDate: finalApprovalDate || undefined,
    approvedBy: finalApprover,
    cancellation: "No",
    status: derivedStatus,
    attachments: attachments.map(a => a.path),
    commercial,
    production,
    quality,
    supplyChain,
    cr_template_version_id: templateVersionId,
    commercial_dynamic_responses: commercialDynamic,
    production_dynamic_responses: productionDynamic,
    quality_dynamic_responses: qualityDynamic,
    supply_chain_dynamic_responses: supplyChainDynamic,
    cr_custom_schema: customSchema,
    is_completed: allCoreApproved,
  };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !customerName.trim()) {
      toast.error("Please select a customer from the list");
      return;
    }
    if (customerPoMode === "No") {
      if (!quotationId && !salesOrderItemId) {
        toast.error("Link this contract review to a sales order line or quotation");
        return;
      }
    } else {
      if (!orderNo.trim()) {
        toast.error("Please enter a quotation ID");
        return;
      }
      if (!partNo.trim()) {
        toast.error("Please enter or select a part number");
        return;
      }
    }
    if (formReadOnly && !(sectionRejectionActive && isDirty)) {
      toast.error("This contract review cannot be edited");
      return;
    }
    const payloadPreview = buildPayload();
    if (payloadPreview.status === "Approved" && !allRequiredQuestionsAnswered) {
      toast.error("Complete every required contract question in all review sections before approval.");
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload();
      if (isEdit && id) {
        await contractService.update(id, payload);
        setIsDirty(false);
        isDirtyRef.current = false;
        showSuccessToast("Contract review updated");
        setTimeout(() => navigate(`/contracts`), 0);
      } else {
        await contractService.create(payload);
        setIsDirty(false);
        isDirtyRef.current = false;
        showSuccessToast("Contract review created");
        setTimeout(() => navigate(`/contracts`), 0);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save contract");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchema = async (newSchema: any) => {
    if (!contractId) {
      // For new contracts, just save the schema locally to state. 
      // It will be sent to the backend when the form is submitted.
      setCustomSchema(newSchema);
      setTemplateSchema(newSchema);
      toast.success("Custom schema applied. Remember to save the contract!");
      setIsSchemaModalOpen(false);
      return;
    }
    try {
      await api.put(`/api/contracts/${contractId}/schema`, { schema: newSchema });
      setCustomSchema(newSchema);
      setTemplateSchema(newSchema);
      toast.success("Custom schema updated successfully");
      setIsSchemaModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update custom schema");
    }
  };

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center h-full p-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <UnsavedChangesGuard isDirty={isDirty} isDirtyRef={isDirtyRef} />
      <form onSubmit={handleSubmit} onChangeCapture={() => {
        setIsDirty(true);
        isDirtyRef.current = true;
      }}>
        <FormHeroShell
          breadcrumbs={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "Contracts", href: "/contracts" },
            { label: isEdit ? "Edit Review" : "New Review" },
          ]}
          title={isEdit ? "Edit Contract Review" : "New Contract Review"}
          subtitle="Complete commercial, production, quality and supply chain checks"
          historyEntityType={isEdit ? "contract" : undefined}
          historyEntityId={isEdit && id ? Number(id) : undefined}
          headerActions={
            <>
              {!formReadOnly && (
                <button
                  type="button"
                  onClick={() => setIsSchemaModalOpen(true)}
                  className={heroPillClass}
                >
                  <Settings2 className="w-4 h-4" />
                  Customize Form
                </button>
              )}
              <Link to="/contracts" className={heroPillClass}>
                Cancel
              </Link>
              <button type="submit" disabled={saveDisabled} className={heroPillClass}>
                {saving ? "Saving…" : isEdit ? "Update Review" : "Create Review"}
              </button>
            </>
          }
        >
          {quotationLocked && (
            <div className="bg-red-50 border border-red-200 p-4 rounded-xl mb-6 flex items-start gap-3 text-red-900">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold m-0">Linked quotation was rejected</p>
                <p className="text-sm mt-1 m-0 text-red-800/90">
                  Contract review is locked as historical record
                  {quotationContext?.quotationNumber
                    ? ` for quotation ${quotationContext.quotationNumber}`
                    : ""}
                  . You can view all previously entered fields but cannot make further changes.
                </p>
              </div>
            </div>
          )}
          {sectionRejectionActive && !quotationLocked && (
            <div className="bg-red-50 border border-red-200 p-4 rounded-xl mb-6 flex items-start gap-3 text-red-900">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold m-0">A review section was rejected</p>
                <p className="text-sm mt-1 m-0 text-red-800/90">
                  {isCompleted
                    ? "This contract review is locked as historical record. Jobs for this line cannot be created."
                    : "Save now to stop the sales order for this line and lock this review as historical record."}
                </p>
              </div>
            </div>
          )}
          {isCompleted && !quotationLocked && !sectionRejectionActive && (
            <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg mb-6 flex items-center justify-between text-yellow-800">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5" />
                <span className="font-semibold">This Contract Review is completed and cannot be edited.</span>
              </div>
            </div>
          )}
          <fieldset disabled={fieldsReadOnly} className="min-w-0 border-0 p-0 m-0 disabled:opacity-100">
          <WorkflowPageTagsBanner entityType="contract" />
          {isEdit && id ? (
            <DocumentWorkflowTagsPanel entityType="contract" entityId={Number(id)} />
          ) : null}
          <TagGatedSection
            entityType="contract"
            sectionKey="contract_information"
            entityId={contractId}
            className={showCustomerSuggestions ? "z-[100]" : undefined}
          >
            <FormSection
              id="section-details"
              icon={
                contractDetailsComplete ? (
                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                ) : (
                  <FileText className="w-5 h-5 text-gray-600" />
                )
              }
              iconWrapClassName={
                contractDetailsComplete
                  ? "w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center border border-emerald-200"
                  : undefined
              }
              title="* Contract Details"
              subtitle="Customer and quotation reference"
              className={`relative ${sectionCardClass(undefined, contractDetailsComplete)} ${
                showCustomerSuggestions ? "z-[100]" : ""
              }`.trim()}
              statusChip={sectionStatusChip(undefined, contractDetailsComplete)}
            >
              <div
                className={
                  contractDetailsComplete
                    ? "rounded-xl bg-emerald-50/50 border border-emerald-200/70 p-4 -mx-1"
                    : undefined
                }
              >
              <ReviewGrid>
                <div ref={customerWrapRef} className="relative">
                  <label className="block text-sm font-semibold text-gray-700">Customer Name *</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setCustomerId(null);
                      setShowCustomerSuggestions(true);
                    }}
                    onFocus={() => {
                      if (customerName.trim()) setShowCustomerSuggestions(true);
                    }}
                    placeholder="Search customer by name…"
                    required
                    className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]"
                  />
                  {showCustomerSuggestions && customerName.trim() && (
                    <div className="absolute z-[110] mt-1 w-full bg-white border border-[#e6e4e2] rounded-lg shadow-xl max-h-64 overflow-y-auto scrollbar-hidden">
                      {customerSuggestions.slice(0, 8).map((customer) => (
                        <button
                          key={customer.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setCustomerId(customer.id);
                            setCustomerName(customer.customerName);
                            setShowCustomerSuggestions(false);
                          }}
                          className="w-full text-left px-3 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-0 flex items-center gap-3 transition-colors"
                        >
                          <span className="text-sm font-medium text-gray-900 truncate">{customer.customerName}</span>
                        </button>
                      ))}
                      {customerSuggestions.length === 0 && (
                        <p className="px-3 py-3 text-sm text-gray-400">No customers found</p>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700">Customer PO</label>
                  <select
                    value={customerPoMode}
                    disabled={formReadOnly}
                    onChange={(e) => {
                      const next = e.target.value === "Yes" ? "Yes" : "No";
                      setCustomerPoMode(next);
                      if (next === "Yes") {
                        setQuotationId(null);
                        setQuotationContext(null);
                        if (quotationId) setOrderNo("");
                      } else {
                        setCustomerRfq("");
                        if (!quotationId) setOrderNo("");
                      }
                    }}
                    className={reviewSelectClass}
                  >
                    <option value="No">No — link to quotation in system</option>
                    <option value="Yes">Yes — standalone (manual quotation ID)</option>
                  </select>
                  <p className="text-[11px] text-gray-500 mt-1">
                    {customerPoMode === "Yes"
                      ? "Manual quotation reference and customer RFQ only — not linked to quotations or sales orders."
                      : "Search and link this review to a real quotation and line item."}
                  </p>
                </div>
                {customerPoMode === "No" ? (
                <ContractQuotationLinkFields
                  quotationId={quotationId}
                  partNo={partNo}
                  customerId={customerId}
                  customerName={customerName}
                  disabled={formReadOnly}
                  onQuotationChange={(id, quotationNumber) => {
                    setQuotationId(id);
                    setOrderNo(quotationNumber ?? "");
                  }}
                  onPartNoChange={setPartNo}
                />
                ) : (
                  <ContractStandaloneLinkFields
                    orderNo={orderNo}
                    customerRfq={customerRfq}
                    partNo={partNo}
                    disabled={formReadOnly}
                    onOrderNoChange={setOrderNo}
                    onCustomerRfqChange={setCustomerRfq}
                    onPartNoChange={setPartNo}
                  />
                )}
                <TextField label="Promise Delivery Date" type="date" value={date} onChange={setDate} />
              </ReviewGrid>
              <div className="mt-4">
                <TextAreaField label="Supplementary Information" value={supplementaryInfo} onChange={setSupplementaryInfo} />
              </div>
              </div>
            </FormSection>
          </TagGatedSection>

          <TagGatedSection
            entityType="contract"
            sectionKey="contract_commercial"
            entityId={contractId}
          >
            <FormSection
              id="section-commercial"
              className={sectionCardClass(commercial, undefined, "commercial")}
              statusChip={sectionStatusChip(commercial, undefined, "commercial")}
              icon={<Building2 className="w-5 h-5 text-gray-600" />}
              title="* Commercial Review"
              subtitle={checklistSubtitle("commercial", commercialDynamic) ?? "PO, drawing and stock verification"}
              delayClass="delay-200"
            >
              <DynamicReviewSection
                schema={templateSchema?.commercial || { title: "Commercial", fields: [] }}
                values={commercialDynamic}
                onChange={(next) => handleChecklistDynamicChange("commercial", "commercial", next)}
                fieldErrors={checklistFieldErrors.commercial}
                reviewedBy={commercial.reviewedBy || currentUserName}
                onReviewedByChange={(v) => setCommercial({ ...commercial, reviewedBy: v })}
                reviewerOptions={reviewerOptions}
                isCompleted={commercial.isCompleted}
                onCompletedChange={(v) =>
                  handleSectionAcceptedChange("commercial", (next) => setCommercial({ ...commercial, isCompleted: next }), v)
                }
                readOnly={fieldsReadOnly}
              />
            </FormSection>
          </TagGatedSection>

          <TagGatedSection
            entityType="contract"
            sectionKey="contract_production"
            entityId={contractId}
          >
            <FormSection
              id="section-production"
              className={sectionCardClass(production, undefined, "production")}
              statusChip={sectionStatusChip(production, undefined, "production")}
              icon={<Factory className="w-5 h-5 text-gray-600" />}
              title="* Production Review"
              subtitle={checklistSubtitle("production", productionDynamic) ?? "Routing, capacity and tooling checks"}
              delayClass="delay-300"
            >
              <DynamicReviewSection
                schema={templateSchema?.production || { title: "Production", fields: [] }}
                values={productionDynamic}
                onChange={(next) => handleChecklistDynamicChange("production", "production", next)}
                fieldErrors={checklistFieldErrors.production}
                reviewedBy={production.reviewedBy || currentUserName}
                onReviewedByChange={(v) => setProduction({ ...production, reviewedBy: v })}
                reviewerOptions={reviewerOptions}
                isCompleted={production.isCompleted}
                onCompletedChange={(v) =>
                  handleSectionAcceptedChange("production", (next) => setProduction({ ...production, isCompleted: next }), v)
                }
                readOnly={fieldsReadOnly}
              />
            </FormSection>
          </TagGatedSection>

          <TagGatedSection
            entityType="contract"
            sectionKey="contract_quality"
            entityId={contractId}
          >
            <FormSection
              id="section-quality"
              className={sectionCardClass(quality, undefined, "quality")}
              statusChip={sectionStatusChip(quality, undefined, "quality")}
              icon={<ShieldCheck className="w-5 h-5 text-gray-600" />}
              title="* Quality Review"
              subtitle={checklistSubtitle("quality", qualityDynamic) ?? "Documentation, inspection and coating specs"}
              delayClass="delay-[400ms]"
            >
              <DynamicReviewSection
                schema={templateSchema?.quality || { title: "Quality", fields: [] }}
                values={qualityDynamic}
                onChange={(next) => handleChecklistDynamicChange("quality", "quality", next)}
                fieldErrors={checklistFieldErrors.quality}
                reviewedBy={quality.reviewedBy || currentUserName}
                onReviewedByChange={(v) => setQuality({ ...quality, reviewedBy: v })}
                reviewerOptions={reviewerOptions}
                isCompleted={quality.isCompleted}
                onCompletedChange={(v) =>
                  handleSectionAcceptedChange("quality", (next) => setQuality({ ...quality, isCompleted: next }), v)
                }
                readOnly={fieldsReadOnly}
              />
            </FormSection>
          </TagGatedSection>

          <TagGatedSection
            entityType="contract"
            sectionKey="contract_supply_chain"
            entityId={contractId}
          >
            <FormSection
              id="section-supply"
              className={sectionCardClass(supplyChain, undefined, "supply_chain")}
              statusChip={sectionStatusChip(supplyChain, undefined, "supply_chain")}
              icon={<Truck className="w-5 h-5 text-gray-600" />}
              title="* Supply Chain Review"
              subtitle={checklistSubtitle("supplyChain", supplyChainDynamic) ?? "Supplier, cost and logistics verification"}
              delayClass="delay-500"
            >
              <DynamicReviewSection
                schema={templateSchema?.supplyChain || { title: "Supply Chain", fields: [] }}
                values={supplyChainDynamic}
                onChange={(next) => handleChecklistDynamicChange("supply_chain", "supplyChain", next)}
                fieldErrors={checklistFieldErrors.supply_chain}
                reviewedBy={supplyChain.reviewedBy || currentUserName}
                onReviewedByChange={(v) => setSupplyChain({ ...supplyChain, reviewedBy: v })}
                reviewerOptions={reviewerOptions}
                isCompleted={supplyChain.isCompleted}
                onCompletedChange={(v) =>
                  handleSectionAcceptedChange("supply_chain", (next) => setSupplyChain({ ...supplyChain, isCompleted: next }), v)
                }
                readOnly={fieldsReadOnly}
              />
            </FormSection>
          </TagGatedSection>

          <TagGatedSection
            entityType="contract"
            sectionKey="contract_attachments"
            entityId={contractId}
          >
            <FormSection
              id="section-attachments"
              className={sectionCardClass(undefined, attachmentsSectionDone)}
              icon={<FileText className="w-5 h-5 text-gray-600" />}
              title="Attachments & Supplementary Info"
              subtitle="Optional — upload relevant documents and add additional notes"
              delayClass="delay-[550ms]"
            >
              <div className={fieldsReadOnly ? "pointer-events-none opacity-90" : undefined}>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Attachments</label>
                <QuotationDocuments files={attachments} onChange={setAttachments} />
              </div>
            </FormSection>
          </TagGatedSection>

          <TagGatedSection
            entityType="contract"
            sectionKey="contract_final_approval"
            entityId={contractId}
          >
            <FormSection
              id="section-final"
              className={sectionCardClass(undefined, finalSectionDone)}
              statusChip={sectionStatusChip(undefined, finalSectionDone)}
              icon={<CheckCircle className="w-5 h-5 text-gray-600" />}
              title="* Final Approval"
              subtitle={
                finalSectionDone
                  ? "Sign-off complete — included when you save an approved review"
                  : "Choose reviewer and approval date; both are required for contract approval"
              }
              delayClass="delay-[600ms]"
            >
              <ReviewGrid>
                {renderReviewedBySelect(approvedBy || currentUserName, (value) => setApprovedBy(value))}
                <TextField label="Final Approval Date" type="date" value={finalApprovalDate} onChange={setFinalApprovalDate} />
              </ReviewGrid>
            </FormSection>
          </TagGatedSection>

          </fieldset>

          <div className="flex justify-end pt-6 pb-10">
            <button
              type="submit"
              disabled={saveDisabled}
              className="px-8 py-3 bg-[#A00000] text-white font-semibold rounded-full shadow-md hover:bg-[#8A0E1A] transition-colors flex items-center gap-2"
            >
              <CheckCircle className="w-5 h-5" />
              {saving ? "Saving..." : isEdit ? "Update Contract Review" : "Save Contract Review"}
            </button>
          </div>
        </FormHeroShell>
      </form>
      <ContractSchemaEditorModal
        isOpen={isSchemaModalOpen}
        onClose={() => setIsSchemaModalOpen(false)}
        onSave={handleSaveSchema}
        initialSchema={templateSchema}
      />
    </DashboardLayout>
  );
};
