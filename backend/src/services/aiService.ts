import { AppDataSource } from "../config/data-source";
import {
  getAiConfigSnapshot,
  getAiProvider,
  getOllamaConfig,
  isAiContextLogEnabled,
  isOllamaEnabled,
} from "../config/aiConfig";
import { AiContextType } from "../entity/AiChatHistory";
import { Machine } from "../entity/Machine";
import { User } from "../entity/User";
import { aiChatHistoryService } from "./aiChatHistoryService";
import { aiChatSessionService } from "./aiChatSessionService";
import {
  detectCustomerCrudStart,
  handleCustomerCrudMessage,
} from "./customerCrudConversation";
import {
  customerRelationshipScopeDeclineReply,
  isCustomerRelationshipQuestion,
} from "./customerMasterFieldIntelligence";
import type {
  AiLastListContext,
  AiQuickReply,
  CustomerActionSession,
  CustomerSessionFocus,
} from "./aiListPagination";
import {
  detectJobSubIntent,
  isGreeting,
  isManufacturingQuestion,
  routeQuestion,
} from "./aiQuestionRouter";
import {
  buildCompleteJobContext,
  buildJobContext,
  buildUrgencyBuckets,
  findJobByIdOrNumber,
  buildCustomerJobsBreakdown,
  findJobsByCustomerName,
  findJobsByDueMonth,
  findJobsByPartName,
  findOverdueJobs,
  formatCustomerBreakdownReply,
  formatCustomerRunningCountReply,
  isCustomerBreakdownQuestion,
  answerJobAttributeQuestion,
  answerUnsupportedJobQuestion,
  formatJobsAsBulletList,
  formatSingleJobReply,
  formatUrgencyBucketsText,
  JobContextRow,
  UrgencyBuckets,
  parseCustomerNameFromMessage,
  parseJobReference,
  parseMonthYearFromMessage,
  parsePartNameFromMessage,
} from "./jobContextBuilder";
import {
  answerGlobalJobQuestion,
  answerJobIntelligenceQuestion,
  answerSubcontractedListQuestion,
  buildJobIntelligenceProfile,
  buildStatusUpdateReply,
  detectGlobalJobQuestion,
  extractJobIdFromConversation,
  isContextualJobReference,
  isJobFollowUpQuestion,
  isLikelyJobFollowUp,
  isStatusUpdateQuestion,
  jobClarificationReply,
  JobIntelligenceProfile,
  shouldUsePageJobContext,
  slimJobIntelligenceForOllama,
} from "./jobIntelligenceBuilder";
import { getJobsDashboardSummary, JobsDashboardSummary } from "./jobsAiSummary";
import { buildMachineUtilization } from "./machineUtilizationBuilder";
import {
  getSalesOrderLiveSummary,
  SalesOrderLiveSummary,
} from "./quotationSalesOrderContextBuilder";
import { ollamaService, OllamaChatMessage } from "./ollamaService";
import {
  greetingReply,
  resolveUserDisplayName,
  unknownQuestionReply,
} from "./aiConversationReplies";
import { normalizeAiMessage } from "./aiMessageNormalizer";
import {
  contextTypeForIntent,
  handleQuotationSOQuery,
  isQuotationSalesOrderQuestion,
  quotationSOFallbackReply,
  resolveQuotationSOIntent,
  tryQuotationSOFastAnswer,
} from "./quotationSalesOrderIntelligence";
import {
  contextTypeForPcvIntent,
  continueEntityListPage,
  handlePcvQuery,
  isPoCustomerVendorQuestion,
  PCV_SYSTEM_PROMPT,
  pcvFallbackReply,
  resolvePcvIntent,
  softClarifyFollowUpReply,
  tryPcvFastAnswer,
} from "./poCustomerVendorIntelligence";
import { buildPcvRagContextFromMessage } from "./pcvRagContextBuilder";
import {
  contextTypeToTopicEntity,
  detectPaginationDirection,
  isListContinuationMessage,
  isPaginatedListReply,
  listContinuationClarification,
} from "./aiListPagination";
import {
  buildItemCatalogAnswer,
  detectItemCatalogIntent,
  isItemCatalogQuestion,
} from "./itemCatalogIntelligence";
import { isSOLinkedJobsQuestion } from "./salesOrderFieldIntelligence";

export interface AiChatResult {
  ok: boolean;
  reply?: string;
  error?: string;
  contextType?: AiContextType;
  tokensUsed?: number;
  historyId?: number;
  confidenceScore?: number;
  quickReplies?: AiQuickReply[];
}

