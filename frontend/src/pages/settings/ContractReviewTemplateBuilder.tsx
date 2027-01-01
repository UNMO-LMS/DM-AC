import { PageSkeleton } from "../../components/ui/PageSkeleton";
import React, { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { NotificationBellButton } from "../../components/notifications/NotificationBellButton";
import toast from "react-hot-toast";
import { contractTemplateService } from "../../api/contractTemplateService";
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Factory,
  GripVertical,
  Landmark,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
  Wrench,
  XCircle,
  type LucideIcon,
} from "lucide-react";

type FieldType = "text" | "textarea" | "yes_no" | "yes_no_na" | "number" | "date" | "select";

interface TemplateField {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  actionIfYes?: string;
  actionIfNo?: string;
}

interface TemplateSection {
  title: string;
  fields: TemplateField[];
}

interface TemplateSchema {
  technicalReview: TemplateSection;
  commercialReview: TemplateSection;
  qualityQualityAssurance: TemplateSection;
  productionManufacturing: TemplateSection;
  supplyChain: TemplateSection;
  financeLegal: TemplateSection;
}

const SECTION_META: Record<string, { Icon: LucideIcon; topic: string }> = {
  technicalReview: { Icon: Wrench, topic: "engineering" },
  commercialReview: { Icon: Briefcase, topic: "commercial" },
  qualityQualityAssurance: { Icon: ShieldCheck, topic: "quality" },
  productionManufacturing: { Icon: Factory, topic: "production" },
  supplyChain: { Icon: Truck, topic: "supply chain" },
  financeLegal: { Icon: Landmark, topic: "finance and legal" },
};

const CARD = "bg-white border border-[#E5E7EB] rounded-[12px] overflow-hidden";
const LABEL = "block text-[10px] font-semibold uppercase tracking-[0.3px] text-[#666666] mb-2";
const CONTROL =
  "w-full h-[30px] px-[9px] py-0 text-[11px] font-normal text-[#333333] placeholder:text-[#999999] bg-white border border-[#E5E5E5] rounded-lg outline-none transition focus:border-[#A80008] focus:ring-2 focus:ring-[#A80008]/15";

