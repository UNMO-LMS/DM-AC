/**
 * Customer chat replies must not expose internal CUST-xxxx IDs.
 * Run: npx ts-node tests/aiCustomerChatDisplay.test.ts
 */

import {
  formatCustomerAmbiguousReply,
  formatCustomerMasterAnswer,
  formatCustomerSuggestionsReply,
} from "../src/services/customerMasterFieldIntelligence";
import type { Customer } from "../src/entity/Customer";

const sample: Customer = {
  id: 1,
  customerCode: "CUST-201",
  customerName: "Amelia Johnson",
  phoneNo: "+44 7700 900245",
  emailAddress: "amelia@example.com",
  company: "Acme Ltd",
  status: "Active",
} as Customer;

function assertNoCodes(label: string, text: string) {
  if (/\bCUST[-#][A-Z0-9]/i.test(text)) {
    throw new Error(`${label} exposed customer code:\n${text}`);
  }
}

async function main() {
  assertNoCodes("ambiguous", formatCustomerAmbiguousReply([sample, { ...sample, id: 2, emailAddress: "other@example.com" }], "Amelia"));
  assertNoCodes("suggestions", formatCustomerSuggestionsReply([sample], "Amleia"));
  assertNoCodes("full details", await formatCustomerMasterAnswer(sample, "full_details"));
  assertNoCodes("not found", await formatCustomerMasterAnswer(null, "full_details"));
  assertNoCodes("exists", await formatCustomerMasterAnswer(sample, "exists_check"));

  console.log("✅ aiCustomerChatDisplay — no CUST codes in chat replies");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
