type TemplateField = {
  id: string;
  type: string;
  required?: boolean;
};

type TemplateSection = {
  fields?: TemplateField[];
};

function isFieldRequired(field: TemplateField): boolean {
  return field.required !== false;
}

function isChoiceAnswered(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  const s = String(value).trim();
  return s === "Yes" || s === "No" || s === "N/A";
}

function isTextAnswered(value: unknown): boolean {
  return String(value ?? "").trim().length > 0;
}

/** Whether every required checklist field in the section has an explicit answer. */
export function isDynamicChecklistComplete(
  schema: TemplateSection | null | undefined,
  values: Record<string, unknown> | null | undefined
): boolean {
  const fields = schema?.fields ?? [];
  if (fields.length === 0) return true;
  const v = values ?? {};
  return fields.every((field) => isChecklistFieldAnswered(field, v));
}

function isChecklistFieldAnswered(field: TemplateField, values: Record<string, unknown>): boolean {
  if (!isFieldRequired(field)) return true;
  if (field.type === "yes_no" || field.type === "yes_no_na") {
    return isChoiceAnswered(values[field.id]);
  }
  if (field.type === "textarea" || field.type === "text" || field.type === "number" || field.type === "date") {
    return isTextAnswered(values[field.id]);
  }
  return true;
}

export function countUnansweredChecklistFields(
  schema: TemplateSection | null | undefined,
  values: Record<string, unknown> | null | undefined
): number {
  return getUnansweredChecklistFieldIds(schema, values).length;
}

export function getUnansweredChecklistFieldIds(
  schema: TemplateSection | null | undefined,
  values: Record<string, unknown> | null | undefined
): string[] {
  const fields = schema?.fields ?? [];
  const v = values ?? {};
  const ids: string[] = [];
  for (const field of fields) {
    if (!isChecklistFieldAnswered(field, v)) ids.push(field.id);
  }
  return ids;
}
