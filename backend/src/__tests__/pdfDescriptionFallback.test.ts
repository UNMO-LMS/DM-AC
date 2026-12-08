import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { buildQuotationPdfData } from "../controllers/quotationController";
import { buildSalesOrderPdfData } from "../controllers/salesOrderController";
import { buildPurchaseOrderPdfData } from "../controllers/purchaseOrderEmailController";
import { AppDataSource } from "../config/data-source";

jest.mock("../config/data-source", () => ({
    AppDataSource: {
        getRepository: jest.fn(),
    },
}));

describe("PDF item descriptions", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("leaves quotation item descriptions blank when no description exists", async () => {
        const data = await buildQuotationPdfData({
            id: 1,
            quotation_number: "Q-100",
            items: [
                {
                    item_title: "",
                    item: { itemName: "", itemId: "INV-123" },
                    price: 10,
                    quantity: 2,
                    total: 20,
                },
            ],
        });

        expect(data.items[0].name).toBe("");
    });

    it("leaves sales order item descriptions blank when no description exists", async () => {
        const itemRepo = {
            findOne: async () => ({ itemId: "INV-456" }),
            find: async () => [{ itemId: "INV-456", id: 7 }],
        } as any;
        const mockedGetRepository = AppDataSource.getRepository as unknown as jest.Mock;
        mockedGetRepository.mockReturnValue(itemRepo);

        const data = await buildSalesOrderPdfData({
            id: 2,
            sales_order_number: "SO-200",
            customer_name: "Customer",
            items: [{ itemTitle: "", itemId: 7, price: 15, quantity: 1, total: 15 }],
            subtotal: 15,
            tax_amount: 0,
            total_amount: 15,
            customer_notes: "",
            status: "Draft",
        } as any);

        expect(data.items[0].name).toBe("");
    });

    it("includes quote ref on purchase order PDF data", async () => {
        const data = await buildPurchaseOrderPdfData({
            id: 4,
            poNumber: "PO-400",
            quoteRef: "260181",
            vendor: { vendorName: "Vendor" },
            items: [{ itemDescription: "Widget", orderQuantity: 1, subtotal: 10, unitPrice: 10 }],
            notesToVendor: "",
            requiredDocumentation: null,
            status: "Draft",
        } as any);

        expect(data.quoteRef).toBe("260181");
    });

    it("includes shipping and certification fields in purchase order PDF data", async () => {
        const data = await buildPurchaseOrderPdfData({
            id: 5,
            poNumber: "PO-500",
            vendor: { vendorName: "Vendor" },
            items: [{ itemDescription: "Widget", orderQuantity: 1, subtotal: 10, unitPrice: 10 }],
            notesToVendor: "",
            requiredDocumentation: null,
            status: "Draft",
            shipping_cost: 25,
            certifications_charge: 12.5,
            certifications_title: "Certificate",
        } as any);

        expect(data.shippingCost).toBe(25);
        expect(data.certificationsCharge).toBe(12.5);
        expect(data.certificationsTitle).toBe("Certificate");
        expect(data.total).toBe(47.5);
    });
});
