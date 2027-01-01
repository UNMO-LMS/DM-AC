import React from "react";
import { ReviewGrid, TextAreaField, TextField, YesNoNaSelect, YesNoSelect } from "./ReviewFields";
import type { YesNo } from "../../types/contract.types";

const KNOWN_NUMERIC_FIELD_IDS = new Set([
  "quantityAvailableFromStock",
  "partsPerUnitMaterial",
]);

interface TemplateField {
  id: string;
  label: string;
  type: "text" | "textarea" | "yes_no" | "yes_no_na" | "number" | "date";
  required?: boolean;
  hint?: string;
  actionIfYes?: string;
  actionIfNo?: string;
}

interface TemplateSection {
  title: string;
  fields: TemplateField[];
}

interface Props {
  schema: TemplateSection;
  values: Record<string, any>;
  onChange: (values: Record<string, any>) => void;
  reviewedBy: string;
  onReviewedByChange: (value: string) => void;
  reviewerOptions?: string[];
  isCompleted?: YesNo | null;
  onCompletedChange: (value: YesNo | undefined) => void;
  readOnly?: boolean;
  hideCompleteToggle?: boolean;
  /** Field ids from the checklist schema that should show inline “Missing” validation. */
  fieldErrors?: ReadonlySet<string>;
}

export const DynamicReviewSection: React.FC<Props> = ({
  schema,
  values,
  onChange,
  reviewedBy,
  onReviewedByChange,
  reviewerOptions,
  isCompleted,
  onCompletedChange,
  readOnly = false,
  hideCompleteToggle = false,
  fieldErrors,
}) => {
  const handleChange = (id: string, value: any) => {
    onChange({ ...values, [id]: value });
  };

  const isInvalid = (fieldId: string) => fieldErrors?.has(fieldId) ?? false;

  const renderChecklistField = (field: TemplateField) => {
    if (field.type === "yes_no") {
      const raw = values[field.id];
      const value = raw === "Yes" || raw === "No" ? raw : "";
      const hint =
        value === "Yes"
          ? field.actionIfYes || field.hint
          : value === "No"
            ? field.actionIfNo || field.hint
            : undefined;
      return (
        <YesNoSelect
          key={field.id}
          label={field.label}
          value={value}
          allowEmpty
          invalid={isInvalid(field.id)}
          onChange={(v) => handleChange(field.id, v === "" ? undefined : v)}
          hint={hint}
        />
      );
    }
    if (field.type === "yes_no_na") {
      const raw = values[field.id];
      const value = raw === "Yes" || raw === "No" || raw === "N/A" ? raw : "";
      const hint =
        value === "Yes"
          ? field.actionIfYes || field.hint
          : value === "No"
            ? field.actionIfNo || field.hint
            : value === "N/A"
              ? field.hint
              : undefined;
      return (
        <YesNoNaSelect
          key={field.id}
          label={field.label}
          value={value}
          allowEmpty
          invalid={isInvalid(field.id)}
          onChange={(v) => handleChange(field.id, v === "" ? undefined : v)}
          hint={hint}
        />
      );
    }
    if (field.type === "textarea") {
      return (
        <TextAreaField
          key={field.id}
          label={field.label}
          value={values[field.id] || ""}
          invalid={isInvalid(field.id)}
          onChange={(v) => handleChange(field.id, v)}
        />
      );
    }
    const effectiveType =
      field.type === "number" || KNOWN_NUMERIC_FIELD_IDS.has(field.id)
        ? "number"
        : field.type === "date"
          ? "date"
          : "text";
    return (
      <TextField
        key={field.id}
        label={field.label}
        value={values[field.id] || ""}
        invalid={isInvalid(field.id)}
        onChange={(v) => handleChange(field.id, v)}
        type={effectiveType}
        hint={field.hint}
      />
    );
  };

  const reviewSelectClass =
    "mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#A00000] focus:outline-none focus:ring-1 focus:ring-[#A00000]";

  const complete = isCompleted === "Yes";

  return (
    <div
      className={
        readOnly
          ? "pointer-events-none opacity-90"
          : complete
            ? "rounded-xl bg-emerald-50/50 border border-emerald-200/70 p-4 -mx-1 sm:mx-0"
            : undefined
      }
    >
      <ReviewGrid>
        {schema.fields.filter((f) => f.type !== "textarea").map((field) => renderChecklistField(field))}

        <div>
          <label className="block text-sm font-semibold text-gray-700">Reviewed By</label>
          {reviewerOptions && reviewerOptions.length > 0 ? (
            <select
              value={reviewedBy || ""}
              onChange={(e) => onReviewedByChange(e.target.value)}
              className={reviewSelectClass}
            >
              <option value="" disabled>
                Select reviewer
              </option>
              {Array.from(new Set([...(reviewerOptions || []), reviewedBy].filter(Boolean))).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={reviewedBy || ""}
              onChange={(e) => onReviewedByChange(e.target.value)}
              className={reviewSelectClass}
              placeholder="Reviewer Name"
            />
          )}
        </div>
      </ReviewGrid>

      {schema.fields.filter((f) => f.type === "textarea").map((field) => (
        <div key={field.id} className="mt-4">
          {renderChecklistField(field)}
        </div>
      ))}

      {!hideCompleteToggle && (
        <div className="mt-4 max-w-md">
          <YesNoSelect
            label="Section accepted?"
            value={isCompleted === "Yes" || isCompleted === "No" ? isCompleted : ""}
            allowEmpty
            onChange={(v) => onCompletedChange(v === "" ? undefined : v)}
            hint={
              isCompleted === "Yes"
                ? "Yes — this section is complete and counts toward contract approval."
                : isCompleted === "No"
                  ? "No — this section is rejected; the contract review will be rejected when saved."
                  : "Choose Yes when the section is accepted, or No to reject."
            }
          />
        </div>
      )}
    </div>
  );
};
