import React from "react";

// change7: page ke shape jaisa loading placeholder
export const PageSkeleton: React.FC = () => (
  <div className="flex w-full flex-col gap-4 p-6" role="status" aria-label="Loading">
    <div className="ui-shimmer h-7 w-56 rounded-md" />
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="ui-shimmer h-24 rounded-2xl" />
      ))}
    </div>
    <div className="ui-shimmer h-10 rounded-lg" />
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="ui-shimmer h-12 rounded-lg" />
    ))}
  </div>
);
