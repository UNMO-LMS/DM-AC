/**
 * AI integration feature flags.
 * Defaults to disabled so a fresh deploy is inert.
 */

export type AiProvider = "none" | "ollama" | "openai" | "claude";

function envInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return defaultValue;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : defaultValue;
}

export function getAiProvider(): AiProvider {
  const raw = (process.env.AI_PROVIDER || "none").trim().toLowerCase();
  if (raw === "ollama" || raw === "openai" || raw === "claude") return raw;
  return "none";
}

export function isAiEnabled(): boolean {
  return getAiProvider() !== "none";
}

export function isOllamaEnabled(): boolean {
  return getAiProvider() === "ollama";
}

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  healthTimeoutMs: number;
  chatTimeoutMs: number;
}

export function getOllamaConfig(): OllamaConfig {
  const legacyTimeout = envInt("OLLAMA_TIMEOUT_MS", 0);
  return {
    baseUrl: (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, ""),
    // Keep Mistral as default until an 8B model is proven live-chat viable on the VPS.
    // llama3.1:8b / Q4_0 timed out (>20s) on 8GB CPU; do not ship without hardware confirmation.
    model: (process.env.OLLAMA_MODEL || "mistral").trim(),
    healthTimeoutMs: envInt("OLLAMA_HEALTH_TIMEOUT_MS", 10000),
    chatTimeoutMs:
      envInt("OLLAMA_CHAT_TIMEOUT_MS", 0) ||
      legacyTimeout ||
      180000,
  };
}

export interface AiConfigSnapshot {
  provider: AiProvider;
  enabled: boolean;
  ollama: {
    url: string;
    model: string;
    healthTimeoutMs: number;
    chatTimeoutMs: number;
  };
}

export function getAiJobContextLimit(): number {
  return envInt("AI_JOB_CONTEXT_LIMIT", 20);
}

/** Max jobs included in the full Ollama snapshot (counts still use dashboard totals). */
export function getAiCompleteJobLimit(): number {
  return envInt("AI_COMPLETE_JOB_LIMIT", 500);
}

export function isAiContextLogEnabled(): boolean {
  return process.env.AI_CONTEXT_LOG === "true" || process.env.AI_DEBUG === "true";
}

export function getAiHistoryLimit(): number {
  return envInt("AI_HISTORY_LIMIT", 50);
}

export function getAiHistoryRetentionDays(): number {
  return envInt("AI_HISTORY_RETENTION_DAYS", 30);
}

export function getAiUrgentDays(): number {
  return envInt("AI_URGENT_DAYS", 7);
}

export function getAiMonthLookahead(): number {
  return envInt("AI_MONTH_LOOKAHEAD", 30);
}

export function getAiConfigSnapshot(): AiConfigSnapshot {
  const provider = getAiProvider();
  const ollama = getOllamaConfig();
  return {
    provider,
    enabled: provider !== "none",
    ollama: {
      url: ollama.baseUrl,
      model: ollama.model,
      healthTimeoutMs: ollama.healthTimeoutMs,
      chatTimeoutMs: ollama.chatTimeoutMs,
    },
  };
}
