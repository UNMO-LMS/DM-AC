/**
 * Customer CRUD flow — interruption + Yes/No discard.
 * Run: npx ts-node tests/aiCustomerCrudFlow.test.ts
 */
import { handleCustomerCrudMessage } from "../src/services/customerCrudConversation";
import type { CustomerActionSession } from "../src/services/aiListPagination";

const createDraft: CustomerActionSession = {
  mode: "create",
  phase: "collecting",
  draft: { customerName: "ABC Furniture", phoneNo: "+44 7700 900123" },
};

async function run() {
  let pass = 0;
  let fail = 0;

  const assert = (name: string, ok: boolean, detail?: string) => {
    if (ok) {
      pass++;
    } else {
      fail++;
      console.log(`  FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
    }
  };

  const interrupt = await handleCustomerCrudMessage("Show me all customers", createDraft, null);
  assert(
    "list request interrupts create flow",
    interrupt.handled === true &&
      interrupt.customerAction?.phase === "awaiting_discard_confirm" &&
      interrupt.customerAction?.pendingInterruptMessage === "Show me all customers"
  );
  assert(
    "discard prompt has Yes/No buttons",
    (interrupt.quickReplies?.length ?? 0) === 2 &&
      interrupt.quickReplies?.[0]?.value === "Yes" &&
      interrupt.quickReplies?.[1]?.value === "No"
  );

  const discardYes = await handleCustomerCrudMessage(
    "Yes",
    interrupt.customerAction!,
    null
  );
  assert(
    "Yes discards draft and defers original request",
    discardYes.clearAction === true && discardYes.deferMessage === "Show me all customers"
  );

  const resumed = await handleCustomerCrudMessage(
    "No",
    interrupt.customerAction!,
    null
  );
  assert(
    "No resumes create flow",
    resumed.handled === true &&
      resumed.customerAction?.phase === "collecting" &&
      /continue creating/i.test(resumed.reply)
  );

  const confirm = await handleCustomerCrudMessage(
    "maybe later",
    {
      mode: "create",
      phase: "confirm",
      draft: {
        customerName: "X",
        phoneNo: "1",
        emailAddress: "a@b.com",
        shippingMethod: "DHL",
        billingAddress: "A",
        shippingAddress: "B",
      },
    },
    null
  );
  assert(
    "create confirm offers Yes/No buttons",
    (confirm.quickReplies?.length ?? 0) === 2
  );

  console.log(`\naiCustomerCrudFlow: ${pass}/${pass + fail}`);
  if (fail) process.exit(1);
  console.log("✅ ALL PASS");
}

void run();
