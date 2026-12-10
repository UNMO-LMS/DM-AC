/**
 * Estimation module config — Ollama-only, fully ENV-driven.
 *
 * Safe VPS default: AI mapping/vision OFF until you set ESTIMATION_AI=ollama
 * (or ESTIMATION_VISION_PROVIDER=ollama). Text-layer + heuristic still work.
 */

import { getOllamaConfig } from "./aiConfig";

function envFlag(name: string, defaultOn: boolean): boolean {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return defaultOn;
  const v = raw.trim().toLowerCase();
  if (["0", "false", "off", "no", "none"].includes(v)) return false;
  if (["1", "true", "on", "yes"].includes(v)) return true;
  return defaultOn;
}

function envInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return defaultValue;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : defaultValue;
}

/**
 * Master switch for Estimation LLM calls (schema mapping + chat + vision).
 * Accepts: ollama | none  (aliases: on/true → ollama, off/false → none)
 * Also honors legacy ESTIMATION_VISION_PROVIDER.
 */
export function getEstimationAiProvider(): "ollama" | "none" {
  const primary = (process.env.ESTIMATION_AI || process.env.ESTIMATION_VISION_PROVIDER || "none")
    .trim()
    .toLowerCase();
  if (["ollama", "on", "true", "1", "yes"].includes(primary)) return "ollama";
  return "none";
}

export function getEstimationVisionProvider(): "ollama" | "none" {
  return getEstimationAiProvider();
}

export function isEstimationAiEnabled(): boolean {
  return getEstimationAiProvider() === "ollama";
}

/** OCR step (tesseract). Default on; set ESTIMATION_OCR=off to skip. */
export function isEstimationOcrEnabled(): boolean {
  return envFlag("ESTIMATION_OCR", true);
}

/**
 * Vision VL last-resort. Default off on small VPS — turn on only after
 * pulling a small model (e.g. qwen2.5vl:3b) via ESTIMATION_VISION=on.
 */
export function isEstimationVisionEnabled(): boolean {
  if (!isEstimationAiEnabled()) return false;
  return envFlag("ESTIMATION_VISION", false);
}

/** Text → schema LLM mapping. Follows master AI switch unless ESTIMATION_TEXT_LLM=off. */
export function isEstimationTextLlmEnabled(): boolean {
  if (!isEstimationAiEnabled()) return false;
  return envFlag("ESTIMATION_TEXT_LLM", true);
}

export function getEstimationTextModel(): string {
  return (
    process.env.ESTIMATION_TEXT_MODEL ||
    process.env.OLLAMA_MODEL ||
    getOllamaConfig().model ||
    "mistral"
  ).trim();
}

/** Vision model tag in Ollama (only used when ESTIMATION_VISION=on). */
export function getEstimationVisionModel(): string {
  return (process.env.ESTIMATION_VISION_MODEL || "qwen2.5vl:3b").trim();
}

export function getEstimationMaxUploadMb(): number {
  return envInt("ESTIMATION_MAX_UPLOAD_MB", 25);
}

export function getEstimationChatTimeoutMs(): number {
  const n = envInt("ESTIMATION_CHAT_TIMEOUT_MS", 0);
  if (n > 0) return n;
  return getOllamaConfig().chatTimeoutMs;
}

/** Minimum title-block signal score (0–1) to skip OCR. */
export function getEstimationTextGateThreshold(): number {
  const raw = process.env.ESTIMATION_TEXT_GATE_THRESHOLD;
  const n = raw ? parseFloat(raw) : 0.45;
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : 0.45;
}

/** Snapshot for ops / health endpoints. */
export function getEstimationConfigSnapshot() {
  return {
    ai: getEstimationAiProvider(),
    textLlm: isEstimationTextLlmEnabled(),
    ocr: isEstimationOcrEnabled(),
    vision: isEstimationVisionEnabled(),
    textModel: getEstimationTextModel(),
    visionModel: getEstimationVisionModel(),
    maxUploadMb: getEstimationMaxUploadMb(),
    chatTimeoutMs: getEstimationChatTimeoutMs(),
    textGateThreshold: getEstimationTextGateThreshold(),
    ollamaUrl: getOllamaConfig().baseUrl,
  };
}
