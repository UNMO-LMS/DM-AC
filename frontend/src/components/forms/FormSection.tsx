import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { SectionHelpLabel } from "../ui/SectionHelpLabel";

interface FormSectionProps {
  /** Optional DOM id (used as a scroll-spy target by FormHeroShell steps). */
  id?: string;
  /** Tour spotlight target — rendered as data-tutorial on the section card. */
  dataTutorial?: string;
  /** Pre-sized lucide icon, e.g. <Users className="w-5 h-5 text-gray-600" /> */
  icon: React.ReactNode;
  title: string;
  /** Shown under the title when the section is expanded. Omit to hide the subtitle line. */
  subtitle?: React.ReactNode;
  /** Shown under the title when collapsible and collapsed (e.g. vendor name). */
  collapsedSubtitle?: React.ReactNode;
  /** Optional info-box help text shown next to the section title. */
  sectionHelp?: string;
  /** Right-aligned controls in the card header (e.g. Cancel/Save/status). */
  headerActions?: React.ReactNode;
  /** Override the default body padding/grid. */
  bodyClassName?: string;
  /** Tailwind animation delay class to stagger cards (e.g. "delay-200"). */
  delayClass?: string;
  /** Extra classes on the outer card (e.g. section workflow tint). */
  className?: string;
  /** Optional status chip beside the title. */
  statusChip?: React.ReactNode;
  /** Optional classes for the circular icon container in the header. */
  iconWrapClassName?: string;
  /** When true, section body can be collapsed via the header chevron. */
  collapsible?: boolean;
  /** Only used when collapsible — start collapsed (default false for other forms). */
  defaultCollapsed?: boolean;
  /** Controlled expand (optional). When set, use with onExpandedChange. */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  children: React.ReactNode;
}

/**
 * The white card chrome used across every create/edit form (mirrors the cards
 * inside EntityForm so Customers, Vendors and Quotations look identical).
 */
export const FormSection: React.FC<FormSectionProps> = ({
  id,
  dataTutorial,
  icon,
  title,
  subtitle,
  collapsedSubtitle,
  sectionHelp,
  headerActions,
  bodyClassName,
  delayClass = "delay-100",
  className = "",
  statusChip,
  iconWrapClassName,
  collapsible = false,
  defaultCollapsed = false,
  expanded: expandedProp,
  onExpandedChange,
  children,
}) => {
  const [internalExpanded, setInternalExpanded] = useState(!defaultCollapsed);
  const controlled = expandedProp !== undefined && onExpandedChange != null;
  const expanded = controlled ? expandedProp : internalExpanded;
  const setExpanded = (next: boolean) => {
    if (controlled) onExpandedChange(next);
    else setInternalExpanded(next);
  };
  const showBody = !collapsible || expanded;
  const headerSubtitle =
    collapsible && !expanded
      ? collapsedSubtitle
      : collapsible && expanded
        ? subtitle
        : subtitle;

  const toggleExpanded = () => {
    if (!collapsible) return;
    setExpanded(!expanded);
  };

  return (
    <div
      id={id}
      data-tutorial={dataTutorial}
      className={`bg-white rounded-xl border-2 border-gray-300 shadow-md overflow-visible animate-in fade-in slide-in-from-bottom-2 duration-500 fill-mode-both ease-out ${delayClass} ${className}`}
    >
      <div
        className={`px-6 py-4 flex items-center justify-between gap-4 flex-wrap ${
          showBody ? "border-b border-gray-100" : ""
        }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {collapsible ? (
            <>
              <button
                type="button"
                onClick={toggleExpanded}
                aria-expanded={expanded}
                aria-controls={id ? `${id}-body` : undefined}
                aria-label={expanded ? `Collapse ${title}` : `Expand ${title}`}
                className="shrink-0 w-8 h-8 rounded-lg border border-gray-200 bg-white flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors"
              >
                <ChevronDown
                  className={`w-5 h-5 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
                />
              </button>
              <div
                role="button"
                tabIndex={0}
                onClick={toggleExpanded}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleExpanded();
                  }
                }}
                className="flex items-center gap-4 min-w-0 flex-1 text-left rounded-lg hover:bg-gray-50/80 -my-1 py-1 pr-2 transition-colors cursor-pointer"
              >
                <div
                  className={
                    iconWrapClassName ??
                    "w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center border border-gray-100 shrink-0"
                  }
                >
                  {icon}
                </div>
                <div className="min-w-0">
                  {sectionHelp ? (
                    <SectionHelpLabel title={title} subtitle={headerSubtitle} help={sectionHelp} />
                  ) : (
                    <>
                      <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
                      {headerSubtitle != null && headerSubtitle !== "" ? (
                        <div className="text-[12px] text-gray-500 leading-snug mt-0.5">{headerSubtitle}</div>
                      ) : null}
                    </>
                  )}
                </div>
                {statusChip}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={
                  iconWrapClassName ??
                  "w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center border border-gray-100 shrink-0"
                }
              >
                {icon}
              </div>
              <div className="min-w-0">
                {sectionHelp ? (
                  <SectionHelpLabel title={title} subtitle={headerSubtitle} help={sectionHelp} />
                ) : (
                  <>
                    <h3 className="text-[15px] font-bold text-gray-900">{title}</h3>
                    {headerSubtitle != null && headerSubtitle !== "" ? (
                      <div className="text-[12px] text-gray-500 leading-snug mt-0.5">{headerSubtitle}</div>
                    ) : null}
                  </>
                )}
              </div>
              {statusChip}
            </div>
          )}
        </div>
        {headerActions && (
          <div className="flex items-center gap-3 flex-wrap shrink-0">{headerActions}</div>
        )}
      </div>
      {showBody ? (
        <div id={id ? `${id}-body` : undefined} className={bodyClassName ?? "p-6"}>
          {children}
        </div>
      ) : null}
    </div>
  );
};
