import { Layers, Mail, Workflow } from "lucide-react";
import { QuotationDesignProvider } from "../quotations/design/QuotationDesignProvider";
import { QuotationDetailsCard } from "../quotations/QuotationDetailsCard";
import { QuotationSummaryCard } from "../quotations/QuotationSummaryCard";
import { QuotationBillingInfoCard } from "../quotations/QuotationBillingInfoCard";
import { QuotationDeliverablesTimelineCard } from "../quotations/QuotationDeliverablesTimelineCard";
import { QuotationFileAttachmentsCard } from "../quotations/QuotationFileAttachmentsCard";
import { QuotationInternalNoteCard } from "../quotations/QuotationInternalNoteCard";
import { TagGate, TagSetupProvider, type SetupApi } from "../workflow/TagGate";
import type { QuotationLineItem } from "../../types/quotation.types";

const noop = () => undefined;

export const SAMPLE_ITEMS = [
  {
    key: "s1",
    item_title: "Bracket, machined",
    item_subtitle: "AL-6082 · Rev B",
    itemId: null,
    quantity: 50,
    price: 12.5,
    total: 625,
    is_subcontracted: false,
    vendor_id: null,
  },
  {
    key: "s2",
    item_title: "Shaft, turned",
    item_subtitle: "EN24T · Rev A",
    itemId: null,
    quantity: 20,
    price: 38,
    total: 760,
    is_subcontracted: false,
    vendor_id: null,
  },
] as unknown as QuotationLineItem[];

const today = new Date();
const iso = (days: number) => new Date(today.getTime() + days * 86400000).toISOString().slice(0, 10);

/**
 * The real quotation cards with sample data. The same TagGate / TagField wrappers the live
 * quotation uses become click targets here, so this always matches the real screen.
 */
export function QuotationSetupMirror({ setup }: { setup: SetupApi }) {
  return (
    <TagSetupProvider entityType="quotation" setup={setup}>
      <QuotationDesignProvider>
        {/* The quotation styles are scoped to form#quotation-form. This form never submits. */}
        <form
          id="quotation-form"
          noValidate
          onSubmit={(e) => e.preventDefault()}
          className="rounded-2xl bg-[#F6F6F7] p-4 sm:p-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-6 min-w-0">
              <TagGate sectionKey="quotation_information" label="Details">
                <QuotationDetailsCard
                  customer={{ id: 0, customerName: "Acme Engineering Ltd" }}
                  customerName="Acme Engineering Ltd"
                  customerPhone="01234 567890"
                  customerEmail="buyer@acme.example"
                  currencyCode="GBP"
                  paymentTerms="30 days"
                  status="Draft"
                  salesOwner="Sales owner"
                  priority="Medium"
                  rfq="RFQ-1042"
                  pointOfContact="Jo Bloggs"
                  onCustomerSelect={noop}
                  onPhoneChange={noop}
                  onEmailChange={noop}
                  onCurrencyChange={noop}
                  onPaymentTermsChange={noop}
                  onStatusChange={noop}
                  onSalesOwnerChange={noop}
                  onPriorityChange={noop}
                  onPointOfContactChange={noop}
                  onRfqChange={noop}
                />
              </TagGate>

              <TagGate sectionKey="quotation_items" label="Summary">
                <QuotationSummaryCard
                  items={SAMPLE_ITEMS}
                  currencyCode="GBP"
                  quotationStatus="Draft"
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
            </div>

            <div className="space-y-6 min-w-0">
              <TagGate sectionKey="quotation_billing" label="Billing Info">
                <QuotationBillingInfoCard
                  paymentTerms="30 days"
                  billingAddress="Unit 4, Riverside Park, Leeds LS1 1AA"
                  shippingMethod="Courier"
                  showRfq={false}
                />
              </TagGate>
              <TagGate sectionKey="timeline_commercial_terms" label="Deliverables Timeline">
                <QuotationDeliverablesTimelineCard
                  issueDate={iso(0)}
                  expiryDate={iso(30)}
                  lowPriorityDate={iso(21)}
                  moderatePriorityDate={iso(14)}
                  highPriorityDate={iso(7)}
                />
              </TagGate>
              <TagGate sectionKey="quotation_attachments" label="File Attachments">
                <QuotationFileAttachmentsCard files={[{ name: "drawing-rev-b.pdf", size: 248000 }]} onFilesChange={noop} />
              </TagGate>
              <TagGate sectionKey="quotation_notes" label="Internal Note">
                <QuotationInternalNoteCard note="Customer wants delivery before month end." onNoteChange={noop} />
              </TagGate>
            </div>
          </div>

          <p className="mt-8 mb-3 text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Other quotation screens
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <TagGate sectionKey="quotation_bom_routing" label="BOM & Routing">
              <ScreenTile
                icon={<Workflow className="w-5 h-5 text-[#A00000]" />}
                title="BOM & Routing"
                text="Opens from a line item. Bill of materials and routing for each item. Finished by “Mark done”."
              />
            </TagGate>
            <TagGate sectionKey="quotation_send" label="Email to customer">
              <ScreenTile
                icon={<Mail className="w-5 h-5 text-[#A00000]" />}
                title="Email to customer"
                text="The Email tab. Composing and sending the quotation. Finished when it is sent."
              />
            </TagGate>
          </div>
        </form>
      </QuotationDesignProvider>
    </TagSetupProvider>
  );
}

export function ScreenTile({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="q-quotation-card">
      <div className="flex items-start gap-3 p-5">
        <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center shrink-0">{icon}</div>
        <div>
          <h2 className="q-card-title">{title}</h2>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">{text}</p>
        </div>
        <Layers className="w-4 h-4 text-gray-300 ml-auto" />
      </div>
    </div>
  );
}