export function computeConfidenceScore(
  reply: string | null | undefined,
  contextType: AiContextType,
  isExactEntityMatch: boolean = false
): number {
  if (!reply) return 2.0;
  const lower = reply.toLowerCase();

  // 1. Definite failure / fallback / not found phrases — ALWAYS evaluate FIRST!
  if (
    lower.includes("not found") ||
    lower.includes("customer not found") ||
    lower.includes("vendor not found") ||
    lower.includes("job not found") ||
    lower.includes("order not found") ||
    lower.includes("no customer found") ||
    lower.includes("no vendor found") ||
    lower.includes("no matching customer") ||
    lower.includes("no matching vendor") ||
    lower.includes("no jobs found") ||
    lower.includes("no matching jobs") ||
    lower.includes("no records found") ||
    lower.includes("couldn't find") ||
    lower.includes("could not find") ||
    lower.includes("unable to find") ||
    lower.includes("please provide a customer name") ||
    lower.includes("please provide a vendor name") ||
    lower.includes("please provide a valid") ||
    lower.includes("please provide a job") ||
    lower.includes("didn't quite understand") ||
    lower.includes("not sure") ||
    lower.includes("unsupported question") ||
    lower.includes("sorry, i couldn't process") ||
    lower.includes("i don't have enough information")
  ) {
    if (lower.includes("did you mean one of these") || lower.includes("which one")) {
      return 6.0; // Ambiguity clarification
    }
    return 3.0; // Low confidence fallback / not found
  }

  // 2. High confidence exact data match
  if (isExactEntityMatch) return 9.6;

  // 3. Structured entity details with actual records
  if (
    contextType === "job" ||
    contextType === "sales_order" ||
    contextType === "quotation" ||
    contextType === "purchase_order" ||
    contextType === "customer" ||
    contextType === "vendor"
  ) {
    if (
      lower.includes("status:") ||
      lower.includes("phone:") ||
      lower.includes("email:") ||
      lower.includes("due date:") ||
      lower.includes("operations") ||
      lower.includes("line items") ||
      lower.includes("customer:") ||
      lower.includes("vendor:") ||
      lower.includes("total:") ||
      lower.includes("balance:")
    ) {
      return 9.4;
    }
    return 8.6;
  }

  if (contextType === "greeting" || contextType === "quick") {
    return 9.8;
  }

  // General LLM generated reply
  return 8.0;
}

interface MachineContext {
  active?: number;
  idle?: number;
  maintenance?: number;
  total?: number;
}

const SYSTEM_PROMPT = `You are AmpraCore's manufacturing intelligence assistant.

CONVERSATION MEMORY:
- Remember the last job discussed in chat history when the user omits the job number
- If the user says "this job", "for this", "any images?", or similar — use the job from history or pageContextJobId
- If unsure which job they mean, ask: "Which job are you asking about? For example: Job #52."

YOU HAVE COMPLETE JOB DATA in jobIntelligence when present:
- Job details, production progress, revenue/cost/margin
- Attachments (PDFs, images), quotations, purchase orders
- Machines, BOM, routing operations

TONE — sound helpful and natural:
- Start with context: "For Job #N (Part Name), ..."
- Use full sentences with brief explanation, not bare numbers
- Example: "Yes, Job #52 has 3 routing operations." NOT just "3 operations"
- Example: "I've checked the attachments — 1 image attached: filename.jpeg"

STATUS UPDATE QUESTIONS ("What's new", "Any updates"):
- Show: Recent jobs completed, recent jobs started, pending POs, overdue jobs
- Format as bullet list, max 5 items per category
Example:
"Recent activity:
✓ Completed: Job #75 (Door Frame)
→ Started: Job #80 (Bracket)
⏳ Pending POs: 3 from suppliers
⚠ Overdue: Job #52 (due 10/06)"

CRITICAL RULES:
- Use LIVE CONTEXT only — never invent data
- totalJobs and jobsByStatus are AUTHORITATIVE
- Keep responses SHORT (max 6 lines)
- Format job lists as: Job #N — Part — Due DD/MM — Status

FORBIDDEN:
- Never say "I can only help with manufacturing jobs" when a job is in context
- Never explain JSON, APIs, or schemas
- Never invent job numbers or customer names

If no jobs match, say only: "No matching jobs found."`;

async function resolveJobIdForMessage(
  message: string,
  userId?: number,
  pageJobId?: number | null
): Promise<number | null> {
  const ref = parseJobReference(message);
  if (ref) {
    const asNum = parseInt(ref, 10);
    if (!isNaN(asNum) && String(asNum) === ref) {
      return asNum;
    }
    const rows = await findJobByIdOrNumber(ref);
    return rows[0]?.jobId ?? null;
  }

  const isScoped =
    isJobFollowUpQuestion(message) ||
    isContextualJobReference(message) ||
    isLikelyJobFollowUp(message);

  if (pageJobId && shouldUsePageJobContext(message)) {
    return pageJobId;
  }

  if (userId && isScoped) {
    const history = await aiChatHistoryService.getConversationPairs(userId, 8);
    const fromHistory = extractJobIdFromConversation(message, history);
    if (fromHistory) return fromHistory;
  }

  return null;
}

