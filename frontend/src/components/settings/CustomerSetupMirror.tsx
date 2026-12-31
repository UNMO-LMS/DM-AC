import "../customers/customer-profile.css";
import { QuotationDesignProvider } from "../quotations/design/QuotationDesignProvider";
import { QuotationFileAttachmentsCard } from "../quotations/QuotationFileAttachmentsCard";
import { CustomerDetailsCard } from "../customers/CustomerDetailsCard";
import { CustomerAddressesCard } from "../customers/CustomerAddressesCard";
import { CustomerContactsCard } from "../customers/CustomerContactsCard";
import { CustomerShippingAddressCard } from "../customers/CustomerShippingAddressCard";
import type { CustomerAddressRecord, CustomerContactRecord, CustomerPhoneRecord } from "../../lib/customerProfileUtils";
import { TagGate, TagSetupProvider, type SetupApi } from "../workflow/TagGate";

const noop = () => undefined;

export const SAMPLE_PHONES: CustomerPhoneRecord[] = [{ id: "p1", label: "Main", number: "+44 161 555 0100", isPrimary: true }];

export const SAMPLE_ADDRESSES: CustomerAddressRecord[] = [
  { id: "a1", addressName: "Head Office", address1: "Unit 4, Riverside Park", address2: "Manchester M1 2AB", primaryBilling: true, primaryShipping: false },
  { id: "a2", addressName: "Goods In", address1: "Bay 3, Mill Lane", address2: "Bolton BL1 4QR", primaryBilling: false, primaryShipping: true },
];

export const SAMPLE_CONTACTS: CustomerContactRecord[] = [
  { id: "c1", fullName: "Sam Lee", role: "Buyer", phoneNumber: "+44 161 555 0101", email: "sam@example.com", isPrimary: true },
];

/** The real customer cards with sample data; clicking a card or field picks it for tagging. */
export function CustomerSetupMirror({ setup }: { setup: SetupApi }) {
  return (
    <TagSetupProvider entityType="customer" setup={setup}>
      <QuotationDesignProvider>
        <form id="quotation-form" noValidate onSubmit={(e) => e.preventDefault()} className="rounded-2xl bg-[#F6F6F7] p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-5 min-w-0">
              <TagGate sectionKey="customer_information" label="Details">
                <CustomerDetailsCard
                  customerName="Riverside Engineering Ltd"
                  customerTier="Gold"
                  phoneNumbers={SAMPLE_PHONES}
                  emailAddress="orders@riverside.example"
                  industry="RIV"
                  currencyCode="GBP"
                  creditLimit={5000}
                  paymentTerms="Net 30 Days"
                  shippingMethod="Courier"
                  status="Active"
                  notes="Deliveries before noon."
                  onCustomerNameChange={noop}
                  onCustomerTierChange={noop}
                  onPhoneNumbersChange={noop}
                  onEmailChange={noop}
                  onIndustryChange={noop}
                  onCurrencyChange={noop}
                  onCreditLimitChange={noop}
                  onPaymentTermsChange={noop}
                  onShippingMethodChange={noop}
                  onStatusChange={noop}
                  onNotesChange={noop}
                />
              </TagGate>
              <TagGate sectionKey="customer_attachments" label="File Attachments">
                <QuotationFileAttachmentsCard files={[{ name: "credit-application.pdf", size: 84000 }]} onFilesChange={noop} />
              </TagGate>
            </div>
            <div className="space-y-5 min-w-0">
              <TagGate sectionKey="customer_billing_address" label="Billing Address">
                <CustomerAddressesCard addresses={SAMPLE_ADDRESSES} onChange={noop} />
              </TagGate>
              <TagGate sectionKey="point_of_contact" label="Point of Contact">
                <CustomerContactsCard contacts={SAMPLE_CONTACTS} onChange={noop} />
              </TagGate>
              <TagGate sectionKey="customer_shipping_address" label="Shipping Address">
                <CustomerShippingAddressCard
                  addresses={SAMPLE_ADDRESSES}
                  sameAsBilling={false}
                  shippingAddressText="Bay 3, Mill Lane, Bolton BL1 4QR"
                  billingAddressText="Unit 4, Riverside Park, Manchester M1 2AB"
                  onSameAsBillingChange={noop}
                  onShippingAddressTextChange={noop}
                  onAddressesChange={noop}
                />
              </TagGate>
            </div>
          </div>
        </form>
      </QuotationDesignProvider>
    </TagSetupProvider>
  );
}
