/**
 * Conversational customer CREATE / EDIT / DELETE with confirmation gates.
 */
import { normalizeAiMessage } from "./aiMessageNormalizer";
import { extractCustomerNameFromMessage } from "./customerMasterFieldIntelligence";
import { customerChatDisambiguationLine } from "./aiCustomerChatDisplay";
import type { AiQuickReply, CustomerActionSession, CustomerSessionFocus } from "./aiListPagination";
import { detectCustomerFilterIntent } from "./customerFilterIntelligence";
import {
  createCustomerViaAi,
  deleteCustomerViaAi,
  resolveCustomerIdByName,
  updateCustomerViaAi,
  type CustomerAiWritePayload,
} from "./customerCrudService";
import { PoCustomerVendorDataService } from "./poCustomerVendorContextBuilder";

export const CREATE_REQUIRED: Array<{ key: keyof CustomerAiWritePayload; label: string; question: string }> = [
  { key: "customerName", label: "Customer name", question: "What is the **customer name**?" },
  { key: "phoneNo", label: "Phone number", question: "What is the **phone number**?" },
  { key: "emailAddress", label: "Email address", question: "What is the **email address**?" },
  { key: "shippingMethod", label: "Shipping method", question: "What **shipping method** should be used?" },
  { key: "billingAddress", label: "Billing address", question: "What is the **billing address**?" },
  { key: "shippingAddress", label: "Shipping address", question: "What is the **shipping address**?" },
];

const EDIT_FIELD_MAP: Array<{
  patterns: RegExp[];
  key: keyof CustomerAiWritePayload;
  label: string;
  clarify?: string;
}> = [
  { patterns: [/\bemail\b/i], key: "emailAddress", label: "email address" },
  { patterns: [/\bphone\b/i], key: "phoneNo", label: "phone number" },
  { patterns: [/\bpayment\s+terms\b/i], key: "paymentTerms", label: "payment terms" },
  { patterns: [/\bshipping\s+method\b/i], key: "shippingMethod", label: "shipping method" },
  { patterns: [/\bbilling\s+address\b/i], key: "billingAddress", label: "billing address", clarify: "billing" },
  { patterns: [/\bshipping\s+address\b/i], key: "shippingAddress", label: "shipping address", clarify: "shipping" },
  { patterns: [/\baddress\b/i], key: "billingAddress", label: "address", clarify: "billing or shipping" },
  { patterns: [/\btier\b/i], key: "customerTier", label: "customer tier" },
  { patterns: [/\bcurrency\b/i], key: "currencyCode", label: "currency" },
  { patterns: [/\bcredit\s+limit\b/i], key: "creditLimit", label: "credit limit" },
  { patterns: [/\bnotes?\b/i], key: "notes", label: "notes" },
  { patterns: [/\bkeyword\b/i, /\bindustry\b/i], key: "industry", label: "customer keyword" },
];

export interface CustomerCrudResult {
  reply: string;
  handled: boolean;
  clearAction?: boolean;
  lastCustomer?: CustomerSessionFocus | null;
  customerAction?: CustomerActionSession | null;
  quickReplies?: AiQuickReply[];
  /** After discard is confirmed, process this message through normal chat routing. */
  deferMessage?: string;
}

export const YES_NO_QUICK_REPLIES: AiQuickReply[] = [
  { label: "Yes", value: "Yes" },
  { label: "No", value: "No" },
];

function yesNoQuickReplies(): AiQuickReply[] {
  return YES_NO_QUICK_REPLIES;
}

function discardPrompt(action: CustomerActionSession): string {
  if (action.mode === "create") {
    const name = action.draft.customerName?.trim();
    const who = name ? `**${name}**` : "this new customer";
    return `You're in the middle of creating ${who}. Do you want to **discard this draft** and continue with your new request?`;
  }
  if (action.mode === "edit") {
    const who = action.targetCustomerName || "this customer";
    return `You're updating **${who}**. Do you want to **discard these changes** and continue with your new request?`;
  }
  return "You have an in-progress customer action. Do you want to discard it and continue with your new request?";
}

