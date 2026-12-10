/**
 * Session-scoped AI topic + list pagination.
 * Stored in ai_chat_sessions.last_list_context (JSON) — one column, not a second session system.
 */

export const AI_LIST_PAGE_SIZE = 10;

/** Entities we track for conversational follow-ups. */
export type AiTopicEntity =
  | "customer"
  | "vendor"
  | "purchase_order"
  | "job"
  | "item"
  | "quotation"
  | "sales_order";

export type AiListEntity = "customer" | "vendor";
export type AiListMode = "list" | "search";

/** Canonical customer.status values used in UI + DB (case-insensitive match). */
export const CUSTOMER_STATUS_VALUES = ["Active", "Pending", "Inactive"] as const;
export type CustomerStatusValue = (typeof CUSTOMER_STATUS_VALUES)[number];

export interface AiListPageState {
  mode: AiListMode;
  searchTerm?: string;
  offset: number;
  pageSize: number;
  total: number;
}

/** Active customer for pronoun follow-ups ("change his email"). */
export interface CustomerSessionFocus {
  customerId?: number;
  customerName: string;
}

/** Multi-turn create / edit / delete wizard state. */
export interface CustomerActionSession {
  mode: "create" | "edit" | "delete";
  phase:
    | "collecting"
    | "confirm"
    | "awaiting_delete_confirm"
    | "awaiting_edit_target"
    | "awaiting_field_value"
    | "awaiting_discard_confirm";
  draft: Record<string, string>;
  targetCustomerId?: number;
  targetCustomerName?: string;
  pendingEdits?: Array<{ field: string; label: string; from: string; to: string }>;
  awaitingField?: string;
  editFieldsRequested?: string[];
  /** User message to run after they confirm discarding an in-progress flow. */
  pendingInterruptMessage?: string;
  /** Phase to return to when user declines discarding the draft. */
  resumePhase?: CustomerActionSession["phase"];
}

export interface AiQuickReply {
  label: string;
  value: string;
}

/**
 * Full session topic blob in last_list_context.
 * `list` is only set after a paginated list reply; entity persists across count/detail/etc.
 */
export interface AiSessionTopicContext {
  entity: AiTopicEntity;
  updatedAt: string;
  list?: AiListPageState | null;
  /** Ordered codes from the last ambiguous name disambiguation prompt. */
  ambiguousCandidates?: string[];
  /** Last customer viewed/edited in this session (for "his", "their"). */
  lastCustomer?: CustomerSessionFocus | null;
  /** In-progress create/edit/delete flow. */
  customerAction?: CustomerActionSession | null;
}

/** Convenience shape for list "show more" (entity must be customer|vendor). */
export interface AiLastListContext {
  entity: AiListEntity;
  mode: AiListMode;
  searchTerm?: string;
  offset: number;
  pageSize: number;
  total: number;
  updatedAt: string;
}

const CONTINUATION =
  /^(show\s+more|see\s+more|next\s+page|go\s+to\s+(?:the\s+)?next\s+page|next|continue|give\s+me\s+the\s+next(?:\s+\d+)?|show\s+(?:me\s+)?more\s+(?:customers?|vendors?)|show\s+(?:the\s+)?previous\s+page|previous\s+page|previous|prev|go\s+back|back|start\s+again\s+(?:from\s+)?(?:the\s+)?first\s+page|first\s+page|start\s+over|restart|why\s+(?:the\s+)?rest(?:\s+\d+)?\s*(?:were\s+)?(?:not\s+)?(?:shown|displayed)?|where\s+(?:are|is)\s+the\s+rest|what\s+about\s+the\s+rest|show\s+(?:me\s+)?the\s+rest|why\s+(?:were\s+)?only\s+\d+.*|why\s+only\s+\d+.*)\s*[?.!]*$/i;

export function isListContinuationMessage(message: string): boolean {
  const msg = String(message || "").trim();
  if (CONTINUATION.test(msg)) return true;
  return /^(show\s+more(?:\s+(?:customers?|vendors?))?|next\s+page|go\s+to\s+(?:the\s+)?next\s+page|show\s+me\s+more\s+(?:customers?|vendors?)|give\s+me\s+(?:the\s+)?next(?:\s+\d+)?|show\s+(?:the\s+)?previous\s+page|previous\s+page|previous|prev|go\s+back|back|start\s+again\s+(?:from\s+)?(?:the\s+)?first\s+page|first\s+page|start\s+over|restart|why\s+(?:the\s+)?rest(?:\s+\d+)?\s*(?:were\s+)?(?:not\s+)?(?:shown|displayed)?|where\s+(?:are|is)\s+the\s+rest|what\s+about\s+the\s+rest|show\s+(?:me\s+)?the\s+rest|why\s+(?:were\s+)?only\s+\d+.*|why\s+only\s+\d+.*)\s*[?.!]*$/i.test(msg);
}

