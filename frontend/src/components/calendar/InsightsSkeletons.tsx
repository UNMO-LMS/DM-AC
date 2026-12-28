import React from "react";
import "./insightsTabs.css";

export const Shimmer: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className = "", style }) => (
  <span aria-hidden className={`ins-shimmer ${className}`} style={style} />
);

/** Title, subtitle aur bordered rows: har insights tab ka loading placeholder. */
export function SectionSkeleton({ rows = 4, label, avatar = false, heading = true }: { rows?: number; label: string; avatar?: boolean; heading?: boolean }) {
  return (
    <div className="space-y-4" role="status" aria-label={`Loading ${label}`}>
      {heading && (
        <div className="space-y-1.5">
          <Shimmer className="h-4 w-36" />
          <Shimmer className="h-3 w-48" />
        </div>
      )}
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 rounded-lg border border-gray-200 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              {avatar && <Shimmer className="h-8 w-8 shrink-0 !rounded-full" />}
              <div className="space-y-1.5">
                <Shimmer className="h-3.5 w-32" />
                <Shimmer className="h-3 w-52 max-w-full" />
              </div>
            </div>
            {i % 3 === 2 ? <Shimmer className="h-8 w-20 shrink-0" /> : <Shimmer className="h-5 w-9 shrink-0 !rounded-full" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function HeatmapSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading activity">
      <Shimmer className="h-4 w-36" />
      <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(26, minmax(0, 1fr))" }}>
        {Array.from({ length: 182 }, (_, i) => <Shimmer key={i} className="aspect-square !rounded" />)}
      </div>
    </div>
  );
}
