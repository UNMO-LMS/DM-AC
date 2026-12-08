/**
 * Session ID sync checklist — run after session lifecycle changes.
 * npx ts-node tests/aiSessionIdSync.test.ts
 */
import { isValidAiSessionId } from "../src/utils/aiSessionId";

const cases: Array<[string, boolean]> = [
  ["550e8400-e29b-41d4-a716-446655440000", true],
  ["session_1710000000000", false],
  ["session_123", false],
  ["", false],
  ["not-a-uuid", false],
  ["550e8400-e29b-41d4-a716-44665544000", false],
];

let pass = 0;
let fail = 0;
for (const [id, expected] of cases) {
  const actual = isValidAiSessionId(id);
  if (actual === expected) {
    pass++;
  } else {
    fail++;
    console.log(`FAIL: isValidAiSessionId("${id}") => ${actual}, expected ${expected}`);
  }
}

console.log(`\nSession ID validation: ${pass}/${pass + fail}`);
if (fail) process.exit(1);
console.log("✅ ALL PASS");
