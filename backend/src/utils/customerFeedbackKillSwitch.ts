/**
 * Customer feedback emails and the public feedback form are **off by default**.
 * Set ENABLE_CUSTOMER_FEEDBACK_EMAIL=true on the server when you want them again.
 *
 * Legacy env (still supported):
 * - DISABLE_CUSTOMER_FEEDBACK_EMAIL=true  → force off
 * - DISABLE_CUSTOMER_FEEDBACK_EMAIL=false → force on (even without ENABLE_*)
 */
export function isCustomerFeedbackDisabled(): boolean {
  if (process.env.DISABLE_CUSTOMER_FEEDBACK_EMAIL === "true") return true;
  if (process.env.DISABLE_CUSTOMER_FEEDBACK_EMAIL === "false") return false;

  if (process.env.ENABLE_CUSTOMER_FEEDBACK_EMAIL === "true") return false;

  return true;
}
