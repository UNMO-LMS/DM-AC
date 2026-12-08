import React, { useContext, useState } from "react";
import { LazyMotion, domAnimation, m, useReducedMotion } from "motion/react";
import { Calculator, CalendarClock, CreditCard, FileText, Link2, MessageSquare, Paperclip } from "lucide-react";
import { QuotationDesignContext } from "./designContext";

const ICONS = {
  details: { Icon: FileText, order: 0 },
  summary: { Icon: Calculator, order: 1 },
  billing: { Icon: CreditCard, order: 2 },
  timeline: { Icon: CalendarClock, order: 3 },
  attachments: { Icon: Paperclip, order: 4 },
  notes: { Icon: MessageSquare, order: 5 },
  records: { Icon: Link2, order: 6 },
};

/** Draws itself once on page load (one after another) and again on hover. */
export const CardIcon: React.FC<{ name: keyof typeof ICONS }> = ({ name }) => {
  const enabled = useContext(QuotationDesignContext);
  const reduced = useReducedMotion();
  const [replay, setReplay] = useState(0);
  if (!enabled) return null;

  const { Icon, order } = ICONS[name];
  const delay = replay === 0 ? order * 0.12 : 0;

  return (
    <LazyMotion features={domAnimation} strict>
      <m.span
        key={replay}
        aria-hidden
        onMouseEnter={() => setReplay((n) => n + 1)}
        className="q-anim-icon mr-3 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg align-middle"
        style={{ "--q-delay": `${delay}s` } as React.CSSProperties}
        initial={reduced ? false : { scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 16, delay }}
      >
        <Icon size={18} strokeWidth={2} />
      </m.span>
    </LazyMotion>
  );
};
