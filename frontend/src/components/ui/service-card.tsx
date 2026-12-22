import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { motion, MotionConfig, type HTMLMotionProps } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { cn } from "../../lib/utils";

const cardVariants = cva(
  "group relative flex w-full flex-col justify-between overflow-hidden rounded-xl p-6 shadow-sm transition-shadow duration-300 ease-in-out hover:shadow-lg",
  {
    variants: {
      variant: {
        default: "border border-[#E2E8F0] bg-white text-[#0F172A]",
        red: "bg-[#A00000] text-white",
        blue: "bg-blue-600 text-white",
        gray: "bg-slate-200 text-[#0F172A]",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface ServiceCardProps
  extends Omit<HTMLMotionProps<"div">, "children" | "title">,
    VariantProps<typeof cardVariants> {
  title: string;
  href?: string;
  imgSrc?: string;
  imgAlt?: string;
  /** Image ki jagah icon ya koi bhi decorative element */
  art?: React.ReactNode;
  children?: React.ReactNode;
}

const artMotion = {
  hover: { scale: 1.1, rotate: 3, x: 10, transition: { duration: 0.4, ease: "easeInOut" as const } },
};

export const ServiceCard = React.forwardRef<HTMLDivElement, ServiceCardProps>(
  ({ className, variant, title, href, imgSrc, imgAlt = "", art, children, ...props }, ref) => (
    <MotionConfig reducedMotion="user">
      <motion.div
        ref={ref}
        className={cn(cardVariants({ variant }), className)}
        variants={{ hover: { scale: 1.02, transition: { duration: 0.3 } } }}
        whileHover="hover"
        {...props}
      >
        <div className="relative z-10 flex h-full flex-col">
          <h3 className="text-lg font-bold tracking-tight">{title}</h3>
          {children}
          {href && (
            <a href={href} className="mt-auto flex items-center text-sm font-semibold group-hover:underline">
              LEARN MORE
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
            </a>
          )}
        </div>
        <motion.div
          aria-hidden={!imgSrc}
          className="pointer-events-none absolute -bottom-6 -right-6"
          variants={artMotion}
        >
          {imgSrc ? <img src={imgSrc} alt={imgAlt} className="h-40 w-40 object-contain" /> : art}
        </motion.div>
      </motion.div>
    </MotionConfig>
  )
);
ServiceCard.displayName = "ServiceCard";