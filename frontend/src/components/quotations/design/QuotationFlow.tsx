import React, { createRef, useContext, useMemo, useRef } from "react";
import { CalendarClock, Calculator, Check, CreditCard, FileText, MessageSquare, Paperclip } from "lucide-react";
import { AnimatedBeam } from "@/components/ui/honest-animated-beam";
import { cn } from "@/lib/utils";
import { QuotationDesignContext } from "./designContext";

type Props = {
  /** Keys of unfilled fields, from the same check the Create button uses. */
  missingKeys: string[];
  itemCount: number;
};

// Order follows the form's own unlock rule: information and timeline first, then items.
const STEPS = [
  { id: "details", label: "Details", Icon: FileText, color: "#A00000", target: "#q-missing-anchor-details",
    keys: ["customer", "customerEmail", "customerPhone", "customerTier", "selectedPoc"] },
  { id: "billing", label: "Billing", Icon: CreditCard, color: "#EA580C", target: "#q-missing-anchor-billing",
    keys: ["paymentTerms", "billingAddress", "customerPo", "shippingMethod"] },
  { id: "timeline", label: "Timeline", Icon: CalendarClock, color: "#CA8A04", target: "#q-missing-anchor-timeline",
    keys: ["quotedDate", "expirationDate", "lowPriorityDate", "moderatePriorityDate", "highPriorityDate"] },
  { id: "items", label: "Items", Icon: Calculator, color: "#16A34A", target: "#quotation-form [data-q-keep-item-selection]",
    keys: ["subconVendor"] },
  { id: "documents", label: "Files", Icon: Paperclip, color: "#0284C7", target: "#q-missing-anchor-documents",
    keys: ["documents"] },
  { id: "notes", label: "Notes", Icon: MessageSquare, color: "#7C3AED", target: "#q-missing-anchor-notes",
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
  const containerRef = useRef<HTMLDivElement>(null);
  const nodes = useMemo(() => STEPS.map(() => createRef<HTMLButtonElement>()), []);
  if (!enabled) return null;

  const done = STEPS.map(
    (step) => !step.keys.some((k) => missingKeys.includes(k)) && (step.id !== "items" || itemCount > 0),
  );
  const current = done.indexOf(false);
  const count = done.filter(Boolean).length;

  return (
    <nav aria-label="Quotation progress" className="mb-5 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-6">
      <div ref={containerRef} className="relative flex items-start justify-between">
        {STEPS.slice(1).map((step, i) => (
          <AnimatedBeam
            key={step.id}
            containerRef={containerRef}
            fromRef={nodes[i]}
            toRef={nodes[i + 1]}
            duration={3}
            pulseLength={0.45}
            pathWidth={done[i] ? 3 : 2}
            pathColor={done[i] ? STEPS[i].color : "#CBD5E1"}
            pathOpacity={done[i] ? 0.45 : 0.7}
            gradientStartColor={done[i] ? STEPS[i].color : "transparent"}
            gradientStopColor="transparent"
          />
        ))}

        {STEPS.map(({ id, label, Icon, color, target }, i) => (
          <div key={id} className="z-10 flex w-11 flex-col items-center gap-1">
            <button
              ref={nodes[i]}
              type="button"
              onClick={() => goTo(target)}
              aria-label={`${label}: ${done[i] ? "complete" : "incomplete"}`}
              aria-current={i === current ? "step" : undefined}
              className={cn(
                "relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 bg-white text-slate-400 transition-colors duration-500",
                !done[i] && "border-slate-200",
                i === current && "border-[#A00000] text-[#A00000] ring-4 ring-[#A00000]/10",
              )}
              style={done[i] ? { background: color, borderColor: color, color: "#fff" } : undefined}
            >
              <Icon size={18} aria-hidden />
              {done[i] ? (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-emerald-600 text-white">
                  <Check size={10} strokeWidth={3} aria-hidden />
                </span>
              ) : null}
            </button>
            <span
              className={cn("hidden whitespace-nowrap text-[11px] font-semibold sm:block", !done[i] && "text-slate-400", i === current && "text-[#A00000]")}
              style={done[i] ? { color } : undefined}
            >
              {label}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-500">
        {count} / {STEPS.length} complete
        {current >= 0 ? ` - Next: ${STEPS[current].label}` : " - All sections ready"}
      </p>
    </nav>
  );
};
