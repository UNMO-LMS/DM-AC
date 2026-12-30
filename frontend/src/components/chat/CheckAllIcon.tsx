import React, { useId } from "react";

/** Double tick (Material Line "check all"). Each copy needs its own mask id. */
export const CheckAllIcon: React.FC<{ className?: string }> = ({ className }) => {
  const mask = `tc-ticks-${useId().replace(/:/g, "")}`;
  return (
    <svg className={className} style={{ width: 15, height: 15, flexShrink: 0 }} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <mask id={mask}>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path stroke="#fff" strokeWidth="2" d="M2 13.5l4 4l10.75 -10.75" />
            <path stroke="#000" strokeWidth="6" d="M7.5 13.5l4 4l10.75 -10.75" />
          </g>
        </mask>
      </defs>
      <path fill="currentColor" d="M0 0h24v24H0z" mask={`url(#${mask})`} />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M7.5 13.5l4 4l10.75 -10.75" />
    </svg>
  );
};