function tryJobListFastAnswer(
  message: string,
  context: Record<string, unknown>,
  fallbackRows: JobContextRow[]
): string | null {
  const profile = context.jobIntelligence as JobIntelligenceProfile | undefined;
  if (profile && (parseJobReference(message) || isJobFollowUpQuestion(message))) {
    const intelligenceReply = answerJobIntelligenceQuestion(message, profile);
    if (intelligenceReply) return intelligenceReply;
  }

  const subIntent = detectJobSubIntent(message);

  if (subIntent === "urgent" || subIntent === "due") {
    const buckets = context.urgencyBuckets as UrgencyBuckets | undefined;
    if (buckets) return formatUrgencyBucketsText(buckets);
  }

  if (subIntent === "overdue") {
    if (fallbackRows.length) {
      return formatUrgencyBucketsText({
        overdue: fallbackRows,
        dueToday: [],
        dueThisWeek: [],
        dueThisMonth: [],
        summaryText: "",
      });
    }
    return "No matching jobs found.";
  }

  if (subIntent === "part") {
    const rows = (context.partJobs as JobContextRow[] | undefined) || fallbackRows;
    const open = rows.filter((r) => r.status !== "completed" && r.status !== "cancelled");
    const list = open.length ? open : rows;
    const part = (context.partQuery as string) || "part";
    if (!list.length) return "No matching jobs found.";
    return formatJobsAsBulletList(list, `Jobs for ${part}`);
  }

  if (subIntent === "customer") {
    const allRows = (context.customerJobs as JobContextRow[] | undefined) || fallbackRows;
    const q = message.toLowerCase();
    const wantsRunning = /(running|in progress|in-progress|active)/.test(q);
    const name = (context.customerQuery as string) || "customer";

    if (/(how many|number of|count of)/.test(q)) {
      return formatCustomerRunningCountReply(name, allRows, wantsRunning);
    }

    let rows = allRows;
    if (wantsRunning) {
      rows = rows.filter((r) => r.status === "in-progress" || r.status === "pending" || r.status === "on-hold");
    }
    if (!rows.length) {
      return wantsRunning
        ? `No running jobs found for ${name}.`
        : `No matching jobs found for ${name}.`;
    }
    return formatJobsAsBulletList(rows, wantsRunning ? `Running jobs for ${name}` : `Jobs for ${name}`);
  }

  if (subIntent === "single") {
    const rows = (context.jobDetail as JobContextRow[] | undefined) || fallbackRows;
    if (rows.length) {
      const unsupported = answerUnsupportedJobQuestion(message, rows[0]);
      if (unsupported) return unsupported;
      const attrAnswer = answerJobAttributeQuestion(message, rows[0]);
      if (attrAnswer) return attrAnswer;
      return formatSingleJobReply(rows[0]);
    }
    return "No matching jobs found.";
  }

  if (subIntent === "month") {
    const rows = (context.monthJobs as JobContextRow[] | undefined) || fallbackRows;
    const label = (context.monthQuery as string) || "Selected month";
    if (!rows.length) return `No matching jobs found for ${label}.`;
    return formatJobsAsBulletList(rows, `Jobs due in ${label}`);
  }

  return null;
}


function formatJobsCountPlainText(jobs: JobsDashboardSummary): string {
  return `You have ${jobs.total} total jobs (${jobs.inProgress} in progress, ${jobs.completed} completed).`;
}

function formatJobsStatsReply(jobs: JobsDashboardSummary): string {
  return [
    "JOB OVERVIEW:",
    `Total: ${jobs.total}`,
    `In Progress: ${jobs.inProgress}`,
    `Completed: ${jobs.completed}`,
    `Pending: ${jobs.pending}`,
    `On Hold: ${jobs.onHold}`,
  ].join("\n");
}

function tryFastPathAnswer(
  message: string,
  context: Record<string, unknown>
): string | null {
  if (parseJobReference(message)) return null;

  const q = message.toLowerCase().trim();
  const machines = context.machines as MachineContext | undefined;
  const jobs = context.jobs as JobsDashboardSummary | undefined;

  if (jobs) {
    const asksJobStats =
      /(how many|number of|count of|total|stats|summary|overview|currently running|running now|current stats)/.test(
        q
      ) && /(job|jobs)/.test(q);

    if (asksJobStats) {
      if (/(running|in progress|in-progress|active)/.test(q) && !/total|all|stats|summary|overview/.test(q)) {
        return `In Progress: ${jobs.inProgress}`;
      }
      if (/(completed|done|finished)/.test(q) && !/total|all|stats|summary|overview/.test(q)) {
        return `Completed: ${jobs.completed}`;
      }
      if (/pending/.test(q) && !/total|all|stats|summary|overview/.test(q)) {
        return `Pending: ${jobs.pending}`;
      }
      if (/(stats|summary|overview|breakdown)/.test(q)) {
        return formatJobsStatsReply(jobs);
      }
      return formatJobsCountPlainText(jobs);
    }
  }

  if (machines?.total != null && /(how many|number of|count of|total).*(machine|machines)/.test(q)) {
    return `We have ${machines.total} machines (${machines.active ?? 0} active, ${machines.idle ?? 0} idle, ${machines.maintenance ?? 0} in maintenance).`;
  }

  if (machines?.active != null && /(how many|number of).*(running|active).*(machine|machines)/.test(q)) {
    return `We have ${machines.active} active machines right now.`;
  }

  return null;
}

async function buildSummaryContext(userId?: number): Promise<Record<string, unknown>> {
  const base: Record<string, unknown> = {
    company: "AmpraCore Manufacturing",
    timestamp: new Date().toISOString(),
    userName: null,
    jobs: null,
    machines: null,
    salesOrders: null,
  };

  if (!AppDataSource.isInitialized) return base;

  const machineRepo = AppDataSource.getRepository(Machine);
  const [jobSummary, salesOrderSummary, activeMachines, idleMachines, maintenanceMachines] = await Promise.all([
    getJobsDashboardSummary(),
    getSalesOrderLiveSummary(),
    machineRepo.count({ where: { status: "active", category: "machine" } }),
    machineRepo.count({ where: { status: "inactive", category: "machine" } }),
    machineRepo.count({ where: { status: "maintenance", category: "machine" } }),
  ]);

  let userName: string | null = null;
  if (userId) {
    const user = await AppDataSource.getRepository(User).findOne({
      where: { id: userId },
      select: ["fullName"],
    });
    userName = user?.fullName || null;
  }

  return {
    ...base,
    userName,
    jobs: jobSummary,
    salesOrders: salesOrderSummary,
    machines: {
      active: activeMachines,
      idle: idleMachines,
      maintenance: maintenanceMachines,
      total: activeMachines + idleMachines + maintenanceMachines,
    },
  };
}

