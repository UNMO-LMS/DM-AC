import { Request, Response } from "express";
import { PdfTemplateService, DEFAULT_PDF_TEMPLATES } from "../services/pdfTemplate.service";
import { PdfDocumentType, PdfTemplate } from "../entity/PdfTemplate";
import {
  generateSalesOrderPDF,
  generateSalesOrderHTML,
  generatePurchaseOrderPDF,
  generatePurchaseOrderHTML,
  renderQuotationHTML,
  generateQuotationPDF,
  generateInvoiceHTML,
  generateInvoicePDF,
  generateJobTravelerHTML,
  generateJobTravelerPDF,
  generateDespatchNoteHTML,
  generateDespatchNotePDF,
} from "../utils/pdfGenerator";

// Rich, realistic sample datasets matching each document type exactly
const getSampleData = (type: PdfDocumentType) => {
  switch (type) {
    case "sales_order":
      return {
        salesOrderNumber: "SO-0065",
        docCode: "SI-SO-001",
        revisionNo: "01",
        customer: "Apex Precision Engineering Ltd",
        contactName: "James Harrison",
        customerEmail: "j.harrison@apex-precision.co.uk",
        customerPhone: "+44 1382 555 120",
        customerPO: "PO#08424, PO#08428",
        salesPerson: "Account Director",
        issuedDate: "23/07/2026",
        dueDate: "23/07/2026",
        shipTo: "Unit 4, Riverside Tech Park, Dundee DD1 4NY",
        billingAddress: "Unit 4, Riverside Tech Park, Dundee DD1 4NY",
        paymentTerms: "30 Days EOM",
        shippingMethod: "Courier Express Delivery",
        items: [
          {
            name: "Precision Impeller Housing (CNC Milled)",
            description: "Aerospace Grade 7075-T6 Aluminium with Anodised Finish",
            price: 32.14,
            quantity: 23,
            unit: "pcs",
            leadTime: "3 Weeks",
            subtotal: 739.22,
          },
        ],
        subtotal: 739.22,
        discount: 39.22,
        tax: 140.00,
        shippingCost: 25.00,
        total: 865.00,
        notes: "Thank you for your order. It has been accepted based on the information supplied and will form the basis of our production order.",
        status: "Approved",
      };

    case "purchase_order":
      return {
        poNumber: "PO#5501",
        docCode: "SI-PU-001",
        revisionNo: "01",
        vendor: "High Precision Metals Ltd",
        contactName: "Mark Wilson",
        vendorEmail: "mark@precmetals.co.uk",
        vendorPhone: "+44 121 999 444",
        poType: "Standard",
        issuedDate: "29/08/2026",
        dueDate: "10/09/2026",
        shipTo: "Unit 2B, High Point Industrial Estate",
        billingAddress: "accounts@strategic-innovations.co.uk",
        paymentTerms: "Net 30",
        quoteRef: "Q-9912",
        raisedBy: "Production Planner",
        items: [
          {
            name: "Aerospace Grade 7075-T6 Aluminium Billet",
            description: "Diameter 150mm x Length 500mm, with mill test certificates EN 10204 3.1",
            price: 180,
            quantity: 5,
            unit: "pcs",
            dueDate: "10/09/2026",
            subtotal: 900,
          },
        ],
        subtotal: 900,
        discount: 50.00,
        tax: 170.00,
        shippingCost: 35.00,
        total: 1055.00,
        notes: "Please notify us immediately if you are unable to ship as specified.",
        status: "Approved",
      };

    case "quotation":
      return {
        quotationNumber: "QT-20042",
        docCode: "SI-QT-001",
        revisionNo: "01",
        customer: "Advanced Aero Propulsion",
        contactName: "David Clarke",
        customerEmail: "d.clarke@aero-propulsion.co.uk",
        customerPhone: "+44 141 555 0192",
        salesPerson: "Sales Engineering Team",
        issuedDate: "29/08/2026",
        validUntil: "28/09/2026",
        shipTo: "Hangar 4, Prestwick Airport, KA9 2PL",
        billingAddress: "Finance Dept, Advanced Aero, KA9 2PL",
        paymentTerms: "Net 30 from delivery",
        shippingMethod: "Courier Tracked Express",
        items: [
          {
            name: "Custom CNC Titanium Bracket",
            description: "Ti-6Al-4V precision CNC milled with hard anodized surface finish",
            price: 450,
            quantity: 4,
            unit: "pcs",
            subtotal: 1800,
          },
        ],
        subtotal: 1800,
        discount: 100.00,
        tax: 340.00,
        shippingCost: 40.00,
        total: 2080.00,
        notes: "Prices are valid for 30 days from issue date. Delivery times quoted are subject to confirmation at time of order placement.",
        status: "Draft",
      };

    case "invoice":
      return {
        invoiceNumber: "INV-79921",
        revisionNo: "01",
        issueDate: "29/08/2026",
        dueDate: "28/09/2026",
        customerName: "Global Engineering Systems Ltd",
        contactName: "James Harrison",
        customerEmail: "accounts@global-eng.co.uk",
        customerPhone: "+44 131 496 0888",
        billingAddress: "Tower Point, North Road, Edinburgh EH12 7TP",
        shippingAddress: "Unit 3, Logistic Way, Newbridge EH28 8PJ",
        paymentTerms: "Net 30",
        shippingMethod: "Standard Freight",
        currencyCode: "GBP",
        items: [
          {
            product: "Precision Machined Component Set",
            description: "High-grade alloy components manufactured to drawing rev 3",
            unitPrice: 170.0,
            quantity: 1,
            unit: "ea",
            subtotal: 170.0,
            lineTotal: 170.0,
          },
        ],
        subtotal: 170.0,
        discountAmount: 15.0,
        taxAmount: 31.0,
        shippingAmount: 20.0,
        totalAmount: 206.0,
      };

    case "job_traveler":
      return {
        jobNumber: "JOB-4402",
        orderNumber: "SO-0065",
        partNumber: "BRK-770-A",
        partDescription: "Titanium Aircraft Flange Component",
        quantity: 23,
        material: "Titanium Grade 5",
        targetDate: "15/09/2026",
        routing: [
          { seq: 10, operation: "CNC Rough Milling", machine: "Haas VF-4", estHours: 4.5, notes: "Tooling preset #3" },
          { seq: 20, operation: "5-Axis Finish Machining", machine: "DMG Mori DMU 50", estHours: 6.0, notes: "Tight tolerance ±0.01mm" },
          { seq: 30, operation: "Quality CMM Inspection", machine: "Zeiss CMM", estHours: 1.5, notes: "Full 100% dimensional report" },
        ],
      };

    case "despatch_note":
      return {
        despatchNumber: "DN-0089",
        salesOrderNumber: "SO-0065",
        date: "29/08/2026",
        customer: "Muhammad Tabin Noor",
        contactName: "Muhammad Tabin Noor",
        customerEmail: "tabinnoor2@gmail.com",
        customerPhone: "+1 923180096776",
        customerPO: "PO#08424",
        shippingMethod: "COD",
        items: [
          {
            itemNumber: 1,
            productCode: "Fan",
            description: "Standard production fan assembly",
            poLine: "1",
            batchRef: "BAT-9901",
            quantity: 23,
            unit: "pcs",
          },
        ],
      };
  }
};

