/** Parse filename from Content-Disposition header when present. */
function filenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8 = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1].trim().replace(/^["']|["']$/g, ""));
    } catch {
      return utf8[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  const plain = header.match(/filename\s*=\s*("?)([^";]+)\1/i);
  return plain?.[2]?.trim() || null;
}

/** Download a file from the API using session cookies; surfaces JSON error bodies from failed blob responses. */
export async function downloadBlobFromApi(apiPath: string, filename?: string): Promise<void> {
  const res = await fetch(apiPath, { credentials: "include" });
  const contentType = res.headers.get("content-type") || "";

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      if (contentType.includes("application/json")) {
        const json = await res.json();
        message = json.message || message;
      } else {
        const text = await res.text();
        try {
          const json = JSON.parse(text);
          message = json.message || message;
        } catch {
          if (text.trim()) message = text.slice(0, 200);
        }
      }
    } catch {
      /* ignore parse errors */
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  if (blob.type.includes("application/json") || blob.type.includes("text/html")) {
    const text = await blob.text();
    try {
      const json = JSON.parse(text);
      throw new Error(json.message || "Failed to generate file.");
    } catch (err) {
      if (err instanceof Error && err.message !== "Failed to generate file.") throw err;
      throw new Error("Server returned an unexpected response instead of a file.");
    }
  }

  const fromHeader = filenameFromContentDisposition(res.headers.get("content-disposition"));
  const downloadName = fromHeader || filename || "download.pdf";

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = downloadName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** POST JSON body, then download the response blob (e.g. CSV export). */
export async function downloadBlobFromApiPost(
  apiPath: string,
  body: unknown,
  filename?: string
): Promise<void> {
  const res = await fetch(apiPath, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const contentType = res.headers.get("content-type") || "";

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      if (contentType.includes("application/json")) {
        const json = await res.json();
        message = json.message || message;
      } else {
        const text = await res.text();
        try {
          const json = JSON.parse(text);
          message = json.message || message;
        } catch {
          if (text.trim()) message = text.slice(0, 200);
        }
      }
    } catch {
      /* ignore parse errors */
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  if (blob.type.includes("application/json") || blob.type.includes("text/html")) {
    const text = await blob.text();
    try {
      const json = JSON.parse(text);
      throw new Error(json.message || "Failed to generate file.");
    } catch (err) {
      if (err instanceof Error && err.message !== "Failed to generate file.") throw err;
      throw new Error("Server returned an unexpected response instead of a file.");
    }
  }

  const fromHeader = filenameFromContentDisposition(res.headers.get("content-disposition"));
  const downloadName = fromHeader || filename || "download.csv";

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = downloadName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
