import { getOllamaConfig } from "../config/aiConfig";

export interface OllamaChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
  /** Base64-encoded images (no data: prefix) for vision models */
  images?: string[];
}

export interface OllamaHealthResult {
  ok: boolean;
  models: string[];
  error?: string;
}

export interface OllamaChatResult {
  ok: boolean;
  content?: string;
  error?: string;
  tokensUsed?: number;
}

export type OllamaChatOptions = {
  model?: string;
  /** JSON Schema or `"json"` for structured output */
  format?: Record<string, unknown> | "json";
  timeoutMs?: number;
};

class OllamaService {
  private getConfig() {
    return getOllamaConfig();
  }

  async healthCheck(): Promise<OllamaHealthResult> {
    const { baseUrl, healthTimeoutMs } = this.getConfig();
    try {
      const res = await fetch(`${baseUrl}/api/tags`, {
        method: "GET",
        signal: AbortSignal.timeout(healthTimeoutMs),
      });
      if (!res.ok) {
        return { ok: false, models: [], error: `Ollama returned ${res.status}` };
      }
      const data = (await res.json()) as { models?: Array<{ name?: string }> };
      const models = (data.models || [])
        .map((m) => m.name)
        .filter((name): name is string => Boolean(name));
      return { ok: true, models };
    } catch (err: any) {
      return { ok: false, models: [], error: err?.message || "Ollama unreachable" };
    }
  }

  async chat(
    messages: OllamaChatMessage[],
    options: OllamaChatOptions = {}
  ): Promise<OllamaChatResult> {
    const { baseUrl, model: defaultModel, chatTimeoutMs } = this.getConfig();
    const model = options.model || defaultModel;
    const timeoutMs = options.timeoutMs || chatTimeoutMs;
    try {
      const body: Record<string, unknown> = {
        model,
        messages,
        stream: false,
      };
      if (options.format != null) {
        body.format = options.format;
      }
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        return { ok: false, error: text || `Ollama chat returned ${res.status}` };
      }
      const data = (await res.json()) as {
        message?: { content?: string };
        eval_count?: number;
        prompt_eval_count?: number;
      };
      const content = data.message?.content?.trim();
      if (!content) {
        return { ok: false, error: "Empty response from Ollama" };
      }
      const tokenSum = (data.eval_count ?? 0) + (data.prompt_eval_count ?? 0);
      const tokensUsed = tokenSum > 0 ? tokenSum : undefined;
      return { ok: true, content, tokensUsed };
    } catch (err: any) {
      const msg = err?.message || "Ollama chat failed";
      if (/aborted|timeout/i.test(msg)) {
        const secs = Math.round(timeoutMs / 1000);
        return {
          ok: false,
          error: `The AI model took too long to respond (>${secs}s). Please try again — shorter questions answer faster.`,
        };
      }
      return { ok: false, error: msg };
    }
  }

  async warmUp(): Promise<boolean> {
    const result = await this.chat([
      { role: "system", content: "Reply with exactly: ready" },
      { role: "user", content: "hello" },
    ]);
    return result.ok;
  }
}

export const ollamaService = new OllamaService();
