/**
 * Customer session focus — names from chat history + persisted topic context.
 */
import type { CustomerSessionFocus } from "./aiListPagination";

export function extractCustomerNameFromConversation(
  history: Array<{ role: string; content: string }>
): string | null {
  const patterns = [
    /\*\*([^*]{2,80})\*\*\s+is in the system/i,
    /(?:here are the details for|details for|record for|found)\s+\*\*([^*]{2,80})\*\*/i,
    /(?:updating|change|edit|delete)\s+\*\*([^*]{2,80})\*\*/i,
    /(?:creating|create)\s+\*\*([^*]{2,80})\*\*/i,
    /^([A-Za-z][A-Za-z0-9.'\s-]{1,60})\s*\nStatus:/m,
    /^([A-Za-z][A-Za-z0-9.'\s-]{1,60})\s*\nPhone:/m,
  ];
  for (const entry of [...history].reverse()) {
    const content = entry.content || "";
    for (const pattern of patterns) {
      const m = content.match(pattern);
      const name = m?.[1]?.trim();
      if (name && !/^(sure|here|yes|no|customer|customers)$/i.test(name)) {
        return name;
      }
    }
  }
  return null;
}

export function mergeCustomerSessionFocus(
  history: Array<{ role: string; content: string }>,
  topicFocus?: CustomerSessionFocus | null
): { lastCustomerName?: string; lastCustomerId?: number; lastCustomerCode?: string } {
  const fromHistory = extractCustomerNameFromConversation(history);
  return {
    lastCustomerName: topicFocus?.customerName || fromHistory || undefined,
    lastCustomerId: topicFocus?.customerId,
    lastCustomerCode: undefined,
  };
}
