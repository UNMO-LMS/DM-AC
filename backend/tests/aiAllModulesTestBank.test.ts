/**
 * Full ERP AI routing test bank (~1000 cases) — Customer + Vendor + PO + Q/SO + Item + Job.
 * Organized by module and entity question type (list, count, lookup, field, filter, help, session).
 * Run: npm run test:ai-bank
 */
import { generateCustomerAiTestBank, intentForCase } from "./customerAiTestBankGenerator";
import { generateErpModuleTestBank, intentForErpCase } from "./erpModuleTestBankGenerator";

type Case = {
  module: string;
  entityType?: string;
  questionType?: string;
  category: string;
  message: string;
  expect: string;
  run: () => string;
};

const customerCases: Case[] = generateCustomerAiTestBank().map((tc) => ({
  module: "customer",
  entityType: "customer",
  questionType: tc.category,
  category: tc.category,
  message: tc.message,
  expect: tc.expect,
  run: () => intentForCase(tc),
}));

const erpCases: Case[] = generateErpModuleTestBank().map((tc) => ({
  module: tc.module,
  entityType: tc.entityType,
  questionType: tc.questionType,
  category: tc.category,
  message: tc.message,
  expect: tc.expect,
  run: () => intentForErpCase(tc),
}));

const all = [...customerCases, ...erpCases];
let pass = 0;
let fail = 0;
const failures: string[] = [];
const byModule = new Map<string, { pass: number; fail: number }>();
const byQuestionType = new Map<string, { pass: number; fail: number }>();

for (const tc of all) {
  const actual = tc.run();
  const mod = byModule.get(tc.module) ?? { pass: 0, fail: 0 };
  const qKey = `${tc.module}:${tc.questionType ?? tc.category}`;
  const qt = byQuestionType.get(qKey) ?? { pass: 0, fail: 0 };
  if (actual === tc.expect) {
    pass++;
    mod.pass++;
    qt.pass++;
  } else {
    fail++;
    mod.fail++;
    qt.fail++;
    failures.push(`[${tc.module}/${tc.questionType ?? tc.category}] "${tc.message}" → ${actual} (expected ${tc.expect})`);
  }
  byModule.set(tc.module, mod);
  byQuestionType.set(qKey, qt);
}

console.log(`\nERP AI All-Modules Test Bank: ${pass}/${all.length}`);
console.log("\nBy module:");
for (const [mod, stats] of [...byModule.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const total = stats.pass + stats.fail;
  console.log(`  ${stats.fail ? "⚠" : "✓"} ${mod}: ${stats.pass}/${total}`);
}
const failedTypes = [...byQuestionType.entries()].filter(([, s]) => s.fail > 0);
if (failedTypes.length) {
  console.log("\nBy question type (failures only):");
  for (const [key, stats] of failedTypes.sort((a, b) => b[1].fail - a[1].fail).slice(0, 15)) {
    console.log(`  ⚠ ${key}: ${stats.pass}/${stats.pass + stats.fail}`);
  }
}
if (failures.length) {
  console.log(`\nFirst 30 failures (${failures.length} total):`);
  failures.slice(0, 30).forEach((f) => console.log(" ", f));
  process.exit(1);
}
console.log("✅ ALL PASS");