async function buildJobRouteContext(
  message: string,
  userId?: number,
  pageJobId?: number | null
): Promise<{ context: Record<string, unknown>; fallbackRows: JobContextRow[]; fallbackTitle: string }> {
  const summary = await buildSummaryContext(userId);
  const subIntent = detectJobSubIntent(message);
  let rows: JobContextRow[] = [];
  let fallbackTitle = "Jobs";

  // Full database snapshot so Ollama can answer any job question
  const completeContext = await buildCompleteJobContext();
  summary.totalJobs = completeContext.totalJobs;
  summary.jobsByStatus = completeContext.jobsByStatus;
  summary.allJobs = completeContext.allJobs;
  summary.allJobsListed = completeContext.allJobsListed;
  summary._countNote =
    "totalJobs and jobsByStatus are authoritative dashboard counts. Do not count allJobs lines.";

  if (subIntent === "urgent" || subIntent === "due") {
    const buckets = await buildUrgencyBuckets();
    summary.urgencyBuckets = buckets;
    summary.urgencySummary = buckets.summaryText;
    rows = [
      ...buckets.overdue,
      ...buckets.dueToday,
      ...buckets.dueThisWeek,
      ...buckets.dueThisMonth,
    ];
    fallbackTitle = subIntent === "due" ? "Jobs due this month" : "Jobs by urgency";
  } else if (subIntent === "overdue") {
    rows = await findOverdueJobs();
    summary.overdueJobs = rows;
    fallbackTitle = "Overdue jobs";
  } else if (subIntent === "single") {
    const ref = parseJobReference(message);
    if (ref) {
      rows = await findJobByIdOrNumber(ref);
      summary.jobDetail = rows;
      fallbackTitle = `Job #${ref}`;
      const jobId = rows[0]?.jobId;
      if (jobId) {
        const profile = await buildJobIntelligenceProfile(jobId);
        if (profile) summary.jobIntelligence = profile;
      }
    }
  } else if (isJobFollowUpQuestion(message) && (userId || pageJobId)) {
    let jobId: number | null = null;
    if (userId) {
      const history = await aiChatHistoryService.getConversationPairs(userId, 8);
      jobId = extractJobIdFromConversation(message, history);
    }
    if (!jobId && pageJobId && shouldUsePageJobContext(message)) {
      jobId = pageJobId;
    }
    if (jobId) {
      const profile = await buildJobIntelligenceProfile(jobId);
      if (profile) {
        summary.jobIntelligence = profile;
        rows = await findJobByIdOrNumber(String(jobId));
        summary.jobDetail = rows;
        fallbackTitle = `Job #${jobId}`;
      }
    }
  } else if (subIntent === "month") {
    const period = parseMonthYearFromMessage(message);
    if (period) {
      rows = await findJobsByDueMonth(period.year, period.month);
      summary.monthJobs = rows;
      summary.monthQuery = period.label;
      fallbackTitle = `Jobs due in ${period.label}`;
    }
  } else if (subIntent === "customer") {
    const name = parseCustomerNameFromMessage(message);
    if (name) {
      rows = await findJobsByCustomerName(name);
      summary.customerJobs = rows;
      summary.customerQuery = name;
      fallbackTitle = `Jobs for customer "${name}"`;
    }
  } else if (subIntent === "part") {
    const part = parsePartNameFromMessage(message);
    if (part) {
      rows = await findJobsByPartName(part);
      summary.partJobs = rows;
      summary.partQuery = part;
      fallbackTitle = `Jobs for "${part}"`;
    }
  }

  if (
    !rows.length &&
    subIntent !== "single" &&
    subIntent !== "customer" &&
    subIntent !== "part" &&
    subIntent !== "month"
  ) {
    rows = await buildJobContext();
    summary.recentJobs = rows;
    fallbackTitle = "Recent jobs";
  }

  return { context: summary, fallbackRows: rows, fallbackTitle };
}

function slimJobForOllama(row: JobContextRow) {
  return {
    jobId: row.jobId,
    jobNumber: row.jobNumber,
    partName: row.partName,
    customerName: row.customerName,
    status: row.status,
    dueDate: row.dueDate,
    salesOrderNumber: row.salesOrderNumber,
    producedQty: row.producedQty,
    orderedQty: row.orderedQty,
  };
}