export function detectPaginationDirection(message: string): "next" | "prev" | "first" {
  const msg = String(message || "").trim().toLowerCase();
  if (/\b(first\s+page|start\s+again|start\s+over|restart)\b/i.test(msg)) {
    return "first";
  }
  if (/\b(prev|previous|previous\s+page|go\s+back|back)\b/i.test(msg)) {
    return "prev";
  }
  return "next";
}

export function isPaginatedListReply(text: string | null | undefined): boolean {
  if (!text) return false;
  return (
    /\b(here are your customers|sure, here are your customers|customers matching)\b/i.test(text) ||
    /\b(here are your vendors|sure, here are your vendors|vendors matching)\b/i.test(text) ||
    /\bALL\s+(CUSTOMERS|VENDORS)\s*\(\d+\)/i.test(text) ||
    /\b(CUSTOMERS|VENDORS)\s+MATCHING\b/i.test(text)
  );
}

export function listContinuationClarification(): string {
  return "Show more of what? Ask for a customer or vendor list first, then say \"show more\".";
}

export function softClarifyReply(): string {
  return "Sorry, I didn't quite catch that — could you clarify what you're asking about?";
}

export function formatListPageHeader(
  entity: AiListEntity,
  mode: AiListMode,
  total: number,
  offset: number,
  pageCount: number,
  searchTerm?: string
): string {
  const shownFrom = pageCount === 0 ? 0 : offset + 1;
  const shownTo = offset + pageCount;
  const range =
    pageCount === 0
      ? ""
      : `Showing ${shownFrom}–${shownTo} of ${total}`;

  if (entity === "customer") {
    if (mode === "search") {
      const term = searchTerm || "";
      return range
        ? `Here are customers matching "${term}" — ${range}:`
        : `Here are customers matching "${term}":`;
    }
    return range
      ? `Sure, here are your customers — ${range}:`
      : "Sure, here are your customers:";
  }
  if (mode === "search") {
    const term = searchTerm || "";
    return range
      ? `Here are vendors matching "${term}" — ${range}:`
      : `Here are vendors matching "${term}":`;
  }
  return range
    ? `Sure, here are your vendors — ${range}:`
    : "Sure, here are your vendors:";
}

export function advanceListContext(
  ctx: AiLastListContext,
  pageCount: number
): AiLastListContext | null {
  const nextOffset = ctx.offset + pageCount;
  if (nextOffset >= ctx.total) return null;
  return {
    ...ctx,
    offset: nextOffset,
    updatedAt: new Date().toISOString(),
  };
}

export function listContextToTopic(list: AiLastListContext): AiSessionTopicContext {
  return {
    entity: list.entity,
    updatedAt: list.updatedAt || new Date().toISOString(),
    list: {
      mode: list.mode,
      searchTerm: list.searchTerm,
      offset: list.offset,
      pageSize: list.pageSize,
      total: list.total,
    },
  };
}

export function topicToListContext(
  topic: AiSessionTopicContext | null | undefined
): AiLastListContext | null {
  if (!topic || (topic.entity !== "customer" && topic.entity !== "vendor")) return null;
  const list = topic.list;
  if (
    !list ||
    (list.mode !== "list" && list.mode !== "search") ||
    typeof list.offset !== "number" ||
    typeof list.pageSize !== "number" ||
    typeof list.total !== "number"
  ) {
    return null;
  }
  return {
    entity: topic.entity,
    mode: list.mode,
    searchTerm: list.searchTerm,
    offset: list.offset,
    pageSize: list.pageSize,
    total: list.total,
    updatedAt: topic.updatedAt,
  };
}

/** Normalize legacy flat list blobs and new topic blobs. */
export function parseSessionTopicContext(
  raw: unknown
): AiSessionTopicContext | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const entity = obj.entity;
  if (typeof entity !== "string") return null;
  const known: AiTopicEntity[] = [
    "customer",
    "vendor",
    "purchase_order",
    "job",
    "item",
    "quotation",
    "sales_order",
  ];
  if (!known.includes(entity as AiTopicEntity)) return null;

  // Legacy #5 shape: { entity, mode, offset, pageSize, total, searchTerm? }
  if (
    (obj.mode === "list" || obj.mode === "search") &&
    typeof obj.offset === "number" &&
    typeof obj.pageSize === "number" &&
    typeof obj.total === "number" &&
    obj.list === undefined
  ) {
    return {
      entity: entity as AiTopicEntity,
      updatedAt:
        typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
      list: {
        mode: obj.mode,
        searchTerm: typeof obj.searchTerm === "string" ? obj.searchTerm : undefined,
        offset: obj.offset,
        pageSize: obj.pageSize,
        total: obj.total,
      },
    };
  }

  let list: AiListPageState | null | undefined;
  if (obj.list === null) {
    list = null;
  } else if (obj.list && typeof obj.list === "object") {
    const l = obj.list as Record<string, unknown>;
    if (
      (l.mode === "list" || l.mode === "search") &&
      typeof l.offset === "number" &&
      typeof l.pageSize === "number" &&
      typeof l.total === "number"
    ) {
      list = {
        mode: l.mode,
        searchTerm: typeof l.searchTerm === "string" ? l.searchTerm : undefined,
        offset: l.offset,
        pageSize: l.pageSize,
        total: l.total,
      };
    }
  }

  return {
    entity: entity as AiTopicEntity,
    updatedAt:
      typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
    list: list ?? null,
    ambiguousCandidates: Array.isArray(obj.ambiguousCandidates)
      ? obj.ambiguousCandidates.filter((c): c is string => typeof c === "string")
      : undefined,
    lastCustomer:
      obj.lastCustomer && typeof obj.lastCustomer === "object"
        ? {
            customerId:
              typeof (obj.lastCustomer as CustomerSessionFocus).customerId === "number"
                ? (obj.lastCustomer as CustomerSessionFocus).customerId
                : undefined,
            customerName: String((obj.lastCustomer as CustomerSessionFocus).customerName || ""),
          }
        : undefined,
    customerAction:
      obj.customerAction && typeof obj.customerAction === "object"
        ? (obj.customerAction as CustomerActionSession)
        : undefined,
  };
}

