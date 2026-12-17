/**
 * Browser smoke: Update panel visibility, Add>Apply, Link>Apply on Job #655.
 * Usage: node scripts/ballooning-browser-smoke.mjs
 */
import "dotenv/config";
import fs from "fs";
import path from "path";
import jwt from "jsonwebtoken";
import { chromium } from "playwright";

const OUT = "/tmp/ballooning-smoke";
fs.mkdirSync(OUT, { recursive: true });

const token = jwt.sign({ id: 2, sv: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });

function log(...args) {
  console.log(...args);
}

async function dragBox(page, svg, x0, y0, x1, y1) {
  const box = await svg.boundingBox();
  if (!box) throw new Error("no svg bbox");
  const viewBox = await svg.evaluate((el) => {
    const vb = el.viewBox.baseVal;
    return { w: vb.width || 1, h: vb.height || 1 };
  });
  const toScreen = (rx, ry) => ({
    x: box.x + (rx / viewBox.w) * box.width,
    y: box.y + (ry / viewBox.h) * box.height,
  });
  const a = toScreen(x0, y0);
  const b = toScreen(x1, y1);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
}

async function closePendingIfOpen(page) {
  const panel = page.getByTestId("ballooning-pending-apply");
  if (await panel.isVisible().catch(() => false)) {
    await panel.getByRole("button", { name: "Cancel" }).click({ force: true });
    await page.waitForTimeout(400);
  }
}

async function waitPanel(page, timeout = 25000) {
  const panel = page.getByTestId("ballooning-pending-apply");
  await panel.waitFor({ state: "visible", timeout });
  return panel;
}

const browser = await chromium.launch({ headless: true, channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
await context.addCookies([
  { name: "auth_token", value: token, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
]);
const page = await context.newPage();
const consoleErrors = [];
const network = [];
page.on("pageerror", (e) => consoleErrors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("response", (res) => {
  const u = res.url();
  if (u.includes("/regions/") || u.includes("/rows") || u.includes("/reextract")) {
    network.push({
      status: res.status(),
      method: res.request().method(),
      url: u.replace("http://localhost:4000", ""),
    });
  }
});

await page.goto("http://localhost:4000/app/jobs/edit/655?tab=ballooning", {
  waitUntil: "domcontentloaded",
  timeout: 60000,
});
await page.waitForSelector("[data-testid=ballooning-workspace]", { timeout: 30000 });
await page.getByRole("tab", { name: "Ballooning" }).click();
await page.waitForTimeout(1500);
await closePendingIfOpen(page);

const results = {
  updatePanelVisible: false,
  rerunPanelVisible: false,
  updatePanelZ: null,
  pendingDashed: 0,
  addApply: false,
  linkApply: false,
  consoleErrors,
  network,
};

// Seed a needs-rerun flag via API so Re-run button appears
const seed = await page.evaluate(async () => {
  const detail = await fetch("/api/jobs/655/dimensional-inspection/versions/60").then((r) => r.json());
  const row = detail.data?.rows?.[0];
  if (!row) return { ok: false };
  const meta = { ...(row.extractionMetaJson || {}), needsMeasurementRerun: true };
  const rows = detail.data.rows.map((r) =>
    r.id === row.id
      ? {
          id: r.id,
          ref: r.ref,
          sortIndex: r.sortIndex,
          dimensionText: r.dimensionText,
          minValue: r.minValue,
          maxValue: r.maxValue,
          source: r.source,
          confidence: r.confidence,
          locked: r.locked,
          extractionMetaJson: meta,
        }
      : {
          id: r.id,
          ref: r.ref,
          sortIndex: r.sortIndex,
          dimensionText: r.dimensionText,
          minValue: r.minValue,
          maxValue: r.maxValue,
          source: r.source,
          confidence: r.confidence,
          locked: r.locked,
          extractionMetaJson: r.extractionMetaJson,
        }
  );
  const put = await fetch("/api/jobs/655/dimensional-inspection/versions/60/rows", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows }),
  });
  return { ok: put.ok, rowId: row.id };
});
log("SEED_RERUN", seed);
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector("[data-testid=ballooning-workspace]", { timeout: 30000 });
await page.getByRole("tab", { name: "Ballooning" }).click();
await page.waitForTimeout(1500);
await closePendingIfOpen(page);

// Re-run opens preview panel (click may race with overlay; treat panel as success)
await page.locator('button:has-text("Re-run measurements")').first().click({ force: true });
try {
  await waitPanel(page, 30000);
  results.rerunPanelVisible = true;
} catch {
  results.rerunPanelVisible = false;
}
await page.screenshot({ path: path.join(OUT, "00-rerun-panel.png") });
log("RERUN_PANEL", results.rerunPanelVisible);
await closePendingIfOpen(page);

// Update re-opens the same pending preview (seed pending via a stale open state:
// re-run again without cancelling apply so pendingCount > 0, then Cancel and Update)
await page.locator('button:has-text("Re-run measurements")').first().click({ force: true });
await waitPanel(page, 30000);
// Close with X (keeps pending) so Update button appears
await page.getByTestId("ballooning-pending-apply").getByLabel("Close").click({ force: true });
await page.waitForTimeout(500);
await page.locator('button:has-text("Update measurements")').first().click({ force: true });
const panel = await waitPanel(page, 15000);
results.updatePanelVisible = await panel.isVisible().catch(() => false);
results.updatePanelZ = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="ballooning-pending-apply"]');
  if (!el) return null;
  const top = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  return {
    z: getComputedStyle(el).zIndex,
    topTestId: top?.closest?.("[data-testid]")?.getAttribute("data-testid") || top?.tagName,
  };
});
await page.screenshot({ path: path.join(OUT, "01-update-panel.png") });
log("UPDATE_PANEL", results.updatePanelVisible, results.updatePanelZ);
await closePendingIfOpen(page);

