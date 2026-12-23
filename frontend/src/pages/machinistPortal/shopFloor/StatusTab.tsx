import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Status, StatusHint } from "./types";
import { badgeLabelFor } from "./data";
import { StatusIcon } from "./StatusIcon";

interface Props {
  status: Status;
  statusHint?: StatusHint;
}

// Card ke peeche se upar aata hai; status badle to purana neeche, naya upar
export function StatusTab({ status, statusHint }: Props) {
  const reduce = useReducedMotion();
  const label = badgeLabelFor(status, statusHint);
  const hidden = reduce ? { opacity: 0 } : { y: "100%" };

  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={`${status}-${label}`}
        className={`stattab stattab--${status}`}
        data-hint={statusHint ?? undefined}
        aria-hidden="true"
        initial={hidden}
        animate={{ y: 0, opacity: 1 }}
        exit={hidden}
        transition={{ duration: 0.35, ease: "easeInOut" }}
      >
        <StatusIcon status={status} statusHint={statusHint} size={15} />
        {label}
      </motion.span>
    </AnimatePresence>
  );
}
