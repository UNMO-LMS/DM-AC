import React from "react";
import type { InventoryV2DetailTag } from "../../../lib/inventoryV2DetailTags";

type Props = {
  tags: InventoryV2DetailTag[];
  className?: string;
  title?: string;
};

export const InventoryV2DetailTagPills: React.FC<Props> = ({
  tags,
  className = "",
  title = "Tags",
}) => {
  if (!tags.length) return null;

  return (
    <aside
      className={`flex flex-col gap-2 min-w-0 ${className}`}
      aria-label={title}
    >
      <span className="text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]">
        {title}
      </span>
      <div className="flex flex-col items-stretch gap-2">
        {tags.map((tag) => (
          <span
            key={tag.label}
            className={`inline-flex items-center justify-center px-3 py-1.5 rounded-[10px] text-[12px] font-semibold text-center border ${
              tag.tone === "category"
                ? "bg-[#FFF0F0] text-[#A00000] border-[#F4D5D5]"
                : "bg-[#EFEFEF] text-[#1F192F] border-[#E8E8E8]"
            }`}
          >
            {tag.label}
          </span>
        ))}
      </div>
    </aside>
  );
};
