function assertBlobResponse(res: Response, blob: Blob): void {
  const contentType = res.headers.get("content-type") || "";
  if (blob.type.includes("application/json") || blob.type.includes("text/html")) {
    throw new Error("Server returned an unexpected response instead of a file.");
  }
  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }
  if (contentType.includes("application/json")) {
    throw new Error("Server returned JSON instead of a file.");
  }
}

/** Fetch a binary file from the API using session cookies (for previews). */
export async function fetchBlobFromApi(apiPath: string): Promise<Blob> {
  const res = await fetch(apiPath, { credentials: "include" });
  const blob = await res.blob();

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      if ((res.headers.get("content-type") || "").includes("application/json")) {
        const json = await blob.text().then((t) => JSON.parse(t));
        message = json.message || message;
      }
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }

  assertBlobResponse(res, blob);
  return blob;
}