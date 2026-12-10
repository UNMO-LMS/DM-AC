/**
 * Static list of real app screens Directors can grant to org roles.
 * WHO can open each screen is configured in DB (screen_access_rules).
 *
 * Excluded deliberately:
 * - Auth / signup / password reset
 * - Machinist Portal (separate auth flow — not in this matrix)
 * - Kiosk unlock, legacy, visitor logbook
 * - Director Roadmap itself (always director-only)
 */
export const SCREEN_MODULES = [
  "Dashboard",
  "Sales",
  "Supply",
  "Contract",
  "Jobs",
  "Calendar",
  "Quality Control",
  "Items & Inventory",
  "People",
  "Systems",
] as const;

export type ScreenModule = (typeof SCREEN_MODULES)[number];

export const SCREEN_REGISTRY = [
  // Dashboard
  { key: "dashboard", label: "Dashboard", path: "/dashboard", module: "Dashboard" },

  // Sales
  { key: "customers", label: "Customers", path: "/customers", module: "Sales" },
  { key: "quotations", label: "Quotations", path: "/quotations", module: "Sales" },
  { key: "sales_orders", label: "Sales Orders", path: "/sales-orders", module: "Sales" },

  // Supply
  { key: "vendors", label: "Vendors", path: "/vendors", module: "Supply" },
  { key: "purchase_orders", label: "Purchase Orders", path: "/purchase-orders", module: "Supply" },
  { key: "rfqs", label: "RFQs", path: "/rfqs", module: "Supply" },
  { key: "goods_received", label: "Goods Received", path: "/goods-received", module: "Supply" },
  { key: "purchase_planning", label: "Purchase Planning", path: "/purchase-planning", module: "Supply" },

  // Contract
  { key: "contracts", label: "Contracts", path: "/contracts", module: "Contract" },

  // Jobs / Production
  { key: "jobs", label: "Jobs", path: "/jobs", module: "Jobs" },
  { key: "scheduling", label: "Scheduling", path: "/scheduling", module: "Jobs" },
  { key: "clock_in", label: "Clock In / Out", path: "/clock-in", module: "Jobs" },

  // Calendar
  { key: "calendar", label: "Calendar", path: "/calendar", module: "Calendar" },

  // Quality
  { key: "quality_control", label: "Quality Control", path: "/quality-control", module: "Quality Control" },
  {
    key: "quality_control_reports",
    label: "Quality Reports",
    path: "/quality-control/reports",
    module: "Quality Control",
  },

  // Items & Inventory
  { key: "items", label: "Items", path: "/items", module: "Items & Inventory" },
  { key: "inventory", label: "Inventory", path: "/inventory", module: "Items & Inventory" },

  // People
  { key: "employees", label: "Employees Directory", path: "/employees", module: "People" },
  { key: "my_team", label: "Teams", path: "/team", module: "People" },
  { key: "employees_attendance", label: "Attendance", path: "/employees/attendance", module: "People" },
  { key: "employees_hierarchy", label: "Hierarchy Management", path: "/employees/hierarchy", module: "People" },

  // Systems
  { key: "integrations", label: "Integrations", path: "/integrations", module: "Systems" },
  { key: "workflow_tags", label: "Workflow Tags", path: "/settings/tags", module: "Systems" },
  { key: "chat", label: "Chat", path: "/chat", module: "Systems" },
  { key: "profile", label: "Profile", path: "/profile", module: "Systems" },
] as const;

export type ScreenKey = (typeof SCREEN_REGISTRY)[number]["key"];

export type ScreenRegistryEntry = {
  key: string;
  label: string;
  path: string;
  module: ScreenModule | string;
};
