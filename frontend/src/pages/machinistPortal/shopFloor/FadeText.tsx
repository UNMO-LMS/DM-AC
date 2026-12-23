import { AnimatePresence, motion } from "framer-motion";

// Text badle to purana fade out, naya fade in
export function FadeText({ text }: { text: string }) {
  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={text}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25, ease: "easeInOut" }}
      >
        {text}
      </motion.span>
    </AnimatePresence>
  );
}
