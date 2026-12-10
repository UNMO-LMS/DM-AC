/** Multer reads `destination` before later fields — send item id before the file. */
export function buildItemAttachmentUploadFormData(file: File, itemId: number | string): FormData {
  const form = new FormData();
  form.append("entityType", "item");
  form.append("item_id", String(itemId));
  form.append("file", file);
  return form;
}

/** Pre-create uploads (no item id yet) — still route to items/inventory folder via entityType. */
export function buildPreCreateItemUploadFormData(file: File): FormData {
  const form = new FormData();
  form.append("entityType", "item");
  form.append("file", file);
  return form;
}

export function isImageUploadFile(file: File): boolean {
  return file.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg|heic|heif)$/i.test(file.name);
}

export function isPdfUploadFile(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

export function isCoverEligibleUploadFile(file: File): boolean {
  return isImageUploadFile(file) || isPdfUploadFile(file);
}

/**
 * Upload pending create-modal files before v2 group API create (parent has no id yet).
 */
export async function uploadFilesForNewInventoryItem(
  files: File[],
  selectedCoverIndex: number | null,
  existingItemImage: string | null,
  postUpload: (form: FormData) => Promise<{ filePath?: string; path?: string }>
): Promise<{ itemImage: string | null; attachments: string[] }> {
  const attachments: string[] = [];
  let coverPath = existingItemImage?.trim() || null;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file || file.size <= 0) continue;
    const res = await postUpload(buildPreCreateItemUploadFormData(file));
    const path = normalizeUploadResponsePath(res);
    if (!path) continue;
    attachments.push(path);
    if (selectedCoverIndex === i) coverPath = path;
  }

  if (!coverPath && attachments.length) {
    if (selectedCoverIndex != null && attachments[selectedCoverIndex]) {
      coverPath = attachments[selectedCoverIndex];
    } else {
      const imgIdx = files.findIndex(isImageUploadFile);
      if (imgIdx >= 0 && attachments[imgIdx]) {
        coverPath = attachments[imgIdx];
      } else {
        const pdfIdx = files.findIndex(isPdfUploadFile);
        if (pdfIdx >= 0 && attachments[pdfIdx]) {
          coverPath = attachments[pdfIdx];
        }
      }
    }
  }

  return { itemImage: coverPath, attachments };
}

export function normalizeUploadResponsePath(data: {
  filePath?: string;
  path?: string;
}): string | null {
  const uploadedPath = data?.filePath ?? data?.path;
  if (!uploadedPath || typeof uploadedPath !== "string") return null;
  if (uploadedPath.startsWith("http") || uploadedPath.startsWith("/")) return uploadedPath;
  return `/uploads/${uploadedPath}`;
}
