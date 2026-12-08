import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { SectionHelpLabel } from "../ui/SectionHelpLabel";
import { FieldHelpHover } from "../ui/FieldHelpHover";

interface CollapsiblePanelProps {
  id?: string;
  dataTutorial?: string;
  icon?: React.ReactNode;
  title: React.ReactNode;
  sectionHelp?: string;
  collapsedSubtitle?: React.ReactNode;
  defaultCollapsed?: boolean;
  headerActions?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/** Compact collapsible card for sales-order side panels and similar layouts. */
export const CollapsiblePanel: React.FC<CollapsiblePanelProps> = ({
  id,
  dataTutorial,
  icon,
  title,
  sectionHelp,
  collapsedSubtitle,
  defaultCollapsed = true,
  headerActions,
  className = "",
  bodyClassName = "mt-3",
  children,
}) => {
  const [expanded, setExpanded] = useState(!defaultCollapsed);
  const headerDetail = expanded ? null : collapsedSubtitle;

  const toggle = () => setExpanded((v) => !v);

  return (
    <div
      id={id}
      data-tutorial={dataTutorial}
      data-so-keep-item-selection
      className={`bg-white border border-[#e6e4e2] rounded-[20px] p-4 ${className}`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          aria-controls={id ? `${id}-body` : undefined}
          className="shrink-0 w-7 h-7 rounded-lg border border-gray-200 bg-white flex items-center justify-center text-gray-600 hover:bg-gray-50 transition-colors mt-0.5"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
          />
        </button>
        <button
          type="button"
          onClick={toggle}
          className="flex items-start gap-2 min-w-0 flex-1 text-left rounded-lg hover:bg-gray-50/80 -my-0.5 py-0.5 pr-1 transition-colors"
        >
          {icon ? <span className="shrink-0 mt-0.5">{icon}</span> : null}
          <div className="min-w-0 flex-1">
            {typeof title === "string" && sectionHelp ? (
              <SectionHelpLabel title={title} subtitle={headerDetail} help={sectionHelp} />
            ) : (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-[13px] font-bold text-[#1c1c1e] m-0 leading-snug truncate">{title}</h3>
                  {sectionHelp ? (
                    <FieldHelpHover text={sectionHelp} label={typeof title === "string" ? title : "Section"} />
                  ) : null}
                </div>
                {headerDetail != null && headerDetail !== "" ? (
                  <div className="text-[12px] leading-snug mt-0.5">{headerDetail}</div>
                ) : null}
              </>
            )}
          </div>
        </button>
        {headerActions}
      </div>
      {expanded ? <div id={id ? `${id}-body` : undefined} className={bodyClassName}>{children}</div> : null}
    </div>
  );
};
