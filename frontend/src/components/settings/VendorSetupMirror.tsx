import "../customers/customer-profile.css";
import { ShieldCheck } from "lucide-react";
import { QuotationDesignProvider } from "../quotations/design/QuotationDesignProvider";
import { QuotationFileAttachmentsCard } from "../quotations/QuotationFileAttachmentsCard";
import { VendorDetailsCard } from "../vendors/VendorDetailsCard";
import { CustomerAddressesCard } from "../customers/CustomerAddressesCard";
import { CustomerContactsCard } from "../customers/CustomerContactsCard";
import { CustomerShippingAddressCard } from "../customers/CustomerShippingAddressCard";
import { TagGate, TagSetupProvider, type SetupApi } from "../workflow/TagGate";
import { ScreenTile } from "./QuotationSetupMirror";
import { SAMPLE_ADDRESSES, SAMPLE_CONTACTS, SAMPLE_PHONES } from "./CustomerSetupMirror";

const noop = () => undefined;

/** The real vendor cards with sample data; clicking a card or field picks it for tagging. */
export function VendorSetupMirror({ setup }: { setup: SetupApi }) {
  return (
    <TagSetupProvider entityType="vendor" setup={setup}>
      <QuotationDesignProvider>
        <form id="quotation-form" noValidate onSubmit={(e) => e.preventDefault()} className="rounded-2xl bg-[#F6F6F7] p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-5 min-w-0">
              <TagGate sectionKey="vendor_information" label="Details">
                <VendorDetailsCard
                  vendorName="Northern Metals Ltd"
                  phoneNumbers={SAMPLE_PHONES}
                  emailAddress="sales@northernmetals.example"
                  shippingMethod="Courier"
                  paymentTerms="30 days"
                  speciality="Bar stock"
                  leadTimeDays={10}
                  creditLimit={10000}
                  address="Unit 2, Mill Lane, Bolton"
                  status="Active"
                  notes="Call before collection."
                  vendorTags={[]}
                  allTags={[]}
                  onVendorNameChange={noop}
                  onPhoneNumbersChange={noop}
                  onEmailChange={noop}
                  onShippingMethodChange={noop}
                  onPaymentTermsChange={noop}
                  onSpecialityChange={noop}
                  onLeadTimeDaysChange={noop}
                  onCreditLimitChange={noop}
                  onAddressChange={noop}
                  onStatusChange={noop}
                  onNotesChange={noop}
                  onVendorTagsChange={noop}
                  onCreateTag={async (label) => ({ id: 0, label, color: "#64748b" })}
                />
              </TagGate>
              <TagGate sectionKey="vendor_nda" label="NDA / Supplier Assessment">
                <ScreenTile
                  icon={<ShieldCheck className="w-5 h-5 text-[#A00000]" />}
                  title="NDA / Supplier Assessment"
                  text="Send, resend, accept or reject the vendor's Supplier Assessment Form. Done once it is approved (only while NDAs are required)."
                />
              </TagGate>
              <TagGate sectionKey="vendor_attachments" label="File Attachments">
                <QuotationFileAttachmentsCard files={[{ name: "iso9001-certificate.pdf", size: 120000 }]} onFilesChange={noop} />
              </TagGate>
            </div>
            <div className="space-y-5 min-w-0">
              <TagGate sectionKey="vendor_billing_address" label="Billing Address">
                <CustomerAddressesCard addresses={SAMPLE_ADDRESSES} onChange={noop} />
              </TagGate>
              <TagGate sectionKey="vendor_contacts" label="Point of Contact">
                <CustomerContactsCard contacts={SAMPLE_CONTACTS} onChange={noop} />
              </TagGate>
              <TagGate sectionKey="vendor_shipping_address" label="Shipping Address">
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
