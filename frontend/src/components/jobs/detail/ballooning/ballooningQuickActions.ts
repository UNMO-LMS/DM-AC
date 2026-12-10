import type { BallooningQuickAction } from "./ballooningTypes";

export function isBallooningQuickActionDisabled(
  action: BallooningQuickAction,
  input: { busy?: boolean; attachBusy?: boolean; extractionInProgress?: boolean }
): boolean {
  if (action === "new_drawing") {
    return Boolean(input.extractionInProgress || input.attachBusy);
  }
  return Boolean(input.busy || input.attachBusy);
}
