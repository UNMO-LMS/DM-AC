import React, { useState, useEffect } from "react";
import { Plus, Trash2, GripVertical, X, ChevronUp, ChevronDown } from "lucide-react";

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
  commercial: TemplateSection;
  production: TemplateSection;
  quality: TemplateSection;
  supplyChain: TemplateSection;
  [key: string]: TemplateSection;
}

interface ContractSchemaEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (schema: TemplateSchema) => void;
  initialSchema: TemplateSchema | null;
}

const defaultSchema: TemplateSchema = {
  commercial: { title: "Commercial Review", fields: [] },
  production: { title: "Production Review", fields: [] },
  quality: { title: "Quality Review", fields: [] },
  supplyChain: { title: "Supply Chain Review", fields: [] },
};

const fieldTypes: { value: FieldType; label: string }[] = [
  { value: "yes_no", label: "Yes / No" },
  { value: "yes_no_na", label: "Yes / No / N/A" },
  { value: "text", label: "Short Text" },
  { value: "textarea", label: "Long Text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" }
];

export const ContractSchemaEditorModal: React.FC<ContractSchemaEditorModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialSchema
}) => {
  const [schema, setSchema] = useState<TemplateSchema>(defaultSchema);
  const [draggedItem, setDraggedItem] = useState<{ sectionKey: string; index: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (initialSchema) {
        setSchema(initialSchema);
      } else {
        setSchema(defaultSchema);
      }
    }
  }, [isOpen, initialSchema]);

  if (!isOpen) return null;

  const handleAddField = (sectionKey: string) => {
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
        fields: [...(prev[sectionKey]?.fields || []), newField]
      }
    }));
  };

  const handleRemoveField = (sectionKey: string, fieldId: string) => {
    setSchema(prev => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        fields: (prev[sectionKey]?.fields || []).filter(f => f.id !== fieldId)
      }
    }));
  };

  const handleUpdateField = (sectionKey: string, fieldId: string, updates: Partial<TemplateField>) => {
    setSchema(prev => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        fields: (prev[sectionKey]?.fields || []).map(f => f.id === fieldId ? { ...f, ...updates } : f)
      }
    }));
  };

  const handleMoveField = (sectionKey: string, index: number, direction: "up" | "down") => {
    setSchema(prev => {
      const section = prev[sectionKey];
      if (!section) return prev;
      const fields = [...section.fields];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= fields.length) return prev;
      const [moved] = fields.splice(index, 1);
      fields.splice(targetIndex, 0, moved);
      return {
        ...prev,
        [sectionKey]: {
          ...section,
          fields,
        },
      };
    });
  };

  const handleDragStart = (sectionKey: string, index: number) => {
    setDraggedItem({ sectionKey, index });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (sectionKey: string, targetIndex: number) => {
    if (!draggedItem || draggedItem.sectionKey !== sectionKey) return;
    const sourceIndex = draggedItem.index;
    if (sourceIndex === targetIndex) return;

    setSchema(prev => {
      const section = prev[sectionKey];
      if (!section) return prev;
      const fields = [...section.fields];
      const [moved] = fields.splice(sourceIndex, 1);
      fields.splice(targetIndex, 0, moved);
      return {
        ...prev,
        [sectionKey]: {
          ...section,
          fields,
        },
      };
    });
    setDraggedItem(null);
  };

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-5xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center px-6 py-4 border-b">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Customize Form for this Contract Review</h2>
            <p className="text-sm text-gray-500 mt-1">Changes made here will only apply to this specific Contract Review.</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-500 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {Object.entries(schema).map(([key, section]) => {
            const sectionKey = key;
            return (
              <div key={key} className="border border-gray-200 rounded-xl shadow-sm overflow-hidden">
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
        </div>

        <div className="px-6 py-4 border-t bg-gray-50 rounded-b-2xl flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 font-medium text-gray-700 bg-white border border-gray-300 rounded-lg shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#A00000]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(schema)}
            className="px-4 py-2 font-medium text-white bg-[#A00000] border border-transparent rounded-lg shadow-sm hover:bg-[#8A0E1A] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#A00000]"
          >
            Save Schema
          </button>
        </div>
      </div>
    </div>
  );
};
