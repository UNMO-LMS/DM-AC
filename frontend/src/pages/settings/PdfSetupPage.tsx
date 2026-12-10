import React, { useEffect, useState, useRef } from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import {
  FileText,
  Save,
  RotateCcw,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Plus,
  Trash2,
  ListChecks,
} from "lucide-react";
import { api } from "../../lib/api";
import toast from "react-hot-toast";

interface PdfTemplateData {
  id?: number | string;
  pdfType: string;
  name: string;
  title: string;
  subtitle: string;
  docCode: string;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  fontSize: string;
  headerConfig: {
    showLogo: boolean;
    companyAddress: string;
    phone: string;
    website: string;
    showBankDetails?: boolean;
    showLegalDetails?: boolean;
  };
  infoFieldsConfig: Record<string, any>;
  tableColumnsConfig: Array<{ key: string; label: string; width?: string; visible?: boolean; align?: "left" | "center" | "right" }>;
  totalsConfig: {
    subtotalLabel: string;
    discountLabel?: string;
    taxLabel: string;
    shippingLabel: string;
    grandTotalLabel: string;
  };
  termsAndConditions: string;
  footerNotes: string;
  customCss: string;
}

const PDF_TYPES = [
  { id: "sales_order", name: "Sales Order", desc: "Order Acknowledgement PDF" },
  { id: "purchase_order", name: "Purchase Order", desc: "Vendor PO Document" },
  { id: "quotation", name: "Quotation", desc: "Customer Sales Quote" },
  { id: "invoice", name: "Invoice", desc: "Customer Tax Invoice" },
  { id: "job_traveler", name: "Job Traveler", desc: "Shop Floor Route Card" },
  { id: "despatch_note", name: "Dispatch Note", desc: "Delivery & Packing Slip" },
];

