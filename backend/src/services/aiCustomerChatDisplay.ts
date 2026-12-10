import type { Customer } from "../entity/Customer";

/** Chat-facing customer label — never includes CUST-xxxx codes. */
export function customerChatLabel(
  customer: Pick<Customer, "customerName" | "company">,
  opts: { includeCompany?: boolean } = {}
): string {
  const name = customer.customerName?.trim() || "Unknown customer";
  if (opts.includeCompany !== false && customer.company?.trim()) {
    return `${name} (${customer.company.trim()})`;
  }
  return name;
}

/** One list row for paginated customer replies. */
export function customerChatListLine(
  customer: Pick<Customer, "customerName" | "emailAddress" | "phoneNo">
): string {
  return `• ${customer.customerName} | ${customer.emailAddress || "no email"} | ${customer.phoneNo || "no phone"}`;
}

/** Disambiguation row when multiple customers share a name. */
export function customerChatDisambiguationLine(
  customer: Pick<Customer, "customerName" | "company" | "emailAddress" | "phoneNo" | "status">
): string {
  const parts = [customer.customerName];
  if (customer.company?.trim()) parts.push(customer.company.trim());
  if (customer.emailAddress?.trim()) parts.push(customer.emailAddress.trim());
  else parts.push("no email");
  if (customer.phoneNo?.trim()) parts.push(customer.phoneNo.trim());
  else parts.push("no phone");
  if (customer.status?.trim()) parts.push(customer.status.trim());
  return `• ${parts.join(" | ")}`;
}

export const CUSTOMER_CHAT_DISAMBIGUATION_FOOTER =
  'Which one did you mean? Reply with more detail (email or phone), or say "the first one".';

export const CUSTOMER_CHAT_NOT_FOUND =
  "Customer not found. Please provide the customer's name.";

export const CUSTOMER_CHAT_NOT_FOUND_HINT = (name: string) =>
  `Customer "${name}" not found. Try the exact name or a more specific spelling.`;

export const CUSTOMER_CHAT_SUGGESTIONS_FOOTER =
  "Reply with a more specific name, or pick one from the list above.";

export const CUSTOMER_CHAT_NAME_PROMPT =
  "Which customer did you mean? Please provide the customer's name.";
