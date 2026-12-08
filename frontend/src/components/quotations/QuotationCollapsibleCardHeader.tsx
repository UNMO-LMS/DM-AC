import type { ReactNode, KeyboardEvent } from "react";
import { ChevronUp } from "lucide-react";
import FadeInText from "@/components/ui/fade-in-text";

type Props = {
  collapsed: boolean;
  onToggle: () => void;
  ariaLabel: string;
  children: ReactNode;
  /** Extra controls in the header (clicks do not toggle collapse). */
  trailing?: ReactNode;
  className?: string;
};

export function QuotationCollapsibleCardHeader({
  collapsed,
  onToggle,
  ariaLabel,
  children,
  trailing,
  className,
}: Props) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onToggle();
    }
  };

  return (
    <div
      className={`q-quotation-card__header q-quotation-card__header--collapsible${className ? ` ${className}` : ""}`}
      role="button"
      tabIndex={0}
      aria-expanded={!collapsed}
      aria-label={ariaLabel}
      onClick={onToggle}
      onKeyDown={onKeyDown}
    >
      <FadeInText className="q-quotation-card__header-main min-w-0 flex-1">{children}</FadeInText>
      <div className="q-quotation-card__header-trail flex items-center gap-2 shrink-0">
        {trailing ? (
          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
            {trailing}
          </div>
        ) : null}
        <span
          className={`q-quotation-card__collapse ${collapsed ? "q-quotation-card__collapse--collapsed" : ""}`}
          aria-hidden
        >
          <ChevronUp className="w-4 h-4" />
        </span>
      </div>
    </div>
  );
}