export function contextTypeToTopicEntity(
  contextType: string | null | undefined
): AiTopicEntity | null {
  switch (contextType) {
    case "customer":
      return "customer";
    case "vendor":
      return "vendor";
    case "purchase_order":
      return "purchase_order";
    case "job":
      return "job";
    case "quotation":
      return "quotation";
    case "sales_order":
      return "sales_order";
    default:
      return null;
  }
}

/**
 * Extract a customer status qualifier from natural language.
 * Does NOT treat "current" as Active (that produced misleading replies).
 */
export function extractCustomerStatusFilter(
  message: string
): CustomerStatusValue | null {
  const msg = String(message || "").toLowerCase();
  if (/\binactive\b/.test(msg)) return "Inactive";
  if (/\bpending\b/.test(msg)) return "Pending";
  if (/\bactive\b/.test(msg)) return "Active";
  return null;
}

/**
 * Count/status follow-up with no entity noun — needs last-entity from session.
 * e.g. "How many are in pending list?" / "How many are active?"
 */
export function isAmbiguousEntityCountFollowUp(message: string): boolean {
  const msg = String(message || "").trim();
  if (!msg) return false;
  if (
    /\b(customers?|vendors?|suppliers?|jobs?|items?|quotations?|sales\s+orders?|purchase\s+orders?)\b/i.test(
      msg
    )
  ) {
    return false;
  }
  return (
    /\b(how\s+many|number\s+of|count\s+of|what(?:'s|\s+is)\s+the\s+count)\b/i.test(msg) ||
    /\bhow\s+many\s+are\b/i.test(msg)
  );
}

export function isAmbiguousEntityFollowUp(message: string): boolean {
  if (isAmbiguousEntityCountFollowUp(message)) return true;
  const msg = String(message || "").trim();
  if (
    /\b(customers?|vendors?|suppliers?|jobs?|items?|purchase\s+orders?)\b/i.test(msg)
  ) {
    return false;
  }
  // "show pending", "list the active ones", "the pending list"
  return (
    /\b(show|list|get|view)\b.*\b(pending|active|inactive)\b/i.test(msg) ||
    /\b(pending|active|inactive)\s+(list|ones?|customers?|vendors?)\b/i.test(msg)
  );
}

/** Follow-up after an ambiguous duplicate-name prompt (e.g. "the second one"). */
export function isDisambiguationSelectionFollowUp(message: string): boolean {
  const msg = String(message || "").trim();
  if (!msg) return false;
  if (extractCustomerCode(msg)) return true;
  if (
    /\b(the\s+)?(first|second|third|fourth|1st|2nd|3rd|4th)\s+one\b/i.test(msg) ||
    /\bshow\s+me\s+(that|the)\s+record\b/i.test(msg) ||
    /\bthe\s+customer\s+with\s+that\s+code\b/i.test(msg) ||
    /\bshow\s+me\s+the\s+one\s+with\s+code\b/i.test(msg)
  ) {
    return true;
  }
  return false;
}

function extractCustomerCode(message: string): string | null {
  const m = String(message || "").match(/\b(CUST[-\w]+)\b/i);
  return m?.[1] ? m[1].toUpperCase() : null;
}

/** Pick a candidate code from an ordinal follow-up ("the second one"). */
export function pickDisambiguationCandidate(
  message: string,
  candidates: string[]
): string | null {
  if (!candidates.length) return null;
  const code = extractCustomerCode(message);
  if (code) {
    const hit = candidates.find((c) => c.toUpperCase() === code);
    return hit ?? code;
  }

  const msg = String(message || "").toLowerCase();
  const ordinals: Array<[RegExp, number]> = [
    [/\b(first|1st)\b/, 0],
    [/\b(second|2nd)\b/, 1],
    [/\b(third|3rd)\b/, 2],
    [/\b(fourth|4th)\b/, 3],
  ];
  for (const [pattern, idx] of ordinals) {
    if (pattern.test(msg) && idx < candidates.length) {
      return candidates[idx];
    }
  }
  return null;
}
