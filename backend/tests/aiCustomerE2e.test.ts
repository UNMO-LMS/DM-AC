/**
 * End-to-end customer AI tests — canonical guide → aiService.chat() → reply assertions.
 * Run: npm run test:ai-e2e-customer
 *
 * Requires: DB + AI_PROVIDER=ollama (set in .env or shell).
 * Does NOT require Ollama to be running for most customer fast-path replies.
 */
import "reflect-metadata";
import { randomUUID } from "crypto";
import { AppDataSource } from "../src/config/data-source";
import { User } from "../src/entity/User";
import { aiService } from "../src/services/aiService";
import { isOllamaEnabled } from "../src/config/aiConfig";
import {
  countGuideCases,
  getDefaultGuidePath,
  parseCanonicalGuide,
  type E2eCategory,
} from "./aiCanonicalGuideParser";
import { evaluateAssertions } from "./aiE2eAssertions";

interface CaseOutcome {
  category: string;
  message: string;
  turn?: number;
  pass: boolean;
  detail?: string;
  replyPreview?: string;
}

async function resolveTestUserId(): Promise<number> {
  const fromEnv = process.env.AI_E2E_USER_ID;
  if (fromEnv && /^\d+$/.test(fromEnv)) return Number(fromEnv);
  const repo = AppDataSource.getRepository(User);
  const user = await repo.findOne({ where: {}, order: { id: "ASC" } });
  if (!user) throw new Error("No users in DB — set AI_E2E_USER_ID or seed a user.");
  return user.id;
}

async function runCategory(
  category: E2eCategory,
  userId: number
): Promise<CaseOutcome[]> {
  const outcomes: CaseOutcome[] = [];
  const sessionId = category.freshSession || category.multiTurn ? randomUUID() : randomUUID();

  const sorted = [...category.cases].sort((a, b) => (a.turn ?? 1) - (b.turn ?? 1));

  for (const tc of sorted) {
    const result = await aiService.chat(tc.message, { userId, sessionId });
    const evalResult = evaluateAssertions(result, tc.assertions);

    outcomes.push({
      category: tc.category,
      message: tc.message,
      turn: tc.turn,
      pass: evalResult.pass,
      detail: evalResult.detail,
      replyPreview: result.reply?.slice(0, 100)?.replace(/\n/g, " "),
    });

    if (!evalResult.pass) {
      // Continue remaining cases in category to surface all failures
    }
  }

  return outcomes;
}

async function main() {
  // data-source loads .env with override:true — re-apply for E2E after imports
  process.env.AI_PROVIDER = process.env.AI_E2E_AI_PROVIDER || "ollama";

  if (!isOllamaEnabled()) {
    console.error(
      "\n❌ AI_PROVIDER must be 'ollama' for E2E tests (aiService.chat gate).\n" +
        "   Set AI_PROVIDER=ollama in .env or run: AI_PROVIDER=ollama npm run test:ai-e2e-customer\n"
    );
    process.exit(1);
  }

  const guidePath = process.env.AI_E2E_GUIDE ?? getDefaultGuidePath();
  const categories = parseCanonicalGuide(guidePath);
  const totalCases = countGuideCases(categories);

  console.log(`\nCanonical E2E — ${pathBasename(guidePath)}`);
  console.log(`Categories: ${categories.length} | Cases: ${totalCases}\n`);

  try {
    await AppDataSource.initialize();
  } catch (e: any) {
    console.error(
      "\n❌ Database unavailable — E2E tests need a running MySQL instance.\n" +
        `   ${e.message}\n` +
        "   Start your DB or point .env at a test database, then re-run.\n"
    );
    process.exit(1);
  }
  const userId = await resolveTestUserId();
  console.log(`Test user id: ${userId}\n`);

  const allOutcomes: CaseOutcome[] = [];
  for (const cat of categories) {
    const outcomes = await runCategory(cat, userId);
    allOutcomes.push(...outcomes);
  }

  await AppDataSource.destroy().catch(() => undefined);

  let pass = 0;
  let fail = 0;
  const byCategory = new Map<string, { pass: number; fail: number }>();

  for (const o of allOutcomes) {
    const stats = byCategory.get(o.category) ?? { pass: 0, fail: 0 };
    if (o.pass) {
      pass++;
      stats.pass++;
    } else {
      fail++;
      stats.fail++;
    }
    byCategory.set(o.category, stats);
  }

  console.log(`Customer E2E: ${pass}/${allOutcomes.length}`);
  for (const [name, stats] of [...byCategory.entries()]) {
    const icon = stats.fail ? "⚠" : "✓";
    console.log(`  ${icon} ${name}: ${stats.pass}/${stats.pass + stats.fail}`);
  }

  const failures = allOutcomes.filter((o) => !o.pass);
  if (failures.length) {
    console.log(`\nFailures (${failures.length}):`);
    for (const f of failures.slice(0, 40)) {
      const turn = f.turn != null ? ` [turn ${f.turn}]` : "";
      console.log(`  [${f.category}]${turn} "${f.message}"`);
      console.log(`    → ${f.detail}`);
      if (f.replyPreview) console.log(`    reply: ${f.replyPreview}…`);
    }
    if (failures.length > 40) console.log(`  … +${failures.length - 40} more`);
    process.exit(1);
  }

  console.log("\n✅ ALL E2E PASS");
}

function pathBasename(p: string): string {
  const parts = p.split(/[/\\]/);
  return parts[parts.length - 1] ?? p;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
