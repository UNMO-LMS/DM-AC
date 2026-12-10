import React from "react";
import { Boxes, FileText, Package, Route, TrendingUp, Award, Box, Warehouse } from "lucide-react";
import type { ItemDetailTab } from "../ItemRowMenu";
import basicInfoIcon from "../../../assets/inventory/basic-info.svg";
import summaryIcon from "../../../assets/inventory/summary.svg";
import sizesIcon from "../../../assets/inventory/sizes.svg";
import sellIcon from "../../../assets/inventory/sell.svg";
import buyIcon from "../../../assets/inventory/buy.svg";
import linkedVendorsIcon from "../../../assets/inventory/linkedVendors.svg";
import documentsIcon from "../../../assets/inventory/documentandfiles.svg";

interface StepperTab {
  id: ItemDetailTab;
  label: string;
}

interface ItemDetailStepperProps {
  tabs: StepperTab[];
  activeTab: ItemDetailTab;
  onChange: (tab: ItemDetailTab) => void;
  variant?: "default" | "inventory-v2";
}

const INVENTORY_V2_TAB_ICONS: Partial<Record<ItemDetailTab, string>> = {
  details: basicInfoIcon,
  inventory: summaryIcon,
  bom: sizesIcon,
  sales: sellIcon,
  purchasing: buyIcon,
  vendors: linkedVendorsIcon,
  certifications: linkedVendorsIcon,
  cadmodel: documentsIcon,
};

const getTabIcon = (id: string, active: boolean, variant: ItemDetailStepperProps["variant"]) => {
  const inv2Src = variant === "inventory-v2" ? INVENTORY_V2_TAB_ICONS[id as ItemDetailTab] : undefined;
  if (inv2Src) {
    return (
      <img
        src={inv2Src}
        alt=""
        className={`w-4 h-4 shrink-0 ${active ? "brightness-0 invert" : "opacity-70"}`}
      />
    );
  }
  const props = { className: `w-4 h-4 ${active ? "text-white" : "text-gray-500"}` };
  switch (id) {
    case "details":
      return <FileText {...props} />;
    case "inventory":
      return <Warehouse {...props} />;
    case "bom":
      return <Package {...props} />;
    case "routing":
      return <Route {...props} />;
    case "sales":
      return <TrendingUp {...props} />;
    case "purchasing":
    case "vendors":
      return <Boxes {...props} />;
    case "certifications":
      return <Award {...props} />;
    case "cadmodel":
      return <Box {...props} />;
    default:
      return <FileText {...props} />;
  }
};

/** Pill-style section tabs (replaces the old timeline stepper). */
export const ItemDetailStepper: React.FC<ItemDetailStepperProps> = ({
  tabs,
  activeTab,
  onChange,
  variant = "default",
}) => {
  return (
    <div className="w-full pt-0 pb-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      <div className="flex flex-wrap items-center gap-1.5 px-0">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`inline-flex items-center gap-2 rounded-full text-sm font-semibold transition-colors shrink-0 ${
                variant === "inventory-v2" ? "px-3 py-1.5" : "px-4 py-2"
              } ${
                isActive
                  ? "bg-[#A00000] text-white shadow-sm"
                  : "bg-white text-gray-600 border border-gray-200 hover:border-gray-300 hover:text-gray-900"
              }`}
            >
              {getTabIcon(tab.id, isActive, variant)}
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
