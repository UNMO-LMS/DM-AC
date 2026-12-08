import puppeteer, { Browser, Page } from "puppeteer";

const MAX_CONCURRENT_RENDERS = 3;

let sharedBrowser: Browser | null = null;
let activeRenders = 0;
const waitQueue: Array<() => void> = [];
let shutdownHooksInstalled = false;

const launchBrowser = async (): Promise<Browser> => {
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

async function acquireRenderSlot(): Promise<void> {
  if (activeRenders < MAX_CONCURRENT_RENDERS) {
    activeRenders += 1;
    return;
  }
  await new Promise<void>((resolve) => {
    waitQueue.push(resolve);
  });
  activeRenders += 1;
}

function releaseRenderSlot(): void {
  activeRenders = Math.max(0, activeRenders - 1);
  const next = waitQueue.shift();
  if (next) next();
}

export async function getSharedPdfBrowser(): Promise<Browser> {
  if (sharedBrowser?.connected) return sharedBrowser;
  sharedBrowser = await launchBrowser();
  sharedBrowser.once("disconnected", () => {
    sharedBrowser = null;
  });
  return sharedBrowser;
}

export async function withPdfPage<T>(run: (page: Page) => Promise<T>): Promise<T> {
  await acquireRenderSlot();
  let page: Page | null = null;
  try {
    const browser = await getSharedPdfBrowser();
    page = await browser.newPage();
    return await run(page);
  } catch (err) {
    if (sharedBrowser && !sharedBrowser.connected) {
      sharedBrowser = null;
    }
    throw err;
  } finally {
    if (page) {
      await page.close().catch(() => undefined);
    }
    releaseRenderSlot();
  }
}

export async function closeSharedPdfBrowser(): Promise<void> {
  if (!sharedBrowser) return;
  const browser = sharedBrowser;
  sharedBrowser = null;
  await browser.close().catch(() => undefined);
}

export function registerPdfBrowserShutdownHooks(): void {
  if (shutdownHooksInstalled) return;
  shutdownHooksInstalled = true;

  const onShutdown = () => {
    void closeSharedPdfBrowser();
  };

  process.once("SIGTERM", onShutdown);
  process.once("SIGINT", onShutdown);
}
