import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const dynamicImport: (specifier: string) => Promise<any> = new Function(
  "specifier",
  "return import(specifier)"
) as any;

let cachedPdfJsPromise: Promise<any> | null = null;

function resolvePdfJsLegacyDir(): string {
  const candidates = [
    path.resolve(__dirname, "../../../../node_modules/pdfjs-dist/legacy/build"),
    path.resolve(__dirname, "../../../node_modules/pdfjs-dist/legacy/build"),
    path.resolve(process.cwd(), "node_modules/pdfjs-dist/legacy/build"),
    path.resolve(process.cwd(), "../node_modules/pdfjs-dist/legacy/build"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "pdf.mjs"))) {
      return dir;
    }
  }
  throw new Error(
    `pdfjs-dist legacy build not found. Searched: ${candidates.join(", ")}`
  );
}

/**
 * Loads pdfjs-dist legacy ESM build with workerSrc configured for Node.
 */
export async function loadPdfJs(): Promise<any> {
  if (!cachedPdfJsPromise) {
    cachedPdfJsPromise = (async () => {
      const dir = resolvePdfJsLegacyDir();
      const pdfFilePath = path.join(dir, "pdf.mjs");
      const pdfUrl = pathToFileURL(pdfFilePath).href;
      const workerUrl = pathToFileURL(path.join(dir, "pdf.worker.mjs")).href;
      let pdfjs: any;
      try {
        pdfjs = await dynamicImport(pdfUrl);
      } catch {
        // Fallback for Jest VM contexts without --experimental-vm-modules:
        // use process.getBuiltinModule("module") to bypass Jest's module interceptor.
        const builtinModule = (process as any).getBuiltinModule?.("module");
        if (builtinModule?.createRequire) {
          const nativeRequire = builtinModule.createRequire(pdfUrl);
          pdfjs = nativeRequire(pdfFilePath);
        } else {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          pdfjs = require(pdfFilePath);
        }
      }
      if (pdfjs?.GlobalWorkerOptions) {
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      return pdfjs;
    })();
  }
  return cachedPdfJsPromise;
}

/**
 * Opens a PDF document from disk or Buffer using standard Node-safe pdfjs options.
 */
export async function openPdfDocument(pdfInput: string | Buffer | Uint8Array): Promise<any> {
  const pdfjs = await loadPdfJs();
  let data: Uint8Array;
  if (typeof pdfInput === "string") {
    if (!fs.existsSync(pdfInput)) {
      throw new Error(`PDF file not found: ${pdfInput}`);
    }
    data = new Uint8Array(fs.readFileSync(pdfInput));
  } else if (Buffer.isBuffer(pdfInput)) {
    data = new Uint8Array(pdfInput);
  } else {
    data = pdfInput;
  }
  if (!data.byteLength) {
    throw new Error("PDF data is empty");
  }

  return pdfjs.getDocument({
    data,
    useSystemFonts: true,
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
}
