import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertCircle, Package, ListChecks, FileSearch, AlertTriangle, FileText, History, MessageSquare, RotateCcw, ChevronDown, FlaskConical, Plus, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { UnsavedChangesGuard } from "../../components/ui/UnsavedChangesGuard";
import { QualityInspectionHeader } from "./QualityInspectionHeader";
import "./qualityInspectionForm.css";
import { employeeService } from "../../api/employeeService";
import { newChecklistItem, newQualityTest, newQualityNcr } from "../../components/quality/qualityDefaults";
import { FormSection } from "../../components/forms/FormSection";
import { TagGatedSection } from "../../components/shared/TagGatedSection";
import { FormInput } from "../../components/forms/FormInput";
import { FormTextarea } from "../../components/forms/FormTextarea";
import { qualityService } from "../../api/qualityService";
import { purchaseOrderService } from "../../api/purchaseOrderService";
import { salesOrderService } from "../../api/salesOrderService";
import { jobService } from "../../api/jobService";
import type { QualityInspectionPayload, QualityChecklistItem, QualityTest, QualityNcr } from "../../types/quality.types";
import { showSuccessToast } from "../../components/ui/CustomToast";
import { QualityChecklistEditor } from "../../components/quality/QualityChecklistEditor";
import { QualityTestEditor } from "../../components/quality/QualityTestEditor";
import { QualityNcrEditor } from "../../components/quality/QualityNcrEditor";
import { QualityDocuments } from "../../components/quality/QualityDocuments";
import { TutorialChoicePopup } from "../../components/tutorial/TutorialChoicePopup";
import { FormTourButton } from "../../components/tutorial/FormTourButton";
import { useFormTutorial } from "../../components/tutorial/useFormTutorial";
import { buildHelpMap } from "../../lib/tutorials/entityForm.tutorial";
import { qualityControlFormTutorial } from "../../lib/tutorials/transactionForms.tutorial";
import { FormSelect } from "../../components/forms/FormSelect";

const INSPECTION_TYPES = ["Incoming", "In-Process", "Final", "Outgoing"];
const STATUS_OPTIONS = ["Draft", "Pending", "In Progress", "Passed", "Failed", "Rejected"];
const PRIORITY_OPTIONS = ["Low", "Medium", "High", "Critical"];

const parseAttachments = (attachments: any): any[] => {
  if (!attachments) return [];
  if (Array.isArray(attachments)) return attachments.map((a: any) => ({ name: a.fileName || a.name || "File", path: a.filePath || a.path || "" }));
  try {
    if (typeof attachments === "string") {
      const parsed = JSON.parse(attachments);
      if (Array.isArray(parsed)) return parsed.map((a: any) => ({ name: a.name || a.fileName || "File", path: a.path || a.filePath || "" }));
    }
  } catch { }
  return [];
};

