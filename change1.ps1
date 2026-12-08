# change2.ps1 - Quotation form: one consistent field system (Ant Design)
# Step 1/4  theme tokens (font 15 / label 13 / hint 12, control 48px, one border + focus colour)
# Step 2/4  shared QField + antd Select / Customer search (same label, size, arrow icon)
# Step 3/4  Details + Billing cards use the shared fields (Sales Order form unchanged)
# Step 4/4  bridge CSS so cards not yet migrated use the same type scale
# Run from Code2:  powershell -ExecutionPolicy Bypass -File .\change2.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$q = Join-Path $root "frontend/src/components/quotations"
if (-not (Test-Path (Join-Path $q "design/QuotationFlow.tsx"))) { throw "Code2 folder se chalao." }

$bk = Join-Path $root ("_backup/change2-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
New-Item -ItemType Directory -Force -Path $bk | Out-Null
function Save($rel, $text) {
  $path = Join-Path $q $rel
  if (Test-Path $path) {
    $dest = Join-Path $bk $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item $path $dest
  }
  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
  [IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8)
}

Write-Host "Step 1/4: design/tokens.ts (theme)" -ForegroundColor Cyan
Save "design/tokens.ts" @'
import type { ThemeConfig } from "antd";

/** Single source of truth for the quotation design. */
export const tokens = {
  color: {
    primary: "#A00000",
    primarySoft: "#FDF0F0",
    bg: "#F8FAFC",
    surface: "#FFFFFF",
    border: "#CBD5E1",
    borderHover: "#94A3B8",
    text: "#0F172A",
    textMuted: "#475569",
    placeholder: "#64748B",
    disabledBg: "#F1F5F9",
    error: "#DC2626",
  },
  radius: { sm: 8, md: 10, lg: 14 },
  space: { sm: 8, md: 16, lg: 24 },
  font: "Inter, sans-serif",
  /** One size for every control: label 13, value 15, hint 12. */
  size: { control: 48, value: 15, label: 13, hint: 12, option: 40 },
} as const;

export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: tokens.color.primary,
    colorError: tokens.color.error,
    colorBgLayout: tokens.color.bg,
    colorBgContainer: tokens.color.surface,
    colorBorder: tokens.color.border,
    colorText: tokens.color.text,
    colorTextSecondary: tokens.color.textMuted,
    colorTextPlaceholder: tokens.color.placeholder,
    colorBgContainerDisabled: tokens.color.disabledBg,
    colorTextDisabled: tokens.color.textMuted,
    borderRadius: tokens.radius.md,
    fontFamily: tokens.font,
    fontSize: tokens.size.value,
    controlHeight: tokens.size.control,
    controlHeightLG: tokens.size.control,
    controlOutlineWidth: 3,
  },
  components: {
    Input: {
      paddingInline: 14,
      hoverBorderColor: tokens.color.borderHover,
      activeBorderColor: tokens.color.primary,
      activeShadow: "0 0 0 3px rgba(160, 0, 0, 0.12)",
    },
    Select: {
      optionHeight: tokens.size.option,
      optionFontSize: tokens.size.value,
      optionSelectedBg: tokens.color.primarySoft,
      optionSelectedColor: tokens.color.primary,
      optionSelectedFontWeight: 600,
      hoverBorderColor: tokens.color.borderHover,
      activeBorderColor: tokens.color.primary,
      activeOutlineColor: "rgba(160, 0, 0, 0.12)",
    },
    DatePicker: {
      hoverBorderColor: tokens.color.borderHover,
      activeBorderColor: tokens.color.primary,
      activeShadow: "0 0 0 3px rgba(160, 0, 0, 0.12)",
    },
  },
};

export const cssVars = {
  "--q-primary": tokens.color.primary,
  "--q-primary-soft": tokens.color.primarySoft,
  "--q-bg": tokens.color.bg,
  "--q-surface": tokens.color.surface,
  "--q-border": tokens.color.border,
  "--q-text-muted": tokens.color.textMuted,
  "--q-radius": `${tokens.radius.lg}px`,
} as Record<string, string>;
'@

Write-Host "Step 2/4: shared fields" -ForegroundColor Cyan
Save "design/QField.tsx" @'
import React from "react";
import { Input } from "antd";
import type { InputProps } from "antd";
import "./fields.css";

type ShellProps = {
  id?: string;
  label: React.ReactNode;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
};

/** Label above, control, one line of hint or error below. Same for every field. */
export const QFieldShell: React.FC<ShellProps> = ({ id, label, required, error, hint, children }) => (
  <div className="q-f">
    <label className="q-f__label" htmlFor={id}>
      {label}
      {required ? <span className="q-f__req" aria-hidden> *</span> : null}
    </label>
    {children}
    {error ? (
      <div className="q-f__msg q-f__msg--error" role="alert">
        {error}
      </div>
    ) : hint ? (
      <div className="q-f__msg">{hint}</div>
    ) : null}
  </div>
);

