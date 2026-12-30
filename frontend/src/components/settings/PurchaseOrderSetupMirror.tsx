import { PackageCheck } from "lucide-react";
import { QuotationDesignProvider } from "../quotations/design/QuotationDesignProvider";
import { QuotationFileAttachmentsCard } from "../quotations/QuotationFileAttachmentsCard";
import { QuotationInternalNoteCard } from "../quotations/QuotationInternalNoteCard";
import { PurchaseOrderDetailsCard } from "../purchaseOrders/PurchaseOrderDetailsCard";
import { PurchaseOrderSummaryCard } from "../purchaseOrders/PurchaseOrderSummaryCard";
import { PurchaseOrderRequiredDocsCard } from "../purchaseOrders/PurchaseOrderRequiredDocsCard";
import { PurchaseOrderBillingInfoCard } from "../purchaseOrders/PurchaseOrderBillingInfoCard";
import type { PurchaseOrderItemDto } from "../../types/purchaseOrder.types";
import { TagGate, TagSetupProvider, type SetupApi } from "../workflow/TagGate";
import { ScreenTile } from "./QuotationSetupMirror";

const noop = () => undefined;

const SAMPLE_LINES: PurchaseOrderItemDto[] = [
  { itemNumber: "AL-6082", itemDescription: "Aluminium bar 6082, 50mm", unitPrice: 18.5, orderQuantity: 20, pieces: 20, subtotal: 370 },
  { itemNumber: "FX-M8", itemDescription: "M8 cap screws (box of 100)", unitPrice: 9.2, orderQuantity: 5, pieces: 5, subtotal: 46 },
];

/** The real purchase order cards with sample data; clicking a card or field picks it for tagging. */
export function PurchaseOrderSetupMirror({ setup }: { setup: SetupApi }) {
  return (
    <TagSetupProvider entityType="purchase_order" setup={setup}>
      <QuotationDesignProvider>
        <form id="quotation-form" noValidate onSubmit={(e) => e.preventDefault()} className="rounded-2xl bg-[#F6F6F7] p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-6 min-w-0">
              <TagGate sectionKey="po_information" label="Details">
                <PurchaseOrderDetailsCard
                  vendorName="Northern Metals Ltd"
                  vendorPhone="0161 555 0100"
                  vendorEmail="sales@northernmetals.example"
                  quoteRef="Q-88120"
                  currencyCode="GBP"
                  poType="Standard"
                  status="Draft"
                  poNumber="PO-0201"
                  priority="Medium"
                  raisedBy="Buyer"
                  pointOfContact="Sam Lee"
                  vendorSpecialty="Bar stock"
                  onPhoneChange={noop}
                  onEmailChange={noop}
                  onQuoteRefChange={noop}
                  onCurrencyChange={noop}
                  onPoTypeChange={noop}
                  onStatusChange={noop}
                  onPriorityChange={noop}
                  onPointOfContactChange={noop}
                  onVendorSpecialtyChange={noop}
                />
              </TagGate>
              <TagGate sectionKey="po_items" label="Summary">
                <PurchaseOrderSummaryCard items={SAMPLE_LINES} currencyCode="GBP" itemsSubtotal={416} taxAmount={83.2} grandTotal={499.2} />
              </TagGate>
              <TagGate sectionKey="po_required_docs" label="Required Documentation">
                <PurchaseOrderRequiredDocsCard defaultCollapsed={false} requiredDocumentation={["Material certificate"]} onChange={noop} />
              </TagGate>
            </div>
            <div className="space-y-4 min-w-0">
              <TagGate sectionKey="po_billing" label="Billing Info">
                <PurchaseOrderBillingInfoCard
                  defaultCollapsed={false}
                  paymentTerms="30 days"
                  shippingMethod="Courier"
                  createdDate="2026-12-28"
                  leadTimeDays="10"
                  vendorAddress="Unit 2, Mill Lane, Bolton"
                  shipTo="Goods In, Unit 4, Riverside Park"
                  billTo="Accounts, Unit 4, Riverside Park"
                  onPaymentTermsChange={noop}
                  onShippingMethodChange={noop}
                  onCreatedDateChange={noop}
                  onLeadTimeDaysChange={noop}
                  onVendorAddressChange={noop}
                  onShipToChange={noop}
                  onBillToChange={noop}
                />
              </TagGate>
              <TagGate sectionKey="po_receiving" label="Goods Receive">
                <ScreenTile
                  icon={<PackageCheck className="w-5 h-5 text-[#A00000]" />}
                  title="Goods Receive (GRN)"
                  text="Create GRNs as goods arrive. Starts once the PO is Ordered; finished when every line is received."
                />
              </TagGate>
              <TagGate sectionKey="po_attachments" label="File Attachments">
                <QuotationFileAttachmentsCard files={[{ name: "vendor-quote-88120.pdf", size: 98000 }]} onFilesChange={noop} />
              </TagGate>
              <TagGate sectionKey="po_notes" label="Internal Note">
                <QuotationInternalNoteCard note="Deliver to Goods In before 2pm." onNoteChange={noop} />
              </TagGate>
            </div>
          </div>
        </form>
      </QuotationDesignProvider>
    </TagSetupProvider>
  );
}
