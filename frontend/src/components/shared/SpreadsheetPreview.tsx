import React, { useEffect, useMemo, useState } from "react";
import { Spin } from "antd";
import { fetchAuthenticatedBlobUrl } from "../../lib/fetchAuthenticatedBlob";
import { readCsv, readXlsx, type PreviewSheet } from "../../lib/spreadsheetPreview";

interface Props {
  url: string;
  isCsv: boolean;
  zoom: number;
}

const columnLetter = (index: number): string =>
  (index >= 26 ? columnLetter(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + (index % 26));

/** Read-only sheet viewer. Mount with key={url} so state resets per file. */
export const SpreadsheetPreview: React.FC<Props> = ({ url, isCsv, zoom }) => {
  const [sheets, setSheets] = useState<PreviewSheet[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { objectUrl, revoke } = await fetchAuthenticatedBlobUrl(url);
      try {
        const blob = await (await fetch(objectUrl)).blob();
        const result = isCsv ? readCsv(await blob.text()) : await readXlsx(await blob.arrayBuffer());
        if (!cancelled) setSheets(result);
      } finally {
        revoke();
      }
    };
    load().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [url, isCsv]);

  const sheet = sheets?.[index];

  // Cells covered by a merge are skipped; the first cell spans over them.
  const { spans, hidden } = useMemo(() => {
    const spanMap = new Map<string, { rows: number; cols: number }>();
    const covered = new Set<string>();
    sheet?.merges.forEach((m) => {
      spanMap.set(`${m.row}:${m.col}`, m);
      for (let r = m.row; r < m.row + m.rows; r += 1) {
        for (let c = m.col; c < m.col + m.cols; c += 1) {
          if (r !== m.row || c !== m.col) covered.add(`${r}:${c}`);
        }
      }
    });
    return { spans: spanMap, hidden: covered };
  }, [sheet]);

  if (failed || (sheets && !sheet)) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#85888d]">
        This file could not be previewed. Use Download to open it.
      </div>
    );
  }
  if (!sheet) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spin />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="min-h-0 flex-1 overflow-auto custom-scrollbar">
        {sheet.rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#85888d]">This sheet is empty</p>
        ) : (
          <table className="border-separate border-spacing-0 text-left text-[#1c1c1e]" style={{ fontSize: 12 * zoom }}>
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-20 border-b border-r border-[#d4d4d8] bg-[#f4f4f5]" />
                {sheet.rows[0].map((_, c) => (
                  <th key={c} className="sticky top-0 z-10 border-b border-r border-[#d4d4d8] bg-[#f4f4f5] px-2 py-1 text-center font-medium text-[#71717a]">
                    {columnLetter(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((row, r) => (
                <tr key={r}>
                  <th className="sticky left-0 z-10 border-b border-r border-[#d4d4d8] bg-[#f4f4f5] px-2 py-1 text-center font-medium text-[#71717a]">
                    {r + 1}
                  </th>
                  {row.map((value, c) => {
                    if (hidden.has(`${r}:${c}`)) return null;
                    const span = spans.get(`${r}:${c}`);
                    return (
                      <td
                        key={c}
                        rowSpan={span?.rows}
                        colSpan={span?.cols}
                        title={value}
                        className="min-w-[6em] max-w-[28em] whitespace-pre-wrap break-words border-b border-r border-[#e5e7eb] px-2 py-1 align-top"
                      >
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {sheet.truncated && (
        <p className="m-0 bg-[#fffbeb] px-3 py-1 text-xs text-[#92400e]">
          Only part of this sheet is shown. Download the file to see everything.
        </p>
      )}
      {sheets!.length > 1 && (
        <div className="flex flex-none gap-1 overflow-x-auto border-t border-[#e5e7eb] bg-[#f4f4f5] p-1">
          {sheets!.map((s, i) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setIndex(i)}
              className={`shrink-0 rounded px-3 py-1 text-xs ${
                i === index ? "bg-white font-semibold text-[#A00000] shadow-sm" : "text-[#52525b] hover:bg-white/70"
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
