import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { inventoryV2GroupService } from "../../../api/inventoryV2GroupService";
import { RAW_MATERIAL_FORMS } from "../../../types/item.types";
import { rawMaterialFormOptionLabel } from "../../../components/items/createItemModalV2.logic";
import { inv2FieldSelectClass, inv2PrimaryButtonClass } from "../inventoryV2Ui";

type ParentRow = Awaited<
  ReturnType<typeof inventoryV2GroupService.listRawMaterialParentsByGrade>
>[number];

export type GradeMaterialFormControlsProps = {
  materialGrade: string;
  activeParentId: number;
  activeMaterialForm: string;
  onSelectParent: (parentId: number, materialForm: string) => void;
  onAddMaterialForm: (materialForm: string) => void;
};

/** Material form select + add form — inline beside Sizes actions. */
export const InventoryV2GradeMaterialFormControls: React.FC<GradeMaterialFormControlsProps> = ({
  materialGrade,
  activeParentId,
  activeMaterialForm,
  onSelectParent,
  onAddMaterialForm,
}) => {
  const [loading, setLoading] = useState(true);
  const [parents, setParents] = useState<ParentRow[]>([]);
  const [addFormOpen, setAddFormOpen] = useState(false);

  const grade = materialGrade.trim();

  useEffect(() => {
    if (!grade) {
      setParents([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    inventoryV2GroupService
      .listRawMaterialParentsByGrade(grade)
      .then((rows) => {
        if (!cancelled) setParents(rows);
      })
      .catch(() => {
        if (!cancelled) setParents([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [grade]);

  const parentsByForm = useMemo(() => {
    const map = new Map<string, ParentRow>();
    for (const p of parents) {
      const form = String(p.material_form || "").trim();
      if (form) map.set(form, p);
    }
    return map;
  }, [parents]);

  const missingForms = RAW_MATERIAL_FORMS.filter((f) => !parentsByForm.has(f));

  if (!grade) return null;

  const selectValue =
    activeMaterialForm && parentsByForm.has(activeMaterialForm)
      ? activeMaterialForm
      : parents[0]?.material_form || "";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-[168px]">
        <label className="sr-only">Material form</label>
        {loading ? (
          <div className="h-[39px] flex items-center gap-2 text-xs text-[#6B7280] px-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Loading…
          </div>
        ) : (
          <select
            value={selectValue}
            disabled={!parents.length}
            onChange={(e) => {
              const form = e.target.value;
              const row = parentsByForm.get(form);
              if (row && row.parentId !== activeParentId) {
                onSelectParent(row.parentId, form);
              }
            }}
            className={`${inv2FieldSelectClass} !min-h-[39px] !h-[39px] !py-2 text-sm`}
            aria-label="Material form"
          >
            {!parents.length ? <option value="">No forms</option> : null}
            {parents.map((p) => {
              const form = String(p.material_form || "").trim();
              return (
                <option key={p.parentId} value={form}>
                  {rawMaterialFormOptionLabel(form, true)}
                </option>
              );
            })}
          </select>
        )}
      </div>

      {missingForms.length > 0 && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setAddFormOpen((v) => !v)}
            className={`${inv2PrimaryButtonClass} !h-[39px]`}
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
            Material form
          </button>
          {addFormOpen && (
            <div
              className="absolute right-0 top-full mt-2 z-30 min-w-[200px] rounded-xl border border-[#E8E8E8] bg-white shadow-lg py-1"
              role="menu"
            >
              {missingForms.map((form) => (
                <button
                  key={form}
                  type="button"
                  className="w-full text-left px-4 py-2.5 text-sm font-medium text-[#1F192F] hover:bg-gray-50"
                  onClick={() => {
                    setAddFormOpen(false);
                    onAddMaterialForm(form);
                  }}
                >
                  {rawMaterialFormOptionLabel(form, true)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
