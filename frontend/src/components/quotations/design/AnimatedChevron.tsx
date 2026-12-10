import { motion } from "motion/react";

/** Dropdown arrow jo khulne par cross (X) ban jata hai - great-ui animated select wali animation. */
export function AnimatedChevron({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="q-anim-chevron"
      width={16}
      height={16}
      aria-hidden
    >
      <motion.path
        initial={false}
        animate={{ d: isOpen ? "M 6 6 L 18 18" : "M 6 10 L 12 16" }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      />
      <motion.path
        initial={false}
        animate={{ d: isOpen ? "M 6 18 L 18 6" : "M 12 16 L 18 10" }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      />
    </svg>
  );
}