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

async function generateHeaderComposite() {
  const headerBgPath = path.join(IMAGES_DIR, "Header.png");
  const headerBgB64 = fs.readFileSync(headerBgPath).toString("base64");
  const headerBgData = `data:image/png;base64,${headerBgB64}`;

  const siLogoPath = path.join(IMAGES_DIR, "si-logo.png");
  const siLogoB64 = fs.existsSync(siLogoPath) ? fs.readFileSync(siLogoPath).toString("base64") : "";
  const siLogoData = siLogoB64 ? `data:image/png;base64,${siLogoB64}` : "";

  const calenderPath = path.join(IMAGES_DIR, "header-calender.png");
  const calenderB64 = fs.existsSync(calenderPath) ? fs.readFileSync(calenderPath).toString("base64") : "";
  const calenderData = calenderB64 ? `data:image/png;base64,${calenderB64}` : "";

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8" />
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&family=Poppins:wght@400;500;600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { width: 1058px; height: 427px; background: #000000; overflow: hidden; font-family: 'Poppins', sans-serif; }
        .header-container {
          position: relative;
          width: 1058px;
          height: 427px;
          background-image: url('${headerBgData}');
          background-size: 1058px 427px;
          background-repeat: no-repeat;
        }
        /* Top Left SI Logo from Dashboard Sidebar */
        .si-logo-wrapper {
          position: absolute;
          top: 36px;
          left: 67px;
        }
        .si-logo-img {
          height: 46px;
          display: block;
        }

        /* Main Title */
        .header-title {
          position: absolute;
          top: 125px;
          left: 67px;
          font-family: 'Oswald', sans-serif;
          font-size: 46px;
          font-weight: 700;
          line-height: 1.15;
          color: #ffffff;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .header-title span.highlight {
          color: #c8102e;
          display: block;
        }

        /* Subtitle */
        .header-subtitle {
          position: absolute;
          top: 270px;
          left: 67px;
          width: 440px;
          font-family: 'Poppins', sans-serif;
          font-size: 17px;
          font-weight: 400;
          line-height: 1.45;
          color: rgba(255, 255, 255, 0.9);
        }

        /* Reporting Period Box (Bottom Right) */
        .reporting-box {
          position: absolute;
          bottom: 36px;
          right: 67px;
          display: flex;
          align-items: center;
          gap: 16px;
        }
        .calendar-icon-img {
          width: 52px;
          height: 52px;
          display: block;
          object-fit: contain;
        }
        .reporting-text {
          display: flex;
          flex-direction: column;
        }
        .reporting-label {
          font-family: 'Poppins', sans-serif;
          font-size: 24px;
          font-weight: 600;
          color: #ffffff;
          line-height: 1.2;
        }
        .reporting-date {
          font-family: 'Inter', sans-serif;
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.95);
          margin-top: 4px;
        }
      </style>
    </head>
    <body>
      <div class="header-container">
        <!-- Top Left SI Logo from sidebar -->
        <div class="si-logo-wrapper">
          ${
            siLogoData
              ? `<img src="${siLogoData}" class="si-logo-img" alt="Strategic Innovations" />`
              : `<div style="color: #fff; font-family: Oswald; font-size: 24px; font-weight: 700;">STRATEGIC INNOVATIONS</div>`
          }
        </div>

        <!-- Main Title -->
        <div class="header-title">
          Time & Attendance
          <span class="highlight">Report</span>
        </div>

        <!-- Subtitle -->
        <div class="header-subtitle">
          Summary of time and attendance data recorded via the clock-in and clock-out system.
        </div>

        <!-- Reporting Period -->
        <div class="reporting-box">
          ${
            calenderData
              ? `<img src="${calenderData}" class="calendar-icon-img" alt="Calendar" />`
              : `<div style="font-size: 32px;">📅</div>`
          }
          <div class="reporting-text">
            <div class="reporting-label">Reporting Period</div>
            <div class="reporting-date">21 July - 25 July, 2026</div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1058, height: 427, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    const outPath = path.join(IMAGES_DIR, "header-hero-composite.png");
    await page.screenshot({ path: outPath, type: "png" });
    console.log("Successfully generated header-hero-composite.png with SI logo & header calender at", outPath);
  } finally {
    await browser.close();
  }
}

generateHeaderComposite().catch(console.error);
