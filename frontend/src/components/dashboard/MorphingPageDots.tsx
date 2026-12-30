import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = { total: number; page: number; onChange: (page: number) => void };

export default function MorphingPageDots({ total, page, onChange }: Props) {
  const go = (to: number) => onChange((to + total) % total);
  return (
    <div className="ls-pager">
      <button type="button" className="ls-arrow" aria-label="Previous slide" onClick={() => go(page - 1)}>
        <ChevronLeft size={16} />
      </button>
      <div className="ls-dots">
        {Array.from({ length: total }, (_, i) => (
          <motion.button key={i} type="button" className="ls-dot" aria-label={`Slide ${i + 1}`} aria-current={i === page}
            onClick={() => onChange(i)} initial={false} animate={{ width: i === page ? 26 : 9 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}>
            {i === page && (
              <motion.span className="ls-ripple" initial={{ scale: 0.8, opacity: 0.6 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 0.6 }} />
            )}
          </motion.button>
        ))}
      </div>
      <button type="button" className="ls-arrow" aria-label="Next slide" onClick={() => go(page + 1)}>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
