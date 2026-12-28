import React from "react";
import { Loader2, Plus } from "lucide-react";
import { QuotationDesignContext } from "./design/designContext";
import { ShinyButton } from "../ui/shiny-button";
import {
  FormAutosaveInline,
  type FormAutosaveInlineState,
} from "../ui/FormAutosaveInline";

export type QuotationTab = "details" | "history" | "email" | "preview";

interface Props {
  quotationNumber?: string;
  isEdit?: boolean;
  activeTab: QuotationTab;
  onTabChange: (tab: QuotationTab) => void;
  saveState?: FormAutosaveInlineState;
  createActionLabel?: string;
  /** Defaults to quotation-form; set sales-order-form on SO. */
  formId?: string;
  /** Defaults to Create/Edit Quotation-style titles from quotationNumber. */
  createTitle?: string;
  createSubtitle?: string;
  editSubtitle?: React.ReactNode;
  lastModifiedBy?: string;
  lastModifiedDateLabel?: string;
  saving?: boolean;
  disabled?: boolean;
  /** Optional custom tab list (defaults to Details, History, Email, Preview). */
  tabs?: { key: QuotationTab; label: string }[];
  /** Optional badge rendered inline next to the page title. */
  titleBadge?: React.ReactNode;
  /** Optional trailing action button rendered next to the tabs in edit mode. */
  editAction?: React.ReactNode;
}

export const QuotationHeaderTabs: React.FC<Props> = ({
  quotationNumber,
  isEdit,
  activeTab,
  onTabChange,
  saveState = "saved",
  createActionLabel = "Create Quotation",
  formId = "quotation-form",
  createTitle,
  createSubtitle,
  editSubtitle,
  lastModifiedBy,
  lastModifiedDateLabel,
  saving = false,
  disabled = false,
  tabs: customTabs,
  titleBadge,
  editAction,
}) => {
  const title = isEdit
    ? quotationNumber || createTitle || "QT-00121"
    : createTitle || "Create Quotation";
  const subtitle = createSubtitle || "Fill in details to create a new quotation";

  const designOn = React.useContext(QuotationDesignContext);
  const hideHint = designOn && !isEdit;
  const modifiedName = lastModifiedBy?.trim() || "—";
  const modifiedDate = lastModifiedDateLabel?.trim() || "—";

  const tabs: { key: QuotationTab; label: string }[] = customTabs ?? [
    { key: "details", label: "Details" },
    { key: "history", label: "History" },
    { key: "email", label: "Email" },
    { key: "preview", label: "Preview" },
  ];

  const navEl = (
    <nav
      className="flex items-center gap-3 sm:gap-4 h-9 justify-start sm:justify-end overflow-x-auto max-w-full pb-0.5 sm:pb-0 scrollbar-none"
      aria-label="Quotation Sections"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onTabChange(tab.key)}
            className={`q-tab transition-colors relative cursor-pointer whitespace-nowrap shrink-0 ${
              isActive ? "q-tab--active" : "q-tab--inactive pb-1"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="sticky top-0 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[#e2e8f0] bg-[#F8FAFC]/95 backdrop-blur-sm">
      <div>
        {titleBadge ? (
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="q-page-title">{title}</h1>
            {titleBadge}
          </div>
        ) : (
          <h1 className="q-page-title">{title}</h1>
        )}
        {hideHint ? null : (<p className="q-page-subtitle mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5">
          {isEdit ? (
            editSubtitle !== undefined ? (
              editSubtitle
            ) : (
              <>
                <span>
                  Last modified by <span className="q-page-subtitle-em">{modifiedName}</span> on{" "}
                  {modifiedDate}
                </span>
                <span aria-hidden>·</span>
                <FormAutosaveInline saveState={saveState} quotationStyle />
              </>
            )
          ) : (
            <>
              <span>{subtitle}</span>
              <span className="hidden sm:inline text-[#94a3b8]" aria-hidden>
                ·
              </span>
              <span className="w-full sm:w-auto text-[12px] font-normal text-[#64748b] leading-4">
                Click{" "}
                <span className="font-medium text-[#334155]">{createActionLabel}</span> once — then
                fields autosave.
              </span>
            </>
          )}
        </p>)}
      </div>

      {isEdit ? (
        editAction ? (
          <div className="flex items-center gap-3 sm:gap-4 flex-wrap justify-start sm:justify-end">
            {navEl}
            {editAction}
          </div>
        ) : (
          navEl
        )
      ) : (
        <div className="flex items-center justify-start sm:justify-end w-full sm:w-auto">
          {designOn ? (
            <ShinyButton
              type="submit"
              form={formId}
              disabled={disabled}
              loading={saving}
              className="w-full sm:w-auto"
            >
              {createActionLabel}
            </ShinyButton>
          ) : (
            <button
              type="submit"
              form={formId}
              disabled={disabled || saving}
              className="group q-create-btn w-full sm:w-auto min-h-[38px] px-6 py-2 text-xs font-bold text-white bg-[#8B0000] hover:bg-[#730000] rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-5 h-5 transition-transform duration-500 group-hover:rotate-180 group-hover:scale-110" strokeWidth={3} />}
              <span>{createActionLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