type QInputProps = Omit<InputProps, "onChange" | "status" | "size"> & {
  label: React.ReactNode;
  id: string;
  required?: boolean;
  error?: string;
  hint?: string;
  onChange?: (value: string) => void;
};

export const QInput: React.FC<QInputProps> = ({ label, id, required, error, hint, onChange, ...rest }) => (
  <QFieldShell id={id} label={label} required={required} error={error} hint={hint}>
    <Input
      {...rest}
      id={id}
      size="large"
      status={error ? "error" : undefined}
      onChange={(e) => onChange?.(e.target.value)}
    />
  </QFieldShell>
);
'@

Save "design/QuotationTextField.tsx" @'
import React, { useContext } from "react";
import { QuotationDesignContext } from "./designContext";
import { QInput } from "./QField";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
} from "../quotationFieldUtils";

type Props = {
  id: string;
  label: string;
  value: string;
  onChange?: (value: string) => void;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  /** Read-only display (e.g. Sales Owner on an existing quotation). */
  locked?: boolean;
  error?: string;
};

/**
 * Text field for the Details / Billing cards.
 * Inside the quotation design (Ant Design) it is a plain antd Input; the
 * Sales Order form, which has no design provider, keeps the old markup.
 */
export const QuotationTextField: React.FC<Props> = ({
  id,
  label,
  value,
  onChange,
  type = "text",
  required,
  disabled,
  locked,
  error,
}) => {
  const design = useContext(QuotationDesignContext);

  if (design) {
    return (
      <QInput
        id={id}
        label={label}
        required={required}
        type={type}
        value={locked ? value || "—" : value}
        readOnly={locked}
        disabled={disabled}
        error={error}
        onChange={onChange}
        autoComplete="off"
      />
    );
  }

  if (locked) {
    return (
      <div
        className={`q-field-box q-field-box--readonly relative ${getQuotationFieldFillClass(value)}`}
        aria-readonly="true"
      >
        <span className="q-field-label">{label}</span>
        <span className="q-field-input block w-full truncate" tabIndex={-1}>
          {value || "—"}
        </span>
      </div>
    );
  }

  return (
    <div>
      <div
        className={`q-field-box relative ${getQuotationFieldFillClass(value)} ${
          error ? "q-field-box--error" : ""
        }`}
        onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
      >
        <label className="q-field-label" htmlFor={id}>
          {label}
          {required ? <span className="text-red-500"> *</span> : null}
        </label>
        <input
          id={id}
          type={type}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder=" "
          className="w-full q-field-input bg-transparent outline-none"
        />
      </div>
    </div>
  );
};
'@

