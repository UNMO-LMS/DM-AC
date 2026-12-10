/**
 * Parser smoke test for canonical guide (no DB).
 * Run: npx ts-node tests/aiCanonicalGuideParser.test.ts
 */
import { countGuideCases, getDefaultGuidePath, parseCanonicalGuide } from "./aiCanonicalGuideParser";

const categories = parseCanonicalGuide();
const total = countGuideCases(categories);

if (total < 80 || total > 110) {
  console.error(`Expected ~80–100 cases, got ${total}`);
  process.exit(1);
}

const multi = categories.filter((c) => c.multiTurn);
if (multi.length < 3) {
  console.error("Expected at least 3 multi-turn categories");
  process.exit(1);
}

console.log(`✅ Canonical guide parser: ${categories.length} categories, ${total} cases`);
console.log(`   Guide: ${getDefaultGuidePath()}`);
for (const c of categories) {
  console.log(`   · ${c.name}: ${c.cases.length}${c.multiTurn ? " (multi-turn)" : ""}`);
}