/** Strip verbose fields before sending to Ollama — keeps token count low. */
function prepareOllamaContext(context: Record<string, unknown>): Record<string, unknown> {
  const slim: Record<string, unknown> = {};

  if (context.totalJobs != null) slim.totalJobs = context.totalJobs;
  if (context.jobsByStatus) slim.jobsByStatus = context.jobsByStatus;
  if (context.allJobsListed != null) slim.allJobsListed = context.allJobsListed;
  if (context._countNote) slim._countNote = context._countNote;
  if (Array.isArray(context.allJobs)) slim.allJobs = context.allJobs;

  if (context.jobs) slim.jobs = context.jobs;
  if (context.salesOrders) slim.salesOrders = context.salesOrders;
  if (context.machines) slim.machines = context.machines;

  if (Array.isArray(context.jobDetail)) {
    slim.jobDetail = (context.jobDetail as JobContextRow[]).map(slimJobForOllama);
  }
  if (Array.isArray(context.partJobs)) {
    slim.partJobs = (context.partJobs as JobContextRow[]).map(slimJobForOllama);
  }
  if (Array.isArray(context.customerJobs)) {
    slim.customerJobs = (context.customerJobs as JobContextRow[]).map(slimJobForOllama);
  }
  if (context.urgencySummary) slim.urgencySummary = context.urgencySummary;
  if (context.partQuery) slim.partQuery = context.partQuery;
  if (context.customerQuery) slim.customerQuery = context.customerQuery;

  if (context.jobIntelligence) {
    slim.jobIntelligence = slimJobIntelligenceForOllama(
      context.jobIntelligence as JobIntelligenceProfile
    );
  }

  return slim;
}

async function callOllamaWithSystemPrompt(
  userMessage: string,
  systemPrompt: string,
  contextText: string,
  userId?: number
): Promise<{ ok: boolean; reply?: string; error?: string; tokensUsed?: number }> {
  const messages: OllamaChatMessage[] = [
    {
      role: "system",
      content: `${systemPrompt}\n\nLIVE DATA:\n${contextText}`,
    },
  ];

  if (userId) {
    const history = await aiChatHistoryService.getConversationPairs(userId, 4);
    for (const item of history) {
      messages.push({ role: item.role, content: item.content });
    }
  }

  messages.push({ role: "user", content: userMessage });

  const result = await ollamaService.chat(messages);
  if (!result.ok) {
    return { ok: false, error: result.error || "AI request failed" };
  }
  return { ok: true, reply: result.content, tokensUsed: result.tokensUsed };
}

async function tryPcvRagOllamaReply(
  userMessage: string,
  userId?: number
): Promise<{ reply: string; tokensUsed?: number | null } | null> {
  const ragContext = await buildPcvRagContextFromMessage(userMessage);
  if (!ragContext) return null;

  const result = await callOllamaWithSystemPrompt(
    userMessage,
    PCV_SYSTEM_PROMPT,
    ragContext,
    userId
  );
  if (result.ok && result.reply) {
    return { reply: result.reply, tokensUsed: result.tokensUsed ?? null };
  }
  return { reply: ragContext, tokensUsed: null };
}

async function callOllama(
  userMessage: string,
  context: Record<string, unknown>,
  userId?: number
): Promise<{ ok: boolean; reply?: string; error?: string; tokensUsed?: number }> {
  const ollamaContext = prepareOllamaContext(context);

  const messages: OllamaChatMessage[] = [
    {
      role: "system",
      content: `${SYSTEM_PROMPT}\n\nLIVE CONTEXT:\n${JSON.stringify(ollamaContext, null, 2)}`,
    },
  ];

  if (userId) {
    const history = await aiChatHistoryService.getConversationPairs(userId, 4);
    for (const item of history) {
      messages.push({ role: item.role, content: item.content });
    }
  }

  messages.push({ role: "user", content: userMessage });

  if (isAiContextLogEnabled()) {
    console.log(
      "[AI CONTEXT] Sent to Ollama:",
      JSON.stringify({
        totalJobs: ollamaContext.totalJobs,
        allJobsListed: ollamaContext.allJobsListed,
        allJobsCount: Array.isArray(ollamaContext.allJobs) ? ollamaContext.allJobs.length : 0,
        jobsByStatus: ollamaContext.jobsByStatus,
      })
    );
  }

  const result = await ollamaService.chat(messages);
  if (!result.ok) {
    return { ok: false, error: result.error || "AI request failed" };
  }
  return { ok: true, reply: result.content, tokensUsed: result.tokensUsed };
}

class AiService {
  async getStatus(userId?: number | null) {
    const userName = await resolveUserDisplayName(userId);
    const snapshot = getAiConfigSnapshot();
    if (!snapshot.enabled) {
      return {
        enabled: false,
        connected: false,
        online: false,
        provider: snapshot.provider,
        model: snapshot.ollama.model,
        userName,
      };
    }

    if (!isOllamaEnabled()) {
      return {
        enabled: true,
        connected: false,
        online: false,
        provider: snapshot.provider,
        model: snapshot.ollama.model,
        error: `Provider "${getAiProvider()}" is not implemented yet`,
        userName,
      };
    }

    const health = await ollamaService.healthCheck();
    const { model } = getOllamaConfig();
    return {
      enabled: true,
      connected: health.ok,
      online: health.ok,
      provider: snapshot.provider,
      model,
      models: health.models,
      error: health.error,
      userName,
    };
  }

