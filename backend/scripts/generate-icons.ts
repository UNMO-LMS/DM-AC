import path from "path";
import fs from "fs";
import puppeteer from "puppeteer";

const IMAGES_DIR = path.join(__dirname, "..", "public", "assets", "AmpraCore Clock-in email", "images");

const launchBrowser = async () => {
  const args = ["--no-sandbox", "--disable-setuid-sandbox"];
  const attempts: Parameters<typeof puppeteer.launch>[0][] = [];
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    attempts.push({ headless: true, args, executablePath: process.env.PUPPETEER_EXECUTABLE_PATH });
  }
  attempts.push({ headless: true, args });
  attempts.push({ headless: true, args, channel: "chrome" });

  let lastErr: unknown;
  for (const opts of attempts) {
    try {
      return await puppeteer.launch(opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
};

async function generateIcons() {
  const browser = await launchBrowser();
  try {
    // 1. Employee Breakdown Icon (55x55 Red Circle + Bar Chart)
    const breakdownHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { width: 55px; height: 55px; background: transparent; overflow: hidden; }
          .circle {
            width: 55px;
            height: 55px;
            border-radius: 50%;
            background: #A00000;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .bars {
            display: flex;
            align-items: flex-end;
            gap: 3px;
            height: 24px;
          }
          .bar {
            width: 4px;
            background: #ffffff;
            border-radius: 2px;
          }
        </style>
      </head>
      <body>
        <div class="circle">
          <div class="bars">
            <div class="bar" style="height: 10px;"></div>
            <div class="bar" style="height: 16px;"></div>
            <div class="bar" style="height: 22px;"></div>
            <div class="bar" style="height: 14px;"></div>
          </div>
        </div>
      </body>
      </html>
    `;
    const page1 = await browser.newPage();
    await page1.setViewport({ width: 55, height: 55, deviceScaleFactor: 2 });
    await page1.setContent(breakdownHtml, { waitUntil: "domcontentloaded" });
    await page1.screenshot({ path: path.join(IMAGES_DIR, "employee-breakdown.png"), type: "png", omitBackground: true });
    await page1.close();

    // 2. Mail Circle Icon (55x55 Red Circle + White Envelope)
    const mailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { width: 55px; height: 55px; background: transparent; overflow: hidden; }
          .circle {
            width: 55px;
            height: 55px;
            border-radius: 50%;
            background: #A00000;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          svg {
            width: 28px;
            height: 28px;
            fill: none;
            stroke: #ffffff;
            stroke-width: 2.2;
            stroke-linecap: round;
            stroke-linejoin: round;
          }
        </style>
      </head>
      <body>
        <div class="circle">
          <svg viewBox="0 0 24 24">
            <rect x="2" y="4" width="20" height="16" rx="3"></rect>
            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
          </svg>
        </div>
      </body>
      </html>
    `;
    const page2 = await browser.newPage();
    await page2.setViewport({ width: 55, height: 55, deviceScaleFactor: 2 });
    await page2.setContent(mailHtml, { waitUntil: "domcontentloaded" });
    await page2.screenshot({ path: path.join(IMAGES_DIR, "mail-outline.png"), type: "png", omitBackground: true });
    await page2.close();

    console.log("Successfully generated employee-breakdown.png and mail-outline.png icons!");
  } finally {
    await browser.close();
  }
}

generateIcons().catch(console.error);
