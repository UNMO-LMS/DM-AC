/** Off only when INVENTORY_V2_GROUPS_ENABLED is explicitly false/0/no. */
export function isInventoryV2GroupsEnabled(): boolean {
  const raw = String(process.env.INVENTORY_V2_GROUPS_ENABLED ?? "").trim().toLowerCase();
  if (raw === "0" || raw === "false" || raw === "no") return false;
  return true;
}
