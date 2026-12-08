/**
 * Customer AI mega test bank — 400+ generated routing cases.
 * Run: npx ts-node tests/aiCustomerMegaTestBank.test.ts
 */
import {
  generateCustomerAiTestBank,
  intentForCase,
} from "./customerAiTestBankGenerator";

const bank = generateCustomerAiTestBank();
let pass = 0;
let fail = 0;
const failures: string[] = [];
const byCategory = new Map<string, { pass: number; fail: number }>();

for (const tc of bank) {
  const actual = intentForCase(tc);
  const cat = byCategory.get(tc.category) ?? { pass: 0, fail: 0 };
  if (actual === tc.expect) {
    pass++;
    cat.pass++;
  } else {
    fail++;
    cat.fail++;
    failures.push(
      `[${tc.category}] "${tc.message}" → ${actual} (expected ${tc.expect}) [${tc.source}]`
    );
  }
  byCategory.set(tc.category, cat);
}

console.log(`\nCustomer AI Mega Test Bank: ${pass}/${bank.length} (${bank.length} cases)`);
for (const [cat, stats] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const total = stats.pass + stats.fail;
  const mark = stats.fail ? "⚠" : "✓";
  console.log(`  ${mark} ${cat}: ${stats.pass}/${total}`);
}
if (failures.length) {
  console.log(`\nFirst 25 failures (${failures.length} total):`);
  failures.slice(0, 25).forEach((f) => console.log(" ", f));
  process.exit(1);
}
console.log("✅ ALL PASS");
