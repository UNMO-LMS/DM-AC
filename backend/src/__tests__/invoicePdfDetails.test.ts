import { describe, expect, it } from "@jest/globals";
import { generateInvoiceHTML } from "../utils/pdfGenerator";

describe("invoice PDF footer data", () => {
    it("includes the company bank and registration details from the approved invoice footer", () => {
        const html = generateInvoiceHTML({
            invoiceNumber: "INV-TEST-1001",
            customerName: "Acme Ltd",
            issueDate: "2026-08-10",
            dueDate: "2026-08-24",
            billingAddress: "1 Main St, London",
            shippingAddress: "1 Main St, London",
            paymentTerms: "Net 30",
            currencyCode: "GBP",
            subtotal: 1200,
            taxAmount: 240,
            totalAmount: 1440,
            items: [
                {
                    product: "Steel Plate",
                    description: "Grade 316",
                    lineNumber: 1,
                    unitPrice: 600,
                    quantity: 2,
                    unit: "pcs",
                    subtotal: 1200,
                },
            ],
        });

        expect(html).toContain("22414958");
        expect(html).toContain("04-00-06");
        expect(html).toContain("GB26MONZ04000622414958");
        expect(html).toContain("MONZGB2L");
        expect(html).toContain("SC662761");
        expect(html).toContain("303 5990 90");
        expect(html).toContain("accounts@strategic-innovations.co.uk");
    });

    it("aligns customer and order details exactly with SO pdf", () => {
        const html = generateInvoiceHTML({
            invoiceNumber: "INV-79911",
            salesOrderNumber: "SO-79911",
            customerName: "Abdur Rafay Nadir",
            contactName: "Abdur Rafay",
            customerEmail: "bhatti.sahb.080@gmail.com",
            customerPhone: "+92 1234567",
            salesPerson: "director",
            customerPo: "PO#0081, PO#0080",
            issueDate: "2026-08-27",
            dueDate: "2026-09-26",
            billingAddress: "Street 5, Rawalpindi",
            shippingAddress: "Street 5, Rawalpindi",
            paymentTerms: "COD",
            currencyCode: "PKR",
            subtotal: 1000,
            taxAmount: 0,
            totalAmount: 1000,
            items: [
                {
                    product: "Switch Board",
                    lineNumber: 1,
                    unitPrice: 1000,
                    quantity: 1,
                    unit: "Pcs",
                    subtotal: 1000,
                },
            ],
        });

        expect(html).toContain("CUSTOMER INFORMATION");
        expect(html).toContain("Abdur Rafay Nadir");
        expect(html).toContain("Abdur Rafay");
        expect(html).toContain("bhatti.sahb.080@gmail.com");
        expect(html).toContain("+92 1234567");

        expect(html).toContain("ORDER INFORMATION");
        expect(html).toContain("27/08/2026");
        expect(html).toContain("26/09/2026");
        expect(html).toContain("PO#0081, PO#0080");
        expect(html).toContain("director");
    });
});
