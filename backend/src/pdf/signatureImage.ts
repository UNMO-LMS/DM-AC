import { PNG } from "pngjs";

const WHITE_THRESHOLD = 242;

/** Remove near-white pixels so drawn signatures don't show a box on invoice PDFs. */
export function stripWhiteBackgroundFromPngDataUri(dataUri: string): string {
  if (!dataUri.startsWith("data:image/png;base64,")) return dataUri;
  try {
    const buf = Buffer.from(dataUri.slice("data:image/png;base64,".length), "base64");
    const png = PNG.sync.read(buf);
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const idx = (png.width * y + x) << 2;
        const r = png.data[idx];
        const g = png.data[idx + 1];
        const b = png.data[idx + 2];
        if (r >= WHITE_THRESHOLD && g >= WHITE_THRESHOLD && b >= WHITE_THRESHOLD) {
          png.data[idx + 3] = 0;
        }
      }
    }
    const out = PNG.sync.write(png);
    return `data:image/png;base64,${out.toString("base64")}`;
  } catch {
    return dataUri;
  }
}
