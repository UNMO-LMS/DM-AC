/**
 * FO run-piece rule: planned run = (qty - 1) × run/pc when First-Off is required.
 * Default OFF — identical behaviour to legacy qty × run until explicitly enabled.
 *
 * FO_RUN_PIECE_RULE=1|true|on|yes enables the rule.
 */
export function isFoRunPieceRuleEnabled(): boolean {
  const raw = String(process.env.FO_RUN_PIECE_RULE ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on" || raw === "yes";
}
