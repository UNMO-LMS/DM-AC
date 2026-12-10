import { useRef } from "react";
import { cn } from "@/lib/utils";
import { neoButtonVariants } from "@/components/ui/neo-button";
import {
  SquareArrowOutUpRightIcon,
  type SquareArrowOutUpRightIconHandle,
} from "@/components/ui/animated-icons/SquareArrowOutUpRightIcon";

interface OpenFullItemLinkProps {
  href: string;
  label?: string;
}

/** "Open full item" button with an animated out-arrow icon. Hover or keyboard focus plays the animation. */
export function OpenFullItemLink({ href, label = "Open full item" }: OpenFullItemLinkProps) {
  const iconRef = useRef<SquareArrowOutUpRightIconHandle>(null);
  const play = () => iconRef.current?.startAnimation();
  const stop = () => iconRef.current?.stopAnimation();

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(neoButtonVariants({ variant: "default", size: "sm" }), "inline-flex items-center gap-2")}
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
      data-testid="bom-routing-open-full-item"
    >
      <span>{label}</span>
      <SquareArrowOutUpRightIcon ref={iconRef} size={16} aria-hidden />
    </a>
  );
}

export default OpenFullItemLink;