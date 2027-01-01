import React, { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/layout/DashboardLayout";
import { FormHeroShell, heroPillClass } from "../../components/forms/FormHeroShell";
import toast from "react-hot-toast";
import { contractTemplateService } from "../../api/contractTemplateService";
import { Plus, Trash2, GripVertical, Settings2, ChevronUp, ChevronDown } from "lucide-react";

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

export const ContractReviewTemplateBuilder: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [applyToIncomplete, setApplyToIncomplete] = useState(false);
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

  return (
    <DashboardLayout>
      <FormHeroShell
        breadcrumbs={[{ label: "Settings" }, { label: "Contract Template" }]}
        title="Contract Review Template Builder"
        subtitle="Manage the questions and fields for Contract Reviews"
        headerActions={
          <button
            type="button"
            onClick={handleSave}
            disabled={loading || saving}
            className={heroPillClass}
          >
            {saving ? "Saving..." : "Save Template"}
          </button>
        }
      >

        <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-8">
          <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-xl p-4 text-xs sm:text-sm shadow-sm flex gap-3 items-start">
            <Settings2 className="w-5 h-5 shrink-0 mt-0.5" />
            <p>
              <strong>Version Control Active:</strong> Changes made here will only apply to new or currently editable contracts. Historic forms will retain their original questions exactly as they were at the time of signing.
            </p>
          </div>

          {Object.entries(schema).map(([key, section]) => {
            const sectionKey = key as keyof TemplateSchema;
            return (
              <div key={key} className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
                <div className="bg-gray-50 border-b px-6 py-3.5 flex justify-between items-center">
                  <h3 className="text-base font-bold text-gray-900">{section.title}</h3>
                  <button
                    type="button"
                    onClick={() => handleAddField(sectionKey)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#A00000] hover:text-[#8A0E1A] bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Field
                  </button>
                </div>

                <div className="p-5 space-y-3">
                  {section.fields.length === 0 ? (
                    <div className="text-xs text-gray-500 italic p-6 bg-gray-50 rounded-xl border border-dashed border-gray-300 text-center">
                      No custom fields defined for this section. Click "Add Field" to begin.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {section.fields.map((field: TemplateField, index: number) => (
                        <div
                          key={field.id}
                          id={field.id}
                          onDragOver={handleDragOver}
                          onDrop={() => handleDrop(sectionKey, index)}
                          className="flex flex-col xl:flex-row items-start gap-3 p-3 bg-white border border-gray-200 rounded-xl shadow-xs group hover:border-[#A00000]/30 transition-colors"
                        >
                          <div className="flex flex-col items-center gap-0.5 shrink-0 pt-0.5 text-gray-400">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => handleMoveField(sectionKey, index, "up")}
                              className="p-0.5 hover:text-[#A00000] hover:bg-red-50 rounded transition-colors disabled:opacity-20 disabled:hover:bg-transparent"
                              title="Move Up"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <div
                              draggable
                              onDragStart={() => handleDragStart(sectionKey, index)}
                              className="cursor-grab active:cursor-grabbing hover:text-gray-700 p-0.5"
                              title="Drag to reorder"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </div>
                            <button
                              type="button"
                              disabled={index === section.fields.length - 1}
                              onClick={() => handleMoveField(sectionKey, index, "down")}
                              className="p-0.5 hover:text-[#A00000] hover:bg-red-50 rounded transition-colors disabled:opacity-20 disabled:hover:bg-transparent"
                              title="Move Down"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 min-w-0 flex-1 items-start">
                            <div>
                              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Field Label</label>
                              <input
                                type="text"
                                value={field.label}
                                onChange={(e) => handleUpdateField(sectionKey, field.id, { label: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs placeholder:text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] outline-none transition-all text-gray-900 font-medium"
                                placeholder="e.g. Special Requirements?"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Input Type</label>
                              <select
                                value={field.type}
                                onChange={(e) => handleUpdateField(sectionKey, field.id, { type: e.target.value as FieldType })}
                                className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] outline-none transition-all text-gray-900 font-medium"
                              >
                                {fieldTypes.map(ft => (
                                  <option key={ft.value} value={ft.value}>{ft.label}</option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Hint</label>
                              <input
                                type="text"
                                value={field.hint || ""}
                                onChange={(e) => handleUpdateField(sectionKey, field.id, { hint: e.target.value })}
                                className="w-full px-2.5 py-1.5 text-xs placeholder:text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] outline-none transition-all text-gray-900 font-medium"
                                placeholder="General helper text"
                              />
                            </div>

                            {(field.type === "yes_no" || field.type === "yes_no_na") ? (
                              <>
                                <div>
                                  <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Action if Yes</label>
                                  <input
                                    type="text"
                                    value={field.actionIfYes || ""}
                                    onChange={(e) => handleUpdateField(sectionKey, field.id, { actionIfYes: e.target.value })}
                                    className="w-full px-2.5 py-1.5 text-xs placeholder:text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] outline-none transition-all text-gray-900 font-medium"
                                    placeholder="Hint when Yes is selected"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Action if No</label>
                                  <input
                                    type="text"
                                    value={field.actionIfNo || ""}
                                    onChange={(e) => handleUpdateField(sectionKey, field.id, { actionIfNo: e.target.value })}
                                    className="w-full px-2.5 py-1.5 text-xs placeholder:text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#A00000]/20 focus:border-[#A00000] outline-none transition-all text-gray-900 font-medium"
                                    placeholder="Hint when No is selected"
                                  />
                                </div>
                              </>
                            ) : null}
                          </div>

                          <div className="pt-5 shrink-0 self-start">
                            <button
                              type="button"
                              onClick={() => handleRemoveField(sectionKey, field.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Remove Field"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <div className="bg-white p-6 rounded-xl shadow border border-gray-200 mt-6 flex items-center justify-between">
            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                checked={applyToIncomplete}
                onChange={(e) => setApplyToIncomplete(e.target.checked)}
              />
              <span className="text-gray-800 font-medium text-sm">Apply this new template to all currently incomplete Contract Reviews</span>
            </label>
          </div>
        </div>
      </FormHeroShell>
    </DashboardLayout>
  );
};
