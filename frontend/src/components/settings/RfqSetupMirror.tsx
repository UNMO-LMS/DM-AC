import { ListChecks, Mail, Users } from "lucide-react";
import { QuotationDesignProvider } from "../quotations/design/QuotationDesignProvider";
import { QuotationTextField } from "../quotations/design/QuotationTextField";
import { QDatePicker } from "../quotations/design/QDatePicker";
import { QuotationFieldSelect } from "../quotations/QuotationFieldSelect";
import { QuotationFileAttachmentsCard } from "../quotations/QuotationFileAttachmentsCard";
import { QuotationInternalNoteCard } from "../quotations/QuotationInternalNoteCard";
import { TagField, TagGate, TagSetupProvider, type SetupApi } from "../workflow/TagGate";
import { ScreenTile } from "./QuotationSetupMirror";

const noop = () => undefined;

/** The RFQ screen with sample data; clicking a card or field picks it for tagging. */
export function RfqSetupMirror({ setup }: { setup: SetupApi }) {
  return (
    <TagSetupProvider entityType="rfq" setup={setup}>
      <QuotationDesignProvider>
        <form id="quotation-form" noValidate onSubmit={(e) => e.preventDefault()} className="rounded-2xl bg-[#F6F6F7] p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-6 min-w-0">
              <TagGate sectionKey="rfq_details" label="Details">
                <div className="q-quotation-card">
                  <div className="q-quotation-card__header">
                    <h2 className="q-card-title">Details</h2>
                  </div>
                  <div className="q-quotation-card__body">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
                      <div className="space-y-[9px]">
                        <TagField sectionKey="rfq_details" fieldKey="rfq_type" label="RFQ Type">
                          <QuotationFieldSelect
                            label="RFQ Type"
                            value="item"
                            options={[
                              { value: "item", label: "Item (Make)" },
                              { value: "inventory", label: "Inventory" },
                            ]}
                            onChange={noop}
                          />
                        </TagField>
                        <TagField sectionKey="rfq_details" fieldKey="due_date" label="Due Date">
                          <QDatePicker label="Due Date" value="2027-01-15" onChange={noop} />
                        </TagField>
                      </div>
                      <div className="space-y-[9px]">
                        <QuotationTextField id="rfq-mirror-number" label="RFQ Number" value="RFQ-0042" locked />
                        <TagField sectionKey="rfq_details" fieldKey="status" label="Status">
                          <QuotationFieldSelect
                            label="Status"
                            statusField
                            value="Draft"
                            options={[
                              { value: "Draft", label: "Draft" },
                              { value: "Sent", label: "Sent" },
                              { value: "Answered", label: "Answered" },
                              { value: "Closed", label: "Closed" },
                            ]}
                            onChange={noop}
                          />
                        </TagField>
                      </div>
                    </div>
                  </div>
                </div>
              </TagGate>
              <TagGate sectionKey="rfq_items" label="Summary">
                <ScreenTile
                  icon={<ListChecks className="w-5 h-5 text-[#A00000]" />}
                  title="Summary (items)"
                  text="The items asked for on this RFQ: adding, editing and removing items and their drawings."
                />
              </TagGate>
            </div>
            <div className="space-y-6 min-w-0">
              <TagGate sectionKey="rfq_vendors" label="Vendors">
                <ScreenTile
                  icon={<Users className="w-5 h-5 text-[#A00000]" />}
                  title="Vendors (BCC)"
                  text="Which vendors receive the RFQ: picking and removing vendors."
                />
              </TagGate>
              <TagGate sectionKey="rfq_attachments" label="File Attachments">
                <QuotationFileAttachmentsCard files={[{ name: "bracket-drawing-rev-b.pdf", size: 210000 }]} onFilesChange={noop} />
              </TagGate>
              <TagGate sectionKey="rfq_notes" label="Internal Notes">
                <QuotationInternalNoteCard note="Ask for 2-week lead time." onNoteChange={noop} />
              </TagGate>
              <TagGate sectionKey="rfq_email" label="Email RFQ">
                <ScreenTile
                  icon={<Mail className="w-5 h-5 text-[#A00000]" />}
                  title="Email RFQ"
                  text="Writing the email and sending (or resending) the RFQ to the vendors. Done once the RFQ is sent."
                />
              </TagGate>
            </div>
          </div>
        </form>
      </QuotationDesignProvider>
    </TagSetupProvider>
  );
}
