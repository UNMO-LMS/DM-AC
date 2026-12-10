import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

/**
 * Press-style ("neo") button, themed to the app's red palette.
 * Styles live in index.css (.q-neo-btn*), so no Tailwind config change and no extra dependency.
 * Use neoButtonVariants(...) for links (<a>) and <NeoButton> for real buttons.
 */
export const neoButtonVariants = cva("q-neo-btn", {
  variants: {
    variant: {
      default: "q-neo-btn--default",
      neutral: "q-neo-btn--neutral",
      reverse: "q-neo-btn--reverse",
      noShadow: "q-neo-btn--noshadow",
    },
    size: {
      default: "q-neo-btn--md",
      sm: "q-neo-btn--sm",
      lg: "q-neo-btn--lg",
      icon: "q-neo-btn--icon",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

export interface NeoButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof neoButtonVariants> {}

export const NeoButton = React.forwardRef<HTMLButtonElement, NeoButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(neoButtonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
NeoButton.displayName = "NeoButton";
