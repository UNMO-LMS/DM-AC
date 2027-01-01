import type { QualityChecklistItem, QualityTest, QualityNcr } from "../../types/quality.types";

export const newChecklistItem = (): QualityChecklistItem => ({
  checklistItemName: "",
  notes: "",
  checklistItemType: "Yes/No",
  passed: false,
  requirement: "",
  result: "",
});

export const newQualityTest = (): QualityTest => ({
  testName: "",
  testType: "",
  specification: "",
  measuredValue: "",
  unit: "",
  tolerance: "",
  result: "",
  notes: "",
});

export const newQualityNcr = (): QualityNcr => ({
  defectType: "",
  defectDescription: "",
  defectLocation: "",
  quantityAffected: 1,
  status: "Open",
});