const renderHtmlByType = (
  type: PdfDocumentType,
  data: any,
  template?: Partial<PdfTemplate>,
  includeVisualHeaderFooter = true
): string => {
  switch (type) {
    case "sales_order":
      return generateSalesOrderHTML(data, template, includeVisualHeaderFooter);
    case "purchase_order":
      return generatePurchaseOrderHTML(data, template, includeVisualHeaderFooter);
    case "quotation":
      return renderQuotationHTML(data, template, includeVisualHeaderFooter);
    case "invoice":
      return generateInvoiceHTML(data, template, includeVisualHeaderFooter);
    case "job_traveler":
      return generateJobTravelerHTML(data, template, includeVisualHeaderFooter);
    case "despatch_note":
      return generateDespatchNoteHTML(data, template, includeVisualHeaderFooter);
  }
};

export const pdfTemplateController = {
  async getAll(req: Request, res: Response) {
    try {
      const templates = await PdfTemplateService.getAllTemplates();
      res.json(templates);
    } catch (err: any) {
      res.status(500).json({ message: "Failed to fetch PDF templates", error: err.message });
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const type = req.params.type as PdfDocumentType;
      const template = await PdfTemplateService.getTemplate(type);
      res.json(template);
    } catch (err: any) {
      res.status(500).json({ message: "Failed to fetch template", error: err.message });
    }
  },

  async update(req: Request, res: Response) {
    try {
      const type = req.params.type as PdfDocumentType;
      const updated = await PdfTemplateService.updateTemplate(type, req.body);
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Failed to update template", error: err.message });
    }
  },

  async reset(req: Request, res: Response) {
    try {
      const type = req.params.type as PdfDocumentType;
      const reset = await PdfTemplateService.resetTemplate(type);
      res.json(reset);
    } catch (err: any) {
      res.status(500).json({ message: "Failed to reset template", error: err.message });
    }
  },

  async previewSampleHtml(req: Request, res: Response) {
    try {
      const type = req.params.type as PdfDocumentType;
      const baseTemplate = await PdfTemplateService.getTemplate(type);
      let customConfig: Partial<PdfTemplate> = baseTemplate;

      if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0) {
        customConfig = {
          ...baseTemplate,
          ...req.body,
        };
      }
      const sampleData = getSampleData(type);
      const html = renderHtmlByType(type, sampleData, customConfig, true);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(html);
    } catch (err: any) {
      res.status(500).json({ message: "Failed to generate HTML preview", error: err.message });
    }
  },

  async previewSamplePdf(req: Request, res: Response) {
    try {
      const type = req.params.type as PdfDocumentType;
      const baseTemplate = await PdfTemplateService.getTemplate(type);
      let customConfig: Partial<PdfTemplate> = baseTemplate;

      if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0) {
        customConfig = {
          ...baseTemplate,
          ...req.body,
        };
      } else if (req.query.config) {
        try {
          const parsed = JSON.parse(decodeURIComponent(req.query.config as string));
          customConfig = {
            ...baseTemplate,
            ...parsed,
          };
        } catch { }
      }
      const template = customConfig;
      const sampleData = getSampleData(type);

      let buffer: Buffer;
      switch (type) {
        case "sales_order":
          buffer = await generateSalesOrderPDF(sampleData as any, template);
          break;
        case "purchase_order":
          buffer = await generatePurchaseOrderPDF(sampleData as any, template);
          break;
        case "quotation":
          buffer = await generateQuotationPDF(sampleData as any, template);
          break;
        case "invoice":
          buffer = await generateInvoicePDF(sampleData as any, template);
          break;
        case "job_traveler":
          buffer = await generateJobTravelerPDF(sampleData as any, template);
          break;
        case "despatch_note":
          buffer = await generateDespatchNotePDF(sampleData as any, template);
          break;
      }

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${type}_preview.pdf"`);
      res.send(buffer);
    } catch (err: any) {
      res.status(500).json({ message: "Failed to generate PDF preview", error: err.message });
    }
  },
};
