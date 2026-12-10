const path = require("node:path");

const authFile = path.join(__dirname, "e2e/.local/.auth/storageState.json");

/** @type {import('@playwright/test').PlaywrightTestConfig} */
module.exports = {
  testDir: path.join(__dirname, "e2e/.local"),
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: path.join(__dirname, "e2e/.local/playwright-report") }],
  ],
  use: {
    baseURL: process.env.APP_URL || "http://localhost:4000/app",
    storageState: authFile,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { viewport: { width: 1280, height: 720 } },
    },
  ],
};