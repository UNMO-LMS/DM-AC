import { AppDataSource } from "../config/data-source";
import { PdfTemplate, PdfDocumentType } from "../entity/PdfTemplate";

export interface DefaultPdfTemplateDefinition {
  pdfType: PdfDocumentType;
  name: string;
  title: string;
  subtitle: string;
  docCode: string;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  fontSize: string;
  headerConfig: {
    showLogo: boolean;
    website: string;
    companyAddress: string;
    phone: string;
    showBankDetails: boolean;
    showLegalDetails: boolean;
  };
  tableColumnsConfig: Array<{
    key: string;
    label: string;
    visible: boolean;
    width?: string;
    align?: "left" | "center" | "right";
  }>;
  totalsConfig: {
    subtotalLabel: string;
    discountLabel: string;
    taxLabel: string;
    shippingLabel: string;
    grandTotalLabel: string;
  };
  infoFieldsConfig?: Record<string, any>;
  termsAndConditions: string;
  footerNotes: string;
  customCss: string;
}

export const DEFAULT_PDF_TEMPLATES: Record<PdfDocumentType, DefaultPdfTemplateDefinition> = {
  sales_order: {
    pdfType: "sales_order",
    name: "Sales Order (Order Acknowledgement)",
    title: "ORDER",
    subtitle: "ACKNOWLEDGEMENT",
    docCode: "SI-SO-001",
    primaryColor: "#BF0B1B",
    secondaryColor: "#F3D0D3",
    fontFamily: '"Inter", Arial, sans-serif',
    fontSize: "11px",
    headerConfig: {
      showLogo: true,
      website: "www.strategic-innovations.co.uk",
      companyAddress: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
      phone: "",
      showBankDetails: false,
      showLegalDetails: false,
    },
    infoFieldsConfig: {
      partyHeaderLabel: "CUSTOMER INFORMATION",
      orderHeaderLabel: "ORDER INFORMATION",
    },
    tableColumnsConfig: [
      { key: "index", label: "#", visible: true, width: "36px", align: "center" },
      { key: "product", label: "PRODUCT", visible: true, align: "left" },
      { key: "deliveryDue", label: "DELIVERY DUE", visible: true, width: "95px", align: "center" },
      { key: "price", label: "PRICE", visible: true, width: "80px", align: "center" },
      { key: "quantity", label: "QTY", visible: true, width: "55px", align: "center" },
      { key: "unit", label: "UNIT", visible: true, width: "55px", align: "center" },
      { key: "subtotal", label: "SUBTOTAL", visible: true, width: "95px", align: "right" },
    ],
    totalsConfig: {
      subtotalLabel: "Subtotal",
      discountLabel: "Discount",
      taxLabel: "VAT / Tax",
      shippingLabel: "Shipping Cost",
      grandTotalLabel: "TOTAL",
    },
    termsAndConditions: "Thank you for your order. It has been accepted based on the information supplied and will form the basis of our production order.",
    footerNotes: "Strategic Innovations Ltd. - All Rights Reserved",
    customCss: "",
  },

  purchase_order: {
    pdfType: "purchase_order",
    name: "Purchase Order",
    title: "PURCHASE",
    subtitle: "ORDER",
    docCode: "SI-PU-001",
    primaryColor: "#BF0B1B",
    secondaryColor: "#F3D0D3",
    fontFamily: '"Inter", Arial, sans-serif',
    fontSize: "11px",
    headerConfig: {
      showLogo: true,
      website: "www.strategic-innovations.co.uk",
      companyAddress: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
      phone: "",
      showBankDetails: false,
      showLegalDetails: false,
    },
    infoFieldsConfig: {
      partyHeaderLabel: "VENDOR INFORMATION",
      orderHeaderLabel: "ORDER INFORMATION",
      requiredDocTitle: "REQUIRED DOCUMENTATION (PER LINE)",
      requiredDocOptions: [
        { key: "certificate_of_conformity", label: "CERTIFICATE OF CONFORMITY" },
        { key: "dimensional_inspection", label: "DIMENSIONAL INSPECTION REPORT" },
        { key: "mill_test_certificate", label: "BS EN 10204 3.1 MILL TEST CERTIFICATE" },
        { key: "supplied_qty_100", label: "100% SUPPLIED QTY" },
        { key: "non_destructive_exam", label: "NON-DESTRUCTIVE EXAM. RESULTS" },
        { key: "batch_sample_10pcs", label: "BATCH SAMPLE QTY 10 Pcs" },
        { key: "mechanical_test_results", label: "OTHER MECHANICAL TEST RESULTS" },
      ],
    },
    tableColumnsConfig: [
      { key: "index", label: "#", visible: true, width: "36px", align: "center" },
      { key: "product", label: "PRODUCT", visible: true, align: "left" },
      { key: "dueDate", label: "DUE DATE", visible: true, width: "85px", align: "center" },
      { key: "price", label: "PRICE", visible: true, width: "80px", align: "center" },
      { key: "quantity", label: "QTY", visible: true, width: "55px", align: "center" },
      { key: "unit", label: "UNIT", visible: true, width: "55px", align: "center" },
      { key: "subtotal", label: "SUBTOTAL", visible: true, width: "95px", align: "right" },
    ],
    totalsConfig: {
      subtotalLabel: "Subtotal",
      discountLabel: "Discount",
      taxLabel: "VAT / Tax",
      shippingLabel: "Shipping Cost",
      grandTotalLabel: "TOTAL",
    },
    termsAndConditions: "Please notify us immediately if you are unable to ship as specified. All goods supplied must comply with our standard terms and conditions of purchase.",
    footerNotes: "Strategic Innovations Ltd. - All Rights Reserved",
    customCss: "",
  },

  quotation: {
    pdfType: "quotation",
    name: "Quotation",
    title: "QUOTATION",
    subtitle: "",
    docCode: "SI-QT-001",
    primaryColor: "#BF0B1B",
    secondaryColor: "#F3D0D3",
    fontFamily: '"Inter", Arial, sans-serif',
    fontSize: "11px",
    headerConfig: {
      showLogo: true,
      website: "www.strategic-innovations.co.uk",
      companyAddress: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
      phone: "",
      showBankDetails: false,
      showLegalDetails: false,
    },
    tableColumnsConfig: [
      { key: "index", label: "#", visible: true, width: "36px", align: "center" },
      { key: "product", label: "PRODUCT", visible: true, align: "left" },
      { key: "price", label: "PRICE", visible: true, width: "80px", align: "center" },
      { key: "quantity", label: "QTY", visible: true, width: "55px", align: "center" },
      { key: "unit", label: "UNIT", visible: true, width: "55px", align: "center" },
      { key: "subtotal", label: "SUBTOTAL", visible: true, width: "95px", align: "right" },
    ],
    infoFieldsConfig: {
      partyHeaderLabel: "CUSTOMER INFORMATION",
      orderHeaderLabel: "ORDER INFORMATION",
    },
    totalsConfig: {
      subtotalLabel: "Subtotal",
      discountLabel: "Discount",
      taxLabel: "VAT / Tax",
      shippingLabel: "Shipping Cost",
      grandTotalLabel: "TOTAL",
    },
    termsAndConditions: "Prices are valid for 30 days from issue date. Delivery times quoted are subject to confirmation at time of order placement.",
    footerNotes: "Strategic Innovations Ltd. - All Rights Reserved",
    customCss: "",
  },

  invoice: {
    pdfType: "invoice",
    name: "Invoice",
    title: "INVOICE",
    subtitle: "",
    docCode: "SI-INV-001",
    primaryColor: "#BF0B1B",
    secondaryColor: "#F3D0D3",
    fontFamily: '"Inter", Arial, sans-serif',
    fontSize: "11px",
    headerConfig: {
      showLogo: true,
      website: "www.strategic-innovations.co.uk",
      companyAddress: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
      phone: "",
      showBankDetails: true,
      showLegalDetails: true,
    },
    infoFieldsConfig: {
      partyHeaderLabel: "CUSTOMER INFORMATION",
      orderHeaderLabel: "ORDER INFORMATION",
      defaultRevisionNo: "01",
      bankDetails: "<strong>Account:</strong> 83030303\n<strong>Sort Code:</strong> 80-22-60\n<strong>IBAN:</strong> GB29RBOS80226083030303\n<strong>BIC:</strong> RBOSGB2L",
      legalDetails: "<strong>Company Number:</strong> SC662761\n<strong>VAT No:</strong> 303 5990 90\n<strong>Email:</strong> accounts@strategic-innovations.co.uk",
      exportDetails: "<strong>Country of Origin:</strong> UK\n<strong>HSHTS:</strong> -\n<strong>EORI:</strong> GB044729115000",
    },
    tableColumnsConfig: [
      { key: "index", label: "#", visible: true, width: "36px", align: "center" },
      { key: "product", label: "PRODUCT", visible: true, align: "left" },
      { key: "price", label: "PRICE", visible: true, width: "80px", align: "center" },
      { key: "quantity", label: "QTY", visible: true, width: "55px", align: "center" },
      { key: "unit", label: "UNIT", visible: true, width: "55px", align: "center" },
      { key: "subtotal", label: "SUBTOTAL", visible: true, width: "95px", align: "right" },
    ],
    totalsConfig: {
      subtotalLabel: "Subtotal",
      discountLabel: "Discount",
      taxLabel: "VAT / Tax",
      shippingLabel: "Shipping Cost",
      grandTotalLabel: "TOTAL",
    },
    termsAndConditions: `<ul style="margin:2px 0 0 0;padding-left:16px;list-style-type:disc;font-weight:500;white-space:normal;"><li style="margin-bottom:4px;line-height:1.35;">We cannot accept any claims for discrepancies or shortages unless notified within 14 days.</li><li style="margin-bottom:4px;line-height:1.35;">We hereby declare that the products of the above order DO NOT originate from Russia and/or Belarus.</li><li style="margin-bottom:0;line-height:1.35;">We also confirm that our products DO NOT contain any base or raw material originating from Russia and/or Belarus.</li></ul>`,
    footerNotes: "Strategic Innovations Ltd. - All Rights Reserved",
    customCss: "",
  },

  job_traveler: {
    pdfType: "job_traveler",
    name: "Job Traveler (Route Card)",
    title: "JOB TRAVELER",
    subtitle: "ROUTE CARD",
    docCode: "SI-JT-001",
    primaryColor: "#BF0B1B",
    secondaryColor: "#F3D0D3",
    fontFamily: '"Inter", Arial, sans-serif',
    fontSize: "11px",
    headerConfig: {
      showLogo: true,
      website: "www.strategic-innovations.co.uk",
      companyAddress: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
      phone: "",
      showBankDetails: false,
      showLegalDetails: false,
    },
    infoFieldsConfig: {
      partyHeaderLabel: "JOB INFORMATION",
      orderHeaderLabel: "PRODUCTION DETAILS",
    },
    tableColumnsConfig: [
      { key: "seq", label: "SEQ", visible: true, width: "40px", align: "center" },
      { key: "operation", label: "OPERATION", visible: true, align: "left" },
      { key: "machine", label: "MACHINE", visible: true, width: "90px", align: "left" },
      { key: "estTime", label: "EST TIME", visible: true, width: "70px", align: "center" },
      { key: "operator", label: "OPERATOR", visible: true, width: "80px", align: "left" },
      { key: "signOff", label: "SIGN OFF", visible: true, width: "70px", align: "center" },
    ],
    totalsConfig: {
      subtotalLabel: "Total Cycle Time",
      discountLabel: "",
      taxLabel: "",
      shippingLabel: "",
      grandTotalLabel: "Total Planned Hours",
    },
    termsAndConditions: "This traveler must accompany the job batch throughout all production operations. Machinists must sign off completed operations before passing to next stage.",
    footerNotes: "Strategic Innovations Ltd. - All Rights Reserved",
    customCss: "",
  },

  despatch_note: {
    pdfType: "despatch_note",
    name: "Dispatch Note",
    title: "DISPATCH",
    subtitle: "NOTE",
    docCode: "SI-QC-039",
    primaryColor: "#BF0B1B",
    secondaryColor: "#F3D0D3",
    fontFamily: '"Inter", Arial, sans-serif',
    fontSize: "11px",
    headerConfig: {
      showLogo: true,
      website: "www.strategic-innovations.co.uk",
      companyAddress: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
      phone: "",
      showBankDetails: false,
      showLegalDetails: false,
    },
    infoFieldsConfig: {
      partyHeaderLabel: "CUSTOMER INFORMATION",
      orderHeaderLabel: "ORDER INFORMATION",
      podTitle: "RECEIVED BY / PROOF OF DELIVERY",
      printNameLabel: "Print Name:",
      signatureLabel: "Signature:",
      dateLabel: "Date:",
    },
    tableColumnsConfig: [
      { key: "index", label: "#", visible: true, width: "36px", align: "center" },
      { key: "product", label: "PRODUCT", visible: true, align: "left" },
      { key: "poLine", label: "PO LINE", visible: true, width: "75px", align: "center" },
      { key: "batchRef", label: "BATCH REF", visible: true, width: "85px", align: "center" },
      { key: "quantity", label: "QTY", visible: true, width: "55px", align: "center" },
      { key: "unit", label: "UNIT", visible: true, width: "55px", align: "center" },
    ],
    totalsConfig: {
      subtotalLabel: "Total Items Dispatched",
      discountLabel: "",
      taxLabel: "",
      shippingLabel: "",
      grandTotalLabel: "",
    },
    termsAndConditions: "All items listed above have been inspected, packed, and released for dispatch in accordance with Strategic Innovations Ltd quality management standards.",
    footerNotes: "Strategic Innovations Ltd. - All Rights Reserved",
    customCss: "",
  },
};