Save "design/fields.css" @'
/* One look for every quotation field: label above, 48px control, 15px value. */
.q-f {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.q-f__label {
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: #334155;
}

.q-f__req {
  color: #dc2626;
}

.q-f__msg {
  font-size: 12px;
  line-height: 16px;
  color: #475569;
}

.q-f__msg--error {
  color: #dc2626;
  font-weight: 500;
}

/* same value text everywhere: input, select value, placeholder */
.q-f .ant-input,
.q-f .ant-select .ant-select-content,
.q-f .ant-select .ant-select-selection-item,
.q-f .ant-select .ant-select-selection-placeholder,
.q-f .ant-select .ant-select-selection-search-input {
  font-size: 15px;
  font-weight: 500;
}

.q-f .ant-input::placeholder,
.q-f .ant-select .ant-select-selection-placeholder {
  font-weight: 400;
}

/* disabled / read-only: readable, not washed out */
.q-f .ant-input[disabled],
.q-f .ant-select-disabled .ant-select-content,
.q-f .ant-select-disabled .ant-select-selection-item {
  color: #334155;
  -webkit-text-fill-color: #334155;
}

/* every dropdown arrow and prefix icon: one size, one colour */
.q-f .ant-select .ant-select-suffix,
.q-f .ant-select .ant-select-prefix {
  font-size: 14px;
  color: #64748b;
}

.q-f .ant-select .ant-select-suffix .anticon {
  font-size: 14px;
}

.q-f .ant-select-focused .ant-select-suffix {
  color: #a00000;
}

/* priority / status / currency inside the select value */
.q-f .ant-select .ant-tag {
  margin: 0;
  font-size: 13px;
  line-height: 22px;
}

.q-opt {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.q-opt__dot {
  width: 9px;
  height: 9px;
  border-radius: 9999px;
  flex: none;
}

.q-opt__sym {
  display: inline-block;
  min-width: 22px;
  color: #475569;
}

.q-opt-customer {
  display: flex;
  align-items: center;
  gap: 10px;
}

.q-opt-customer__avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 9999px;
  background: #fdf0f0;
  color: #a00000;
  font-size: 13px;
  font-weight: 700;
}

.q-opt-customer__sub {
  font-size: 12px;
  color: #64748b;
}
'@

Save "design/QuotationAntSelect.tsx" @'
import React from "react";
import { Select, Tag } from "antd";
import { QFieldShell } from "./QField";

type Option = { value: string; label: string; disabled?: boolean };

type Props = {
  label: React.ReactNode;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  fieldBoxClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
  tierField?: boolean;
  statusPartial?: boolean;
  statusField?: boolean;
  error?: string;
};

const STATUS_DOT: Record<string, string> = {
  draft: "#F59E0B",
  ready: "#0EA5E9",
  pending: "#F97316",
  sent: "#3B82F6",
  issued: "#3B82F6",
  ordered: "#6366F1",
  "in progress": "#0EA5E9",
  approved: "#16A34A",
  won: "#16A34A",
  "partially won": "#F19B13",
  completed: "#15803D",
  rejected: "#DC2626",
  lost: "#DC2626",
  cancelled: "#DC2626",
};

const PRIORITY_COLOR: Record<string, string> = {
  Low: "green",
  Medium: "gold",
  High: "volcano",
  Urgent: "red",
};

const CURRENCY_SYMBOL: Record<string, string> = {
  GBP: "\u00a3",
  EUR: "\u20ac",
  USD: "$",
  CAD: "C$",
  AUD: "A$",
};

function renderOption(value: string, label: string, status: boolean): React.ReactNode {
  if (status) {
    return (
      <span className="q-opt">
        <span
          className="q-opt__dot"
          style={{ background: STATUS_DOT[value.toLowerCase()] ?? "#94A3B8" }}
        />
        {label}
      </span>
    );
  }
  if (PRIORITY_COLOR[value]) return <Tag color={PRIORITY_COLOR[value]}>{label}</Tag>;
  if (CURRENCY_SYMBOL[value]) {
    return (
      <span className="q-opt">
        <span className="q-opt__sym">{CURRENCY_SYMBOL[value]}</span>
        {label}
      </span>
    );
  }
  return label;
}

/** Ant Design Select with the shared label / size / arrow of every quotation field. */
export const QuotationAntSelect: React.FC<Props> = ({
  label,
  value,
  options,
  onChange,
  disabled = false,
  placeholder = "Select",
  statusField = false,
  error,
}) => {
  const items = options.filter((o) => o.value !== "" && !o.disabled);
  const searchable = items.length > 6 && !statusField;
  const labelText = typeof label === "string" ? label : undefined;

  return (
    <QFieldShell label={label} error={error}>
      <Select<string>
        size="large"
        className="w-full"
        aria-label={labelText ?? "Select"}
        value={value || undefined}
        placeholder={placeholder}
        disabled={disabled}
        status={error ? "error" : undefined}
        showSearch={searchable ? { optionFilterProp: "label" } : false}
        onChange={onChange}
        options={items.map((o) => ({ value: o.value, label: o.label }))}
        optionRender={(o) => renderOption(String(o.value), String(o.label), statusField)}
        labelRender={(o) => renderOption(String(o.value), String(o.label), statusField)}
      />
    </QFieldShell>
  );
};
'@

Save "design/CustomerSearchField.tsx" @'
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Select } from "antd";
import { Search } from "lucide-react";
import { api } from "../../../lib/api";
import { quotationService } from "../../../api/quotationService";
import type { QuotationCustomerLite } from "../../../types/quotation.types";
import { QFieldShell } from "./QField";

type Props = {
  customerName: string;
  selectedId?: number;
  disabled?: boolean;
  hasError?: boolean;
  onSelect: (customer: QuotationCustomerLite) => void;
};

async function loadCustomers(term: string): Promise<QuotationCustomerLite[]> {
  if (term) return quotationService.searchCustomers(term);
  const res = await api.get("/api/customers/search?q=&recent=1");
  return Array.isArray(res.data) ? res.data : [];
}

