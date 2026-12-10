/**
 * Seed two demo company licenses (Ampracore + Strategic).
 *
 * Usage:
 *   node -r ts-node/register src/scripts/seed-app-licenses.ts
 *   # or after build:
 *   node dist/scripts/seed-app-licenses.js
 *
 * Optional env:
 *   LICENSE_AMPRA_API_URL=https://ampracore.com
 *   LICENSE_STRATEGIC_API_URL=https://strategic.ampracore.com
 */
import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { AppLicense } from "../entity/AppLicense";

const SEEDS = [
  {
    licenseKey: "AMPRA-CORE-DEMO-2026",
    companyName: "Ampracore",
    companySlug: "ampracore",
    brandKey: "ampracore" as const,
    apiBaseUrl: (process.env.LICENSE_AMPRA_API_URL || "https://ampracore.com").replace(/\/$/, ""),
    notes: "Demo license for Ampracore deployment",
  },
  {
    licenseKey: "STRAT-INNO-DEMO-2026",
    companyName: "Strategic Innovations",
    companySlug: "strategic",
    brandKey: "strategic" as const,
    apiBaseUrl: (
      process.env.LICENSE_STRATEGIC_API_URL ||
      process.env.PUBLIC_APP_URL ||
      "https://strategic.ampracore.com"
    ).replace(/\/$/, ""),
    notes: "Demo license for Strategic Innovations deployment",
  },
];

async function main() {
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(AppLicense);

  for (const seed of SEEDS) {
    let row = await repo.findOne({ where: { licenseKey: seed.licenseKey } });
    if (!row) {
      row = repo.create({
        ...seed,
        isActive: 1,
        activatedAt: null,
        lastValidatedAt: null,
      });
    } else {
      row.companyName = seed.companyName;
      row.companySlug = seed.companySlug;
      row.brandKey = seed.brandKey;
      row.apiBaseUrl = seed.apiBaseUrl;
      row.notes = seed.notes;
      row.isActive = 1;
    }
    await repo.save(row);
    console.log(`✓ ${seed.licenseKey} → ${seed.companyName} (${seed.apiBaseUrl}) [${seed.brandKey}]`);
  }

  console.log("\nLicense keys ready:");
  console.log("  Ampracore:  AMPRA-CORE-DEMO-2026");
  console.log("  Strategic:  STRAT-INNO-DEMO-2026");
  await AppDataSource.destroy();
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  try {
    await AppDataSource.destroy();
  } catch {
    // ignore
  }
  process.exit(1);
});