// Add > Apply (empty/notes region OK — type manual value)
await page.getByRole("button", { name: "Add balloon" }).click({ force: true });
await page.waitForTimeout(400);
const svg = page.getByTestId("ballooning-svg-overlay");
await svg.waitFor({ state: "visible" });
await dragBox(page, svg, 40, 40, 180, 120);
const addPanel = await waitPanel(page, 20000);
results.pendingDashed = await page.locator("[data-testid^=pending-balloon-]").count();
await page.screenshot({ path: path.join(OUT, "02-after-add-box.png") });
log("PENDING_DASHED", results.pendingDashed);
const inputs = addPanel.locator("input");
if (await inputs.count()) {
  const first = inputs.first();
  const val = await first.inputValue().catch(() => "");
  if (!String(val).trim()) await first.fill("NOTE MANUAL");
}
const netBeforeAdd = network.length;
await addPanel.getByRole("button", { name: "Apply" }).click({ force: true });
await page.waitForTimeout(3500);
results.addApply = network
  .slice(netBeforeAdd)
  .some((n) => n.method === "POST" && n.url.includes("/regions/apply") && n.status === 200);
await page.screenshot({ path: path.join(OUT, "03-after-add-apply.png") });
log("ADD_APPLY", results.addApply, network.slice(netBeforeAdd));
await closePendingIfOpen(page);

// Link > Apply
await page.getByRole("button", { name: "Select" }).click({ force: true });
await page.waitForTimeout(200);
await page.getByRole("button", { name: "Balloon 1" }).click({ force: true });
await page.getByRole("button", { name: "Link measurement" }).click({ force: true });
await page.waitForTimeout(300);
await dragBox(page, svg, 900, 180, 1080, 280);
const linkPanel = await waitPanel(page, 20000);
await page.screenshot({ path: path.join(OUT, "04-after-link-box.png") });
// Ensure a value exists; check replace-confirm when the UI asks for it
const linkInputs = linkPanel.locator("input:not([type=checkbox])");
if (await linkInputs.count()) {
  const first = linkInputs.first();
  const val = await first.inputValue().catch(() => "");
  if (!String(val).trim()) await first.fill("LINKED MANUAL");
}
const cb = linkPanel.locator('input[type="checkbox"]');
if (await cb.count()) {
  await cb.first().check({ force: true }).catch(() => {});
  await page.waitForTimeout(200);
}
const netBeforeLink = network.length;
await linkPanel.getByRole("button", { name: "Apply" }).click({ force: true });
await page.waitForTimeout(3500);
results.linkApply = network
  .slice(netBeforeLink)
  .some((n) => n.method === "POST" && n.url.includes("/regions/apply") && n.status === 200);
await page.screenshot({ path: path.join(OUT, "05-after-link-apply.png") });
log("LINK_APPLY", results.linkApply, network.slice(netBeforeLink));

log("CONSOLE_ERRORS", consoleErrors);
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
await browser.close();

const ok =
  results.rerunPanelVisible &&
  results.updatePanelVisible &&
  results.updatePanelZ?.topTestId === "ballooning-pending-apply" &&
  results.pendingDashed > 0 &&
  results.addApply &&
  results.linkApply;
log("SMOKE_OK", ok);
process.exit(ok ? 0 : 1);