export const QualityControlForm: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const [isDirty, setIsDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const isSavingRef = React.useRef(false);
  const [showInspectorError, setShowInspectorError] = useState(false);
  const [employeeNames, setEmployeeNames] = useState<string[] | null>(null);
  const [showInspectorSuggestions, setShowInspectorSuggestions] = useState(false);

  // Section 1: Item Information
  const [itemNumber, setItemNumber] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [quantityInspected, setQuantityInspected] = useState("0");
  const [quantityPassed, setQuantityPassed] = useState("0");
  const [quantityFailed, setQuantityFailed] = useState("0");
  const [sampleSize, setSampleSize] = useState("0");
  const [sampleMethod, setSampleMethod] = useState("");
  const [itemDescription, setItemDescription] = useState("");

  // Section 2: Inspection Details
  const [inspectionNumber, setInspectionNumber] = useState("");
  const [inspectionType, setInspectionType] = useState("Incoming");
  const [status, setStatus] = useState("Draft");
  const [priority, setPriority] = useState("Medium");
  const [inspectorName, setInspectorName] = useState("");
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split("T")[0]);
  const [scheduledDate, setScheduledDate] = useState("");
  const [overallResult, setOverallResult] = useState("");
  const [defectCount, setDefectCount] = useState("0");
  const [criticalDefects, setCriticalDefects] = useState("0");
  const [majorDefects, setMajorDefects] = useState("0");
  const [minorDefects, setMinorDefects] = useState("0");

  // Section 3: Relational Links
  const [sourceType, setSourceType] = useState("Standalone");
  const [relatedPurchaseOrderId, setRelatedPurchaseOrderId] = useState("");
  const [relatedJobId, setRelatedJobId] = useState("");
  const [relatedSalesOrderId, setRelatedSalesOrderId] = useState("");

  // Lists
  const [checklistItems, setChecklistItems] = useState<QualityChecklistItem[]>([]);
  const [tests, setTests] = useState<QualityTest[]>([]);
  const [ncrs, setNcrs] = useState<QualityNcr[]>([]);
  const [files, setFiles] = useState<any[]>([]);

  // Notes
  const [notes, setNotes] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [correctiveActions, setCorrectiveActions] = useState("");

  // Autocomplete States
  const [itemSuggestions, setItemSuggestions] = useState<any[]>([]);
  const [showItemSuggestions, setShowItemSuggestions] = useState(false);
  
  const [poSuggestions, setPoSuggestions] = useState<any[]>([]);
  const [showPoSuggestions, setShowPoSuggestions] = useState(false);
  const [allPos, setAllPos] = useState<any[]>([]);
  
  const [soSuggestions, setSoSuggestions] = useState<any[]>([]);
  const [showSoSuggestions, setShowSoSuggestions] = useState(false);
  const [allSos, setAllSos] = useState<any[]>([]);
  
  const [jobSuggestions, setJobSuggestions] = useState<any[]>([]);
  const [showJobSuggestions, setShowJobSuggestions] = useState(false);

  const [allInspections, setAllInspections] = useState<any[]>([]);
  const [batchSuggestions, setBatchSuggestions] = useState<string[]>([]);
  const [showBatchSuggestions, setShowBatchSuggestions] = useState(false);
  const [lotSuggestions, setLotSuggestions] = useState<string[]>([]);
  const [showLotSuggestions, setShowLotSuggestions] = useState(false);

  const { startTour, stepCount } = useFormTutorial(qualityControlFormTutorial);
  const help = useMemo(() => buildHelpMap(qualityControlFormTutorial), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        // Fetch global lists for dropdowns
        const [pos, sos, insps] = await Promise.all([
          purchaseOrderService.getAll().catch(() => []),
          salesOrderService.getAll().catch(() => []),
          qualityService.getAll().catch(() => []),
        ]);
        if (!cancelled) {
          setAllPos(pos);
          setAllSos(sos);
          setAllInspections(insps);
        }

        if (isEdit && id) {
          const insp = await qualityService.getById(id);
          if (cancelled) return;

          setInspectionNumber(insp.inspectionNumber || "");
          setInspectionType(insp.inspectionType || "Incoming");
          setStatus(insp.status || "Draft");
          setPriority(insp.priority || "Medium");
          setInspectorName(insp.inspectorName || "");
          setInspectionDate(insp.inspectionDate ? String(insp.inspectionDate).split("T")[0] : "");
          setScheduledDate(insp.scheduledDate ? String(insp.scheduledDate).split("T")[0] : "");
          setRelatedPurchaseOrderId(insp.relatedPurchaseOrderId ? String(insp.relatedPurchaseOrderId) : "");
          setRelatedJobId(insp.relatedJobId ? String(insp.relatedJobId) : "");
          setRelatedSalesOrderId(insp.relatedSalesOrderId ? String(insp.relatedSalesOrderId) : "");
          
          if (insp.relatedPurchaseOrderId) setSourceType("PO");
          else if (insp.relatedSalesOrderId) setSourceType("SO");
          else if (insp.relatedJobId) setSourceType("Job");
          else setSourceType("Standalone");

          setItemNumber(insp.itemNumber || "");
          setItemDescription(insp.itemDescription || "");
          setBatchNumber(insp.batchNumber || "");
          setLotNumber(insp.lotNumber || "");
          
          setQuantityInspected(String(insp.quantityInspected ?? 0));
          setQuantityPassed(String(insp.quantityPassed ?? 0));
          setQuantityFailed(String(insp.quantityFailed ?? 0));
          
          setOverallResult(insp.overallResult || "");
          setNotes(insp.notes || "");
          setRecommendations(insp.recommendations || "");
          setCorrectiveActions(insp.correctiveActions || "");
          
          setSampleSize(String((insp as any).sampleSize ?? 0));
          setSampleMethod((insp as any).sampleMethod || "");
          setDefectCount(String((insp as any).defectCount ?? 0));
          setCriticalDefects(String((insp as any).criticalDefects ?? 0));
          setMajorDefects(String((insp as any).majorDefects ?? 0));
          setMinorDefects(String((insp as any).minorDefects ?? 0));

          setChecklistItems(insp.checklistItems || []);
          setTests(insp.tests || []);
          setNcrs(insp.nonConformances || []);
          setFiles(parseAttachments(insp.attachments));

        } else {
          const next = await qualityService.getNextNumber();
          if (!cancelled) {
            setInspectionNumber(next);
          }
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to load inspection");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, isEdit]);

  // Handle Item Number Search
  useEffect(() => {
    if (!itemNumber.trim() || !showItemSuggestions) {
      setItemSuggestions([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setItemSuggestions(await purchaseOrderService.searchItems(itemNumber.trim()));
      } catch { setItemSuggestions([]); }
    }, 250);
    return () => clearTimeout(t);
  }, [itemNumber, showItemSuggestions]);

  // Handle PO Search
  useEffect(() => {
    if (!relatedPurchaseOrderId.trim() || !showPoSuggestions) {
      setPoSuggestions([]);
      return;
    }
    const filtered = allPos.filter(p => p.poNumber?.toLowerCase().includes(relatedPurchaseOrderId.toLowerCase()) || String(p.id).includes(relatedPurchaseOrderId));
    setPoSuggestions(filtered.slice(0, 10));
  }, [relatedPurchaseOrderId, showPoSuggestions, allPos]);

  // Handle SO Search
  useEffect(() => {
    if (!relatedSalesOrderId.trim() || !showSoSuggestions) {
      setSoSuggestions([]);
      return;
    }
    const filtered = allSos.filter(s => s.orderNumber?.toLowerCase().includes(relatedSalesOrderId.toLowerCase()) || String(s.id).includes(relatedSalesOrderId));
    setSoSuggestions(filtered.slice(0, 10));
  }, [relatedSalesOrderId, showSoSuggestions, allSos]);

  // Handle Job Search
  useEffect(() => {
    if (!relatedJobId.trim() || !showJobSuggestions) {
      setJobSuggestions([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setJobSuggestions(await jobService.getAll(relatedJobId.trim()));
      } catch { setJobSuggestions([]); }
    }, 250);
    return () => clearTimeout(t);
  }, [relatedJobId, showJobSuggestions]);

  // Handle Batch Search
  useEffect(() => {
    if (!batchNumber.trim() || !showBatchSuggestions) {
      setBatchSuggestions([]);
      return;
    }
    const filtered = Array.from(new Set(allInspections.map(i => i.batchNumber).filter(Boolean)))
      .filter(b => b.toLowerCase().includes(batchNumber.toLowerCase()));
    setBatchSuggestions(filtered.slice(0, 10));
  }, [batchNumber, showBatchSuggestions, allInspections]);

  // Handle Lot Search
  useEffect(() => {
    if (!lotNumber.trim() || !showLotSuggestions) {
      setLotSuggestions([]);
      return;
    }
    const filtered = Array.from(new Set(allInspections.map(i => i.lotNumber).filter(Boolean)))
      .filter(l => l.toLowerCase().includes(lotNumber.toLowerCase()));
    setLotSuggestions(filtered.slice(0, 10));
  }, [lotNumber, showLotSuggestions, allInspections]);

  // Employees sirf tab load hote hain jab Inspector field par focus ho. Typing free-text hi rehti hai.
  const openInspectorSuggestions = async () => {
    setShowInspectorSuggestions(true);
    if (employeeNames !== null) return;
    try {
      const employees = await employeeService.getAll();
      setEmployeeNames(Array.from(new Set(employees.map((p) => p.fullName).filter(Boolean))));
    } catch {
      setEmployeeNames([]);
    }
  };
  const inspectorMatches = (employeeNames ?? [])
    .filter((n) => n.toLowerCase().includes(inspectorName.trim().toLowerCase()) && n !== inspectorName)
    .slice(0, 10);
  const inspectorMissing = !inspectorName.trim();

  const buildPayload = (): QualityInspectionPayload => ({
    inspection_number: inspectionNumber.trim(),
    inspection_type: inspectionType,
    status,
    priority,
    inspector_name: inspectorName,
    inspection_date: inspectionDate,
    scheduled_date: scheduledDate || null,
    related_purchase_order_id: sourceType === "PO" && relatedPurchaseOrderId ? Number(relatedPurchaseOrderId) : null,
    related_job_id: sourceType === "Job" && relatedJobId ? Number(relatedJobId) : null,
    related_sales_order_id: sourceType === "SO" && relatedSalesOrderId ? Number(relatedSalesOrderId) : null,
    item_number: itemNumber,
    item_description: itemDescription,
    batch_number: batchNumber || null,
    lot_number: lotNumber || null,
    quantity_inspected: Number(quantityInspected) || 0,
    quantity_passed: Number(quantityPassed) || 0,
    quantity_failed: Number(quantityFailed) || 0,
    sample_size: Number(sampleSize) || 0,
    sample_method: sampleMethod || null,
    overall_result: overallResult || null,
    defect_count: Number(defectCount) || 0,
    critical_defects: Number(criticalDefects) || 0,
    major_defects: Number(majorDefects) || 0,
    minor_defects: Number(minorDefects) || 0,
    notes,
    recommendations: recommendations || null,
    corrective_actions: correctiveActions || null,
    checklist_items: checklistItems,
    tests: tests,
    non_conformances: ncrs,
    attachments: files,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRef.current) return;
    if (!inspectorName.trim()) {
      setShowInspectorError(true);
      toast.error("Inspector name is required");
      return;
    }

    const totalDefectsNum = Number(defectCount) || 0;
    const sumDefects = (Number(criticalDefects) || 0) + (Number(majorDefects) || 0) + (Number(minorDefects) || 0);
    if (totalDefectsNum !== sumDefects) {
      toast.error(`Defect Count (${totalDefectsNum}) must equal the sum of Critical, Major, and Minor defects (${sumDefects}).`);
      isSavingRef.current = false;
      return;
    }

    isSavingRef.current = true;
    setSaving(true);
    try {
      const payload = buildPayload();
      if (isEdit && id) {
        await qualityService.update(id, payload);
        setIsDirty(false);
        showSuccessToast("Quality inspection updated");
        setTimeout(() => navigate(`/quality-control`), 0);
      } else {
        await qualityService.create(payload);
        setIsDirty(false);
        showSuccessToast("Quality inspection created");
        setTimeout(() => navigate(`/quality-control`), 0);
      }
    } catch (err: any) {
      isSavingRef.current = false;
      toast.error(err?.response?.data?.message || "Failed to save inspection");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#A00000]" />
        </div>
      </DashboardLayout>
    );
  }

  const formContent = (
    <>
      <TutorialChoicePopup stepCount={stepCount} entityLabel="recording a quality inspection" />
      <UnsavedChangesGuard isDirty={isDirty} />
      <form onSubmit={handleSubmit} onChangeCapture={() => setIsDirty(true)}>
        <div className="qci-page">
          <div className="qci-wrap px-4 sm:px-6 pt-4 sm:pt-5">
          <QualityInspectionHeader
            title={isEdit ? `Edit Quality Inspection · ${inspectionNumber}` : "New Quality Inspection"}
            currentCrumb={isEdit ? "Edit Inspection" : "New Inspection"}
            actions={
              isEdit ? (
                <button type="button" onClick={() => toast("Edit History Modal triggered (Mock)")} className="qci-history">
                  <History className="w-4 h-4" /> View Edit History
                </button>
              ) : undefined
            }
          />
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4 items-start">
            <div className="qci-main">
          <TagGatedSection entityType="quality_control" sectionKey="qc_item_info" entityId={isEdit && id ? Number(id) : null}>
          <div className="qci-stack">
          <FormSection
            id="section-item"
            dataTutorial="qcsec-item"
            icon={<Package className="w-5 h-5 text-gray-600" />}
            title="Inspection Information"
            subtitle="Item details and inspection parameters"
            sectionHelp={help["qcsec-item"]}
            bodyClassName="p-5"
            className="qci-card"
            headerActions={
              <div className="qci-actions">
                <span className="qci-status"><StatusPill status={status} /></span>
                <FormTourButton onClick={startTour} />
                <button type="button" onClick={() => navigate("/quality-control")} className="qci-btn qci-btn--neutral">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="qci-btn qci-btn--primary">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            }
          >
            <div className="qci-grid">
              <div className="relative qci-search" data-tutorial="qc-field-item">
                <FormInput label="Item Number" compact value={itemNumber} help={help["qc-field-item"]} onChange={(e) => { setItemNumber(e.target.value); setShowItemSuggestions(true); }} onFocus={() => setShowItemSuggestions(true)} onBlur={() => setTimeout(() => setShowItemSuggestions(false), 200)} placeholder="Search item…" />
                {showItemSuggestions && itemSuggestions.length > 0 && (
                  <div className="qci-menu">
                    {itemSuggestions.map((cat) => (
                      <button key={cat.id} type="button" className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm" onMouseDown={(e) => { e.preventDefault(); setItemNumber(cat.itemId || cat.itemNumber || String(cat.id)); setItemDescription(cat.itemName || cat.itemTitle || ""); setShowItemSuggestions(false); }}>
                        {cat.itemName || cat.itemTitle} — {cat.itemId || cat.itemNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="relative" data-tutorial="qc-field-batch">
                <FormInput label="Batch Number" compact value={batchNumber} help={help["qc-field-batch"]} onChange={(e) => { setBatchNumber(e.target.value); setShowBatchSuggestions(true); }} onFocus={() => setShowBatchSuggestions(true)} onBlur={() => setTimeout(() => setShowBatchSuggestions(false), 200)} />
                {showBatchSuggestions && batchSuggestions.length > 0 && (
                  <div className="qci-menu">
                    {batchSuggestions.map((b) => (
                      <button key={b} type="button" className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm" onMouseDown={(e) => { e.preventDefault(); setBatchNumber(b); setShowBatchSuggestions(false); }}>{b}</button>
                    ))}
                  </div>
                )}
              </div>
              <div className="relative" data-tutorial="qc-field-lot">
                <FormInput label="Lot Number" compact value={lotNumber} help={help["qc-field-lot"]} onChange={(e) => { setLotNumber(e.target.value); setShowLotSuggestions(true); }} onFocus={() => setShowLotSuggestions(true)} onBlur={() => setTimeout(() => setShowLotSuggestions(false), 200)} />
                {showLotSuggestions && lotSuggestions.length > 0 && (
                  <div className="qci-menu">
                    {lotSuggestions.map((l) => (
                      <button key={l} type="button" className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm" onMouseDown={(e) => { e.preventDefault(); setLotNumber(l); setShowLotSuggestions(false); }}>{l}</button>
                    ))}
                  </div>
                )}
              </div>
              <FormInput label="Inspection Number" compact value={inspectionNumber} help={help["qc-field-inspection-number"]} dataTutorial="qc-field-inspection-number" onChange={(e) => setInspectionNumber(e.target.value)} required />
              <FormSelect label="Inspection Type" compact value={inspectionType} onChange={setInspectionType} options={INSPECTION_TYPES} help={help["qc-field-inspection-type"]} dataTutorial="qc-field-inspection-type" />
              <FormSelect label="Status" compact value={status} onChange={setStatus} options={STATUS_OPTIONS} help={help["qc-field-status"]} dataTutorial="qc-field-status" />
              <FormSelect label="Priority" compact value={priority} onChange={setPriority} options={PRIORITY_OPTIONS} help={help["qc-field-priority"]} dataTutorial="qc-field-priority" />
              <div className="relative qci-search" data-tutorial="qc-field-inspector">
                <FormInput label="Inspector Name" compact value={inspectorName} help={help["qc-field-inspector"]} placeholder="Search employee…" autoComplete="off" onChange={(e) => { setInspectorName(e.target.value); setShowInspectorSuggestions(true); }} onFocus={() => void openInspectorSuggestions()} onBlur={() => setTimeout(() => setShowInspectorSuggestions(false), 200)} onInvalid={() => setShowInspectorError(true)} error={showInspectorError && inspectorMissing ? "Inspector name is required" : undefined} required />
                {showInspectorSuggestions && inspectorMatches.length > 0 && (
                  <div className="qci-menu">
                    {inspectorMatches.map((n) => (
                      <button key={n} type="button" onMouseDown={(e) => { e.preventDefault(); setInspectorName(n); setIsDirty(true); setShowInspectorSuggestions(false); }}>{n}</button>
                    ))}
                  </div>
                )}
              </div>
              <FormInput label="Inspection Date" compact type="date" value={inspectionDate} help={help["qc-field-inspection-date"]} dataTutorial="qc-field-inspection-date" onChange={(e) => setInspectionDate(e.target.value)} />
              <FormInput label="Scheduled Date" compact type="date" value={scheduledDate} help={help["qc-field-scheduled-date"]} dataTutorial="qc-field-scheduled-date" onChange={(e) => setScheduledDate(e.target.value)} />
              <FormInput label="Qty Inspected" compact type="number" value={quantityInspected} help={help["qc-field-qty-inspected"]} dataTutorial="qc-field-qty-inspected" onChange={(e) => setQuantityInspected(e.target.value)} />
              <FormInput label="Qty Passed" compact type="number" value={quantityPassed} help={help["qc-field-qty-passed"]} dataTutorial="qc-field-qty-passed" onChange={(e) => setQuantityPassed(e.target.value)} />
              <FormInput label="Qty Failed" compact type="number" value={quantityFailed} help={help["qc-field-qty-failed"]} dataTutorial="qc-field-qty-failed" onChange={(e) => setQuantityFailed(e.target.value)} />
              <FormInput label="Sample Size" compact type="number" value={sampleSize} help={help["qc-field-sample-size"]} dataTutorial="qc-field-sample-size" onChange={(e) => setSampleSize(e.target.value)} />
              <FormSelect label="Sample Method" compact value={sampleMethod} onChange={setSampleMethod} options={["100%", "Random", "AQL"]} placeholder="Select method" help={help["qc-field-sample-method"]} dataTutorial="qc-field-sample-method" />
              <FormSelect label="Overall Result" compact value={overallResult} onChange={setOverallResult} options={["Pass", "Fail", "Conditional"]} placeholder="Not set" help={help["qc-field-overall-result"]} dataTutorial="qc-field-overall-result" />
              <FormInput label="Defect Count" compact type="number" value={defectCount} help={help["qc-field-defect-count"]} dataTutorial="qc-field-defect-count" onChange={(e) => setDefectCount(e.target.value)} />
              <FormInput label="Critical Defects" compact type="number" value={criticalDefects} help={help["qc-field-critical-defects"]} dataTutorial="qc-field-critical-defects" onChange={(e) => setCriticalDefects(e.target.value)} />
              <FormInput label="Major Defects" compact type="number" value={majorDefects} help={help["qc-field-major-defects"]} dataTutorial="qc-field-major-defects" onChange={(e) => setMajorDefects(e.target.value)} />
              <FormInput label="Minor Defects" compact type="number" value={minorDefects} help={help["qc-field-minor-defects"]} dataTutorial="qc-field-minor-defects" onChange={(e) => setMinorDefects(e.target.value)} />
              <div className="qci-full">
                <FormTextarea label="Item Description" compact value={itemDescription} help={help["qc-field-item-description"]} dataTutorial="qc-field-item-description" onChange={(e) => setItemDescription(e.target.value)} rows={3} placeholder="Describe the item being inspected…" />
              </div>
            </div>
          </FormSection>

          <FormSection
            id="section-checklist"
            dataTutorial="qcsec-checklist"
            icon={<ListChecks className="w-5 h-5 text-gray-600" />}
            title="Inspection Checklist"
            subtitle="Step-by-step checks and verifications"
            sectionHelp={help["qcsec-checklist"]}
            className="qci-card"
            bodyClassName="p-5"
            headerActions={
              <button type="button" onClick={() => setChecklistItems((list) => [...list, newChecklistItem()])} className="qci-btn qci-btn--soft">
                <Plus className="w-4 h-4" /> Add Additional Item
              </button>
            }
          >
            <QualityChecklistEditor items={checklistItems} onChange={setChecklistItems} />
          </FormSection>

          {/* Section 5: Test Results */}
          <FormSection
            id="section-tests"
            dataTutorial="qcsec-tests"
            icon={<FlaskConical className="w-5 h-5 text-gray-600" />}
            title="Test Results"
            subtitle="Quantitative and qualitative testing metrics"
            sectionHelp={help["qcsec-tests"]}
            className="qci-card"
            bodyClassName="p-5"
            headerActions={
              <button type="button" onClick={() => setTests((list) => [...list, newQualityTest()])} className="qci-btn qci-btn--soft">
                <Plus className="w-4 h-4" /> Add Additional Item
              </button>
            }
          >
            <QualityTestEditor tests={tests} onChange={setTests} />
          </FormSection>

          {/* Section 6: Non-Conformances */}
          <FormSection
            id="section-ncrs"
            dataTutorial="qcsec-ncrs"
            icon={<AlertTriangle className="w-5 h-5 text-gray-600" />}
            title="Non-Conformances (NCR)"
            subtitle="Record and track defects or failed requirements"
            sectionHelp={help["qcsec-ncrs"]}
            className="qci-card"
            bodyClassName="p-5"
            headerActions={
              <button type="button" onClick={() => setNcrs((list) => [...list, newQualityNcr()])} className="qci-btn qci-btn--soft">
                <Plus className="w-4 h-4" /> Add Non-Conformance
              </button>
            }
          >
            <QualityNcrEditor ncrs={ncrs} onChange={setNcrs} />
          </FormSection>
          </div>
          </TagGatedSection>
            </div>

            <aside className="space-y-4 xl:sticky xl:top-4">
              <div id="section-relations" data-tutorial="qcsec-relations" className="bg-white border border-[#e6e4e2] rounded-[20px] p-4">
                <div className="flex items-center gap-2 mb-2.5">
                  <FileSearch className="w-4 h-4 text-[#A00000]" />
                  <h3 className="text-[13px] font-bold text-[#1c1c1e] m-0">Related Documents</h3>
                </div>
                <div className="space-y-3">
                  <FormSelect label="Source Type" compact value={sourceType} onChange={(v) => { setSourceType(v); setRelatedPurchaseOrderId(""); setRelatedSalesOrderId(""); setRelatedJobId(""); }} options={["Standalone", "PO", "SO", "Job"]} help={help["qc-field-source-type"]} dataTutorial="qc-field-source-type" />
                  {sourceType === "PO" && (
                    <div className="relative" data-tutorial="qc-field-related-po">
                      <FormInput label="Related PO" compact value={relatedPurchaseOrderId} help={help["qc-field-related-po"]} onChange={(e) => { setRelatedPurchaseOrderId(e.target.value); setShowPoSuggestions(true); }} onFocus={() => setShowPoSuggestions(true)} onBlur={() => setTimeout(() => setShowPoSuggestions(false), 200)} placeholder="PO id…" />
                      {showPoSuggestions && poSuggestions.length > 0 && (
                        <div className="absolute z-50 mt-1 w-full bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                          {poSuggestions.map((p) => (
                            <button key={p.id} type="button" className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm" onMouseDown={(e) => { e.preventDefault(); setRelatedPurchaseOrderId(String(p.id)); setShowPoSuggestions(false); }}>
                              PO #{p.poNumber}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {sourceType === "SO" && (
                    <div className="relative" data-tutorial="qc-field-related-so">
                      <FormInput label="Related SO" compact value={relatedSalesOrderId} help={help["qc-field-related-so"]} onChange={(e) => { setRelatedSalesOrderId(e.target.value); setShowSoSuggestions(true); }} onFocus={() => setShowSoSuggestions(true)} onBlur={() => setTimeout(() => setShowSoSuggestions(false), 200)} placeholder="SO id…" />
                      {showSoSuggestions && soSuggestions.length > 0 && (
                        <div className="absolute z-50 mt-1 w-full bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                          {soSuggestions.map((s) => (
                            <button key={s.id} type="button" className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm" onMouseDown={(e) => { e.preventDefault(); setRelatedSalesOrderId(String(s.id)); setShowSoSuggestions(false); }}>
                              SO #{s.orderNumber}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {sourceType === "Job" && (
                    <div className="relative" data-tutorial="qc-field-related-job">
                      <FormInput label="Related Job" compact value={relatedJobId} help={help["qc-field-related-job"]} onChange={(e) => { setRelatedJobId(e.target.value); setShowJobSuggestions(true); }} onFocus={() => setShowJobSuggestions(true)} onBlur={() => setTimeout(() => setShowJobSuggestions(false), 200)} placeholder="Job id…" />
                      {showJobSuggestions && jobSuggestions.length > 0 && (
                        <div className="absolute z-50 mt-1 w-full bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                          {jobSuggestions.map((j) => (
                            <button key={j.id} type="button" className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm" onMouseDown={(e) => { e.preventDefault(); setRelatedJobId(String(j.id)); setShowJobSuggestions(false); }}>
                              Job #{j.id}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div id="section-documents" data-tutorial="qcsec-documents" className="bg-white border border-[#e6e4e2] rounded-[20px] p-4">
                <div className="flex items-center gap-2 mb-2.5">
                  <FileText className="w-4 h-4 text-[#A00000]" />
                  <h3 className="text-[13px] font-bold text-[#1c1c1e] m-0">Documents &amp; Files</h3>
                </div>
                <QualityDocuments files={files} onChange={setFiles} compact />
              </div>

              <div id="section-notes" data-tutorial="qcsec-notes" className="bg-white border border-[#e6e4e2] rounded-[20px] p-4">
                <div className="flex items-center gap-2 mb-2.5">
                  <MessageSquare className="w-4 h-4 text-[#A00000]" />
                  <h3 className="text-[13px] font-bold text-[#1c1c1e] m-0">Notes &amp; Actions</h3>
                </div>
                <div className="space-y-3">
                  <FormTextarea label="Internal Note" compact value={notes} help={help["qc-field-notes"]} dataTutorial="qc-field-notes" onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Add a note…" />
                  <FormTextarea label="Recommendations" compact value={recommendations} help={help["qc-field-recommendations"]} dataTutorial="qc-field-recommendations" onChange={(e) => setRecommendations(e.target.value)} rows={2} placeholder="Follow-up actions…" />
                  <FormTextarea label="Corrective Actions" compact value={correctiveActions} help={help["qc-field-corrective-actions"]} dataTutorial="qc-field-corrective-actions" onChange={(e) => setCorrectiveActions(e.target.value)} rows={2} placeholder="Resolution steps…" />
                </div>
              </div>
            </aside>

            <div className="qci-footer xl:col-start-1" data-tutorial="qc-save">
              <div>
                <p className="qci-footer-note"><span className="text-red-500">*</span> Required fields marked with *</p>
                {inspectorMissing && (
                  <p role="status" className={`qci-footer-warn ${showInspectorError ? "is-error" : ""}`}>
                    <AlertCircle className="w-3.5 h-3.5" /> Inspector name is required before saving
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => navigate("/quality-control")} className="qci-btn qci-btn--neutral">
                  <RotateCcw className="w-4 h-4" /> Cancel
                </button>
                <button type="submit" disabled={saving} className="qci-btn qci-btn--primary">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {saving ? "Saving…" : isEdit ? "Save Inspection →" : "Create Inspection →"}
                </button>
              </div>
            </div>
          </div>

          </div>
        </div>
      </form>
    </>
  );

  return <DashboardLayout hideHeader>{formContent}</DashboardLayout>;
};

const STATUS_PILL_OPTIONS = ["Pending", "In Progress", "Passed", "Failed", "Cancelled"];

const STATUS_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  pending: { bg: "#FFFBEB", text: "#D97706", dot: "#F59E0B" },
  "in progress": { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  "in_progress": { bg: "#EFF6FF", text: "#2563EB", dot: "#3B82F6" },
  passed: { bg: "#ECFDF5", text: "#059669", dot: "#10B981" },
  failed: { bg: "#FEF2F2", text: "#DC2626", dot: "#EF4444" },
  cancelled: { bg: "#F3F4F6", text: "#6B7280", dot: "#9CA3AF" },
};

const StatusPill: React.FC<{ status: string; onChange?: (status: string) => void }> = ({ status, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  
  const key = (status || "pending").toLowerCase().replace(/_/g, " ");
  const style = STATUS_COLORS[key] ?? STATUS_COLORS.pending;
  
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative inline-block text-left" ref={ref}>
      <button
        type="button"
        onClick={() => onChange && setOpen((v) => !v)}
        disabled={!onChange}
        className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-[14px] font-bold transition-all border ${
          onChange ? "cursor-pointer hover:brightness-95 active:scale-95" : ""
        }`}
        style={{ backgroundColor: style.bg, color: style.text, borderColor: style.dot + "25" }}
      >
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: style.dot }} />
        {status.replace(/_/g, " ")}
        {onChange && <ChevronDown className="w-3.5 h-3.5 opacity-60" />}
      </button>

      {open && onChange && (
        <div className="absolute right-0 top-full mt-2 z-[999] min-w-[160px] bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
          {STATUS_PILL_OPTIONS.map((opt) => {
            const optStyle = STATUS_COLORS[opt.toLowerCase()] ?? STATUS_COLORS.pending;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className="w-full text-left px-4 py-2.5 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2 transition-colors"
              >
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: optStyle.dot }} />
                {opt}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