function looksLikeFlowInterruption(message: string, action: CustomerActionSession): boolean {
  const msg = message.toLowerCase().trim();
  if (!msg) return false;

  if (/\b(cancel|never\s*mind|stop\s+creat|abort)\b/i.test(msg)) return false;

  if (
    /\b(show|list|find|display|pull\s+up|give\s+me|who\s+are|get\s+me)\b.*\bcustomers?\b/i.test(msg) ||
    /\bcustomers?\s+list\b/i.test(msg)
  ) {
    return true;
  }
  if (/\bhow\s+many\s+customers?\b/i.test(msg)) return true;
  if (detectCustomerFilterIntent(message)) return true;

  const otherCrud = detectCustomerCrudStart(message);
  if (otherCrud && otherCrud !== action.mode) return true;

  if (/\b(vendors?|suppliers?|jobs?|purchase\s+orders?|quotations?|sales\s+orders?)\b/i.test(msg) && !/\bcustomers?\b/i.test(msg)) {
    return true;
  }
  if (/\bhow\s+(?:do|to)\s+i\b/i.test(msg)) return true;

  return false;
}

function shouldPromptDiscard(message: string, action: CustomerActionSession | null | undefined): boolean {
  if (!action) return false;
  if (action.phase === "awaiting_discard_confirm" || action.phase === "awaiting_delete_confirm") return false;
  const interruptible = new Set(["collecting", "confirm", "awaiting_field_value"]);
  if (!interruptible.has(action.phase)) return false;
  return looksLikeFlowInterruption(message, action);
}

function isAffirmative(msg: string): boolean {
  return /^(yes|yeah|yep|confirm|ok|okay|sure|go\s+ahead|do\s+it|create\s+it|save\s+it)/i.test(msg.trim());
}

function isNegative(msg: string): boolean {
  return /^(no|nope|cancel|stop|never\s*mind|don't|do\s+not)/i.test(msg.trim());
}

function nextMissingRequired(draft: Record<string, string>) {
  return CREATE_REQUIRED.find((f) => !draft[f.key]?.trim()) ?? null;
}

export function extractCreateDraftFromMessage(message: string): Partial<Record<string, string>> {
  const normalized = normalizeAiMessage(message);
  const draft: Partial<Record<string, string>> = {};
  const email = normalized.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/);
  if (email) draft.emailAddress = email[0];
  const phone = normalized.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,5}\)?[-.\s]?\d{3,5}[-.\s]?\d{3,5}/);
  if (phone) draft.phoneNo = phone[0].trim();
  const pay = normalized.match(/\b(net\s*\d+|cod)\b/i);
  if (pay) draft.paymentTerms = pay[1];
  const tier = normalized.match(/\b(vip|platinum|gold|silver|bronze)\b/i);
  if (tier) draft.customerTier = tier[1];
  const ship = normalized.match(/\b(dhl(?:\s+express)?|royal\s+mail)\b/i);
  if (ship) draft.shippingMethod = ship[1];
  const named = normalized.match(/\bcreate\s+(?:a\s+)?(?:new\s+)?customer\s+(?:called\s+)?["']?([^"'.]+?)["']?(?:\.|,|$)/i);
  if (named?.[1]) draft.customerName = named[1].trim();
  return draft;
}

function formatDraftSummary(draft: Record<string, string>): string {
  return CREATE_REQUIRED.filter((f) => draft[f.key])
    .map((f) => `${f.label}: ${draft[f.key]}`)
    .join("\n");
}

function detectEditFields(message: string) {
  return EDIT_FIELD_MAP.filter((field) => field.patterns.some((p) => p.test(message)));
}

function extractValueAfterTo(message: string): string | null {
  const m = message.match(/\bto\s+(.+?)\s*$/i);
  return m?.[1]?.replace(/[?.!]+$/, "").trim() || null;
}

