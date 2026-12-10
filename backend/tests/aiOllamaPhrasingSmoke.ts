/**
 * Direct Ollama + RAG comparison (skips aiService fast-path).
 * Hard 20s timeout per question. Reports latency and a quality hint.
 *
 * Run: npx ts-node tests/aiOllamaPhrasingSmoke.ts
 */
import "reflect-metadata";
import { AppDataSource } from "../src/config/data-source";
import { PCV_SYSTEM_PROMPT } from "../src/services/poCustomerVendorIntelligence";
import { buildPcvRagContextFromMessage } from "../src/services/pcvRagContextBuilder";

const OLLAMA = (process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
const QUESTION_TIMEOUT_MS = 20_000;
const WARMUP_TIMEOUT_MS = 45_000;

const CASES: Array<{ q: string; expect: RegExp }> = [
  {
    q: "who is amelia jhonson and whats her email",
    expect: /amelia|@|email/i,
  },
  {
    q: "looking for that amelia johnson persons phone number",
    expect: /\+|phone|7700|amelia/i,
  },
  {
    q: "can u tell me payment terms 4 amelia johnson",
    expect: /net\s*30|payment/i,
  },
  {
    q: "need contact deets for oliver smith pls",
    expect: /oliver|@|phone|\+/i,
  },
  {
    q: "anyone named amelia in the system?",
    expect: /amelia|yes|found|customer/i,
  },
];

const MODELS = (process.env.OLLAMA_COMPARE_MODELS || "mistral,llama3.1:8b")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

async function ollamaChat(
  model: string,
  messages: Array<{ role: string; content: string }>,
  timeoutMs: number,
  numPredict: number
): Promise<{ ok: boolean; content: string; ms: number; error?: string }> {
  const started = Date.now();
  try {
    const res = await fetch(`${OLLAMA}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        stream: false,
        keep_alive: "10m",
        options: {
          temperature: 0.1,
          num_ctx: 2048,
          num_predict: numPredict,
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const ms = Date.now() - started;
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, content: "", ms, error: `HTTP ${res.status} ${text.slice(0, 120)}` };
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return { ok: true, content: (data.message?.content || "").trim(), ms };
  } catch (err: any) {
    const ms = Date.now() - started;
    const raw = String(err?.message || err);
    const error = /aborted|timeout/i.test(raw) ? `TIMEOUT (>${Math.round(timeoutMs / 1000)}s)` : raw;
    return { ok: false, content: "", ms, error };
  }
}

async function unload(model: string): Promise<void> {
  await fetch(`${OLLAMA}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt: "", keep_alive: 0 }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => undefined);
}

function preview(text: string, n = 180): string {
  return text.replace(/\s+/g, " ").slice(0, n) + (text.length > n ? "…" : "");
}

async function main() {
  if (!AppDataSource.isInitialized) await AppDataSource.initialize();

  console.log(`Direct RAG+Ollama comparison`);
  console.log(`Question timeout: ${QUESTION_TIMEOUT_MS / 1000}s | Warmup timeout: ${WARMUP_TIMEOUT_MS / 1000}s`);
  console.log(`num_ctx=2048 num_predict=200 (CPU-safe; default llama3.1:8b is already Q4_K_M)\n`);

  const ragCache = new Map<string, string | null>();
  for (const c of CASES) {
    const ctx = await buildPcvRagContextFromMessage(c.q);
    ragCache.set(c.q, ctx);
    console.log(`RAG "${c.q}" → ${ctx ? `${ctx.length} chars` : "NO MATCHING RECORDS"}`);
  }

  const summary: Array<{
    model: string;
    warmupMs: number;
    warmupOk: boolean;
    avgMs: number | null;
    timeouts: number;
    qualityPass: number;
  }> = [];

  for (const model of MODELS) {
    console.log(`\n========== ${model} ==========`);
    const warmup = await ollamaChat(
      model,
      [
        { role: "system", content: "Reply with exactly: ready" },
        { role: "user", content: "hello" },
      ],
      WARMUP_TIMEOUT_MS,
      8
    );
    console.log(
      `warmup: ${warmup.ok ? "ok" : "FAIL"} ${warmup.ms}ms${warmup.error ? ` (${warmup.error})` : ""}`
    );

    let totalMs = 0;
    let timeouts = 0;
    let qualityPass = 0;
    let answered = 0;

    for (const c of CASES) {
      const rag = ragCache.get(c.q);
      if (!rag) {
        console.log(`Q: ${c.q}\n   SKIP — no RAG context\n`);
        continue;
      }
      const result = await ollamaChat(
        model,
        [
          { role: "system", content: `${PCV_SYSTEM_PROMPT}\n\nLIVE DATA:\n${rag}` },
          { role: "user", content: c.q },
        ],
        QUESTION_TIMEOUT_MS,
        200
      );
      const quality = result.ok && c.expect.test(result.content);
      if (result.ok) {
        answered++;
        totalMs += result.ms;
        if (quality) qualityPass++;
      } else if (result.error?.startsWith("TIMEOUT")) {
        timeouts++;
      }
      const flag = !result.ok ? "TIMEOUT/ERR" : quality ? "PASS" : "WEAK";
      console.log(`Q: ${c.q}`);
      console.log(`   ${flag} ${result.ms}ms`);
      console.log(`   A: ${preview(result.content || result.error || "(empty)")}\n`);
    }

    summary.push({
      model,
      warmupMs: warmup.ms,
      warmupOk: warmup.ok,
      avgMs: answered ? Math.round(totalMs / answered) : null,
      timeouts,
      qualityPass,
    });

    await unload(model);
  }

  console.log("\n========== SUMMARY ==========");
  console.log(
    "model".padEnd(22) +
      "warmup_ms".padStart(12) +
      "avg_ms".padStart(10) +
      "timeouts".padStart(10) +
      "quality".padStart(12)
  );
  for (const s of summary) {
    console.log(
      s.model.padEnd(22) +
        String(s.warmupMs).padStart(12) +
        String(s.avgMs ?? "n/a").padStart(10) +
        String(s.timeouts).padStart(10) +
        `${s.qualityPass}/${CASES.length}`.padStart(12)
    );
  }

  await AppDataSource.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
