import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion } from "framer-motion";
import { ArrowRight, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const cardVariants = cva(
  "relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl p-4 shadow-sm transition-shadow duration-300 hover:shadow-lg",
  {
    variants: {
      gradient: {
        orange: "bg-gradient-to-br from-orange-100 to-amber-200/50",
        gray: "bg-gradient-to-br from-slate-100 to-slate-200/50",
        purple: "bg-gradient-to-br from-purple-100 to-indigo-200/50",
        green: "bg-gradient-to-br from-emerald-100 to-teal-200/50",
        red: "bg-gradient-to-br from-red-100 to-rose-200/50",
      },
    },
    defaultVariants: {
      gradient: "gray",
    },
  }
);

export interface GradientCardProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title">,
    VariantProps<typeof cardVariants> {
  badgeText: string;
  badgeColor: string;
  title: React.ReactNode;
  description: string;
  ctaText: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  imageUrl?: string;
  icon?: LucideIcon;
}

const GradientCard = React.forwardRef<HTMLDivElement, GradientCardProps>(
  (
    { className, gradient, badgeText, badgeColor, title, description, ctaText, ctaHref, onCtaClick, imageUrl, icon: Icon, ...props },
    ref
  ) => {
    const cardAnimation = {
      rest: { scale: 1, y: 0 },
      hover: { scale: 1.03, y: -4 },
    };

    const imageAnimation = {
      rest: { scale: 1, rotate: 0 },
      hover: { scale: 1.1, rotate: 3 },
    };

    const spring = { type: "spring" as const, stiffness: 400, damping: 15 };
    const ctaClass = "group mt-4 inline-flex w-fit items-center gap-2 text-[13px] font-semibold text-foreground";
    const ctaBody = (
      <>
        {ctaText}
        <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
      </>
    );

    return (
      <motion.div variants={cardAnimation} initial="rest" whileHover="hover" animate="rest" className="h-full" ref={ref}>
        <div className={cn(cardVariants({ gradient }), className)} {...props}>
          {imageUrl ? (
            <motion.img
              src={imageUrl}
              alt=""
              variants={imageAnimation}
              transition={spring}
              className="pointer-events-none absolute -bottom-1/4 -right-1/4 w-3/4 opacity-80"
            />
          ) : Icon ? (
            <motion.div
              aria-hidden="true"
              variants={imageAnimation}
              transition={spring}
              className="pointer-events-none absolute -bottom-5 -right-5 opacity-15"
            >
              <Icon className="h-28 w-28" style={{ color: badgeColor }} strokeWidth={1.5} />
            </motion.div>
          ) : null}

          <div className="relative z-10 flex h-full flex-col">
            <div className="mb-3 inline-flex w-fit items-center gap-2 rounded-full bg-background/60 px-3 py-1 text-[12px] font-medium text-foreground/80 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: badgeColor }} />
              {badgeText}
            </div>

            <div className="flex-grow">
              <h3 className="m-0 mb-1 text-[28px] font-bold leading-8 tabular-nums text-foreground">{title}</h3>
              <p className="m-0 text-[12px] leading-4 text-foreground/70">{description}</p>
            </div>

            {onCtaClick ? (
              <button type="button" onClick={onCtaClick} className={ctaClass}>
                {ctaBody}
              </button>
            ) : (
              <a href={ctaHref} className={ctaClass}>
                {ctaBody}
              </a>
            )}
          </div>
        </div>
      </motion.div>
    );
  }
);
GradientCard.displayName = "GradientCard";

export { GradientCard, cardVariants };
