import { ClipboardCheck, Factory, Truck } from "lucide-react";
import { QuotationDesignProvider } from "../quotations/design/QuotationDesignProvider";
import { QuotationDetailsCard } from "../quotations/QuotationDetailsCard";
import { QuotationSummaryCard } from "../quotations/QuotationSummaryCard";
import { QuotationBillingInfoCard } from "../quotations/QuotationBillingInfoCard";
import { QuotationFileAttachmentsCard } from "../quotations/QuotationFileAttachmentsCard";
import { QuotationInternalNoteCard } from "../quotations/QuotationInternalNoteCard";
import { SalesOrderSummaryCard } from "../salesOrders/SalesOrderSummaryCard";
import { TagGate, TagSetupProvider, type SetupApi, type TargetMapper } from "../workflow/TagGate";
import { SAMPLE_ITEMS, ScreenTile } from "./QuotationSetupMirror";

const noop = () => undefined;

/** Same mapping the live sales order uses for the shared quotation cards. */
const SECTION_FOR: Record<string, string | null> = {
  quotation_information: "sales_order_information",
  quotation_items: "sales_order_items",
  quotation_billing: "sales_order_billing",
  quotation_attachments: "sales_order_attachments",
  quotation_notes: "sales_order_notes",
  quotation_bom_routing: "sales_order_items",
  timeline_commercial_terms: null,
  quotation_send: null,
};
const mapTarget: TargetMapper = (sectionKey, fieldKey) => {
  if (!(sectionKey in SECTION_FOR)) return [sectionKey, fieldKey];
  const to = SECTION_FOR[sectionKey];
  return to ? [to, fieldKey] : null;
};

/** The real sales order cards with sample data; clicking a card or field picks it for tagging. */
export function SalesOrderSetupMirror({ setup }: { setup: SetupApi }) {
  return (
    <TagSetupProvider entityType="sales_order" setup={setup} mapTarget={mapTarget}>
      <QuotationDesignProvider>
        <form id="quotation-form" noValidate onSubmit={(e) => e.preventDefault()} className="rounded-2xl bg-[#F6F6F7] p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-6 min-w-0">
              <TagGate sectionKey="sales_order_information" label="Details">
                <QuotationDetailsCard
                  customer={{ id: 0, customerName: "Acme Engineering Ltd" }}
                  customerName="Acme Engineering Ltd"
                  customerPhone="01234 567890"
                  customerEmail="buyer@acme.example"
                  currencyCode="GBP"
                  paymentTerms="30 days"
                  status="Pending"
                  salesOwner="Sales owner"
                  priority="Medium"
                  pointOfContact="Jo Bloggs"
                  detailsVariant="sales_order"
                  customerPo="PO-55120"
                  onCustomerSelect={noop}
                  onPhoneChange={noop}
                  onEmailChange={noop}
                  onCurrencyChange={noop}
                  onPaymentTermsChange={noop}
                  onStatusChange={noop}
                  onSalesOwnerChange={noop}
                  onPriorityChange={noop}
                  onPointOfContactChange={noop}
                  onCustomerPoChange={noop}
                />
              </TagGate>

              <SalesOrderSummaryCard
                jobsSlot={
                  <TagGate sectionKey="sales_order_jobs" label="Jobs">
                    <ScreenTile
                      icon={<Factory className="w-5 h-5 text-[#A00000]" />}
                      title="Jobs"
                      text="Create jobs or reserve finished-goods stock for each line. Finished when every line is covered."
                    />
                  </TagGate>
                }
              >
                <TagGate sectionKey="sales_order_items" label="Summary">
                  <QuotationSummaryCard
                    items={SAMPLE_ITEMS}
                    currencyCode="GBP"
                    quotationStatus="Pending"
                    discountEnabled
                    discountType="percent"
                    discountValue={5}
                    discountAmount={69.25}
                    certificationCharge={25}
                    shippingCost={40}
                    includeTax
                    onOpenCreateItem={noop}
                    onOpenCreateManualItem={noop}
                    onOpenCreateSubcontract={noop}
                    onRemoveItem={noop}
                  />
                </TagGate>
              </SalesOrderSummaryCard>
            </div>

            <div className="space-y-6 min-w-0">
              <TagGate sectionKey="sales_order_billing" label="Billing Info">
                <QuotationBillingInfoCard
                  paymentTerms="30 days"
                  billingAddress="Unit 4, Riverside Park, Leeds LS1 1AA"
                  shippingMethod="Courier"
                  showRfq={false}
                />
              </TagGate>
              <TagGate sectionKey="sales_order_attachments" label="File Attachments">
                <QuotationFileAttachmentsCard files={[{ name: "customer-po-55120.pdf", size: 132000 }]} onFilesChange={noop} />
              </TagGate>
              <TagGate sectionKey="sales_order_notes" label="Internal Note">
                <QuotationInternalNoteCard note="Ship complete only." onNoteChange={noop} />
              </TagGate>
            </div>
          </div>

          <p className="mt-8 mb-3 text-[11px] font-bold uppercase tracking-wider text-gray-400">Shipping</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <TagGate sectionKey="sales_order_despatch" label="Despatch Notes">
              <ScreenTile
                icon={<Truck className="w-5 h-5 text-[#A00000]" />}
                title="Despatch Notes"
                text="The “+ Dispatch Note” button in Associated Records. Finished when the whole order has shipped."
              />
            </TagGate>
            <TagGate sectionKey="sales_order_coc" label="Certificates of Conformity">
              <ScreenTile
                icon={<ClipboardCheck className="w-5 h-5 text-[#A00000]" />}
                title="Certificates of Conformity"
                text="The “+ CoC” button. Starts once a despatch note exists; finished when every despatch note has its CoC."
              />
            </TagGate>
          </div>
        </form>
      </QuotationDesignProvider>
    </TagSetupProvider>
  );
}
