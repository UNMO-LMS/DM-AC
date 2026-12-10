import { AppDataSource } from "../config/data-source";
import { Machine } from "../entity/Machine";
import { Vendor } from "../entity/Vendor";

/**
 * Keep Scheduling Subcontractors columns in sync with Vendor.profilePicture.
 * Subcontractor machines are matched by exact vendor name + category.
 */
export async function syncVendorProfileToSubcontractorMachine(vendor: {
  vendorName?: string | null;
  profilePicture?: string | null;
}): Promise<void> {
  const name = (vendor.vendorName || "").trim();
  if (!name) return;

  const machineRepo = AppDataSource.getRepository(Machine);
  const machine = await machineRepo.findOne({
    where: { name, category: "subcontractor" } as any,
  });
  if (!machine) return;

  const next = vendor.profilePicture || null;
  if ((machine.imageUrl || null) === next) return;
  machine.imageUrl = next;
  await machineRepo.save(machine);
}

/** Prefer live Vendor.profilePicture over a stale Machine.imageUrl for subcontractor rows. */
export async function enrichMachinesWithVendorImages<T extends { name?: string; category?: string; imageUrl?: string | null }>(
  machines: T[]
): Promise<T[]> {
  const subs = machines.filter((m) => (m.category || "") === "subcontractor");
  if (subs.length === 0) return machines;

  const vendorRepo = AppDataSource.getRepository(Vendor);
  const vendors = await vendorRepo.find({
    select: ["vendorName", "profilePicture"],
  });
  const byName = new Map<string, string | null>();
  for (const v of vendors) {
    const key = (v.vendorName || "").trim().toLowerCase();
    if (!key) continue;
    byName.set(key, v.profilePicture || null);
  }

  return machines.map((m) => {
    if ((m.category || "") !== "subcontractor") return m;
    const pic = byName.get((m.name || "").trim().toLowerCase());
    if (pic) return { ...m, imageUrl: pic };
    return m;
  });
}
