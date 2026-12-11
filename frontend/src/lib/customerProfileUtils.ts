import type { AnimatedSelectOption } from "../components/quotations/design/AnimatedSelect";

export interface CustomerAddressRecord {
  id: string;
  addressName: string;
  address1: string;
  address2: string;
  primaryBilling: boolean;
  primaryShipping: boolean;
}

export interface CustomerPhoneRecord {
  id: string;
  label: string;
  number: string;
  isPrimary: boolean;
}

export interface CustomerContactRecord {
  id: string;
  fullName: string;
  role?: string;
  phoneNumber: string;
  email: string;
  isPrimary?: boolean;
}

export const CUSTOMER_TIER_OPTIONS: Array<
  AnimatedSelectOption & { bg?: string; border?: string; text?: string }
> = [
  {
    value: "Bronze",
    label: "Bronze",
    tone: "#B45309",
    bg: "#FEF3C7",
    border: "#D97706",
    text: "#B45309",
  },
  {
    value: "Silver",
    label: "Silver",
    tone: "#475569",
    bg: "#F1F5F9",
    border: "#94A3B8",
    text: "#334155",
  },
  {
    value: "Gold",
    label: "Gold",
    tone: "#A16207",
    bg: "#FEF9C3",
    border: "#CA8A04",
    text: "#854D0E",
  },
  {
    value: "Platinum",
    label: "Platinum",
    tone: "#0F766E",
    bg: "#CCFBF1",
    border: "#0D9488",
    text: "#115E59",
  },
  {
    value: "VIP",
    label: "VIP",
    tone: "#A00000",
    bg: "#FEE2E2",
    border: "#DC2626",
    text: "#991B1B",
  },
];

export const CURRENCY_OPTIONS: AnimatedSelectOption[] = [
  { value: "GBP", label: "GBP" },
  { value: "USD", label: "USD" },
  { value: "EUR", label: "EUR" },
  { value: "CAD", label: "CAD" },
  { value: "AUD", label: "AUD" },
];

export const CUSTOMER_STATUS_OPTIONS: AnimatedSelectOption[] = [
  { value: "Active", label: "Active", tone: "#15803D" },
  { value: "Pending", label: "Pending", tone: "#D97706" },
  { value: "Draft", label: "Draft", tone: "#64748B" },
  { value: "Inactive", label: "Inactive", tone: "#DC2626" },
];

export const PHONE_COUNTRY_CODES = [
  { code: "+44", label: "UK (+44)" },
  { code: "+1", label: "US (+1)" },
  { code: "+92", label: "PK (+92)" },
  { code: "+91", label: "IN (+91)" },
  { code: "+61", label: "AU (+61)" },
  { code: "+49", label: "DE (+49)" },
  { code: "+33", label: "FR (+33)" },
  { code: "+81", label: "JP (+81)" },
  { code: "+86", label: "CN (+86)" },
  { code: "+971", label: "AE (+971)" },
  { code: "+65", label: "SG (+65)" },
  { code: "+852", label: "HK (+852)" },
];

