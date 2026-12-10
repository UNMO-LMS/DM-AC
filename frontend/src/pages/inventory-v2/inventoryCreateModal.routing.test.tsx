/**
 * Route-level create-modal wiring tests.
 * Catalog API is mocked (useItemsCatalog) so no network calls.
 */
import React from "react";

vi.mock("../../components/shared/PdfThumbnail", () => ({
  PdfThumbnail: () => null,
  getPdfThumbnailDataUrl: () => null,
}));
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { InventoryListV2 } from "./InventoryListV2";
import { InventoryList } from "../inventory/InventoryList";

const emptySummary = {
  make: { count: 0, value: 0 },
  buy: { count: 0, value: 0 },
  sell: { count: 0, value: 0 },
  draft: { count: 0 },
  archived: { count: 0 },
};

vi.mock("../../hooks/useItems", () => ({
  useItemsCatalog: () => ({
    loading: false,
    error: null,
    items: [],
    summary: emptySummary,
    refetch: vi.fn(),
  }),
}));

vi.mock("../../components/layout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

vi.mock("../../api/itemService", () => ({
  itemService: {
    checkNameExists: vi.fn().mockResolvedValue({ exists: false }),
    searchVendors: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
  },
}));

function renderAt(path: string, element: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={path.split("?")[0]} element={element} />
      </Routes>
    </MemoryRouter>
  );
}

function createDialog(title: RegExp) {
  const heading = screen.getByRole("heading", { name: title });
  const dialog = heading.closest('[role="dialog"]');
  if (!dialog) throw new Error("create modal dialog not found");
  const el = dialog as HTMLElement;
  return { el, scope: within(el) };
}

function firstFormFieldLabel(dialogEl: HTMLElement): string {
  const label = dialogEl.querySelector(".grid label");
  return (label?.textContent || "").replace(/\s+/g, " ").trim();
}

describe("Inventory create modal routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("Inventory 2: opens v2 modal with Category first at /inventory-v2?create=1", async () => {
    renderAt("/inventory-v2?create=1", <InventoryListV2 />);

    expect(screen.getByText("Inventory List 2")).toBeInTheDocument();
    const { el, scope: dlg } = createDialog(/Add Inventory/);
    expect(firstFormFieldLabel(el)).toMatch(/^Category/);

    const category = dlg.getAllByRole("combobox")[0];
    await userEvent.selectOptions(category, "Raw Material");
    expect(dlg.queryByPlaceholderText(/Enter inventory name/i)).not.toBeInTheDocument();

    await userEvent.selectOptions(category, "Consumables & Hardware");
    expect(dlg.getByPlaceholderText(/Enter inventory name/i)).toBeInTheDocument();
  });

  it("Inventory 1: opens v1 modal with Inventory Name first at /inventory?create=1", () => {
    renderAt("/inventory?create=1", <InventoryList />);

    expect(screen.getByText("Inventory List")).toBeInTheDocument();
    const { el } = createDialog(/^Add Inventory$/);
    expect(screen.queryByText("Add Inventory (v2)")).not.toBeInTheDocument();
    expect(firstFormFieldLabel(el)).toMatch(/^Inventory Name/);
  });
});