export function detectCustomerCrudStart(message: string): "create" | "edit" | "delete" | null {
  const msg = message.toLowerCase();
  if (/\b(how\s+to|how\s+do\s+i|where\s+do\s+i|can\s+we|can\s+i\s+learn)\b/.test(msg)) return null;
  if (/\b(create|add|register|set\s+up)\s+(?:a\s+)?(?:new\s+)?customer\b/i.test(msg)) return "create";
  if (
    /\b(delete|remove|deactivate)\b/i.test(msg) &&
    (extractCustomerNameFromMessage(message) ||
      (/\bcustomers?\b/i.test(msg) && /\b(delete|remove|deactivate)\s+(?:the\s+)?(?:customer\s+)?[a-z]/i.test(msg)))
  ) {
    return "delete";
  }
  if (
    /\b(edit|update|change|modify)\b/i.test(msg) &&
    (extractCustomerNameFromMessage(message) ||
      /\b(his|her|their)\b/i.test(msg) ||
      /\b(customer|payment\s+terms|phone|email|address|tier|credit)\b/i.test(msg))
  ) {
    return "edit";
  }
  return null;
}

export async function handleCustomerCrudMessage(
  message: string,
  action: CustomerActionSession | null | undefined,
  lastCustomer: CustomerSessionFocus | null | undefined,
  userId?: number
): Promise<CustomerCrudResult> {
  const msg = normalizeAiMessage(message).trim();

  if (action?.phase === "awaiting_discard_confirm") {
    if (isAffirmative(msg)) {
      return {
        reply: "Okay — I've discarded that draft.",
        handled: true,
        clearAction: true,
        customerAction: null,
        lastCustomer,
        deferMessage: action.pendingInterruptMessage,
      };
    }
    if (isNegative(msg)) {
      const resumePhase = action.resumePhase || (action.mode === "create" ? "collecting" : "awaiting_field_value");
      const resumed: CustomerActionSession = {
        ...action,
        phase: resumePhase,
        pendingInterruptMessage: undefined,
        resumePhase: undefined,
      };
      if (action.mode === "create") {
        const missing = nextMissingRequired(resumed.draft);
        const summary = Object.keys(resumed.draft).length ? `\n\nSo far:\n${formatDraftSummary(resumed.draft)}` : "";
        return {
          reply: `No problem — let's continue creating your customer.${summary}\n\n${(missing || CREATE_REQUIRED[0]).question}`,
          handled: true,
          customerAction: resumed,
          lastCustomer,
        };
      }
      const who = action.targetCustomerName || "this customer";
      return {
        reply: `No problem — let's continue updating **${who}**. What would you like to change?`,
        handled: true,
        customerAction: resumed,
        lastCustomer,
      };
    }
    return {
      reply: `${discardPrompt(action)}\n\nReply **Yes** to discard or **No** to continue.`,
      handled: true,
      customerAction: action,
      lastCustomer,
      quickReplies: yesNoQuickReplies(),
    };
  }

  if (shouldPromptDiscard(msg, action)) {
    return {
      reply: discardPrompt(action!),
      handled: true,
      customerAction: {
        ...action!,
        phase: "awaiting_discard_confirm",
        pendingInterruptMessage: msg,
        resumePhase: action!.phase,
      },
      lastCustomer,
      quickReplies: yesNoQuickReplies(),
    };
  }

  if (isNegative(msg) && action && (action.phase === "confirm" || action.phase === "awaiting_delete_confirm")) {
    return { reply: "Okay — I've cancelled that.", handled: true, clearAction: true, customerAction: null, lastCustomer };
  }

  if (action?.mode === "create") {
    const draft = { ...action.draft, ...extractCreateDraftFromMessage(msg) };
    const missingBefore = nextMissingRequired(draft);
    if (
      action.phase === "collecting" &&
      missingBefore &&
      !extractCreateDraftFromMessage(msg)[missingBefore.key] &&
      msg.length > 0 &&
      !/^(create|add)\s/i.test(msg) &&
      !isAffirmative(msg)
    ) {
      draft[missingBefore.key] = msg;
    }
    if (action.phase === "confirm") {
      if (!isAffirmative(msg)) {
        return {
          reply: "Reply **Yes** to create this customer or **No** to cancel.",
          handled: true,
          customerAction: action,
          lastCustomer,
          quickReplies: yesNoQuickReplies(),
        };
      }
      const result = await createCustomerViaAi(draft as CustomerAiWritePayload, userId);
      if (result.ok === false) {
        return { reply: result.message, handled: true, customerAction: action, lastCustomer };
      }
      return {
        reply: `Done — **${result.customer.customerName}** has been created.`,
        handled: true,
        clearAction: true,
        customerAction: null,
        lastCustomer: { customerId: result.customer.id, customerName: result.customer.customerName },
      };
    }
    const missing = nextMissingRequired(draft);
    if (missing) {
      const summary = Object.keys(draft).length ? `\n\nSo far:\n${formatDraftSummary(draft)}` : "";
      return {
        reply: `Sure — I'll help you create a new customer.${summary}\n\n${missing.question}`,
        handled: true,
        customerAction: { ...action, phase: "collecting", draft },
        lastCustomer,
      };
    }
    return {
      reply: `**Customer information is complete.**\n${formatDraftSummary(draft)}\n\n**Would you like me to create this customer?** Reply **Yes** to confirm.`,
      handled: true,
      customerAction: { ...action, phase: "confirm", draft },
      lastCustomer,
      quickReplies: yesNoQuickReplies(),
    };
  }

  if (action?.mode === "delete" && action.phase === "awaiting_delete_confirm") {
    if (!isAffirmative(msg)) {
      return {
        reply: `Reply **Yes** to permanently delete **${action.targetCustomerName}** or **No** to cancel.`,
        handled: true,
        customerAction: action,
        lastCustomer,
        quickReplies: yesNoQuickReplies(),
      };
    }
    if (!action.targetCustomerId) {
      return { reply: "Customer not found.", handled: true, clearAction: true, customerAction: null, lastCustomer };
    }
    const result = await deleteCustomerViaAi(action.targetCustomerId);
    if (result.ok === false) {
      return { reply: result.message, handled: true, clearAction: true, customerAction: null, lastCustomer };
    }
    return {
      reply: `**${action.targetCustomerName}** has been removed.`,
      handled: true,
      clearAction: true,
      customerAction: null,
      lastCustomer: null,
    };
  }

  if (action?.mode === "edit" && action.phase === "confirm" && action.pendingEdits?.length) {
    if (!isAffirmative(msg)) {
      const lines = action.pendingEdits.map((e) => `• ${e.label}: ${e.from} → ${e.to}`);
      return {
        reply: `I'll update:\n${lines.join("\n")}\n\nReply **Yes** to save.`,
        handled: true,
        customerAction: action,
        lastCustomer,
        quickReplies: yesNoQuickReplies(),
      };
    }
    const updates: CustomerAiWritePayload = {};
    for (const e of action.pendingEdits) (updates as any)[e.field] = e.to;
    const result = await updateCustomerViaAi(action.targetCustomerId!, updates);
    if (result.ok === false) {
      return { reply: result.message, handled: true, customerAction: action, lastCustomer };
    }
    return {
      reply: `Saved — **${result.customer.customerName}** has been updated.`,
      handled: true,
      clearAction: true,
      customerAction: null,
      lastCustomer: { customerId: result.customer.id, customerName: result.customer.customerName },
    };
  }

  const start = action?.mode || detectCustomerCrudStart(message);
  if (!start) {
    if (lastCustomer && /\b(change|update|edit)\b/i.test(msg)) {
      return handleCustomerCrudMessage(
        msg.replace(/\b(his|her|their)\b/gi, lastCustomer.customerName),
        { mode: "edit", phase: "awaiting_field_value", draft: {}, targetCustomerId: lastCustomer.customerId, targetCustomerName: lastCustomer.customerName },
        lastCustomer,
        userId
      );
    }
    return { reply: "", handled: false, lastCustomer };
  }

  if (start === "create") {
    const draft = extractCreateDraftFromMessage(msg) as Record<string, string>;
    const missing = nextMissingRequired(draft);
    return {
      reply: `Sure — I'll help you create a new customer.\n\n${(missing || CREATE_REQUIRED[0]).question}`,
      handled: true,
      customerAction: { mode: "create", phase: "collecting", draft },
      lastCustomer,
    };
  }

  if (start === "delete") {
    if (/\bdelete\s+all\b/i.test(msg)) {
      return { reply: "I can't delete all customers at once. Please name one customer to delete.", handled: true, lastCustomer };
    }
    const name = extractCustomerNameFromMessage(msg) || lastCustomer?.customerName;
    if (!name) return { reply: "Which customer should I delete?", handled: true, lastCustomer };
    const resolved = await resolveCustomerIdByName(name);
    if (!resolved) return { reply: `No customer named "${name}" found.`, handled: true, lastCustomer };
    if ("ambiguous" in resolved) {
      return {
        reply: `Multiple matches for "${name}":\n${resolved.ambiguous.map((c) => customerChatDisambiguationLine(c)).join("\n")}`,
        handled: true,
        lastCustomer,
      };
    }
    return {
      reply: `I found **${resolved.name}**. Deleting is permanent. Reply **Yes** to confirm.`,
      handled: true,
      customerAction: { mode: "delete", phase: "awaiting_delete_confirm", draft: {}, targetCustomerId: resolved.id, targetCustomerName: resolved.name },
      lastCustomer: { customerId: resolved.id, customerName: resolved.name },
      quickReplies: yesNoQuickReplies(),
    };
  }

  const name = extractCustomerNameFromMessage(msg) || lastCustomer?.customerName || action?.targetCustomerName;
  let customerId = lastCustomer?.customerId || action?.targetCustomerId;
  let customerName = name || undefined;
  if (name && !customerId) {
    const resolved = await resolveCustomerIdByName(name);
    if (!resolved) return { reply: `No customer named "${name}" found.`, handled: true, lastCustomer };
    if ("ambiguous" in resolved) {
      return {
        reply: `Which **${name}**?\n${resolved.ambiguous.map((c) => customerChatDisambiguationLine(c)).join("\n")}`,
        handled: true,
        lastCustomer,
      };
    }
    customerId = resolved.id;
    customerName = resolved.name;
  }

  const fields = detectEditFields(msg);
  const value = extractValueAfterTo(msg);
  if (!fields.length) {
    return {
      reply: `Sure. What would you like to change for **${customerName || "this customer"}**?`,
      handled: true,
      customerAction: { mode: "edit", phase: "awaiting_field_value", draft: {}, targetCustomerId: customerId, targetCustomerName: customerName },
      lastCustomer: customerId && customerName ? { customerId, customerName } : lastCustomer,
    };
  }
  if (fields.length === 1 && fields[0].clarify && !/\b(billing|shipping)\s+address\b/i.test(msg)) {
    return {
      reply: `Change the **billing address** or **shipping address** for **${customerName}**?`,
      handled: true,
      customerAction: { mode: "edit", phase: "awaiting_field_value", draft: {}, targetCustomerId: customerId, targetCustomerName: customerName, awaitingField: fields[0].clarify },
      lastCustomer: customerId && customerName ? { customerId, customerName } : lastCustomer,
    };
  }
  if (!value) {
    return {
      reply: `What should the new ${fields.map((f) => f.label).join(" and ")} be?`,
      handled: true,
      customerAction: { mode: "edit", phase: "awaiting_field_value", draft: {}, targetCustomerId: customerId, targetCustomerName: customerName },
      lastCustomer: customerId && customerName ? { customerId, customerName } : lastCustomer,
    };
  }
  if (!customerId || !customerName) {
    return { reply: "Which customer should I update?", handled: true, lastCustomer };
  }
  const existing = await PoCustomerVendorDataService.hydrateCustomer(customerId);
  const pendingEdits = fields.map((f) => ({
    field: f.key,
    label: f.label,
    from: String((existing as any)?.[f.key] || "not set"),
    to: value,
  }));
  return {
    reply: `I can update **${customerName}**:\n${pendingEdits.map((e) => `• ${e.label}: ${e.from} → ${e.to}`).join("\n")}\n\nReply **Yes** to confirm.`,
    handled: true,
    customerAction: { mode: "edit", phase: "confirm", draft: {}, targetCustomerId: customerId, targetCustomerName: customerName, pendingEdits },
    lastCustomer: { customerId, customerName },
    quickReplies: yesNoQuickReplies(),
  };
}
