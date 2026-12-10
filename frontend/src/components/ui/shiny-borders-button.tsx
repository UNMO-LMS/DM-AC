import * as React from "react";

import { cn } from "@/lib/utils";

export interface RealismButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Shortcut for plain text buttons (same prop as the original demo). */
  text?: React.ReactNode;
}

/**
 * Shiny-borders button: gradient border, soft glow behind, a coloured blob in the
 * bottom-left corner that grows on hover, inner glow layer.
 * Colours follow the app red theme (#a00000). Compact size by default.
 */
export const RealismButton = React.forwardRef<HTMLButtonElement, RealismButtonProps>(
  ({ text, children, className, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "group relative isolate cursor-pointer rounded-[10px] border-none p-[1.5px] transition-all",
          "bg-[radial-gradient(circle_80px_at_80%_-10%,_#ffffff,_#4a0000)]",
          "disabled:cursor-not-allowed disabled:opacity-60",
          className,
        )}
        {...props}
      >
        {/* Glow behind button */}
        <div className="absolute right-0 top-0 -z-10 h-[60%] w-[65%] rounded-[120px] shadow-[0_0_16px_#ff6b6b40] transition-all duration-300 ease-out group-hover:shadow-[0_0_32px_#ff6b6b66]" />

        {/* Bottom-left blob */}
        <div className="absolute bottom-0 left-0 h-[50%] w-[36px] rounded-[12px] bg-[radial-gradient(circle_50px_at_0%_100%,_#ff5a5a,_#ff2d2d50,_transparent)] shadow-[-2px_8px_30px_#ff2d2d40] transition-all duration-300 ease-out group-hover:w-[70px] group-hover:shadow-[-4px_1px_36px_#ff2d2d60]" />

        {/* Inner content */}
        <div className="relative z-10 flex items-center justify-center gap-1.5 rounded-[8.5px] bg-[radial-gradient(circle_80px_at_80%_-50%,_#d14b4b,_#a00000_60%,_#7a0000)] px-3 py-1.5 text-xs font-semibold leading-4 text-white transition-all duration-300 group-hover:scale-[1.04]">
          {text}
          {children}

          {/* Inner glow layer */}
          <div className="absolute inset-0 z-[-1] rounded-[8.5px] bg-[radial-gradient(circle_60px_at_0%_100%,_#ffffff22,_#ff000011,_transparent)]" />
        </div>
      </button>
    );
  },
);
RealismButton.displayName = "RealismButton";

export default RealismButton;