/** Customer picker: antd Select with remote search, same look as every other field. */
export const CustomerSearchField: React.FC<Props> = ({
  customerName,
  selectedId,
  disabled = false,
  hasError = false,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [list, setList] = useState<QuotationCustomerLite[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const run = ++seq.current;
    setLoading(true);
    setFailed(false);
    const timer = window.setTimeout(
      () => {
        loadCustomers(term.trim())
          .then((res) => run === seq.current && setList(res))
          .catch(() => {
            if (run !== seq.current) return;
            setList([]);
            setFailed(true);
          })
          .finally(() => run === seq.current && setLoading(false));
      },
      term.trim() ? 250 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [open, term]);

  const currentKey = selectedId != null ? String(selectedId) : customerName || undefined;

  const options = useMemo(() => {
    const rows = list.map((c) => ({
      value: String(c.id),
      label: c.customerName,
      customer: c,
    }));
    // keep the chosen customer visible even when it is not in the current result list
    if (currentKey && customerName && !rows.some((r) => r.value === currentKey)) {
      rows.unshift({ value: currentKey, label: customerName, customer: undefined as never });
    }
    return rows;
  }, [list, currentKey, customerName]);

  return (
    <QFieldShell
      id="q-details-customer"
      label="Customer"
      error={hasError ? "Missing field" : undefined}
    >
      <Select<string>
        id="q-details-customer"
        size="large"
        className="w-full"
        showSearch={{
          filterOption: false,
          searchValue: term,
          onSearch: setTerm,
        }}
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTerm("");
        }}
        value={currentKey}
        placeholder="Search customer"
        disabled={disabled}
        status={hasError ? "error" : undefined}
        loading={loading}
        prefix={<Search size={14} aria-hidden />}
        notFoundContent={
          loading
            ? "Loading customers..."
            : failed
              ? "Could not load customers"
              : term.trim()
                ? `No customers found matching "${term.trim()}"`
                : "No customers yet"
        }
        options={options}
        optionRender={(o) => {
          const c = (o.data as { customer?: QuotationCustomerLite }).customer;
          if (!c) return o.label;
          return (
            <div className="q-opt-customer">
              <span className="q-opt-customer__avatar">
                {(c.customerName || "?").charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <div>{c.customerName}</div>
                {c.company || c.emailAddress ? (
                  <div className="q-opt-customer__sub">{c.company || c.emailAddress}</div>
                ) : null}
              </div>
            </div>
          );
        }}
        onSelect={(_, o) => {
          const c = (o as { customer?: QuotationCustomerLite }).customer;
          if (c) onSelect(c);
        }}
      />
    </QFieldShell>
  );
};
'@

Save "design/QuotationDesignProvider.tsx" @'
import React from "react";
import { ConfigProvider } from "antd";
import { antdTheme, cssVars } from "./tokens";
import { QuotationDesignContext } from "./designContext";
import "./design.css";
import "./fields.css";
import "./layout.css";

export const QuotationDesignProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ConfigProvider theme={antdTheme}>
    <QuotationDesignContext.Provider value={true}>
      <div className="contents" style={cssVars}>
        {children}
      </div>
    </QuotationDesignContext.Provider>
  </ConfigProvider>
);
'@

Write-Host "Step 3/4: Details + Billing cards" -ForegroundColor Cyan
Save "QuotationDetailsCard.tsx" @'
import React, { useContext, useEffect, useRef, useState } from "react";
import { Search, Check, Loader2 } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { CardIcon } from "./design/CardIcon";
import { QuotationDesignContext } from "./design/designContext";
import { CustomerSearchField } from "./design/CustomerSearchField";
import { QuotationTextField } from "./design/QuotationTextField";
import { FocusBeam } from "./design/FocusBeam";
import type { QuotationCustomerLite } from "../../types/quotation.types";
import { quotationService } from "../../api/quotationService";
import { QUOTATION_STATUSES } from "../../types/quotation.types";
import { QuotationAnchoredMenu } from "./QuotationAnchoredMenu";
import { QuotationFieldSelect } from "./QuotationFieldSelect";
import {
  focusQuotationFieldControl,
  getQuotationFieldFillClass,
  getQuotationStatusValueClass,
} from "./quotationFieldUtils";

interface Props {
  customer: QuotationCustomerLite | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  currencyCode: string;
  paymentTerms: string;
  status: string;
  salesOwner: string;
  priority: string;
  customerTier: string;
  pointOfContact: string;
  pocList?: { fullName: string; phoneNumber?: string; email?: string }[];
  isEdit?: boolean;
  readOnly?: boolean;
  fieldErrors?: Record<string, string>;
  defaultCollapsed?: boolean;
  onCustomerSelect: (customer: QuotationCustomerLite) => void;
  onPhoneChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onCurrencyChange: (val: string) => void;
  onPaymentTermsChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onSalesOwnerChange: (val: string) => void;
  onPriorityChange: (val: string) => void;
  onCustomerTierChange?: (val: string) => void;
  onPointOfContactChange: (val: string) => void;
  /** Override status options (e.g. sales order statuses). */
  statusOptions?: { value: string; label: string }[];
  /** Override customer tier options (e.g. includes VIP on SO). */
  tierOptions?: { value: string; label: string }[];
  /** Sales order: swap payment terms for PO + payment/shipping status. */
  detailsVariant?: "quotation" | "sales_order";
  paymentStatus?: string;
  paymentStatusOptions?: { value: string; label: string }[];
  shippedStatus?: string;
  shippedStatusOptions?: { value: string; label: string }[];
  shippedLocked?: boolean;
  customerPo?: string;
  onCustomerPoChange?: (val: string) => void;
  onShippedStatusChange?: (val: string) => void;
}

