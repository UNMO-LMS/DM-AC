import {
  validateNdaAnswers,
  validateNdaAnswersForSteps,
  parseFormSchema,
} from "../services/vendorNdaFormValidation.service";
import { DEFAULT_VENDOR_NDA_FORM_SCHEMA } from "../utils/defaultVendorNdaFormSchema";

describe("validateNdaAnswers", () => {
  const schema = {
    fields: [
      { id: "companyName", type: "text", label: "Company", required: true },
      { id: "readAndAgree", type: "checkbox", label: "I agree", required: true },
      { id: "signatoryEmail", type: "email", label: "Email", required: false },
    ],
  };

  it("rejects missing required text and agreement", () => {
    const r = validateNdaAnswers(schema, {}, false);
    expect(r).toEqual(expect.objectContaining({ ok: false, message: expect.stringMatching(/Company|required/i) }));
  });

  it("rejects without signature", () => {
    const r = validateNdaAnswers(
      schema,
      { companyName: "Acme", readAndAgree: true },
      false
    );
    expect(r).toEqual(expect.objectContaining({ ok: false, message: expect.stringMatching(/Signature/i) }));
  });

  it("accepts valid payload", () => {
    const r = validateNdaAnswers(
      schema,
      {
        companyName: "Acme",
        readAndAgree: true,
        signatoryEmail: "a@example.com",
      },
      true
    );
    expect(r).toEqual({ ok: true });
  });

  it("rejects invalid signatory email", () => {
    const r = validateNdaAnswers(
      schema,
      { companyName: "Acme", readAndAgree: true, signatoryEmail: "bad" },
      true
    );
    expect(r).toEqual(expect.objectContaining({ ok: false, message: expect.stringMatching(/email/i) }));
  });
});

describe("schema v2 assessment step", () => {
  it("parses default schema with steps", () => {
    const parsed = parseFormSchema(DEFAULT_VENDOR_NDA_FORM_SCHEMA);
    expect(parsed.version).toBe(2);
    expect(parsed.steps.length).toBe(2);
    expect(parsed.steps[0].id).toBe("assessment");
    expect(parsed.steps[1].id).toBe("nda");
  });

  it("validates assessment step yes_no required", () => {
    const r = validateNdaAnswersForSteps(
      DEFAULT_VENDOR_NDA_FORM_SCHEMA,
      { companyName: "Acme" },
      ["assessment"]
    );
    expect(r.ok).toBe(false);
  });
});
