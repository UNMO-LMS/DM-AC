import { describe, it, expect } from "@jest/globals";
import { buildQuotationPdfData } from "../controllers/quotationController";

describe("Quotation Cost Fix - Item 1 No Markup, Item 2 with 5% Markup", () => {
    /**
     * This test documents the fix for the issue where Item 1 was incorrectly
     * receiving markup in the PDF when it should have had none.
     * 
     * Scenario: Two identical Laptop Tables, one with 5% markup, one without
     * UI shows: Item 1 £600, Item 2 £630
     * PDF should show: Item 1 £600, Item 2 £630 (NOT Item 1 £615, Item 2 £630)
     */
    it("calculates per-line markup perfectly in pdf data", async () => {
        const data = await buildQuotationPdfData({
            id: 100,
            quotation_number: "Q-100",
            quotation_number_url: "Q-100",
            subtotal: 1230,  // This is what the expected total should be
            tax_amount: 0,
            total_amount: 1230,
            markup_percent: 0,  // No global markup
            customer_name: "Test Customer",
            items: [
                {
                    id: 1,
                    item_title: "Laptop Table",
                    item_subtitle: "laptop_table",
                    price: 150,
                    quantity: 4,
                    total: 600,  // 150 × 4
                    markup_pct: null,  // No per-line markup
                },
                {
                    id: 2,
                    item_title: "Laptop Table",
                    item_subtitle: "laptop_table",
                    price: 150,
                    quantity: 4,
                    total: 630,  // 150 × 4 = 600, then 5% markup = 630
                    markup_pct: 5,  // 5% per-line markup
                },
            ],
        });

        // Item 1 should have NO markup applied
        expect(data.items[0].subtotal).toBe(600);
        expect(data.items[0].price).toBe(150);

        // Item 2 should have 5% markup applied (once, not twice)
        expect(data.items[1].subtotal).toBe(630);
        expect(data.items[1].price).toBe(157.5);  // 150 * 1.05

        // Total should match what was expected
        expect(data.items.reduce((sum, item) => sum + item.subtotal, 0)).toBe(1230);

        // Verify individual line calculations
        // Item 1: £150 × 4 = £600 ✓
        // Item 2: £157.50 × 4 = £630 ✓ (5% markup applied once)
    });

    it("handles mixed markup scenarios correctly", async () => {
        const data = await buildQuotationPdfData({
            id: 101,
            quotation_number: "Q-101",
            quotation_number_url: "Q-101",
            subtotal: 1230,
            tax_amount: 0,
            total_amount: 1230,
            markup_percent: 0,
            customer_name: "Test Customer",
            items: [
                {
                    id: 1,
                    item_title: "Widget A",
                    price: 100,
                    quantity: 6,
                    total: 600,  // Raw value
                    markup_pct: null,  // No markup
                },
                {
                    id: 2,
                    item_title: "Widget B",
                    price: 100,
                    quantity: 6,
                    total: 630,  // Should be 600 raw
                    markup_pct: 5,  // 5% markup
                },
            ],
        });

        // With my fix using price×qty:
        // Item 1: 100 × 6 = 600 (no markup) → 600
        // Item 2: 100 × 6 = 600 (with 5% markup) → 630
        // Total: 1230

        expect(data.items[0].subtotal).toBe(600);
        expect(data.items[1].subtotal).toBe(630);
        expect(data.items.reduce((sum, item) => sum + item.subtotal, 0)).toBe(1230);
    });
});