export const ContractReviewTemplateBuilder: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [applyToIncomplete, setApplyToIncomplete] = useState(false);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [activeKey, setActiveKey] = useState<keyof TemplateSchema>("technicalReview");
  const [draggedItem, setDraggedItem] = useState<{ sectionKey: keyof TemplateSchema; index: number } | null>(null);

  const [schema, setSchema] = useState<TemplateSchema>({
    technicalReview: { title: "Technical & Engineering Review", fields: [] },
    commercialReview: { title: "Commercial & Sales Review", fields: [] },
    qualityQualityAssurance: { title: "Quality & Quality Assurance", fields: [] },
    productionManufacturing: { title: "Production & Manufacturing", fields: [] },
    supplyChain: { title: "Supply Chain Review", fields: [] },
    financeLegal: { title: "Finance, Commercial & Legal", fields: [] },
  });

  useEffect(() => {
    loadTemplate();
  }, []);

  const loadTemplate = async () => {
    setLoading(true);
    try {
      const data = await contractTemplateService.getLatest();
      if (data?.template_schema) {
        setSchema(data.template_schema);
      }
    } catch {
      toast.error("Failed to load active template");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await contractTemplateService.create(schema, applyToIncomplete);
      toast.success("Template saved successfully. Future contracts will use this template.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to save template");
    } finally {
      setSaving(false);
    }
  };

  const handleAddField = (sectionKey: keyof TemplateSchema) => {
    const fieldId = `field_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    const newField: TemplateField = {
      id: fieldId,
      label: "",
      type: "yes_no",
    };

    setSchema(prev => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        fields: [...prev[sectionKey].fields, newField]
      }
    }));
  };

  const handleRemoveField = (sectionKey: keyof TemplateSchema, fieldId: string) => {
    setSchema(prev => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        fields: prev[sectionKey].fields.filter(f => f.id !== fieldId)
      }
    }));
  };

  const handleUpdateField = (sectionKey: keyof TemplateSchema, fieldId: string, updates: Partial<TemplateField>) => {
    setSchema(prev => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        fields: prev[sectionKey].fields.map(f => f.id === fieldId ? { ...f, ...updates } : f)
      }
    }));
  };

  const handleMoveField = (sectionKey: keyof TemplateSchema, index: number, direction: "up" | "down") => {
    setSchema(prev => {
      const fields = [...prev[sectionKey].fields];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= fields.length) return prev;
      const [moved] = fields.splice(index, 1);
      fields.splice(targetIndex, 0, moved);
      return {
        ...prev,
        [sectionKey]: {
          ...prev[sectionKey],
          fields,
        },
      };
    });
  };

  const handleDragStart = (sectionKey: keyof TemplateSchema, index: number) => {
    setDraggedItem({ sectionKey, index });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (sectionKey: keyof TemplateSchema, targetIndex: number) => {
    if (!draggedItem || draggedItem.sectionKey !== sectionKey) return;
    const sourceIndex = draggedItem.index;
    if (sourceIndex === targetIndex) return;

    setSchema(prev => {
      const fields = [...prev[sectionKey].fields];
      const [moved] = fields.splice(sourceIndex, 1);
      fields.splice(targetIndex, 0, moved);
      return {
        ...prev,
        [sectionKey]: {
          ...prev[sectionKey],
          fields,
        },
      };
    });
    setDraggedItem(null);
  };

  const fieldTypes: { value: FieldType; label: string }[] = [
    { value: "yes_no", label: "Yes / No" },
    { value: "yes_no_na", label: "Yes / No / N/A" },
    { value: "text", label: "Short Text" },
    { value: "textarea", label: "Long Text" },
    { value: "number", label: "Number" },
    { value: "date", label: "Date" }
  ];

  const entries = Object.entries(schema) as [keyof TemplateSchema, TemplateSection][];
  const sectionKey = schema[activeKey] ? activeKey : entries[0][0];
  const section = schema[sectionKey];
  const totalFields = entries.reduce((sum, [, s]) => sum + s.fields.length, 0);

  if (loading) {
    return (
      <DashboardLayout hideHeader>
        <PageSkeleton />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout hideHeader>
      <div className="min-h-screen min-w-0 bg-[#FAFBFC] text-[#252525]" style={{ fontFamily: "Inter, Arial, sans-serif" }}>
        <header className="flex items-center justify-between gap-3 h-[45px] pl-[19px] pr-4 bg-white border-b border-[#EAEAEA]">
          <h1 className="text-[17px] font-bold truncate">Contract Template</h1>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSave}
              disabled={loading || saving}
              className="h-[27px] min-w-[89px] px-3 rounded-[9px] bg-[#A80008] text-[11px] font-semibold text-white hover:bg-[#8A0007] disabled:opacity-50 cursor-pointer transition-colors duration-150"
            >
              {saving ? "Saving..." : "Save Template"}
            </button>
            <NotificationBellButton className="[&>button]:h-[27px] [&>button]:w-[27px] [&>button]:rounded-[9px]" />
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[330px_minmax(0,1fr)] items-start gap-[18px] p-[18px]">
          <aside className="space-y-3 min-w-0">
            <div className={`${CARD} !rounded-[11px] p-[7px]`}>
              <div className="flex items-center justify-between gap-2 px-[9px] h-7 mb-2">
                <h2 className="text-[11px] font-semibold">Review Sections</h2>
                <span className="text-[10px] text-[#777777]">
                  {totalFields} field{totalFields === 1 ? "" : "s"}
                </span>
              </div>
              <nav>
                {entries.map(([key, item]) => {
                  const active = key === sectionKey;
                  const Icon = SECTION_META[key]?.Icon ?? ClipboardList;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => setActiveKey(key)}
                      className={`w-full flex items-center gap-2.5 min-h-[38px] px-[9px] py-1.5 rounded-lg text-left text-[12px] font-medium cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#A80008]/40 ${
                        active ? "bg-[#FFF0F1] text-[#292929]" : "text-[#333333] hover:bg-[#FFF5F5]"
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-[#A80008]" : "text-[#555555]"}`} />
                      <span className="flex-1 min-w-0">{item.title}</span>
                      <span
                        className={`inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full text-[9px] font-semibold tabular-nums ${
                          active ? "bg-[#A80008] text-white" : "bg-[#F0F0F0] text-[#777777]"
                        }`}
                      >
                        {item.fields.length}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className={`${CARD} !rounded-[10px] p-3`}>
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.4px] text-[#666666] mb-2">Rollout Scope</h2>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 w-[13px] h-[13px] shrink-0 accent-[#A80008]"
                  checked={applyToIncomplete}
                  onChange={(e) => setApplyToIncomplete(e.target.checked)}
                />
                <span className="text-[12px] leading-4 text-[#333333]">Apply this new template to all currently incomplete Contract Reviews</span>
              </label>
            </div>
          </aside>

          <section className={CARD}>
            <div className="flex items-center justify-between gap-3 min-h-[58px] px-[18px] py-3 bg-[#FFF2F3] border-b border-[#F0E5E6]">
              <div className="min-w-0">
                <h2 className="text-[14px] font-bold leading-[18px]">{section.title}</h2>
                <p className="mt-[3px] text-[11px] leading-[14px] text-[#777777]">
                  Configure {SECTION_META[sectionKey]?.topic ?? "review"} sign-off questions, tolerances, and conditional routing hints.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAddField(sectionKey)}
                disabled={loading}
                className="shrink-0 inline-flex items-center justify-center gap-1 h-[27px] min-w-[80px] px-2.5 rounded-[9px] bg-[#A80008] text-[11px] font-semibold text-white hover:bg-[#8A0007] disabled:opacity-50 cursor-pointer transition-colors duration-150"
              >
                <Plus className="w-3.5 h-3.5" /> Add Field
              </button>
            </div>

            <div className="p-[18px] space-y-3">
              {loading ? (
                <p className="py-6 text-center text-[12px] text-[#777777]">Loading template...</p>
              ) : section.fields.length === 0 ? (
                <div className="text-[12px] text-[#777777] italic p-6 rounded-[10px] border border-dashed border-[#D9D9D9] text-center">
                  No custom fields defined for this section. Click "Add Field" to begin.
                </div>
              ) : (
                section.fields.map((field: TemplateField, index: number) => (
                  <div
                    key={field.id}
                    id={field.id}
                    onDragOver={(e) => {
                      handleDragOver(e);
                      if (draggedItem?.sectionKey === sectionKey) setDropIndex(index);
                    }}
                    onDragEnd={() => {
                      setDraggedItem(null);
                      setDropIndex(null);
                    }}
                    onDrop={() => {
                      handleDrop(sectionKey, index);
                      setDropIndex(null);
                    }}
                    className={`p-3 bg-white border rounded-[11px] space-y-2.5 transition duration-150 ${
                      dropIndex === index && draggedItem?.index !== index
                        ? "border-[#A80008] ring-2 ring-[#A80008]/15"
                        : "border-[#E8E8E8]"
                    } ${draggedItem?.sectionKey === sectionKey && draggedItem.index === index ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[#666666]">
                      <div className="flex items-center gap-1">
                        <div
                          draggable
                          onDragStart={() => handleDragStart(sectionKey, index)}
                          className="cursor-grab active:cursor-grabbing p-0.5 hover:text-[#252525]"
                          title="Drag to reorder"
                        >
                          <GripVertical className="w-3 h-3" />
                        </div>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveField(sectionKey, index, "up")}
                          className="p-0.5 rounded hover:text-[#A80008] hover:bg-[#FFF0F1] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                          title="Move Up"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={index === section.fields.length - 1}
                          onClick={() => handleMoveField(sectionKey, index, "down")}
                          className="p-0.5 rounded hover:text-[#A80008] hover:bg-[#FFF0F1] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                          title="Move Down"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveField(sectionKey, field.id)}
                        className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium transition-colors duration-150 hover:text-[#A80008] hover:bg-[#FFF0F1] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-2.5">
                      <label className="block">
                        <span className={LABEL}>Field Label</span>
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => handleUpdateField(sectionKey, field.id, { label: e.target.value })}
                          className={CONTROL}
                          placeholder="e.g. Subcontract / Special Process Needed?"
                        />
                      </label>
                      <label className="block">
                        <span className={LABEL}>Input Type</span>
                        <select
                          value={field.type}
                          onChange={(e) => handleUpdateField(sectionKey, field.id, { type: e.target.value as FieldType })}
                          className={CONTROL}
                        >
                          {fieldTypes.map((ft) => (
                            <option key={ft.value} value={ft.value}>{ft.label}</option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="block">
                      <span className={LABEL}>Helper Hint</span>
                      <input
                        type="text"
                        value={field.hint || ""}
                        onChange={(e) => handleUpdateField(sectionKey, field.id, { hint: e.target.value })}
                        className={CONTROL}
                        placeholder="General helper text"
                      />
                    </label>

                    {(field.type === "yes_no" || field.type === "yes_no_na") && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="block p-2.5 rounded-[9px] bg-[#DCFCE7]">
                          <span className={`${LABEL} flex items-center gap-1.5 !text-[#15803D] !mb-1.5`}>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Action if Yes
                          </span>
                          <input
                            type="text"
                            value={field.actionIfYes || ""}
                            onChange={(e) => handleUpdateField(sectionKey, field.id, { actionIfYes: e.target.value })}
                            className={`${CONTROL} !h-[25px]`}
                            placeholder="Hint when Yes is selected"
                          />
                        </label>
                        <label className="block p-2.5 rounded-[9px] bg-[#F1F1F1]">
                          <span className={`${LABEL} flex items-center gap-1.5 !mb-1.5`}>
                            <XCircle className="w-3.5 h-3.5" /> Action if No
                          </span>
                          <input
                            type="text"
                            value={field.actionIfNo || ""}
                            onChange={(e) => handleUpdateField(sectionKey, field.id, { actionIfNo: e.target.value })}
                            className={`${CONTROL} !h-[25px]`}
                            placeholder="Hint when No is selected"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
};
