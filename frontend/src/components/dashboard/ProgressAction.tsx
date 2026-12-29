// Progress button (chhota self-contained version): working -> done/error -> idle
import { useEffect, type ComponentType } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check } from "lucide-react";

export type ProgressActionState = "idle" | "working" | "done" | "error";

type Props = {
  state: ProgressActionState;
  labels: Record<ProgressActionState, string>;
  icon: ComponentType<{ className?: string }>;
  onClick: () => void;
  onReset?: () => void;
  title?: string;
};

export function ProgressAction({ state, labels, icon: Icon, onClick, onReset, title }: Props) {
  useEffect(() => {
    if (state !== "done" && state !== "error") return;
    const id = window.setTimeout(() => onReset?.(), 2000);
    return () => window.clearTimeout(id);
  }, [state, onReset]);

  const Shown = state === "done" ? Check : state === "error" ? AlertCircle : Icon;
  return (
    <button type="button" className="dx-action" data-state={state} title={title} aria-busy={state === "working"} disabled={state === "working"} onClick={onClick}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={state} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }}>
          <Shown className="h-3.5 w-3.5" /> {labels[state]}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
