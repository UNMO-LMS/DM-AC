import React, { useContext } from "react";
import { Stepper } from "@/components/ui/stepper";
import { QuotationDesignContext } from "./designContext";

type Props = {
  /** Keys of unfilled fields, from the same check the Create button uses. */
  missingKeys: string[];
  itemCount: number;
};

// Order follows the form's own unlock rule: information and timeline first, then items.
const STEPS = [
  { id: "details", title: "Details", description: "Customer and contact.", target: "#q-missing-anchor-details",
    keys: ["customer", "customerEmail", "customerPhone", "customerTier", "selectedPoc"] },
  { id: "billing", title: "Billing", description: "Terms and address.", target: "#q-missing-anchor-billing",
    keys: ["paymentTerms", "billingAddress", "customerPo", "shippingMethod"] },
  { id: "timeline", title: "Timeline", description: "Quote and due dates.", target: "#q-missing-anchor-timeline",
    keys: ["quotedDate", "expirationDate", "lowPriorityDate", "moderatePriorityDate", "highPriorityDate"] },
  { id: "items", title: "Items", description: "Add line items.", target: "#quotation-form [data-q-keep-item-selection]",
    keys: ["subconVendor"] },
  { id: "documents", title: "Files", description: "Attach documents.", target: "#q-missing-anchor-documents",
    keys: ["documents"] },
  { id: "notes", title: "Notes", description: "Internal notes.", target: "#q-missing-anchor-notes",
    keys: ["notes"] },
];

function goTo(selector: string) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return;
  el.querySelector<HTMLElement>('.q-quotation-card__header[aria-expanded="false"]')?.click();
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export const QuotationFlow: React.FC<Props> = ({ missingKeys, itemCount }) => {
  const enabled = useContext(QuotationDesignContext);
  if (!enabled) return null;

  const steps = STEPS.map((step) => ({
    ...step,
    complete: !step.keys.some((k) => missingKeys.includes(k)) && (step.id !== "items" || itemCount > 0),
  }));
  const current = steps.findIndex((step) => !step.complete);

  return (
    <nav aria-label="Quotation progress" className="mb-5 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-6">
      <Stepper
        steps={steps}
        currentStep={current}
        onStepClick={(_, index) => goTo(STEPS[index].target)}
      />
    </nav>
  );
};