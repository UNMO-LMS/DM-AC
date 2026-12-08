import * as React from "react";
import { motion } from "framer-motion";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { y: 16, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { type: "spring" as const, stiffness: 100 },
  },
};

type DivProps = React.ComponentProps<typeof motion.div>;

/** Poore form/page ko wrap karo: bachon ko stagger animation milti ha. */
export function FormMotionContainer(props: DivProps) {
  return (
    <motion.div variants={containerVariants} initial="hidden" animate="visible" {...props} />
  );
}

/** Har card/section ko wrap karo. */
export function FormMotionItem(props: DivProps) {
  return <motion.div variants={itemVariants} {...props} />;
}