export class PdfTemplateService {
  private static repo = () => AppDataSource.getRepository(PdfTemplate);
  private static tableEnsured = false;

  private static async ensureTable(): Promise<void> {
    if (this.tableEnsured) return;
    try {
      await AppDataSource.query(`
        CREATE TABLE IF NOT EXISTS \`pdf_templates\` (
          \`id\` int NOT NULL AUTO_INCREMENT,
          \`pdfType\` varchar(64) NOT NULL,
          \`name\` varchar(128) NOT NULL,
          \`title\` varchar(128) NOT NULL DEFAULT '',
          \`subtitle\` varchar(255) NOT NULL DEFAULT '',
          \`docCode\` varchar(64) NOT NULL DEFAULT '',
          \`primaryColor\` varchar(32) NOT NULL DEFAULT '#BF0B1B',
          \`secondaryColor\` varchar(32) NOT NULL DEFAULT '#F3D0D3',
          \`fontFamily\` varchar(64) NOT NULL DEFAULT '"Inter", Arial, sans-serif',
          \`fontSize\` varchar(32) NOT NULL DEFAULT '11px',
          \`headerConfig\` json NULL,
          \`infoFieldsConfig\` json NULL,
          \`tableColumnsConfig\` json NULL,
          \`totalsConfig\` json NULL,
          \`termsAndConditions\` text NULL,
          \`footerNotes\` text NULL,
          \`customCss\` text NULL,
          \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
          UNIQUE INDEX \`IDX_pdf_templates_type\` (\`pdfType\`),
          PRIMARY KEY (\`id\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      this.tableEnsured = true;
    } catch {
      /* ignore */
    }
  }

  /**
   * Get template by type. Returns saved configuration or clean default.
   */
  static async getTemplate(type: PdfDocumentType): Promise<PdfTemplate> {
    await this.ensureTable();
    const defaultDef = DEFAULT_PDF_TEMPLATES[type] || DEFAULT_PDF_TEMPLATES.sales_order;
    try {
      const existing = await this.repo().findOne({ where: { pdfType: type } });
      if (!existing) {
        return {
          id: 0,
          ...defaultDef,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as PdfTemplate;
      }
      return {
        ...existing,
        title: existing.title || defaultDef.title,
        subtitle: existing.subtitle ?? defaultDef.subtitle,
        docCode: existing.docCode || defaultDef.docCode,
        primaryColor: existing.primaryColor || defaultDef.primaryColor,
        secondaryColor: existing.secondaryColor || defaultDef.secondaryColor,
        fontFamily: existing.fontFamily || defaultDef.fontFamily,
        fontSize: existing.fontSize || defaultDef.fontSize,
        headerConfig: (existing.headerConfig ? { ...defaultDef.headerConfig, ...existing.headerConfig } : defaultDef.headerConfig) ?? null,
        infoFieldsConfig: (existing.infoFieldsConfig ? { ...defaultDef.infoFieldsConfig, ...existing.infoFieldsConfig } : defaultDef.infoFieldsConfig) ?? null,
        tableColumnsConfig: (existing.tableColumnsConfig || defaultDef.tableColumnsConfig) ?? null,
        totalsConfig: (existing.totalsConfig ? { ...defaultDef.totalsConfig, ...existing.totalsConfig } : defaultDef.totalsConfig) ?? null,
        termsAndConditions: existing.termsAndConditions ?? defaultDef.termsAndConditions,
        footerNotes: existing.footerNotes ?? defaultDef.footerNotes,
      };
    } catch (err) {
      return {
        id: 0,
        ...defaultDef,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as PdfTemplate;
    }
  }

  /**
   * List all templates with summary data
   */
  static async getAllTemplates(): Promise<Array<{
    pdfType: PdfDocumentType;
    name: string;
    title: string;
    primaryColor: string;
    docCode: string;
    updatedAt: Date;
  }>> {
    await this.ensureTable();
    const types: PdfDocumentType[] = [
      "sales_order",
      "purchase_order",
      "quotation",
      "invoice",
      "job_traveler",
      "despatch_note",
    ];

    const result = [];
    for (const t of types) {
      const template = await this.getTemplate(t);
      result.push({
        pdfType: t,
        name: template.name,
        title: template.title + (template.subtitle ? ` ${template.subtitle}` : ""),
        primaryColor: template.primaryColor,
        docCode: template.docCode,
        updatedAt: template.updatedAt,
      });
    }
    return result;
  }

  /**
   * Save / update template configuration
   */
  static async updateTemplate(
    type: PdfDocumentType,
    updateData: Partial<PdfTemplate>
  ): Promise<PdfTemplate> {
    await this.ensureTable();
    const defaultDef = DEFAULT_PDF_TEMPLATES[type] || DEFAULT_PDF_TEMPLATES.sales_order;
    let existing = await this.repo().findOne({ where: { pdfType: type } });

    if (!existing) {
      existing = this.repo().create({
        ...defaultDef,
        pdfType: type,
      });
    }

    const { id, createdAt, updatedAt, pdfType, ...safeFields } = (updateData || {}) as any;

    Object.assign(existing, safeFields, {
      pdfType: type,
      updatedAt: new Date(),
    });

    return await this.repo().save(existing);
  }

  /**
   * Reset template to factory defaults
   */
  static async resetTemplate(type: PdfDocumentType): Promise<PdfTemplate> {
    await this.ensureTable();
    const defaultDef = DEFAULT_PDF_TEMPLATES[type] || DEFAULT_PDF_TEMPLATES.sales_order;
    const existing = await this.repo().findOne({ where: { pdfType: type } });

    if (existing) {
      await this.repo().remove(existing);
    }

    return {
      id: 0,
      ...defaultDef,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as PdfTemplate;
  }
}
