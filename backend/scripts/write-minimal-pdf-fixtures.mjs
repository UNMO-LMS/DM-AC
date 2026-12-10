import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "../src/__tests__/fixtures/pdf-viewport");
fs.mkdirSync(outDir, { recursive: true });

function buildPdf({ mediaBox, rotate, streamBody }) {
  const parts = [];
  const push = (s) => parts.push(s);
  push("%PDF-1.4\n");

  const offsets = [0];
  const addObj = (n, body) => {
    offsets[n] = Buffer.byteLength(parts.join(""));
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };

  addObj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  addObj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  const rotatePart = rotate != null ? ` /Rotate ${rotate}` : "";
  addObj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [${mediaBox.join(" ")}]${rotatePart} /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`
  );
  addObj(4, `<< /Length ${Buffer.byteLength(streamBody)} >>\nstream\n${streamBody}\nendstream`);
  addObj(5, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  const body = parts.join("");
  const xrefPos = Buffer.byteLength(body);
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer);
}

const stream90 = `BT
/F1 14 Tf
120 400 Td
(VIEWPORT_MARKER_90) Tj
ET
BT
/F1 12 Tf
120 360 Td
(2.500) Tj
ET
BT
/F1 12 Tf
121 345 Td
(2.505) Tj
ET
`;

const streamVb = `BT
/F1 14 Tf
130 220 Td
(VIEWPORT_MARKER_VB) Tj
ET
BT
/F1 12 Tf
130 190 Td
(1.250) Tj
ET
BT
/F1 12 Tf
131 175 Td
(1.255) Tj
ET
`;

fs.writeFileSync(
  path.join(outDir, "rotated-90.pdf"),
  buildPdf({ mediaBox: [0, 0, 612, 792], rotate: 90, streamBody: stream90 })
);
fs.writeFileSync(
  path.join(outDir, "nonzero-viewbox.pdf"),
  buildPdf({ mediaBox: [100, 50, 500, 350], rotate: undefined, streamBody: streamVb })
);

console.log("Wrote minimal viewport PDF fixtures");
