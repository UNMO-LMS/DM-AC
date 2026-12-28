import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Element ka size, resize ke 250ms baad update hota hai */
function useDimensions(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout>;
    const measure = () => setSize({ width: el.offsetWidth, height: el.offsetHeight });
    // ResizeObserver: data baad mein load ho to bhi height update ho
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 250);
    });
    measure();
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [ref]);

  return size;
}

export function ExpandableBox({ collapsed, children }: { collapsed: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { height } = useDimensions(ref);
  const [open, setOpen] = useState(false);
  const still = useReducedMotion();
  const long = height > collapsed;

  return (
    <div className="w-full">
      <motion.div
        className="overflow-hidden"
        initial={false}
        animate={{ height: !long ? "auto" : open ? height : collapsed }}
        transition={still ? { duration: 0 } : { type: "spring", bounce: 0.2 }}
        onFocusCapture={(e) => { if (long && e.target.matches(":focus-visible")) setOpen(true); }}
      >
        <div ref={ref}>{children}</div>
      </motion.div>
      {long && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="mt-2 w-full rounded-xl bg-gray-50 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100">
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}