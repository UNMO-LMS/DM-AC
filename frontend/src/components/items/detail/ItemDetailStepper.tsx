import React from "react";
import type { ItemDetailTab } from "../ItemRowMenu";
import { Tabs } from "../../ui/vercel-tabs";

interface ItemDetailStepperProps {
  tabs: { id: ItemDetailTab; label: string }[];
  activeTab: ItemDetailTab;
  onChange: (tab: ItemDetailTab) => void;
  variant?: "default" | "inventory-v2";
}

/** Vercel-style underline tabs for the item sections. */
export const ItemDetailStepper: React.FC<ItemDetailStepperProps> = ({ tabs, activeTab, onChange }) => (
  <Tabs
    className="pb-2"
    tabs={tabs}
    activeTab={activeTab}
    onTabChange={(id) => onChange(id as ItemDetailTab)}
  />
);
