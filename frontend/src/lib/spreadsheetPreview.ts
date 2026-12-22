/**
 * Small read-only .xlsx / .xlsm / .csv reader for the attachment preview.
 * Uses the browser's DecompressionStream and DOMParser, so no extra package is needed.
 */
export interface PreviewMerge {
  row: number;
  col: number;
  rows: number;
  cols: number;
}

export interface PreviewSheet {
  name: string;
  rows: string[][];
  merges: PreviewMerge[];
  truncated: boolean;
}

const MAX_ROWS = 1000;
const MAX_COLS = 60;

const u16 = (v: DataView, o: number) => v.getUint16(o, true);
const u32 = (v: DataView, o: number) => v.getUint32(o, true);

function zipIndex(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && u32(view, end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("Not a valid Excel file");
  const entries = new Map<string, { method: number; size: number; offset: number }>();
  let at = u32(view, end + 16);
  for (let i = 0; i < u16(view, end + 10); i += 1) {
    const nameLength = u16(view, at + 28);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    entries.set(name, { method: u16(view, at + 10), size: u32(view, at + 20), offset: u32(view, at + 42) });
    at += 46 + nameLength + u16(view, at + 30) + u16(view, at + 32);
  }
  return async (name: string): Promise<Document | null> => {
    const entry = entries.get(name);
    if (!entry) return null;
    const start = entry.offset + 30 + u16(view, entry.offset + 26) + u16(view, entry.offset + 28);
    const bytes = new Uint8Array(buffer.slice(start, start + entry.size));
    let text: string;
    if (entry.method === 0) {
      text = new TextDecoder().decode(bytes);
    } else {
      const inflater = new DecompressionStream("deflate-raw");
      const writer = inflater.writable.getWriter();
      void writer.write(bytes);
      void writer.close();
      text = await new Response(inflater.readable).text();
    }
    return new DOMParser().parseFromString(text, "application/xml");
  };
}

const tags = (node: Document | Element | null, name: string): Element[] =>
  node ? Array.from(node.getElementsByTagNameNS("*", name)) : [];

/** Text of a shared / inline string, skipping phonetic hints. */
const richText = (node: Element) =>
  tags(node, "t")
    .filter((t) => t.parentElement?.localName !== "rPh")
    .map((t) => t.textContent ?? "")
    .join("");

const cellPosition = (ref: string) => {
  const match = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!match) return null;
  const col = [...match[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  return { row: Number(match[2]) - 1, col };
};

type NumberKind = "date" | "percent" | "thousands" | "plain";

function numberKind(id: number, code: string): NumberKind {
  const clean = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
  if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmyhs]/i.test(clean)) return "date";
  if (id === 9 || id === 10 || clean.includes("%")) return "percent";
  if (id === 3 || id === 4 || clean.includes("#,#")) return "thousands";
  return "plain";
}

const pad = (n: number) => String(n).padStart(2, "0");

function formatNumber(raw: string, kind: NumberKind, date1904: boolean): string {
  const value = Number(raw);
  if (raw === "" || !Number.isFinite(value)) return raw;
  if (kind === "date") {
    const serial = value + (date1904 ? 1462 : 0);
    const d = new Date(Math.round((serial - 25569) * 86400) * 1000);
    const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    if (value < 1) return time;
    const day = `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
    return value % 1 === 0 ? day : `${day} ${time}`;
  }
  const tidy = Number(value.toPrecision(12));
  if (kind === "percent") return `${Number((tidy * 100).toFixed(2))}%`;
  if (kind === "thousands") return tidy.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return String(tidy);
}

/** Fill gaps so every row has the same number of columns. */
function toGrid(sparse: string[][]): string[][] {
  const width = sparse.reduce((max, row) => Math.max(max, row?.length ?? 0), 0);
  return Array.from({ length: sparse.length }, (_, r) =>
    Array.from({ length: width }, (_, c) => sparse[r]?.[c] ?? "")
  );
}

export async function readXlsx(buffer: ArrayBuffer): Promise<PreviewSheet[]> {
  const read = zipIndex(buffer);
  const workbook = await read("xl/workbook.xml");
  if (!workbook) throw new Error("Not a valid Excel file");
  const rels = await read("xl/_rels/workbook.xml.rels");
  const targets = new Map(
    tags(rels, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""])
  );
  const shared = tags(await read("xl/sharedStrings.xml"), "si").map(richText);

  const styles = await read("xl/styles.xml");
  const codes = new Map(
    tags(styles, "numFmt").map((f) => [Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? ""])
  );
  const kinds = tags(tags(styles, "cellXfs")[0] ?? null, "xf").map((xf) => {
    const id = Number(xf.getAttribute("numFmtId") ?? 0);
    return numberKind(id, codes.get(id) ?? "");
  });
  const date1904 = ["1", "true"].includes(tags(workbook, "workbookPr")[0]?.getAttribute("date1904") ?? "");

  const sheets: PreviewSheet[] = [];
  for (const sheet of tags(workbook, "sheet")) {
    if ((sheet.getAttribute("state") ?? "visible") !== "visible") continue;
    const relId = Array.from(sheet.attributes).find((a) => a.localName === "id" && a.prefix)?.value;
    const target = targets.get(relId ?? "") ?? "";
    const doc = await read(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    if (!doc) continue;

    const sparse: string[][] = [];
    let truncated = false;
    for (const cell of tags(doc, "c")) {
      const pos = cellPosition(cell.getAttribute("r") ?? "");
      if (!pos) continue;
      const type = cell.getAttribute("t");
      const raw = tags(cell, "v")[0]?.textContent ?? "";
      let text: string;
      if (type === "s") text = shared[Number(raw)] ?? "";
      else if (type === "inlineStr") text = richText(cell);
      else if (type === "b") text = raw === "1" ? "TRUE" : "FALSE";
      else if (type === "str" || type === "e") text = raw;
      else text = formatNumber(raw, kinds[Number(cell.getAttribute("s") ?? 0)] ?? "plain", date1904);
      if (text === "") continue;
      if (pos.row >= MAX_ROWS || pos.col >= MAX_COLS) {
        truncated = true;
        continue;
      }
      (sparse[pos.row] ??= [])[pos.col] = text;
    }
    const rows = toGrid(sparse);

    const merges: PreviewMerge[] = [];
    for (const merge of tags(doc, "mergeCell")) {
      const [from, to] = (merge.getAttribute("ref") ?? "").split(":").map(cellPosition);
      if (!from || !to || from.row >= rows.length || from.col >= (rows[0]?.length ?? 0)) continue;
      merges.push({
        row: from.row,
        col: from.col,
        rows: Math.min(to.row, rows.length - 1) - from.row + 1,
        cols: Math.min(to.col, rows[0].length - 1) - from.col + 1,
      });
    }
    sheets.push({ name: sheet.getAttribute("name") ?? "Sheet", rows, merges, truncated });
  }
  return sheets;
}

export function readCsv(text: string): PreviewSheet[] {
  const sparse: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let truncated = false;
  const source = text.replace(/^\uFEFF/, "");
  const endRow = () => {
    row.push(field);
    if (sparse.length < MAX_ROWS) sparse.push(row.slice(0, MAX_COLS));
    else truncated = true;
    if (row.length > MAX_COLS) truncated = true;
    row = [];
    field = "";
  };
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") endRow();
    else if (ch !== "\r") field += ch;
  }
  if (field !== "" || row.length) endRow();
  return [{ name: "CSV", rows: toGrid(sparse), merges: [], truncated }];
}