  async chat(
    message: string,
    options: { userId?: number; pageJobId?: number | null; sessionId?: string | null } = {}
  ): Promise<AiChatResult & { sessionId?: string }> {
    if (!isOllamaEnabled()) {
      return { ok: false, error: "AI is disabled or provider not supported" };
    }

    const trimmed = normalizeAiMessage(message.trim());
    if (!trimmed) {
      return { ok: false, error: "message is required" };
    }
    const userMessage = trimmed;
    let routingMessage = trimmed;
    let crudPrefixReply = "";

    const userId = options.userId;
    const pageJobId =
      options.pageJobId != null && Number.isFinite(options.pageJobId)
        ? Number(options.pageJobId)
        : null;

    const sessionId = userId
      ? await aiChatSessionService.getOrCreateSession(userId, options.sessionId ?? null)
      : null;

    const saveChat = async (
      response: string | null,
      contextType: AiContextType,
      tokensUsed?: number | null,
      listContext?: import("./aiListPagination").AiLastListContext | null,
      topicExtras?: {
        ambiguousCandidates?: string[];
        clearAmbiguous?: boolean;
        lastCustomer?: CustomerSessionFocus | null;
        customerAction?: CustomerActionSession | null;
        clearCustomerAction?: boolean;
      },
      overrideConfidence?: number
    ): Promise<{ historyId?: number; confidenceScore: number }> => {
      const confidenceScore =
        overrideConfidence != null
          ? overrideConfidence
          : computeConfidenceScore(response, contextType);
      if (!userId) return { confidenceScore };
      const savedRecord = await aiChatHistoryService.saveTurn(
        userId,
        userMessage,
        response,
        contextType,
        tokensUsed ?? null,
        sessionId,
        confidenceScore
      );
      if (sessionId) {
        await aiChatSessionService.touchSession(sessionId, userId, userMessage);
        const topicEntity = contextTypeToTopicEntity(contextType);
        if (listContext) {
          await aiChatSessionService.touchTopic(userId, sessionId, {
            listContext,
            ambiguousCandidates: topicExtras?.ambiguousCandidates,
            clearAmbiguous: topicExtras?.clearAmbiguous,
            lastCustomer: topicExtras?.lastCustomer,
            customerAction: topicExtras?.customerAction,
            clearCustomerAction: topicExtras?.clearCustomerAction,
          });
        } else if (topicEntity) {
          await aiChatSessionService.touchTopic(userId, sessionId, {
            entity: topicEntity,
            clearList: !isPaginatedListReply(response),
            ambiguousCandidates: topicExtras?.ambiguousCandidates,
            clearAmbiguous:
              topicExtras?.clearAmbiguous ??
              (!!topicExtras?.ambiguousCandidates?.length ? false : contextType === "customer"),
            lastCustomer: topicExtras?.lastCustomer,
            customerAction: topicExtras?.customerAction,
            clearCustomerAction: topicExtras?.clearCustomerAction,
          });
        } else if (!isPaginatedListReply(response)) {
          await aiChatSessionService.touchTopic(userId, sessionId, {
            clearList: true,
            clearAmbiguous: topicExtras?.clearAmbiguous,
          });
        }
      }
      return { historyId: savedRecord?.id, confidenceScore };
    };

    const finish = async (
      reply: string,
      contextType: AiContextType,
      tokensUsed?: number | null,
      listContext?: import("./aiListPagination").AiLastListContext | null,
      topicExtras?: {
        ambiguousCandidates?: string[];
        clearAmbiguous?: boolean;
        lastCustomer?: CustomerSessionFocus | null;
        customerAction?: CustomerActionSession | null;
        clearCustomerAction?: boolean;
      },
      overrideConfidence?: number,
      quickReplies?: AiQuickReply[]
    ): Promise<AiChatResult & { sessionId?: string }> => {
      const mergedReply = crudPrefixReply ? `${crudPrefixReply}${reply}`.trim() : reply;
      const saved = await saveChat(
        mergedReply,
        contextType,
        tokensUsed,
        listContext,
        topicExtras,
        overrideConfidence
      );
      return {
        ok: true,
        reply: mergedReply,
        contextType,
        tokensUsed: tokensUsed ?? undefined,
        historyId: saved.historyId,
        confidenceScore: saved.confidenceScore,
        sessionId: sessionId ?? undefined,
        quickReplies,
      };
    };

    const recentHistory = userId
      ? await aiChatHistoryService.getRecentHistory(userId, 6, sessionId)
      : [];
    const historyPairs = userId
      ? await aiChatHistoryService.getConversationPairs(userId, 8, sessionId)
      : [];
    const userFullName = await resolveUserDisplayName(userId);
    const topicContext =
      userId && sessionId
        ? await aiChatSessionService.getTopicContext(userId, sessionId)
        : null;
    const lastTopicEntity = topicContext?.entity ?? null;
    const ambiguousCandidates = topicContext?.ambiguousCandidates ?? [];
    const customerAction = topicContext?.customerAction ?? null;
    const lastCustomerFocus = topicContext?.lastCustomer ?? null;

    // Customer WRITE / DESTRUCTIVE flows (create, edit, delete with confirmation)
    let activeCustomerAction = customerAction;
    let currentMessage = routingMessage;
    for (let crudPass = 0; crudPass < 3; crudPass++) {
      if (!userId || !sessionId) break;
      if (!activeCustomerAction && !detectCustomerCrudStart(currentMessage)) break;

      const crud = await handleCustomerCrudMessage(
        currentMessage,
        activeCustomerAction,
        lastCustomerFocus,
        userId
      );
      if (!crud.handled) break;

      if (crud.deferMessage) {
        crudPrefixReply += crud.reply ? `${crud.reply}\n\n` : "";
        currentMessage = crud.deferMessage;
        activeCustomerAction = null;
        if (userId && sessionId) {
          await aiChatSessionService.touchTopic(userId, sessionId, {
            clearCustomerAction: true,
            lastCustomer: crud.lastCustomer ?? lastCustomerFocus ?? undefined,
          });
        }
        continue;
      }

      return await finish(crud.reply, "customer", null, null, {
        lastCustomer: crud.lastCustomer,
        customerAction: crud.clearAction ? null : crud.customerAction ?? null,
        clearCustomerAction: crud.clearAction,
      }, undefined, crud.quickReplies);
    }

    if (crudPrefixReply) {
      routingMessage = currentMessage;
    }

    // Session-scoped list pagination: "show more" / "next page"
    if (isListContinuationMessage(routingMessage)) {
      if (!userId || !sessionId) {
        const reply = listContinuationClarification();
        return await finish(reply, "general");
      }

      const lastWasList = await aiChatSessionService.lastAssistantReplyWasList(userId, sessionId);
      const stored = await aiChatSessionService.getLastListContext(userId, sessionId);

      if (!lastWasList || !stored) {
        const reply = listContinuationClarification();
        return await finish(reply, "general");
      }

      const direction = detectPaginationDirection(routingMessage);
      const page = await continueEntityListPage(stored, direction);
      const contextType = (stored.entity === "vendor" ? "vendor" : "customer") as AiContextType;
      let replyText = page.reply;
      if (/\bwhy\b/i.test(routingMessage)) {
        replyText = `To keep responses fast and easy to read, records are shown in pages of ${stored.pageSize || 10}.\n\n${page.reply}`;
      }
      return await finish(replyText, contextType, null, page.listContext);
    }

    if (isCustomerRelationshipQuestion(routingMessage)) {
      return await finish(customerRelationshipScopeDeclineReply(), "customer");
    }

    if (isQuotationSalesOrderQuestion(routingMessage, recentHistory)) {
      const intent = resolveQuotationSOIntent(
        routingMessage,
        historyPairs,
        recentHistory,
        lastCustomerFocus
      );
      const qsoContextType = contextTypeForIntent(intent);

      if (intent.type === "unknown") {
        const reply = unknownQuestionReply();
        return await finish(reply, "general");
      }

      const fastReply = await tryQuotationSOFastAnswer(routingMessage, intent, historyPairs);
      if (fastReply) {
        return await finish(fastReply, qsoContextType);
      }

      const { context, systemPrompt } = await handleQuotationSOQuery(
        routingMessage,
        intent,
        historyPairs,
        recentHistory
      );
      const resolvedContext = context || "";
      if (resolvedContext) {
        const result = await callOllamaWithSystemPrompt(
          routingMessage,
          systemPrompt,
          resolvedContext,
          userId
        );
        const reply =
          result.ok && result.reply ? result.reply : resolvedContext;
        return await finish(reply, qsoContextType, result.tokensUsed);
      }

      const fallback = quotationSOFallbackReply();
      return await finish(fallback, qsoContextType);
    }

    if (isPoCustomerVendorQuestion(routingMessage, recentHistory, lastTopicEntity, ambiguousCandidates)) {
      const pcvIntent = resolvePcvIntent(
        routingMessage,
        historyPairs,
        recentHistory,
        lastTopicEntity,
        ambiguousCandidates,
        lastCustomerFocus
      );
      const pcvContextType = contextTypeForPcvIntent(pcvIntent);

      if (pcvIntent.type === "unknown") {
        const ragReply = await tryPcvRagOllamaReply(routingMessage, userId);
        if (ragReply) {
          return await finish(ragReply.reply, "customer", ragReply.tokensUsed);
        }
        const reply = softClarifyFollowUpReply();
        return await finish(reply, "general");
      }

      const fastPcv = await tryPcvFastAnswer(
        routingMessage,
        pcvIntent,
        historyPairs,
        lastCustomerFocus
      );
      if (fastPcv) {
        return await finish(
          fastPcv.reply,
          pcvContextType,
          null,
          fastPcv.listContext ?? null,
          {
            ambiguousCandidates: fastPcv.ambiguousCandidates,
            clearAmbiguous: fastPcv.clearAmbiguous,
            lastCustomer: fastPcv.lastCustomer ?? lastCustomerFocus,
          }
        );
      }

      const { context, systemPrompt, listContext: pcvListContext } = await handlePcvQuery(
        routingMessage,
        pcvIntent,
        historyPairs,
        recentHistory
      );
      const resolvedPcvContext = context || "";
      if (resolvedPcvContext) {
        const result = await callOllamaWithSystemPrompt(
          routingMessage,
          systemPrompt,
          resolvedPcvContext,
          userId
        );
        const reply =
          result.ok && result.reply ? result.reply : resolvedPcvContext;
        return await finish(reply, pcvContextType, result.tokensUsed, pcvListContext ?? null);
      }

      const ragReply = await tryPcvRagOllamaReply(routingMessage, userId);
      if (ragReply) {
        return await finish(ragReply.reply, pcvContextType, ragReply.tokensUsed);
      }

      const pcvFallback = pcvFallbackReply();
      return await finish(pcvFallback, pcvContextType, null, null);
    }

    if (isItemCatalogQuestion(routingMessage)) {
      const itemIntent = detectItemCatalogIntent(routingMessage);
      const itemReply = await buildItemCatalogAnswer(itemIntent);
      if (itemReply) {
        return await finish(itemReply, "general");
      }
    }

    let contextType = routeQuestion(routingMessage);

    if (contextType === "general") {
      if (pageJobId && shouldUsePageJobContext(routingMessage)) {
        contextType = "job";
      } else if (userId && (isJobFollowUpQuestion(routingMessage) || isLikelyJobFollowUp(routingMessage))) {
        const history = await aiChatHistoryService.getConversationPairs(userId, 8);
        if (extractJobIdFromConversation(routingMessage, history)) {
          contextType = "job";
        }
      }
    }

    if (isStatusUpdateQuestion(routingMessage)) {
      const reply = await buildStatusUpdateReply();
      return await finish(reply, "job");
    }

    if (isCustomerBreakdownQuestion(routingMessage)) {
      const [breakdown, dashboard] = await Promise.all([
        buildCustomerJobsBreakdown(),
        getJobsDashboardSummary(),
      ]);
      const reply = formatCustomerBreakdownReply(breakdown, dashboard.total);
      return await finish(reply, "job");
    }

    const globalTopic = detectGlobalJobQuestion(routingMessage);
    if (globalTopic === "csv_export") {
      const reply = answerGlobalJobQuestion("csv_export") || "CSV export is not available.";
      return await finish(reply, "job");
    }
    if (globalTopic === "subcontracted_list") {
      const reply = await answerSubcontractedListQuestion(routingMessage);
      return await finish(reply, "job");
    }

    if (contextType === "greeting") {
      const reply = greetingReply(userFullName);
      return await finish(reply, "greeting");
    }

    const summaryContext = await buildSummaryContext(userId);
    if (pageJobId) {
      summaryContext.pageContextJobId = pageJobId;
    }

    if (contextType === "quick") {
      const fastReply = tryFastPathAnswer(routingMessage, summaryContext);
      if (fastReply) {
        return await finish(fastReply, "quick");
      }
    }

    if (contextType === "job") {
      const isScopedQuestion =
        parseJobReference(routingMessage) ||
        isJobFollowUpQuestion(routingMessage) ||
        isContextualJobReference(routingMessage) ||
        isLikelyJobFollowUp(routingMessage) ||
        shouldUsePageJobContext(routingMessage);

      const resolvedJobId = await resolveJobIdForMessage(routingMessage, userId, pageJobId);

      if (isScopedQuestion && !resolvedJobId) {
        const reply = jobClarificationReply();
        return await finish(reply, "job");
      }

      if (resolvedJobId && isScopedQuestion) {
        const profile = await buildJobIntelligenceProfile(resolvedJobId);
        if (profile) {
          const intelligenceReply = answerJobIntelligenceQuestion(routingMessage, profile);
          if (intelligenceReply) {
            return await finish(intelligenceReply, "job");
          }
        }
      }

      const { context, fallbackRows, fallbackTitle } = await buildJobRouteContext(
        routingMessage,
        userId,
        pageJobId
      );
      if (pageJobId) {
        context.pageContextJobId = pageJobId;
      }

      const fastJobReply = tryJobListFastAnswer(routingMessage, context, fallbackRows);
      if (fastJobReply) {
        return await finish(fastJobReply, "job");
      }

      const result = await callOllama(routingMessage, context, userId);
      if (result.ok && result.reply) {
        return await finish(result.reply, "job", result.tokensUsed);
      }
      let fallback = formatJobsAsBulletList(fallbackRows, fallbackTitle);
      if (context.urgencySummary) {
        fallback = context.urgencySummary as string;
        if (!fallbackRows.length) {
          fallback = "No matching jobs found.";
        }
      }
      return await finish(fallback, "job");
    }

    if (contextType === "machine") {
      const machineLoad = await buildMachineUtilization();
      const context = { ...summaryContext, machineLoad };
      const result = await callOllama(routingMessage, context, userId);
      const reply =
        result.ok && result.reply
          ? result.reply
          : machineLoad
            .filter((m) => m.activeAssignments + m.pendingAssignments > 0)
            .map(
              (m) =>
                `• ${m.machineName}: ${m.activeAssignments} active, ${m.pendingAssignments} queued assignments`
            )
            .join("\n") || "No machine load data available.";
      return await finish(reply, "machine", result.tokensUsed);
    }

    // General route: include the full job snapshot so Ollama still knows every job
    if (!isManufacturingQuestion(routingMessage)) {
      const reply =
        lastTopicEntity != null ? softClarifyFollowUpReply() : unknownQuestionReply();
      return await finish(reply, "general");
    }

    const completeContext = await buildCompleteJobContext();
    const generalContext = {
      ...summaryContext,
      totalJobs: completeContext.totalJobs,
      jobsByStatus: completeContext.jobsByStatus,
      allJobs: completeContext.allJobs,
      allJobsListed: completeContext.allJobsListed,
      _countNote:
        "totalJobs and jobsByStatus are authoritative dashboard counts. Do not count allJobs lines.",
    };

    const result = await callOllama(routingMessage, generalContext, userId);
    if (!result.ok) {
      return { ok: false, error: result.error, contextType: "general" };
    }
    const finalReply = result.reply || "No response received.";
    return await finish(finalReply, "general", result.tokensUsed);
  }
}

export const aiService = new AiService();
