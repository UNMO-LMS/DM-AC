import type { TutorialConfig } from "./entityForm.tutorial";

export const purchasePlanningTutorial: TutorialConfig = {
  screenId: "purchase-planning",
  steps: [
    {
      target: '[data-tutorial="pp-header"]',
      title: "Purchase Planning",
      content:
        "This screen rolls up material demand from every open Production job. You do not check each job one by one — demand is aggregated per material, then netted against stock and open purchase orders.",
    },
    {
      target: '[data-tutorial="pp-agent"]',
      title: "Live planning agent",
      content:
        "This card is a live summary of what the engine sees right now (how many buy vs make lines, shortfalls, batch opportunities). Use Take a Tour anytime for a guided walkthrough of the screen.",
    },
    {
      target: '[data-tutorial="pp-legend"]',
      title: "Purchase vs Manufacture",
      content:
        "Blue = Purchase (Buy materials — raise a PO). Purple = Manufacture (Make items — produce in-house). Catalog item type drives this. Batchable means the same material is needed on 2+ sales orders within the batch window.",
    },
    {
      target: '[data-tutorial="pp-stats"]',
      title: "KPI strip",
      content:
        "Quick counts: how many materials to purchase, how many to manufacture, how many still need action, how many are fully covered by stock/incoming, and how many are batch opportunities.",
    },
    {
      target: '[data-tutorial="pp-filters"]',
      title: "Filters",
      content:
        "Narrow the table to Purchase only, Manufacture only, Batchable (consolidate), or Shortfall (Net Required > 0). Start with Batchable when you want bulk-buy opportunities.",
    },
    {
      target: '[data-tutorial="pp-table"]',
      title: "How to read a row",
      content:
        "Total Required = open job demand (it does not drop when you buy). On Hand = warehouse stock after goods receipt. Incoming = open PO quantity not yet received. Net Required = max(0, Total − On Hand − Incoming). If you already received the PO, On Hand should rise and Net should fall to Covered.",
    },
    {
      target: '[data-tutorial="pp-batch-window"]',
      title: "Batch window (weeks → 6 months)",
      content:
        "Large orders often arrive monthly, not daily. Widen this window up to 6 months so the same material needed across jobs in that period is flagged Batchable for one bulk PO.",
    },
    {
      target: '[data-tutorial="pp-batchable"]',
      title: "Batch / bulk buy (materials across jobs)",
      content:
        "Batching is by BOM material, not finished goods. Example: three jobs for different chairs all need Screws — raise one bulk PO. Filter “Batchable” to see only those opportunities.",
    },
    {
      target: '[data-tutorial="pp-detail"]',
      title: "Detail panel & charts",
      content:
        "Click any row to open this panel. You get agent insight, supply-vs-demand charts, which sales orders need the material, and Create PO (purchase) or Plan production (manufacture). Use the arrow buttons to move between materials.",
    },
  ],
};
