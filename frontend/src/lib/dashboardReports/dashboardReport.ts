import { buildCustomerAnalyticsReport } from "./customerReport";
import { buildQuotationAnalyticsReport } from "./quotationReport";
import { buildSalesOrderAnalyticsReport } from "./salesOrderReport";
import { buildVendorAnalyticsReport } from "./vendorReport";
import { buildPurchaseOrderAnalyticsReport } from "./purchaseOrderReport";
import { buildRfqAnalyticsReport } from "./rfqReport";
import { buildGoodsReceiptAnalyticsReport } from "./goodsReceiptReport";
import { buildContractAnalyticsReport } from "./contractReport";
import { buildJobsAnalyticsReport } from "./jobsReport";
import { buildCalendarAnalyticsReport } from "./calendarReport";
import { buildMachineAnalyticsReport } from "./schedulingReport";
import { buildEmployeeAnalyticsReport } from "./employeeReport";
import { buildClockInAnalyticsReport } from "./clockInReport";
import type { DashboardReport } from "./types";

const MONTHS_UPPER = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function pad2(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}

/**
 * Loads all 13 operations, sales, procurement, and workforce analytics sections
 * and bundles them into a master multi-section report for the main /dashboard path.
 */
export async function buildMainDashboardReport(): Promise<DashboardReport> {
  const [
    customer,
    quotation,
    salesOrder,
    vendor,
    purchaseOrder,
    rfq,
    goodsReceipt,
    contract,
    jobs,
    calendar,
    machine,
    employee,
    clockIn,
  ] = await Promise.all([
    buildCustomerAnalyticsReport(),
    buildQuotationAnalyticsReport(),
    buildSalesOrderAnalyticsReport(),
    buildVendorAnalyticsReport(),
    buildPurchaseOrderAnalyticsReport(),
    buildRfqAnalyticsReport(),
    buildGoodsReceiptAnalyticsReport(),
    buildContractAnalyticsReport(),
    buildJobsAnalyticsReport(),
    buildCalendarAnalyticsReport(),
    buildMachineAnalyticsReport(),
    buildEmployeeAnalyticsReport(),
    buildClockInAnalyticsReport(),
  ]);

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const endDay = new Date(currentYear, currentMonthIdx + 1, 0).getDate();
  const periodLabel = `01 ${MONTHS_UPPER[currentMonthIdx]} – ${pad2(endDay)} ${MONTHS_UPPER[currentMonthIdx]} ${currentYear}`;
  const stamp = `${currentYear}-${pad2(currentMonthIdx + 1)}`;

  return {
    id: "dashboard",
    title: "REPORT",
    subtitle: "customer, sales, acquisition, activity & revenue overview",
    periodLabel,
    fileName: `Dashboard-Analytics-${stamp}.pdf`,
    reportType: "STRATEGIC INNOVATIONS REPORT",
    glance: [],
    sectionTitle: "EXECUTIVE SUMMARY",
    sectionSubtitle: "Comprehensive report covering all operations across the organization",
    cards: [],
    sections: [
      customer,
      quotation,
      salesOrder,
      vendor,
      purchaseOrder,
      rfq,
      goodsReceipt,
      contract,
      jobs,
      calendar,
      machine,
      clockIn,
      employee,
    ],
  };
}