export const PdfSetupPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [activeType, setActiveType] = useState("sales_order");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [template, setTemplate] = useState<PdfTemplateData | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"html" | "pdf">("html");
  const [scale, setScale] = useState<number>(0.72);
  const [activeTab, setActiveTab] = useState<"general" | "header" | "sections" | "columns" | "totals" | "terms" | "styling">("general");

  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Fetch template data when active document changes
  useEffect(() => {
    fetchTemplate(activeType);
  }, [activeType]);

  // Real-time debounced preview update whenever template changes
  useEffect(() => {
    if (!template || loading) return;
    const timer = setTimeout(() => {
      loadPreview(activeType, template);
      if (previewMode === "pdf") {
        loadPdfPreview();
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [template, activeType]);

  const fetchTemplate = async (type: string) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/pdf-templates/${type}`);
      const data = res.data;
      setTemplate(data);
      loadPreview(type, data);
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || "Failed to load PDF setup");
    } finally {
      setLoading(false);
    }
  };

  const loadPreview = async (type: string, currentData?: PdfTemplateData) => {
    setPreviewLoading(true);
    try {
      const res = await api.post(`/api/pdf-templates/${type}/preview-html`, currentData || {}, {
        responseType: "text",
      });
      if (res.data) {
        setPreviewHtml(res.data);
      }
    } catch {
      // preview error handled silently
    } finally {
      setPreviewLoading(false);
    }
  };

  const loadPdfPreview = async () => {
    if (!template) return;
    setPreviewLoading(true);
    try {
      const res = await api.post(`/api/pdf-templates/${activeType}/preview-pdf`, template, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      setPdfBlobUrl(url);
      setPreviewMode("pdf");
    } catch (err: any) {
      toast.error("Could not load PDF renderer preview");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSave = async () => {
    if (!template) return;
    setSaving(true);
    try {
      const res = await api.put(`/api/pdf-templates/${activeType}`, template);
      const updated = res.data;
      setTemplate(updated);
      toast.success(`${updated.name || "PDF"} settings saved successfully!`);
      loadPreview(activeType, updated);
      if (previewMode === "pdf") {
        loadPdfPreview();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || "Error saving PDF template");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm("Are you sure you want to reset this PDF to factory defaults? All manual customizations for this template will be restored.")) {
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/api/pdf-templates/${activeType}/reset`);
      const defaultData = res.data;
      setTemplate(defaultData);
      toast.success("Reset to factory defaults successfully!");
      loadPreview(activeType, defaultData);
      if (previewMode === "pdf") {
        loadPdfPreview();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || "Failed to reset");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    try {
      toast.loading("Generating PDF preview...", { id: "pdf-dl" });
      const res = await api.post(`/api/pdf-templates/${activeType}/preview-pdf`, template || {}, {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeType}_preview.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success("PDF preview downloaded!", { id: "pdf-dl" });
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || "Download failed", { id: "pdf-dl" });
    }
  };

  const updateField = (path: string, val: any) => {
    if (!template) return;
    setTemplate((prev: any) => {
      const clone = JSON.parse(JSON.stringify(prev));
      const parts = path.split(".");
      let target = clone;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!target[parts[i]]) target[parts[i]] = {};
        target = target[parts[i]];
      }
      target[parts[parts.length - 1]] = val;
      return clone;
    });
  };

  // Checkbox checklist handlers (for PO and other docs)
  const addChecklistItem = () => {
    if (!template) return;
    const currentList = Array.isArray(template.infoFieldsConfig?.requiredDocOptions)
      ? [...template.infoFieldsConfig.requiredDocOptions]
      : [];
    const newKey = `item_${Date.now()}`;
    currentList.push({ key: newKey, label: "NEW REQUIRED DOCUMENTATION" });
    updateField("infoFieldsConfig.requiredDocOptions", currentList);
  };

  const removeChecklistItem = (index: number) => {
    if (!template) return;
    const currentList = Array.isArray(template.infoFieldsConfig?.requiredDocOptions)
      ? [...template.infoFieldsConfig.requiredDocOptions]
      : [];
    currentList.splice(index, 1);
    updateField("infoFieldsConfig.requiredDocOptions", currentList);
  };

  const updateChecklistItem = (index: number, label: string) => {
    if (!template) return;
    const currentList = Array.isArray(template.infoFieldsConfig?.requiredDocOptions)
      ? [...template.infoFieldsConfig.requiredDocOptions]
      : [];
    if (currentList[index]) {
      currentList[index].label = label;
      updateField("infoFieldsConfig.requiredDocOptions", currentList);
    }
  };

  const body = (
      <div className={`${embedded ? "" : "p-6 max-w-[1700px] mx-auto min-h-screen"} flex flex-col gap-6`}>
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white/90 backdrop-blur-md p-5 rounded-2xl border border-gray-200/80 shadow-sm">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#BF0B1B] to-[#800000] text-white shadow-md shadow-red-900/20">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-gray-900 tracking-tight">PDF Document Setup & Customizer</h1>
                <p className="text-sm font-medium text-gray-500">
                  Full control over titles, header/footer bars, table columns, checkboxes, terms & conditions, notes, and totals across all system PDFs.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleReset}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 font-semibold text-sm hover:bg-gray-50 transition-all shadow-sm active:scale-95 disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4 text-gray-500" />
              Reset Defaults
            </button>
            <button
              onClick={handleDownloadPdf}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 text-[#BF0B1B] font-semibold text-sm hover:bg-red-100/70 transition-all active:scale-95"
            >
              <Download className="w-4 h-4" />
              Download Test PDF
            </button>
            <button
              onClick={handleSave}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#BF0B1B] hover:bg-[#a30917] text-white font-bold text-sm shadow-md shadow-red-900/20 transition-all active:scale-95 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save PDF Settings
            </button>
          </div>
        </div>

        {/* Document Selection Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {PDF_TYPES.map((doc) => {
            const isActive = activeType === doc.id;
            return (
              <button
                key={doc.id}
                onClick={() => setActiveType(doc.id)}
                className={`flex flex-col p-4 rounded-xl text-left border transition-all ${
                  isActive
                    ? "bg-[#BF0B1B] text-white border-[#BF0B1B] shadow-md shadow-red-900/20 scale-[1.02]"
                    : "bg-white text-gray-700 border-gray-200 hover:border-red-300 hover:bg-red-50/30"
                }`}
              >
                <span className={`text-xs uppercase tracking-wider font-bold ${isActive ? "text-white/80" : "text-gray-400"}`}>
                  Document
                </span>
                <span className="text-base font-bold tracking-tight mt-0.5 truncate">{doc.name}</span>
                <span className={`text-[11px] mt-1 font-medium truncate ${isActive ? "text-white/70" : "text-gray-500"}`}>
                  {doc.desc}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Work Area: Editor & Live Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Panel (Left 5 Columns) */}
          <div className="lg:col-span-5 flex flex-col gap-4 bg-white p-6 rounded-2xl border border-gray-200/80 shadow-sm">
            {/* Tab Navigation */}
            <div className="flex border-b border-gray-200 gap-1.5 overflow-x-auto pb-2">
              <button
                onClick={() => setActiveTab("general")}
                className={`px-3 py-2 text-xs font-bold rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                  activeTab === "general" ? "bg-red-50 text-[#BF0B1B] border border-red-200" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                Document Info
              </button>
              <button
                onClick={() => setActiveTab("header")}
                className={`px-3 py-2 text-xs font-bold rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                  activeTab === "header" ? "bg-red-50 text-[#BF0B1B] border border-red-200" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                Header & Footer
              </button>
              <button
                onClick={() => setActiveTab("sections")}
                className={`px-3 py-2 text-xs font-bold rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                  activeTab === "sections" ? "bg-red-50 text-[#BF0B1B] border border-red-200" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                Checkboxes & Sections
              </button>
              <button
                onClick={() => setActiveTab("columns")}
                className={`px-3 py-2 text-xs font-bold rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                  activeTab === "columns" ? "bg-red-50 text-[#BF0B1B] border border-red-200" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                Table Columns
              </button>
              <button
                onClick={() => setActiveTab("totals")}
                className={`px-3 py-2 text-xs font-bold rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                  activeTab === "totals" ? "bg-red-50 text-[#BF0B1B] border border-red-200" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                Totals
              </button>
              <button
                onClick={() => setActiveTab("terms")}
                className={`px-3 py-2 text-xs font-bold rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                  activeTab === "terms" ? "bg-red-50 text-[#BF0B1B] border border-red-200" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                Terms
              </button>
              <button
                onClick={() => setActiveTab("styling")}
                className={`px-3 py-2 text-xs font-bold rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                  activeTab === "styling" ? "bg-red-50 text-[#BF0B1B] border border-red-200" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                Styling
              </button>
            </div>

            {loading || !template ? (
              <div className="py-20 flex flex-col items-center justify-center text-gray-400">
                <Loader2 className="w-8 h-8 animate-spin text-[#BF0B1B] mb-2" />
                <span className="text-sm font-medium">Loading document setup...</span>
              </div>
            ) : (
              <div className="flex flex-col gap-4 mt-2">
                {/* Tab: General Document Info */}
                {activeTab === "general" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Document Title
                        </label>
                        <input
                          type="text"
                          value={template.title || ""}
                          onChange={(e) => updateField("title", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-semibold"
                          placeholder="e.g. ORDER"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Title Subtitle / Accent
                        </label>
                        <input
                          type="text"
                          value={template.subtitle || ""}
                          onChange={(e) => updateField("subtitle", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-semibold"
                          placeholder="e.g. ACKNOWLEDGEMENT"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Standard Doc Prefix / Code
                        </label>
                        <input
                          type="text"
                          value={template.docCode || ""}
                          onChange={(e) => updateField("docCode", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-mono"
                          placeholder="e.g. SI-SO-001"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Template Display Name
                        </label>
                        <input
                          type="text"
                          value={template.name || ""}
                          onChange={(e) => updateField("name", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                    </div>

                    {activeType === "invoice" && (
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Default revision (new invoices)
                        </label>
                        <input
                          type="text"
                          value={template.infoFieldsConfig?.defaultRevisionNo || "01"}
                          onChange={(e) => updateField("infoFieldsConfig.defaultRevisionNo", e.target.value)}
                          className="w-full max-w-[200px] px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-mono"
                          placeholder="01"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Starting document revision for auto-created invoices. Shown on PDF as Rev -01. Users can change per invoice when printing.
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Party Header Label
                        </label>
                        <input
                          type="text"
                          value={template.infoFieldsConfig?.partyHeaderLabel || "CUSTOMER INFORMATION"}
                          onChange={(e) => updateField("infoFieldsConfig.partyHeaderLabel", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Order Card Header Label
                        </label>
                        <input
                          type="text"
                          value={template.infoFieldsConfig?.orderHeaderLabel || "ORDER INFORMATION"}
                          onChange={(e) => updateField("infoFieldsConfig.orderHeaderLabel", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab: Header & Footer Bar */}
                {activeTab === "header" && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
                      <input
                        type="checkbox"
                        id="showLogo"
                        checked={template.headerConfig?.showLogo !== false}
                        onChange={(e) => updateField("headerConfig.showLogo", e.target.checked)}
                        className="w-4 h-4 text-[#BF0B1B] rounded focus:ring-[#BF0B1B]"
                      />
                      <label htmlFor="showLogo" className="text-sm font-bold text-gray-800 cursor-pointer select-none">
                        Show Company Logo in Header Top-Bar
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                        Company Address in Footer
                      </label>
                      <input
                        type="text"
                        value={template.headerConfig?.companyAddress || ""}
                        onChange={(e) => updateField("headerConfig.companyAddress", e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        placeholder="123 Street Name, City, Postcode"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Phone Number
                        </label>
                        <input
                          type="text"
                          value={template.headerConfig?.phone || ""}
                          onChange={(e) => updateField("headerConfig.phone", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Website
                        </label>
                        <input
                          type="text"
                          value={template.headerConfig?.website || ""}
                          onChange={(e) => updateField("headerConfig.website", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab: Checkboxes & Dynamic Sections */}
                {activeTab === "sections" && (
                  <div className="space-y-4">
                    {/* Purchase Order Checklist Editor */}
                    {activeType === "purchase_order" && (
                      <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-200">
                        <div className="flex items-center justify-between border-b border-gray-200 pb-2">
                          <div className="flex items-center gap-2">
                            <ListChecks className="w-4 h-4 text-[#BF0B1B]" />
                            <span className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                              Required Documentation Checkboxes
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={addChecklistItem}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[#BF0B1B] text-white rounded-md hover:bg-[#a30917] transition-all"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Checkbox Item
                          </button>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                            Section Heading
                          </label>
                          <input
                            type="text"
                            value={template.infoFieldsConfig?.requiredDocTitle || "REQUIRED DOCUMENTATION (PER LINE)"}
                            onChange={(e) => updateField("infoFieldsConfig.requiredDocTitle", e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-bold"
                          />
                        </div>

                        <div className="space-y-2 mt-2 max-h-[300px] overflow-y-auto pr-1">
                          {((template.infoFieldsConfig?.requiredDocOptions as Array<{ key: string; label: string }>) || [
                            { key: "certificate_of_conformity", label: "CERTIFICATE OF CONFORMITY" },
                            { key: "dimensional_inspection", label: "DIMENSIONAL INSPECTION REPORT" },
                            { key: "mill_test_certificate", label: "BS EN 10204 3.1 MILL TEST CERTIFICATE" },
                            { key: "supplied_qty_100", label: "100% SUPPLIED QTY" },
                            { key: "non_destructive_exam", label: "NON-DESTRUCTIVE EXAM. RESULTS" },
                            { key: "batch_sample_10pcs", label: "BATCH SAMPLE QTY 10 Pcs" },
                            { key: "mechanical_test_results", label: "OTHER MECHANICAL TEST RESULTS" },
                          ]).map((opt, idx) => (
                            <div key={opt.key || idx} className="flex items-center gap-2 bg-white p-2 rounded-lg border border-gray-200">
                              <div className="w-5 h-5 rounded border border-[#BF0B1B] flex items-center justify-center text-[#BF0B1B] font-bold text-xs bg-red-50 flex-shrink-0">
                                ✓
                              </div>
                              <input
                                type="text"
                                value={opt.label}
                                onChange={(e) => updateChecklistItem(idx, e.target.value)}
                                className="flex-1 px-2.5 py-1 text-xs border border-gray-200 rounded focus:ring-1 focus:ring-[#BF0B1B] outline-none font-semibold text-gray-800 uppercase"
                              />
                              <button
                                type="button"
                                onClick={() => removeChecklistItem(idx)}
                                className="p-1 text-gray-400 hover:text-red-600 rounded"
                                title="Remove checkbox"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Invoice Sections */}
                    {activeType === "invoice" && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                            Bank Details Text
                          </label>
                          <textarea
                            rows={3}
                            value={template.infoFieldsConfig?.bankDetails || "Account: 83030303\nSort Code: 80-22-60\nIBAN: GB29RBOS80226083030303\nBIC: RBOSGB2L"}
                            onChange={(e) => updateField("infoFieldsConfig.bankDetails", e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                            Legal Details Text
                          </label>
                          <textarea
                            rows={3}
                            value={template.infoFieldsConfig?.legalDetails || "Company Number: SC662761\nVAT No: 303 5990 90\nEmail: accounts@strategic-innovations.co.uk"}
                            onChange={(e) => updateField("infoFieldsConfig.legalDetails", e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                            Export Details Text
                          </label>
                          <textarea
                            rows={3}
                            value={template.infoFieldsConfig?.exportDetails || "Country of Origin: UK\nHSHTS: -\nEORI: GB044729115000"}
                            onChange={(e) => updateField("infoFieldsConfig.exportDetails", e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* Despatch Note Sections */}
                    {activeType === "despatch_note" && (
                      <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-200">
                        <span className="text-xs font-bold text-gray-900 uppercase tracking-wider block border-b border-gray-200 pb-1.5">
                          Proof of Delivery Block
                        </span>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                            Box Title
                          </label>
                          <input
                            type="text"
                            value={template.infoFieldsConfig?.podTitle || "RECEIVED BY / PROOF OF DELIVERY"}
                            onChange={(e) => updateField("infoFieldsConfig.podTitle", e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-bold"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                              Print Name
                            </label>
                            <input
                              type="text"
                              value={template.infoFieldsConfig?.printNameLabel || "Print Name:"}
                              onChange={(e) => updateField("infoFieldsConfig.printNameLabel", e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                              Signature
                            </label>
                            <input
                              type="text"
                              value={template.infoFieldsConfig?.signatureLabel || "Signature:"}
                              onChange={(e) => updateField("infoFieldsConfig.signatureLabel", e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 uppercase mb-1">
                              Date
                            </label>
                            <input
                              type="text"
                              value={template.infoFieldsConfig?.dateLabel || "Date:"}
                              onChange={(e) => updateField("infoFieldsConfig.dateLabel", e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {activeType !== "purchase_order" && activeType !== "invoice" && activeType !== "despatch_note" && (
                      <div className="p-4 bg-gray-50 rounded-xl text-xs text-gray-500 font-medium">
                        Standard info card sections are mapped for this document. Customize their titles under the <strong>Document Info</strong> or <strong>Table Columns</strong> tabs.
                      </div>
                    )}
                  </div>
                )}

                {/* Tab: Table Columns */}
                {activeTab === "columns" && (
                  <div className="space-y-3">
                    <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-1">
                      Table Column Headers & Visibility
                    </span>
                    <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
                      {(template.tableColumnsConfig || []).map((col, idx) => (
                        <div key={col.key || idx} className="flex items-center gap-3 bg-gray-50 p-2.5 rounded-xl border border-gray-200">
                          <input
                            type="checkbox"
                            checked={col.visible !== false}
                            onChange={(e) => {
                              const updated = [...(template.tableColumnsConfig || [])];
                              updated[idx].visible = e.target.checked;
                              updateField("tableColumnsConfig", updated);
                            }}
                            className="w-4 h-4 text-[#BF0B1B] rounded"
                          />
                          <div className="flex-1">
                            <input
                              type="text"
                              value={col.label}
                              onChange={(e) => {
                                const updated = [...(template.tableColumnsConfig || [])];
                                updated[idx].label = e.target.value;
                                updateField("tableColumnsConfig", updated);
                              }}
                              className="w-full px-2.5 py-1 text-xs font-bold uppercase border border-gray-300 rounded outline-none"
                            />
                          </div>
                          <div className="w-20">
                            <input
                              type="text"
                              value={col.width || ""}
                              onChange={(e) => {
                                const updated = [...(template.tableColumnsConfig || [])];
                                updated[idx].width = e.target.value;
                                updateField("tableColumnsConfig", updated);
                              }}
                              placeholder="Width"
                              className="w-full px-2 py-1 text-xs font-mono border border-gray-300 rounded outline-none"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tab: Totals & Labels */}
                {activeTab === "totals" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Subtotal Label
                        </label>
                        <input
                          type="text"
                          value={template.totalsConfig?.subtotalLabel || "Subtotal"}
                          onChange={(e) => updateField("totalsConfig.subtotalLabel", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Tax / VAT Label
                        </label>
                        <input
                          type="text"
                          value={template.totalsConfig?.taxLabel || "VAT / Tax"}
                          onChange={(e) => updateField("totalsConfig.taxLabel", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Carriage / Shipping Label
                        </label>
                        <input
                          type="text"
                          value={template.totalsConfig?.shippingLabel || "Carriage / Shipping"}
                          onChange={(e) => updateField("totalsConfig.shippingLabel", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Grand Total Label
                        </label>
                        <input
                          type="text"
                          value={template.totalsConfig?.grandTotalLabel || "TOTAL"}
                          onChange={(e) => updateField("totalsConfig.grandTotalLabel", e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-bold"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                        Discount Label
                      </label>
                      <input
                        type="text"
                        value={template.totalsConfig?.discountLabel || "Discount"}
                        onChange={(e) => updateField("totalsConfig.discountLabel", e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Tab: Terms & Disclaimers */}
                {activeTab === "terms" && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                        Terms & Conditions / Bottom Text / Disclaimers
                      </label>
                      <textarea
                        rows={6}
                        value={template.termsAndConditions || ""}
                        onChange={(e) => updateField("termsAndConditions", e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        placeholder="Enter terms, conditions, disclaimer HTML or text..."
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                        Copyright / Bottom Footer Note
                      </label>
                      <input
                        type="text"
                        value={template.footerNotes || ""}
                        onChange={(e) => updateField("footerNotes", e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none font-semibold text-[#BF0B1B]"
                        placeholder="Strategic Innovations Ltd. - All Rights Reserved"
                      />
                    </div>
                  </div>
                )}

                {/* Tab: Colors & Styling */}
                {activeTab === "styling" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Primary Brand Color
                        </label>
                        <div className="flex items-center gap-3">
                          <input
                            type="color"
                            value={template.primaryColor || "#BF0B1B"}
                            onChange={(e) => updateField("primaryColor", e.target.value)}
                            className="w-10 h-10 p-0.5 border border-gray-300 rounded-lg cursor-pointer"
                          />
                          <input
                            type="text"
                            value={template.primaryColor || "#BF0B1B"}
                            onChange={(e) => updateField("primaryColor", e.target.value)}
                            className="flex-1 px-3 py-2 text-sm font-mono border border-gray-300 rounded-lg outline-none uppercase"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                          Secondary / Card Border
                        </label>
                        <div className="flex items-center gap-3">
                          <input
                            type="color"
                            value={template.secondaryColor || "#F3D0D3"}
                            onChange={(e) => updateField("secondaryColor", e.target.value)}
                            className="w-10 h-10 p-0.5 border border-gray-300 rounded-lg cursor-pointer"
                          />
                          <input
                            type="text"
                            value={template.secondaryColor || "#F3D0D3"}
                            onChange={(e) => updateField("secondaryColor", e.target.value)}
                            className="flex-1 px-3 py-2 text-sm font-mono border border-gray-300 rounded-lg outline-none uppercase"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                        Font Family
                      </label>
                      <select
                        value={template.fontFamily || '"Inter", Arial, sans-serif'}
                        onChange={(e) => updateField("fontFamily", e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                      >
                        <option value='"Inter", Arial, sans-serif'>Inter (Default Clean Modern)</option>
                        <option value='"Roboto", Arial, sans-serif'>Roboto</option>
                        <option value='"Helvetica Neue", Helvetica, Arial, sans-serif'>Helvetica Neue</option>
                        <option value='Arial, sans-serif'>Arial Standard</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                        Custom CSS Overrides (Optional)
                      </label>
                      <textarea
                        rows={4}
                        value={template.customCss || ""}
                        onChange={(e) => updateField("customCss", e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#BF0B1B] outline-none"
                        placeholder="/* Additional CSS rules */"
                      />
                    </div>
                  </div>
                )}

                {/* Quick Refresh Preview Button */}
                <div className="pt-3 border-t border-gray-200 flex items-center justify-between">
                  <span className="text-xs text-gray-400 font-medium">Auto-updates on save & test</span>
                  <button
                    type="button"
                    onClick={() => loadPreview(activeType, template)}
                    disabled={previewLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition-all"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${previewLoading ? "animate-spin text-[#BF0B1B]" : ""}`} />
                    Refresh Live Preview
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Preview Panel (Right 7 Columns) */}
          <div className="lg:col-span-7 flex flex-col gap-3 bg-white p-5 rounded-2xl border border-gray-200/80 shadow-sm sticky top-6">
            <div className="flex items-center justify-between px-1 pb-3 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#BF0B1B]" />
                  <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                    Full PDF Sheet Preview
                  </span>
                </div>
                <div className="flex items-center bg-gray-100 rounded-lg p-0.5 text-xs font-semibold">
                  <button
                    onClick={() => setPreviewMode("html")}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      previewMode === "html" ? "bg-white text-[#BF0B1B] shadow-sm font-bold" : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Live Sheet View
                  </button>
                  <button
                    onClick={loadPdfPreview}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      previewMode === "pdf" ? "bg-white text-[#BF0B1B] shadow-sm font-bold" : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    High-Res PDF Viewer
                  </button>
                </div>
              </div>

              {previewMode === "html" && (
                <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-lg">
                  <button
                    onClick={() => setScale((s) => Math.max(0.5, s - 0.08))}
                    title="Zoom Out"
                    className="p-1 rounded hover:bg-white text-gray-600 text-xs"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono font-bold text-gray-700 px-1">
                    {Math.round(scale * 100)}%
                  </span>
                  <button
                    onClick={() => setScale((s) => Math.min(1.1, s + 0.08))}
                    title="Zoom In"
                    className="p-1 rounded hover:bg-white text-gray-600 text-xs"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Preview Box */}
            <div className="w-full bg-[#3d3d3d] p-4 rounded-xl flex items-start justify-center overflow-auto min-h-[640px] max-h-[820px] shadow-inner relative">
              {previewLoading && (
                <div className="absolute top-6 right-6 z-20 flex items-center gap-2 bg-black/70 backdrop-blur-md text-white px-3 py-1.5 rounded-full text-xs font-semibold shadow-lg">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-red-400" />
                  <span>Updating preview…</span>
                </div>
              )}

              {previewLoading && !previewHtml && !pdfBlobUrl ? (
                <div className="flex flex-col items-center justify-center text-white/70 py-32">
                  <Loader2 className="w-9 h-9 animate-spin text-white mb-3" />
                  <span className="text-xs font-medium tracking-wide">Rendering full document preview...</span>
                </div>
              ) : previewMode === "pdf" && pdfBlobUrl ? (
                <iframe
                  src={pdfBlobUrl}
                  title="PDF Preview"
                  className="w-full h-[750px] bg-white rounded shadow-2xl border-0"
                />
              ) : previewHtml ? (
                <div
                  style={{
                    width: "210mm",
                    height: "297mm",
                    transform: `scale(${scale})`,
                    transformOrigin: "top center",
                    marginBottom: `-${(1 - scale) * 297 * 3.78}px`,
                  }}
                  className="transition-transform duration-200"
                >
                  <iframe
                    ref={iframeRef}
                    srcDoc={previewHtml}
                    title="PDF HTML Preview"
                    scrolling="no"
                    className="w-[210mm] h-[297mm] bg-[#FAF4F4] shadow-2xl rounded-sm border-0"
                    style={{
                      display: "block",
                      width: "210mm",
                      height: "297mm",
                      overflow: "hidden",
                    }}
                  />
                </div>
              ) : (
                <div className="text-xs text-white/50 py-32">No preview available.</div>
              )}
            </div>
          </div>
        </div>
      </div>
  );

  if (embedded) return body;
  return <DashboardLayout>{body}</DashboardLayout>;
};