function safeJsonParse(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

export function formatCustomerAddress(
  addr: Partial<CustomerAddressRecord> | null | undefined
): string {
  if (!addr) return "";
  return [addr.addressName, addr.address1, addr.address2]
    .map((p) => String(p ?? "").trim())
    .filter(Boolean)
    .join(", ");
}

export function addressSummaryTitle(
  addr: Partial<CustomerAddressRecord> | null | undefined
): string {
  if (!addr) return "New Address";
  const name = String(addr.addressName ?? "").trim();
  const a1 = String(addr.address1 ?? "").trim();
  const a2 = String(addr.address2 ?? "").trim();
  return name || a1 || a2 || "New Address";
}

function splitLegacyAddressLine(raw: string): {
  addressName: string;
  address1: string;
  address2: string;
} {
  const parts = raw
    .split(/\r?\n|,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return { addressName: "", address1: "", address2: "" };
  if (parts.length === 1) return { addressName: parts[0], address1: "", address2: "" };
  if (parts.length === 2) return { addressName: parts[0], address1: parts[1], address2: "" };
  return {
    addressName: parts[0],
    address1: parts[1],
    address2: parts.slice(2).join(", "),
  };
}

export function hydrateCustomerAddresses(
  savedAddressesRaw: unknown,
  billingAddress?: string | null,
  shippingAddress?: string | null
): CustomerAddressRecord[] {
  const parsed = safeJsonParse(savedAddressesRaw);
  if (Array.isArray(parsed) && parsed.length > 0) {
    return parsed.map((item: any, idx: number) => ({
      id: String(item?.id || `addr-${idx + 1}`),
      addressName: String(item?.addressName ?? ""),
      address1: String(item?.address1 ?? ""),
      address2: String(item?.address2 ?? ""),
      primaryBilling: Boolean(item?.primaryBilling),
      primaryShipping: Boolean(item?.primaryShipping),
    }));
  }

  const bill = String(billingAddress ?? "").trim();
  const ship = String(shippingAddress ?? "").trim();

  if (!bill && !ship) return [];

  if (bill && ship && bill.toLowerCase() === ship.toLowerCase()) {
    const parts = splitLegacyAddressLine(bill);
    return [
      {
        id: "addr-1",
        ...parts,
        primaryBilling: true,
        primaryShipping: true,
      },
    ];
  }

  const result: CustomerAddressRecord[] = [];
  if (bill) {
    result.push({
      id: "addr-1",
      ...splitLegacyAddressLine(bill),
      primaryBilling: true,
      primaryShipping: false,
    });
  }
  if (ship) {
    result.push({
      id: `addr-${result.length + 1}`,
      ...splitLegacyAddressLine(ship),
      primaryBilling: false,
      primaryShipping: true,
    });
  }
  return result;
}

export function hydrateCustomerPhones(
  phoneNumbersRaw: unknown,
  legacyPhoneNo?: string | null
): CustomerPhoneRecord[] {
  const parsed = safeJsonParse(phoneNumbersRaw);
  if (Array.isArray(parsed) && parsed.length > 0) {
    const normalized = parsed.map((item: any, idx: number) => ({
      id: String(item?.id || `phone-${idx + 1}`),
      label: String(item?.label || (idx === 0 ? "Primary" : `Secondary ${idx}`)),
      number: String(item?.number ?? ""),
      isPrimary: Boolean(item?.isPrimary),
    }));
    if (!normalized.some((p) => p.isPrimary)) {
      normalized[0] = { ...normalized[0], isPrimary: true, label: "Primary" };
    }
    return normalized;
  }

  return [
    {
      id: "phone-1",
      label: "Primary",
      number: String(legacyPhoneNo ?? "").trim(),
      isPrimary: true,
    },
  ];
}

export function hydrateCustomerContacts(
  pointsOfContactRaw: unknown
): CustomerContactRecord[] {
  const parsed = safeJsonParse(pointsOfContactRaw);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((c: any, idx: number) => ({
    id: String(c?.id || `poc-${idx + 1}`),
    fullName: String(c?.fullName ?? ""),
    role: String(c?.role ?? ""),
    phoneNumber: String(c?.phoneNumber ?? ""),
    email: String(c?.email ?? ""),
    isPrimary: Boolean(c?.isPrimary),
  }));
}

export function setAddressPrimaryBilling(
  list: CustomerAddressRecord[],
  id: string,
  enabled: boolean
): CustomerAddressRecord[] {
  return list.map((addr) => {
    if (addr.id === id) return { ...addr, primaryBilling: enabled };
    return enabled ? { ...addr, primaryBilling: false } : addr;
  });
}

export function setAddressPrimaryShipping(
  list: CustomerAddressRecord[],
  id: string,
  enabled: boolean
): CustomerAddressRecord[] {
  return list.map((addr) => {
    if (addr.id === id) return { ...addr, primaryShipping: enabled };
    return enabled ? { ...addr, primaryShipping: false } : addr;
  });
}

export function setPrimaryPhone(
  list: CustomerPhoneRecord[],
  id: string
): CustomerPhoneRecord[] {
  let secIdx = 0;
  return list.map((p) => {
    const isPrimary = p.id === id;
    if (isPrimary) return { ...p, isPrimary: true, label: "Primary" };
    secIdx += 1;
    return { ...p, isPrimary: false, label: secIdx === 1 ? "Secondary" : `Secondary ${secIdx}` };
  });
}

export function resolvePrimaryAddresses(
  list: CustomerAddressRecord[],
  fallbackBilling: string,
  fallbackShipping: string,
  sameAsBilling: boolean
): { billingAddress: string; shippingAddress: string } {
  const primaryBillRec =
    list.find((a) => a.primaryBilling && formatCustomerAddress(a)) ||
    list.find((a) => formatCustomerAddress(a));
  const billingAddress =
    formatCustomerAddress(primaryBillRec) || String(fallbackBilling || "").trim();

  if (sameAsBilling) {
    return { billingAddress, shippingAddress: billingAddress };
  }

  const primaryShipRec = list.find((a) => a.primaryShipping && formatCustomerAddress(a));
  const shippingAddress =
    formatCustomerAddress(primaryShipRec) ||
    String(fallbackShipping || "").trim() ||
    billingAddress;

  return { billingAddress, shippingAddress };
}

export function resolvePrimaryPhone(list: CustomerPhoneRecord[]): string {
  const primary =
    list.find((p) => p.isPrimary && p.number.trim()) ||
    list.find((p) => p.number.trim());
  return primary ? primary.number.trim() : "";
}

export function splitPhoneNumber(
  raw: string,
  defaultCode: string = "+44"
): { countryCode: string; digits: string } {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { countryCode: defaultCode, digits: "" };
  const match = trimmed.match(/^(\+\d{1,4})\s*(.*)$/);
  if (match) {
    return { countryCode: match[1], digits: match[2].replace(/\D/g, "") };
  }
  return { countryCode: defaultCode, digits: trimmed.replace(/\D/g, "") };
}
