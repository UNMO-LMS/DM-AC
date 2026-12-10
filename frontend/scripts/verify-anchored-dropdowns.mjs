/**
 * One-off browser verification for AppAnchoredPanel positioning.
 * Run from frontend/: npx playwright install chromium && node scripts/verify-anchored-dropdowns.mjs
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "../.dropdown-verify");
const BASE = process.env.APP_URL || "http://localhost:5173";
const PATH = "/app/quotations/add";

mkdirSync(OUT, { recursive: true });

async function measure(page, triggerLocator, panelLocator, label) {
  return page.evaluate(
    ({ triggerSel, panelSel, label }) => {
      const trigger = document.querySelector(triggerSel);
      const panel = document.querySelector(panelSel);
      if (!trigger || !panel) {
        return { label, pass: false, error: "missing element" };
      }
      const t = trigger.getBoundingClientRect();
      const p = panel.getBoundingClientRect();
      const gap = p.top - t.bottom;
      const leftDelta = Math.abs(p.left - t.left);
      const flipUp = p.bottom <= t.top + 2;
      const TOLERANCE_TOP = 12;
      const topOk = flipUp
        ? Math.abs(p.bottom - (t.top - 8)) <= TOLERANCE_TOP + 4
        : gap >= -2 && gap <= TOLERANCE_TOP + 8;
      const leftOk = leftDelta <= 8;
      return {
        label,
        pass: topOk && leftOk,
        flipUp,
        gap,
        leftDelta,
        trigger: { top: t.top, bottom: t.bottom, left: t.left, width: t.width },
        panel: { top: p.top, bottom: p.bottom, left: p.left, width: p.width },
      };
    },
    {
      triggerSel: await triggerLocator.evaluate((el) => {
        if (!el.id) {
          el.id = `__verify_trigger_${Math.random().toString(36).slice(2, 9)}`;
        }
        return `#${CSS.escape(el.id)}`;
      }),
      panelSel: ".app-anchored-panel",
      label,
    }
  );
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();

  const consoleLogs = [];
  page.on("console", (msg) => {
    const t = msg.text();
    if (t.includes("[AppAnchoredPanel]")) consoleLogs.push(t);
  });

  const res = await page.goto(`${BASE}${PATH}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (!res || res.status() >= 400) {
    throw new Error(`Failed to load ${BASE}${PATH} status=${res?.status()}`);
  }

  await page.waitForSelector("#quotation-form", { timeout: 60000 }).catch(() => {
    throw new Error("No #quotation-form — login may be required");
  });

  const results = [];

  async function testCombobox(labelText) {
    await page.keyboard.press("Escape").catch(() => {});
    const trigger = page
      .locator("#quotation-form .q-field-box--select")
      .filter({ has: page.locator(".q-field-label", { hasText: labelText }) });
    await trigger.first().scrollIntoViewIfNeeded();
    await trigger.first().click();
    await page.locator(".app-anchored-panel").last().waitFor({ state: "visible", timeout: 8000 });
    await page.waitForTimeout(150);
    const r = await measure(page, trigger.first(), page.locator(".app-anchored-panel").last(), labelText);
    results.push(r);
    await page.screenshot({
      path: join(OUT, `${labelText.replace(/\s+/g, "-").toLowerCase()}.png`),
    });
    await page.keyboard.press("Escape");
  }

  async function testButton(nameRegex, fileName) {
    await page.keyboard.press("Escape").catch(() => {});
    const btn = page.getByRole("button", { name: nameRegex });
    await btn.scrollIntoViewIfNeeded();
    const box = await btn.boundingBox();
    if (!box) throw new Error(`button not found: ${fileName}`);
    await btn.evaluate((el) => {
      el.id = `__verify_btn_${fileName}`;
    });
    await btn.click();
    await page.locator(".app-anchored-panel").last().waitFor({ state: "visible", timeout: 8000 });
    await page.waitForTimeout(150);
    const r = await page.evaluate(
      ({ btnId, label }) => {
        const trigger = document.getElementById(btnId);
        const panels = document.querySelectorAll(".app-anchored-panel");
        const panel = panels[panels.length - 1];
        if (!trigger || !panel) return { label, pass: false, error: "missing" };
        const t = trigger.getBoundingClientRect();
        const p = panel.getBoundingClientRect();
        const gap = p.top - t.bottom;
        const leftDelta = Math.abs(p.left - t.left);
        const flipUp = p.bottom <= t.top + 2;
        const topOk = flipUp
          ? Math.abs(p.bottom - (t.top - 8)) <= 16
          : gap >= -2 && gap <= 20;
        return {
          label,
          pass: topOk && leftDelta <= 12,
          flipUp,
          gap,
          leftDelta,
          trigger: { top: t.top, bottom: t.bottom, left: t.left },
          panel: { top: p.top, left: p.left },
        };
      },
      { btnId: `__verify_btn_${fileName}`, label: fileName }
    );
    results.push(r);
    await page.screenshot({ path: join(OUT, `${fileName}.png`) });
    await page.keyboard.press("Escape");
  }

  for (const name of ["Status", "Currency", "Priority", "Customer Tier"]) {
    await testCombobox(name);
  }

  await testButton(/add item/i, "add-item");
  await testButton(/add adjustment/i, "add-adjustment");

  // Scroll while open
  await page.keyboard.press("Escape").catch(() => {});
  const statusTrigger = page
    .locator("#quotation-form .q-field-box--select")
    .filter({ has: page.locator(".q-field-label", { hasText: "Status" }) });
  await statusTrigger.first().click();
  await page.locator(".app-anchored-panel").last().waitFor({ state: "visible" });
  await page.evaluate(() => window.scrollBy(0, 200));
  await page.waitForTimeout(400);
  const scrollR = await measure(
    page,
    statusTrigger.first(),
    page.locator(".app-anchored-panel").last(),
    "Status (scroll 200px)"
  );
  results.push(scrollR);
  await page.screenshot({ path: join(OUT, "status-while-scrolled.png") });
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 1366, height: 480 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(200);
  await statusTrigger.first().scrollIntoViewIfNeeded();
  await statusTrigger.first().click();
  await page.waitForTimeout(300);
  const flipCount = await page.locator(".app-anchored-panel.q-anchored-menu--flip-up").count();
  results.push({
    label: "Status flip (short viewport)",
    pass: flipCount > 0,
    flipUp: flipCount > 0,
  });
  await page.screenshot({ path: join(OUT, "status-flip-short-viewport.png") });

  writeFileSync(join(OUT, "results.json"), JSON.stringify({ results, consoleLogs }, null, 2));
  await browser.close();

  console.log(JSON.stringify({ results, consoleLogs }, null, 2));
  process.exit(results.some((r) => !r.pass) ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});