const CURRENCIES = ["GBP", "EUR", "USD", "CAD", "AUD"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const TIERS = ["Bronze", "Silver", "Gold", "Platinum"];

export const QuotationDetailsCard: React.FC<Props> = ({
  customer,
  customerName,
  customerPhone,
  customerEmail,
  currencyCode,
  paymentTerms,
  status,
  salesOwner,
  priority,
  customerTier,
  pointOfContact,
  pocList = [],
  isEdit = false,
  readOnly = false,
  fieldErrors = {},
  defaultCollapsed = false,
  onCustomerSelect,
  onPhoneChange,
  onEmailChange,
  onCurrencyChange,
  onPaymentTermsChange,
  onStatusChange,
  onSalesOwnerChange,
  onPriorityChange,
  onCustomerTierChange,
  onPointOfContactChange,
  statusOptions,
  tierOptions: tierOptionsProp,
  detailsVariant = "quotation",
  paymentStatus = "",
  paymentStatusOptions = [],
  shippedStatus = "",
  shippedStatusOptions = [],
  shippedLocked = false,
  customerPo = "",
  onCustomerPoChange,
  onShippedStatusChange,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const [customerSearchOpen, setCustomerSearchOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [customerSearchTyping, setCustomerSearchTyping] = useState(false);
  const [customerOptions, setCustomerOptions] = useState<QuotationCustomerLite[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const customerFieldRef = useRef<HTMLDivElement>(null);

  const isPartiallyWon = status.toLowerCase() === "partially won";
  const displayCustomerName = customerName || (customer as any)?.customerName || "";
  const customerSearchTerm = customerSearchTyping
    ? customerSearchQuery
    : displayCustomerName;

  useEffect(() => {
    let active = true;
    if (customerSearchOpen) {
      setLoadingCustomers(true);
      quotationService
        .searchCustomers(customerSearchTerm.trim())
        .then((res) => {
          if (active) setCustomerOptions(res || []);
        })
        .catch(() => {
          if (active) setCustomerOptions([]);
        })
        .finally(() => {
          if (active) setLoadingCustomers(false);
        });
    }
    return () => {
      active = false;
    };
  }, [customerSearchOpen, customerSearchTerm]);

  const closeCustomerMenu = () => {
    setCustomerSearchOpen(false);
    setCustomerSearchTyping(false);
    setCustomerSearchQuery("");
  };

  const handleSelectCustomer = (c: QuotationCustomerLite) => {
    onCustomerSelect(c);
    closeCustomerMenu();
  };

  const tierOptions = tierOptionsProp ?? TIERS.map((t) => ({ value: t, label: t }));
  const resolvedStatusOptions =
    statusOptions ??
    QUOTATION_STATUSES.map((st) => ({ value: st, label: st }));
  const pocOptions = pocList.map((poc) => ({
    value: poc.fullName,
    label: `${poc.fullName}${poc.email ? ` (${poc.email})` : ""}`,
  }));

  const hidePaymentTerms = useContext(QuotationDesignContext);
  const err = (key: string) => fieldErrors[key];
  const salesOwnerLocked = isEdit;
  const pocField = pocList.length > 0 ? (
                  <QuotationFieldSelect
                    label="Point Of Contact"
                    value={pointOfContact}
                    options={pocOptions}
                    onChange={onPointOfContactChange}
                    disabled={readOnly}
                    placeholder="Select point of contact"
                  />
                ) : (
                  <QuotationTextField
                    id="q-details-poc"
                    label="Point Of Contact"
                    value={pointOfContact}
                    disabled={readOnly}
                    error={err("selectedPoc")}
                    onChange={onPointOfContactChange}
                  />
                );

  return (
    <div className="q-quotation-card">
      <FocusBeam />
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand details" : "Collapse details"}
      >
        <h2 className="q-card-title"><CardIcon name="details" />Details</h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px] sm:gap-3">
              <div className="space-y-[9px]">
                {hidePaymentTerms ? (
                  <CustomerSearchField
                    customerName={displayCustomerName}
                    selectedId={customer?.id}
                    disabled={readOnly}
                    hasError={Boolean(err("customer"))}
                    onSelect={onCustomerSelect}
                  />
                ) : (
                <div>
                  <div
                    ref={customerFieldRef}
                    className={`q-field-box relative ${getQuotationFieldFillClass(
                      customerSearchTyping ? customerSearchQuery : displayCustomerName
                    )} ${
                      customerSearchOpen ? "q-field-box--open" : ""
                    } ${err("customer") ? "q-field-box--error" : ""}`}
                    onClick={(e) => focusQuotationFieldControl(e.currentTarget, e.target)}
                  >
                    <label className="q-field-label" htmlFor="q-details-customer">
                      Customer
                    </label>
                    <input
                      id="q-details-customer"
                      type="text"
                      disabled={readOnly}
                      value={
                        customerSearchOpen && customerSearchTyping
                          ? customerSearchQuery
                          : displayCustomerName
                      }
                      onChange={(e) => {
                        setCustomerSearchTyping(true);
                        setCustomerSearchQuery(e.target.value);
                        if (!customerSearchOpen) setCustomerSearchOpen(true);
                      }}
                      onFocus={() => {
                        if (!readOnly) {
                          setCustomerSearchOpen(true);
                        }
                      }}
                      placeholder=" "
                      className="w-full q-field-input q-field-input--lg bg-transparent outline-none pr-6"
                    />
                    <Search
                      data-q-field-affordance
                      className="q-field-search cursor-pointer"
                      strokeWidth={2}
                      onClick={() => !readOnly && setCustomerSearchOpen(true)}
                    />
                  </div>

                  <QuotationAnchoredMenu
                    anchorRef={customerFieldRef}
                    isOpen={customerSearchOpen && !readOnly}
                    onClose={closeCustomerMenu}
                    maxHeight={224}
                  >
                    {loadingCustomers ? (
                      <div className="q-anchored-menu__state flex items-center justify-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B0000]" />
                        <span>Searching customers...</span>
                      </div>
                    ) : customerOptions.length > 0 ? (
                      <div className="q-anchored-menu__list">
                        {customerOptions.map((c) => {
                          const selected =
                            customer?.id === c.id || customerName === c.customerName;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              className={`q-anchored-menu__option q-anchored-menu__option--multiline ${
                                selected ? "q-anchored-menu__option--selected" : ""
                              }`}
                              onClick={() => handleSelectCustomer(c)}
                            >
                              <span className="q-anchored-menu__option-stack">
                                <span className="q-anchored-menu__option-title">{c.customerName}</span>
                                {c.company ? (
                                  <span className="q-anchored-menu__option-sub">{c.company}</span>
                                ) : null}
                              </span>
                              {selected ? (
                                <Check className="q-anchored-menu__option-check" aria-hidden />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="q-anchored-menu__state">
                        {customerSearchTerm.trim()
                          ? `No customers found matching "${customerSearchTerm}"`
                          : "Type to search customers"}
                      </div>
                    )}
                  </QuotationAnchoredMenu>
                </div>
                )}

                <QuotationTextField
                  id="q-details-phone"
                  label="Phone Number"
                  required
                  value={customerPhone}
                  disabled={readOnly}
                  error={err("customerPhone")}
                  onChange={onPhoneChange}
                />

                <QuotationTextField
                  id="q-details-email"
                  label="Email Address"
                  type="email"
                  required
                  value={customerEmail}
                  disabled={readOnly}
                  error={err("customerEmail")}
                  onChange={onEmailChange}
                />

                <QuotationFieldSelect
                  label="Currency"
                  value={currencyCode || "GBP"}
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                  onChange={onCurrencyChange}
                  disabled={readOnly}
                />

                {detailsVariant === "sales_order" ? (
                  <>
                    <QuotationFieldSelect
                      label="Payment Status"
                      value={paymentStatus}
                      options={paymentStatusOptions}
                      onChange={() => {}}
                      disabled
                    />
                    <QuotationFieldSelect
                      label="Shipping Status"
                      value={shippedStatus}
                      options={shippedStatusOptions}
                      onChange={onShippedStatusChange ?? (() => {})}
                      disabled={readOnly || shippedLocked || String(shippedStatus).toLowerCase() === "shipped"}
                    />
                  </>
                ) : hidePaymentTerms ? pocField : (
                  <QuotationTextField
                    id="q-details-payment-terms"
                    label="Payment Terms"
                    value={paymentTerms}
                    disabled={readOnly}
                    error={err("paymentTerms")}
                    onChange={onPaymentTermsChange}
                  />
                )}
              </div>

              <div className="space-y-[9px]">
                <QuotationFieldSelect
                  label={
                    <span className={isPartiallyWon ? "!text-[#f19b13]" : ""}>Status</span>
                  }
                  labelClassName={isPartiallyWon ? "!text-[#f19b13]" : ""}
                  value={status}
                  options={resolvedStatusOptions}
                  onChange={onStatusChange}
                  disabled={readOnly}
                  statusField
                  statusPartial={isPartiallyWon}
                  inputClassName={getQuotationStatusValueClass(status)}
                />

                <QuotationTextField
                  id="q-details-sales-owner"
                  label="Sales Owner"
                  value={salesOwner}
                  locked={salesOwnerLocked || readOnly}
                  onChange={onSalesOwnerChange}
                />

                <QuotationFieldSelect
                  label="Priority"
                  value={priority || "Medium"}
                  options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                  onChange={onPriorityChange}
                  disabled={readOnly}
                />

                <div>
                  <QuotationFieldSelect
                    label="Customer Tier"
                    value={customerTier}
                    options={tierOptions}
                    onChange={(v) => onCustomerTierChange?.(v)}
                    disabled={readOnly}
                    tierField
                    placeholder="Select tier"
                    fieldBoxClassName={err("customerTier") ? "q-field-box--error" : ""}
                    error={hidePaymentTerms ? err("customerTier") : undefined}
                  />
                </div>

                {hidePaymentTerms ? null : pocField}

                {detailsVariant === "sales_order" ? (
                  <QuotationTextField
                    id="q-details-customer-po"
                    label="Customer PO"
                    value={customerPo}
                    disabled={readOnly}
                    onChange={(v) => onCustomerPoChange?.(v)}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
'@

Save "QuotationBillingInfoCard.tsx" @'
import React, { useContext, useEffect, useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";
import { QuotationCollapsibleCardHeader } from "./QuotationCollapsibleCardHeader";
import { CardIcon } from "./design/CardIcon";
import { QuotationFieldSelect } from "./QuotationFieldSelect";
import { QuotationTextField } from "./design/QuotationTextField";
import { QuotationDesignContext } from "./design/designContext";

interface Props {
  paymentTerms: string;
  billingAddress: string;
  rfq: string;
  shippingMethod: string;
  readOnly?: boolean;
  fieldErrors?: Record<string, string>;
  defaultCollapsed?: boolean;
  /** When true, expand the card so missing fields are visible. */
  emphasizeMissing?: boolean;
  onPaymentTermsChange?: (val: string) => void;
  onBillingAddressChange?: (val: string) => void;
  onRfqChange?: (val: string) => void;
  onShippingMethodChange?: (val: string) => void;
  /** Hide RFQ row when captured elsewhere (e.g. sales order Details). */
  showRfq?: boolean;
}

const COMMON_SHIPPING_METHODS = [
  "Standard Delivery",
  "Express Courier",
  "Customer Collection",
  "Freight / Pallet",
  "Next Day Air",
  "Royal Mail Special",
  "CIP - Customer Site",
  "Ex Works (EXW)",
  "FOB",
  "DAP",
  "DDP",
];

export const QuotationBillingInfoCard: React.FC<Props> = ({
  paymentTerms,
  billingAddress,
  rfq,
  shippingMethod,
  readOnly = false,
  fieldErrors = {},
  defaultCollapsed = true,
  emphasizeMissing = false,
  onPaymentTermsChange,
  onBillingAddressChange,
  onRfqChange,
  onShippingMethodChange,
  showRfq = true,
}) => {
  const design = useContext(QuotationDesignContext);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const isFilled = (key: string) => {
    if (key === "paymentTerms") return Boolean(paymentTerms?.trim());
    if (key === "billingAddress") return Boolean(billingAddress?.trim());
    if (key === "customerPo") return Boolean(rfq?.trim());
    if (key === "shippingMethod") return Boolean(shippingMethod?.trim());
    return false;
  };
  const err = (key: string) =>
    isFilled(key) && fieldErrors[key] === "Missing field" ? undefined : fieldErrors[key];
  const missingCount = ["paymentTerms", "billingAddress", "customerPo", "shippingMethod"].filter(
    (k) => Boolean(err(k))
  ).length;
  const hasMissing = missingCount > 0;

  const shippingOptions = useMemo(() => {
    const list = [...COMMON_SHIPPING_METHODS];
    const trimmed = (shippingMethod || "").trim();
    if (trimmed && !list.includes(trimmed)) {
      list.unshift(trimmed);
    }
    return list.map((m) => ({ value: m, label: m }));
  }, [shippingMethod]);

  useEffect(() => {
    if (emphasizeMissing && hasMissing) setCollapsed(false);
  }, [emphasizeMissing, hasMissing]);

  return (
    <div className={`q-quotation-card${hasMissing ? " q-quotation-card--missing" : ""}`}>
      <QuotationCollapsibleCardHeader
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        ariaLabel={collapsed ? "Expand Billing Info" : "Collapse Billing Info"}
      >
        <h2 className="q-card-title"><CardIcon name="billing" />
          Billing Info
          {hasMissing ? (
            <span className="q-quotation-card__missing-pill">
              <AlertCircle className="w-3 h-3" aria-hidden />
              {missingCount} missing
            </span>
          ) : null}
        </h2>
      </QuotationCollapsibleCardHeader>

      <div
        className={`q-quotation-card__body-wrap ${collapsed ? "q-quotation-card__body-wrap--collapsed" : ""}`}
      >
        <div className="q-quotation-card__body-inner">
          <div className="q-quotation-card__body pt-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[9px]">
              <QuotationTextField
                id="q-billing-payment-terms"
                label="Payment Terms"
                value={paymentTerms}
                disabled={readOnly}
                error={err("paymentTerms")}
                onChange={(v) => onPaymentTermsChange?.(v)}
              />

              <QuotationTextField
                id="q-billing-address"
                label="Billing Address"
                value={billingAddress}
                disabled={readOnly}
                error={err("billingAddress")}
                onChange={(v) => onBillingAddressChange?.(v)}
              />

              {showRfq ? (
                <QuotationTextField
                  id="q-billing-rfq"
                  label="RFQ"
                  value={rfq}
                  disabled={readOnly}
                  error={err("customerPo")}
                  onChange={(v) => onRfqChange?.(v)}
                />
              ) : null}

              <div>
                <QuotationFieldSelect
                  label="Shipping Method"
                  value={shippingMethod}
                  options={shippingOptions}
                  onChange={(val) => onShippingMethodChange?.(val)}
                  disabled={readOnly}
                  fieldBoxClassName={err("shippingMethod") ? "q-field-box--error" : ""}
                  error={design ? err("shippingMethod") : undefined}
                />
                {!design && err("shippingMethod") ? (
                  <span className="q-field-helper">{err("shippingMethod")}</span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
'@

Save "QuotationFieldSelect.tsx" @'
import React from "react";
import {
  AppAnchoredSelect,
  type AppAnchoredSelectOption,
} from "../ui/anchored-select";
import { QuotationDesignContext } from "./design/designContext";
import { QuotationAntSelect } from "./design/QuotationAntSelect";

export type QuotationSelectOption = AppAnchoredSelectOption;

type Props = {
  label: React.ReactNode;
  value: string;
  options: QuotationSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  fieldBoxClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
  tierField?: boolean;
  statusPartial?: boolean;
  statusField?: boolean;
  /** Shown under the field inside the Ant Design quotation form. */
  error?: string;
};

/** Quotation field select — delegates to `AppAnchoredSelect`. */
export const QuotationFieldSelect: React.FC<Props> = (props) => {
  // Ant Design only inside the quotation form; other modules keep the old dropdown.
  const useAnt = React.useContext(QuotationDesignContext);
  if (useAnt) return <QuotationAntSelect {...props} />;
  const { statusField, error: _error, ...rest } = props;
  return (
    <AppAnchoredSelect
      {...rest}
      statusField={statusField}
      variant={statusField ? "status" : "default"}
    />
  );
};
'@

Write-Host "Step 4/4: layout.css bridge" -ForegroundColor Cyan
$layout = Join-Path $q "design/layout.css"
$cur = [IO.File]::ReadAllText($layout)
if ($cur -notmatch "bridge: cards not yet moved to antd") {
  Copy-Item $layout (Join-Path $bk "layout.css")
  $add = @'


/* ---- bridge: cards not yet moved to antd use the same type scale ---- */
#quotation-form#quotation-form .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) {
  height: 48px;
  min-height: 48px;
}

#quotation-form#quotation-form .q-field-input,
#quotation-form#quotation-form .q-app-select {
  font-size: 15px;
  font-weight: 500;
  color: #0f172a;
}

#quotation-form#quotation-form .q-field-box:not(.q-field-box--multiline):not(.q-field-box--row):not(.q-field-box--checkbox) .q-field-label {
  font-size: 12px !important;
  font-weight: 600;
  color: #475569;
}

/* the Details / Billing grids get a little more air for the bigger controls */
#quotation-form#quotation-form .q-quotation-card__body .grid {
  row-gap: 18px;
}

#quotation-form#quotation-form .q-quotation-card__body .space-y-\[9px\] > * + * {
  margin-top: 18px;
}
'@
  [IO.File]::WriteAllText($layout, $cur.TrimEnd() + "`n" + $add.Replace("`r`n", "`n") + "`n", $utf8)
}

Write-Host "Done. Backup: $bk" -ForegroundColor Green
Write-Host "Ab frontend build karo: npm run build:frontend  (ya npm run dev)" -ForegroundColor Green