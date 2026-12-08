type TemplateField = {
  id: string;
  type: string;
  required?: boolean;
};

type TemplateSection = {
  fields?: TemplateField[];
};

type TemplateSchema = {
  commercial?: TemplateSection;
  production?: TemplateSection;
  quality?: TemplateSection;
  supplyChain?: TemplateSection;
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

function isFieldAnswered(field: TemplateField, values: Record<string, unknown>): boolean {
  if (!isFieldRequired(field)) return true;
  if (field.type === "yes_no" || field.type === "yes_no_na") {
    return isChoiceAnswered(values[field.id]);
  }
  if (field.type === "textarea" || field.type === "text" || field.type === "number" || field.type === "date") {
    return isTextAnswered(values[field.id]);
  }
  return true;
}

export function isDynamicChecklistComplete(
  schema: TemplateSection | null | undefined,
  values: Record<string, unknown> | null | undefined
): boolean {
  const fields = schema?.fields ?? [];
  if (fields.length === 0) return true;
  const v = values ?? {};
  return fields.every((field) => isFieldAnswered(field, v));
}

export function countUnansweredRequiredFields(
  schema: TemplateSection | null | undefined,
  values: Record<string, unknown> | null | undefined
): number {
  const fields = schema?.fields ?? [];
  const v = values ?? {};
  let n = 0;
  for (const field of fields) {
    if (!isFieldRequired(field)) continue;
    if (!isFieldAnswered(field, v)) n += 1;
  }
  return n;
}

export function assertContractReviewReadyForApproval(body: {
  status?: string | null;
  cancellation?: string | null;
  is_completed?: boolean | null;
  cr_custom_schema?: TemplateSchema | null;
  commercial_dynamic_responses?: Record<string, unknown> | null;
  production_dynamic_responses?: Record<string, unknown> | null;
  quality_dynamic_responses?: Record<string, unknown> | null;
  supply_chain_dynamic_responses?: Record<string, unknown> | null;
  commercial?: { isCompleted?: string | null };
  production?: { isCompleted?: string | null };
  quality?: { isCompleted?: string | null };
  supplyChain?: { isCompleted?: string | null };
  approvedBy?: string | null;
  finalApprovalDate?: string | null;
}): void {
  const status = String(body.status || "").trim().toLowerCase();
  const isRejectedRecord =
    status === "rejected" || String(body.cancellation || "").trim().toLowerCase() === "yes";
  const wantsApproval = !isRejectedRecord && (status === "approved" || body.is_completed === true);

  if (!wantsApproval) return;

  const schema = body.cr_custom_schema || {};
  const sections: Array<{ key: keyof TemplateSchema; values: Record<string, unknown> | null | undefined }> = [
    { key: "commercial", values: body.commercial_dynamic_responses },
    { key: "production", values: body.production_dynamic_responses },
    { key: "quality", values: body.quality_dynamic_responses },
    { key: "supplyChain", values: body.supply_chain_dynamic_responses },
  ];

  const reviews = [body.commercial, body.production, body.quality, body.supplyChain];
  if (!reviews.every((r) => r?.isCompleted === "Yes")) {
    throw Object.assign(new Error("All review sections must be accepted before the contract can be approved."), {
      status: 400,
    });
  }

  for (const { key, values } of sections) {
    const sectionSchema = schema[key];
    if (!isDynamicChecklistComplete(sectionSchema, values)) {
      const missing = countUnansweredRequiredFields(sectionSchema, values);
      throw Object.assign(
        new Error(
          missing === 1
            ? "One required contract question is still unanswered. Complete every required field before approval."
            : `${missing} required contract questions are still unanswered. Complete every required field before approval.`
        ),
        { status: 400 }
      );
    }
  }
}
