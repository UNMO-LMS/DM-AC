import {
  DEFAULT_VENDOR_NDA_FORM_SCHEMA,
  type VendorNdaFormFieldDef,
  type VendorNdaFormSchemaV2,
  type VendorNdaFormStepDef,
} from "../utils/defaultVendorNdaFormSchema";

export type FormFieldDef = VendorNdaFormFieldDef;

export function parseFormSchema(schema: unknown): VendorNdaFormSchemaV2 {
  const s = schema as Partial<VendorNdaFormSchemaV2> | null;
  if (s && Number(s.version) === 2 && Array.isArray(s.steps) && s.steps.length) {
    return {
      version: 2,
      title: s.title || DEFAULT_VENDOR_NDA_FORM_SCHEMA.title,
      steps: s.steps as VendorNdaFormStepDef[],
      fields: Array.isArray(s.fields) && s.fields.length
        ? (s.fields as VendorNdaFormFieldDef[])
        : flattenSteps(s.steps as VendorNdaFormStepDef[]),
    };
  }
  // Legacy v1 flat schema
  const fields = (schema as { fields?: FormFieldDef[] })?.fields;
  if (Array.isArray(fields) && fields.length) {
    return {
      version: 2,
      title: DEFAULT_VENDOR_NDA_FORM_SCHEMA.title,
      steps: [
        {
          id: "legacy",
          title: "Form",
          sections: [{ id: "legacy", title: "Form", fields, attachmentsKey: null }],
        },
      ],
      fields,
    };
  }
  return DEFAULT_VENDOR_NDA_FORM_SCHEMA;
}

function flattenSteps(steps: VendorNdaFormStepDef[]): VendorNdaFormFieldDef[] {
  const out: VendorNdaFormFieldDef[] = [];
  for (const step of steps) {
    for (const section of step.sections || []) {
      out.push(...(section.fields || []));
    }
  }
  return out;
}

export function parseFormFields(schema: unknown): FormFieldDef[] {
  return parseFormSchema(schema).fields;
}

function isEmptyValue(field: FormFieldDef, val: unknown): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === "string" && !val.trim()) return true;
  if (field.type === "checkbox" && val !== true && val !== "true") return true;
  if (field.type === "yes_no") {
    const s = String(val).trim().toUpperCase();
    return s !== "YES" && s !== "NO";
  }
  return false;
}

/** Validate only fields belonging to the given step ids (for Next-button checks). */
export function validateNdaAnswersForSteps(
  schema: unknown,
  answers: Record<string, unknown>,
  stepIds: string[]
): { ok: true } | { ok: false; message: string } {
  const parsed = parseFormSchema(schema);
  const steps = parsed.steps.filter((st) => stepIds.includes(st.id));
  for (const step of steps) {
    for (const section of step.sections) {
      for (const field of section.fields) {
        if (field.type === "date_auto" || field.type === "signature") continue;
        const empty = isEmptyValue(field, answers[field.id]);
        if (field.required !== false && empty) {
          return { ok: false, message: `${field.label || field.id} is required.` };
        }
        if (!empty && field.type === "email" && answers[field.id]) {
          const email = String(answers[field.id]).trim();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return { ok: false, message: `${field.label || field.id} is invalid.` };
          }
        }
      }
    }
  }
  return { ok: true };
}

export function validateNdaAnswers(
  schema: unknown,
  answers: Record<string, unknown>,
  signaturePresent: boolean
): { ok: true } | { ok: false; message: string } {
  const fields = parseFormFields(schema);
  for (const field of fields) {
    if (field.type === "date_auto") continue;
    if (field.type === "signature") continue;
    const empty = isEmptyValue(field, answers[field.id]);
    if (field.required !== false && empty) {
      return { ok: false, message: `${field.label || field.id} is required.` };
    }
    if (!empty && field.type === "email" && answers[field.id]) {
      const email = String(answers[field.id]).trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, message: `${field.label || field.id} is invalid.` };
      }
    }
  }

  const agreeField = fields.find((f) => f.id === "readAndAgree" || f.type === "checkbox");
  if (agreeField) {
    const v = answers[agreeField.id];
    if (v !== true && v !== "true") {
      return { ok: false, message: "You must agree to the Non-Disclosure Agreement terms." };
    }
  }
  if (!signaturePresent) {
    return { ok: false, message: "Signature is required." };
  }
  return { ok: true };
}
