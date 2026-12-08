# change10.ps1 - Quotation progress bar -> Stepper component
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change10.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$flow = Join-Path $root "frontend/src/components/quotations/design/QuotationFlow.tsx"
$stepper = Join-Path $root "frontend/src/components/ui/stepper.tsx"
if (-not (Test-Path $flow)) { throw "Code2 folder se chalao." }

Write-Host "Step 1/2: components/ui/stepper.tsx" -ForegroundColor Cyan
[IO.File]::WriteAllText($stepper, @'
import type { CSSProperties } from "react";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export type StepperItem = {
  id: string;
  title: string;
  description?: string;
  /** Overrides the default "index < currentStep" rule. */
  complete?: boolean;
};

export function Stepper({
  steps,
  currentStep,
  orientation = "horizontal",
  className,
  onStepClick,
}: {
  steps: StepperItem[];
  currentStep: number;
  orientation?: "horizontal" | "vertical";
  className?: string;
  onStepClick?: (step: StepperItem, index: number) => void;
}) {
  return (
    <div
      className={cn(
        orientation === "vertical"
          ? "grid gap-4"
          : "grid gap-4 sm:grid-cols-[repeat(var(--step-count),minmax(0,1fr))]",
        className,
      )}
      style={{ "--step-count": steps.length } as CSSProperties}
    >
      {steps.map((step, index) => {
        const complete = step.complete ?? index < currentStep;
        const active = index === currentStep;

        return (
          <div
            key={step.id}
            className={cn(
              "relative flex gap-3",
              orientation === "horizontal" && "sm:flex-col",
            )}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onStepClick?.(step, index)}
                aria-label={`${step.title}: ${complete ? "complete" : "incomplete"}`}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border bg-white p-0 text-xs font-medium transition-colors",
                  onStepClick && "cursor-pointer",
                  complete && "border-primary bg-primary text-primary-foreground",
                  active && !complete && "border-primary text-primary",
                  !complete && !active && "border-slate-200 text-slate-500",
                )}
              >
                {complete ? <Check className="size-3.5" /> : index + 1}
              </button>
              {index < steps.length - 1 ? (
                <div
                  className={cn(
                    "bg-slate-200",
                    orientation === "vertical"
                      ? "absolute top-8 bottom-[-1rem] left-3.5 w-px"
                      : "hidden h-px flex-1 sm:block",
                    complete && "bg-primary",
                  )}
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900">{step.title}</div>
              {step.description ? (
                <div className="mt-1 text-xs leading-5 text-slate-500">
                  {step.description}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default Stepper;
'@, $utf8)

Write-Host "Step 2/2: QuotationFlow.tsx" -ForegroundColor Cyan
[IO.File]::WriteAllText($flow, @'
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
'@, $utf8)

Write-Host "Done. Ab frontend build karo: npm run build:frontend" -ForegroundColor Green