import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";

const OUTPUT_DIR = path.join(__dirname, "..", "public", "assets", "emails", "weekly-overview", "icons");

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const icons: Record<string, { svg: string; width: number; height: number }> = {
  "clock-in.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="#16A34A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M12 6V12L16 14" stroke="#16A34A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "clock-out.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="#DC2626" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M12 6V12L16 10" stroke="#DC2626" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "overtime.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M5 22H19M5 2H19M17 2V6.5C17 8.433 15.433 10 13.5 10H10.5C8.567 10 7 8.433 7 6.5V2M17 22V17.5C17 15.567 15.433 14 13.5 14H10.5C8.567 14 7 15.567 7 17.5V22" stroke="#D97706" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "on-leave.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M19 4H5C3.89543 4 3 4.89543 3 6V20C3 21.1046 3.89543 22 5 22H19C20.1046 22 21 21.1046 21 20V6C21 4.89543 20.1046 4 19 4Z" stroke="#2563EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 2V6M8 2V6M3 10H21" stroke="#2563EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "po-icon.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 2L3 6V20C3 20.5304 3.21071 21.0391 3.58579 21.4142C3.96086 21.7893 4.46957 22 5 22H19C19.5304 22 20.0391 21.7893 20.4142 21.4142C20.7893 21.0391 21 20.5304 21 20V6L18 2H6Z" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M3 6H21" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 10C16 11.0609 15.5786 12.0783 14.8284 12.8284C14.0783 13.5786 13.0609 14 12 14C10.9391 14 9.92172 13.5786 9.17157 12.8284C8.42143 12.0783 8 11.0609 8 10" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "quote-icon.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M14 2V8H20" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 13H8M16 17H8M10 9H8" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "so-icon.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M21 8L12 3L3 8V16L12 21L21 16V8Z" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M3 8L12 13L21 8M12 13V21" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "biz-header.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M20 7H4C2.89543 7 2 7.89543 2 9V19C2 20.1046 2.89543 21 4 21H20C21.1046 21 22 20.1046 22 19V9C22 7.89543 21.1046 7 20 7Z" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 7V5C16 3.89543 15.1046 3 14 3H10C8.89543 3 8 3.89543 8 5V7" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "profit-header.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M23 6L13.5 15.5L8.5 10.5L1 18M23 6H17M23 6V12" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "attendance-header.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 21V19C17 16.7909 15.2091 15 13 15H5C2.79086 15 1 16.7909 1 19V21M16 3.13C17.7706 3.47353 19.3496 4.45331 20.4137 5.86981C21.4777 7.28631 21.9634 9.05264 21.77 10.81C21.5765 12.5674 20.7153 14.2117 19.3621 15.4055C18.0089 16.5993 16.2415 17.2715 14.42 17.28M13 7C13 9.20914 11.2091 11 9 11C6.79086 11 5 9.20914 5 7C5 4.79086 6.79086 3 9 3C11.2091 3 13 4.79086 13 7Z" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "mail-white.png": {
    width: 64,
    height: 64,
    svg: `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 4H20C21.1 4 22 4.9 22 6V18C22 19.1 21.1 20 20 20H4C2.9 20 2 19.1 2 18V6C2 4.9 2.9 4 4 4Z" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M22 6L12 13L2 6" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  },
  "sparkline.png": {
    width: 110,
    height: 64,
    svg: `<svg width="110" height="64" viewBox="0 0 55 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2 28 L14 24 L26 18 L38 22 L46 12 L53 4" stroke="#b91c1c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M2 28 L14 24 L26 18 L38 22 L46 12 L53 4 L53 32 L2 32 Z" fill="#FEE2E2" opacity="0.65" />
    </svg>`,
  },
};

async function generate() {
  console.log("Generating transparent PNG icons for Weekly Overview email...");
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  for (const [filename, info] of Object.entries(icons)) {
    const html = `<!DOCTYPE html>
      <html>
        <head>
          <style>
            body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
            svg { display: block; width: ${info.width}px; height: ${info.height}px; }
          </style>
        </head>
        <body>${info.svg}</body>
      </html>`;
    await page.setContent(html);
    const element = await page.$("svg");
    if (element) {
      const filePath = path.join(OUTPUT_DIR, filename);
      await element.screenshot({ path: filePath, omitBackground: true });
      console.log(` Saved: ${filename}`);
    }
  }

  await browser.close();
  console.log("All transparent PNG icons generated successfully!");
}

generate().catch(console.error);
