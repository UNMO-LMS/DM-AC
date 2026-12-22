import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Skeleton } from "./v-skeleton-8-utils/skeleton";

function Body({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  if (!ready && !reduce) {
    return (
      <div className="border-b border-[#CBD5E1] bg-slate-50 p-4" role="status" aria-label="Loading form">
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-[200px_1fr_220px]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
          <Skeleton className="h-10 w-full sm:col-span-2 lg:col-span-3" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8, filter: "blur(3px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.4 }}
    >
      {children}
    </motion.div>
  );
}

export function AdjustReveal({ open, children }: { open: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.35, ease: "easeInOut" }}
        >
          <Body>{children}</Body>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function FadeSwap({ value, className }: { value: string | number; className?: string }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.strong
        key={value}
        className={`inline-block ${className ?? ""}`}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.15 }}
      >
        {value}
      </motion.strong>
    </AnimatePresence>
  );
}