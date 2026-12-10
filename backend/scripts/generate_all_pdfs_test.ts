import path from "path";
import fs from "fs";
import {
  generateQuotationPDF,
  generateSalesOrderPDF,
  generatePurchaseOrderPDF,
  QuotationData,
  SalesOrderData,
  PurchaseOrderData,
} from "../src/utils/pdfGenerator";

async function run() {
  const outDir = path.resolve(__dirname, "../output");
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  console.log("Generating sample Quotation PDF with complex POC data...");
  const quotationData: QuotationData = {
    quotationNumber: "QT-78708",
    customer: "Test Customer",
    contactName: '[{"fullName":"Muhammad Tabin Noor","phone":"","email":"tabinnoor2@gmail.com"},{"fullName":"Test contact","phone":"","email":"testcontact@gmail.com"}]',
    customerEmail: "test@gmail.com",
    customerPhone: "1234567898765",
    customerPO: "-",
    salesPerson: "director",
    issuedDate: "25/06/2026",
    validUntil: "-",
    shipTo: "House#380/A, Lane 4A, Park Lane, Gulistan Colony",
    billingAddress: "House#380/A, Lane 4A, Park Lane",
    paymentTerms: "ewf",
    leadTime: "Upon agreement",
    exclusions: "None",
    notes: "-",
    status: "Sent",
    subtotal: 939.00,
    tax: 192.80,
    total: 1031.80,
    items: [
      {
        name: "HYD-FOP-012",
        description: "FIBRE OPTIC INSERT BODY",
        price: 3.13,
        quantity: 300,
        unit: "pcs",
        subtotal: 939.00,
      },
    ],
  };
  const quotationBuf = await generateQuotationPDF(quotationData);
  const quotationPath = path.join(outDir, "Test-Quotation-QT-78708.pdf");
  fs.writeFileSync(quotationPath, quotationBuf);
  console.log("Wrote Quotation PDF to:", quotationPath);

  console.log("Generating sample Order Acknowledgement (Sales Order) PDF...");
  const salesOrderData: SalesOrderData = {
    salesOrderNumber: "SO-11047",
    customer: "Access XL Limited",
    contactName: "Scott Nicoll",
    customerEmail: "Scott.Nicoll@xlg.co.uk",
    customerPhone: "01307 495100 / 01307 495102",
    customerPO: "5767172",
    salesPerson: "Fahad Mughal",
    issuedDate: "25/06/2026",
    dueDate: "25/06/2026",
    shipTo: "Unit 4-5 Orchardbank, Forfar, Angus, DD8 1TD",
    billingAddress: "Access XL Limited, Unit 4, Orchardbank Industrial Estate, Forfar, DD8 1TD",
    paymentTerms: "TBC",
    shippingMethod: "TBC",
    leadTime: "-",
    exclusions: "None",
    details: "-",
    notes: "-",
    status: "Confirmed",
    subtotal: 164.00,
    tax: 32.80,
    total: 196.80,
    items: [
      {
        name: "ACC-2169",
        description: "RNR BEARING SPINDLE",
        price: 3.28,
        quantity: 50,
        unit: "pcs",
        subtotal: 164.00,
      },
    ],
  };
  const soBuf = await generateSalesOrderPDF(salesOrderData);
  const soPath = path.join(outDir, "Test-OrderAcknowledgement-SO-11047.pdf");
  fs.writeFileSync(soPath, soBuf);
  console.log("Wrote Sales Order PDF to:", soPath);

  console.log("Generating sample Purchase Order PDF...");
  const purchaseOrderData: PurchaseOrderData = {
    poNumber: "PO#10238",
    vendor: "Cutwel Ltd",
    contactName: "Jessica Dickens",
    vendorEmail: "sales@cutwel.net",
    vendorPhone: "01924 869510",
    poType: "Standard",
    issuedDate: "21/07/2026",
    dueDate: "21/07/2026",
    quoteRef: "Q5171609",
    shipTo: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
    billingAddress: "63 Myrekirk Road, Gourdie Industrial Estate, Dundee DD2 4WB",
    paymentTerms: "30 Days Net EOM",
    invoiceTo: "accounts@strategic-innovations.co.uk",
    notes: "None",
    status: "Sent",
    subtotal: 88.32,
    tax: 17.66,
    total: 105.98,
    requiredDocumentation: [
      "certificate_of_conformity",
      "dimensional_inspection",
      "mill_test_certificate",
      "supplied_qty_100",
      "non_destructive_exam",
      "batch_sample_10pcs",
      "mechanical_test_results",
    ],
    items: [
      {
        name: "D271",
        description: "SRDCN2525-M08 Turning Tool 0 Degree Solid Steel Shank - Screw Clamp 25mm x 25mm, 150mm Long SRDCN for RCMT08 inserts Taegutec",
        dueDate: "22/07/2026",
        price: 48.69,
        quantity: 1,
        unit: "pcs",
        subtotal: 36.52,
      },
      {
        name: "1-02-053133",
        description: "RCGT0803M0-AK PC8110 Turning Insert, S12 Medium Exotics Grade, High Positive Chipbreaker, Round (button shaped) 4mm Radius Korloy - PVD coated",
        dueDate: "22/07/2026",
        price: 10.39,
        quantity: 5,
        unit: "pcs",
        subtotal: 51.80,
      },
    ],
  };
  const poBuf = await generatePurchaseOrderPDF(purchaseOrderData);
  const poPath = path.join(outDir, "Test-PurchaseOrder-PO10238.pdf");
  fs.writeFileSync(poPath, poBuf);
  console.log("Wrote Purchase Order PDF to:", poPath);

  console.log("All sample PDFs generated successfully!");
}

run().catch((err) => {
  console.error("Error generating test PDFs:", err);
  process.exit(1);
});
