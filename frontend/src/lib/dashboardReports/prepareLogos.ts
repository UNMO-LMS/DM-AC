import siLogo from "../../assets/si-logo.png";
import ampracoreMark from "../../assets/system-icon.png";

function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

/** Clear only the black plate that touches the image edge, so interior detail stays. */
async function knockOutEdgeBlack(src: string, plateMax = 15): Promise<HTMLCanvasElement | null> {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !width || !height) return null;
  ctx.drawImage(image, 0, 0);
  const frame = ctx.getImageData(0, 0, width, height);
  const pixels = frame.data;
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const isPlate = (index: number) => pixels[index] <= plateMax && pixels[index + 1] <= plateMax && pixels[index + 2] <= plateMax;
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const pixel = y * width + x;
    if (seen[pixel] || !isPlate(pixel * 4)) return;
    seen[pixel] = 1;
    stack.push(pixel);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const pixel = stack.pop() as number;
    pixels[pixel * 4 + 3] = 0;
    const x = pixel % width;
    const y = (pixel - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  ctx.putImageData(frame, 0, 0);
  return canvas;
}

/** Drop the transparent plate so a small mark is not drawn inside a large empty box. */
function cropToOpaque(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  const { width, height } = canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (pixels[(y * width + x) * 4 + 3] < 12) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return canvas;
  const cropWidth = maxX - minX + 1;
  const cropHeight = maxY - minY + 1;
  const cropped = document.createElement("canvas");
  cropped.width = cropWidth;
  cropped.height = cropHeight;
  cropped.getContext("2d")?.drawImage(canvas, minX, minY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
  return cropped;
}

export type PreparedReportLogos = {
  siLogoSrc: string;
  /** Explicit pixel size so the wordmark keeps its real aspect ratio. */
  siLogoWidth: number;
  siLogoHeight: number;
  /** Same mark as the AmpraCore AI launcher button, cropped to the target itself. */
  ampracoreMarkSrc: string;
  ampracoreMarkWidth: number;
  ampracoreMarkHeight: number;
};

const SI_LOGO_HEIGHT = 26;

let prepared: Promise<PreparedReportLogos> | null = null;

export function prepareReportLogos() {
  if (!prepared) {
    prepared = (async () => {
      const image = await loadImage(siLogo);
      const naturalWidth = image.naturalWidth || image.width;
      const naturalHeight = image.naturalHeight || image.height;
      const siLogoHeight = SI_LOGO_HEIGHT;
      const siLogoWidth = naturalHeight > 0 ? Math.round((siLogoHeight * naturalWidth) / naturalHeight) : siLogoHeight;
      const [siCanvas, markCanvas] = await Promise.all([
        knockOutEdgeBlack(siLogo, 15),
        knockOutEdgeBlack(ampracoreMark, 8),
      ]);
      const siLogoSrc = siCanvas ? siCanvas.toDataURL("image/png") : siLogo;
      const croppedMark = markCanvas ? cropToOpaque(markCanvas) : null;
      const ampracoreMarkSrc = croppedMark ? croppedMark.toDataURL("image/png") : ampracoreMark;
      const ampracoreMarkHeight = 22;
      const ampracoreMarkWidth =
        croppedMark && croppedMark.height > 0
          ? Math.max(22, Math.round((ampracoreMarkHeight * croppedMark.width) / croppedMark.height))
          : 22;
      return { siLogoSrc, siLogoWidth, siLogoHeight, ampracoreMarkSrc, ampracoreMarkWidth, ampracoreMarkHeight };
    })();
  }
  return prepared;
}
