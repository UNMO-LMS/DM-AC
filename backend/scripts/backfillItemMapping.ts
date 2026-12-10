/**
 * One-time script to pre-map existing MRP items to QuickBooks items by name.
 *
 * Usage:
 *   npx ts-node scripts/backfillItemMapping.ts
 *
 * Requires: DB connection via .env, QUICKBOOKS_CLIENT_ID, QUICKBOOKS_CLIENT_SECRET,
 * and a valid refresh token (DB or env) for the realm.
 */

import "reflect-metadata";
import "dotenv/config";
import { AppDataSource } from "../src/config/data-source";
import { Item } from "../src/entity/Item";
import { getPrimaryQuickBooksRealmId } from "../src/services/quickbooksSync.service";

const QB_CLIENT_ID = process.env.QUICKBOOKS_CLIENT_ID || "";
const QB_CLIENT_SECRET = process.env.QUICKBOOKS_CLIENT_SECRET || "";
const QB_MINOR_VERSION = "65";

async function getAccessToken(realmId: string, refreshToken: string): Promise<string | null> {
  const url = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
  const auth = Buffer.from(`${QB_CLIENT_ID}:${QB_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${auth}` },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
  });
  if (!res.ok) { console.error("Token refresh failed:", res.status, await res.text()); return null; }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

async function fetchQBItems(accessToken: string, realmId: string): Promise<any[]> {
  const url = `https://quickbooks.api.intuit.com/v3/company/${realmId}/query?query=${encodeURIComponent("SELECT * FROM Item MAXRESULTS 1000")}&minorversion=${QB_MINOR_VERSION}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  if (!res.ok) { console.error("Failed to fetch QB items:", res.status); return []; }
  const json = await res.json();
  return json?.QueryResponse?.Item || [];
}

async function main() {
  await AppDataSource.initialize();

  const realmId = await getPrimaryQuickBooksRealmId();
  if (!realmId) { console.error("No QuickBooks realm configured"); process.exit(1); }

  const { QuickBooksConnection } = await import("../src/entity/QuickBooksConnection");
  const connRepo = AppDataSource.getRepository(QuickBooksConnection);
  const conn = await connRepo.findOne({ where: { realmId } });
  const refreshToken = conn?.refreshToken || process.env.QUICKBOOKS_REFRESH_TOKEN || "";
  if (!refreshToken) { console.error("No refresh token available"); process.exit(1); }

  const token = await getAccessToken(realmId, refreshToken);
  if (!token) { console.error("Could not get access token"); process.exit(1); }

  const qbItems = await fetchQBItems(token, realmId);
  console.log(`Fetched ${qbItems.length} QB items`);

  const itemRepo = AppDataSource.getRepository(Item);
  const mrpItems = await itemRepo.find();
  console.log(`Found ${mrpItems.length} MRP items`);

  let mapped = 0;
  let skipped = 0;
  for (const mrpItem of mrpItems) {
    if (mrpItem.quickbooksItemId) { skipped++; continue; }
    const nameLower = (mrpItem.itemName || "").trim().toLowerCase();
    if (!nameLower) continue;
    const match = qbItems.find((qb: any) => (qb.Name || "").trim().toLowerCase() === nameLower);
    if (match) {
      await itemRepo.update(mrpItem.id, {
        quickbooksItemId: String(match.Id),
        quickbooksItemSyncToken: match.SyncToken != null ? String(match.SyncToken) : null,
      });
      console.log(`  Mapped: ${mrpItem.itemName} -> QB Id ${match.Id}`);
      mapped++;
    } else {
      console.log(`  NO MATCH: ${mrpItem.itemName}`);
    }
  }

  console.log(`\nDone. Mapped: ${mapped}, Already mapped: ${skipped}, No match: ${mrpItems.length - mapped - skipped}`);
  await AppDataSource.destroy();
}

main().catch((err) => { console.error(err); process.exit(1); });
