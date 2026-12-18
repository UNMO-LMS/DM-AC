import toast from "react-hot-toast";
import { documentAlreadyAttached } from "./lineDocuments";

/**
 * change2: allow-same-file
 * Every file is kept. A repeated name gets a suffix (images_2.jpg) because
 * the server drops documents that share a name when it saves.
 */
export function dropDuplicateFiles(
  incoming: File[],
  existing: Array<{ name?: string | null; path?: string | null }>
): File[] {
  const seen = [...existing];
  return incoming.map((file) => {
    const dot = file.name.lastIndexOf(".");
    const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
    const ext = dot > 0 ? file.name.slice(dot) : "";
    let name = file.name;
    for (let n = 2; documentAlreadyAttached(seen, name); n++) name = `${stem}_${n}${ext}`;
    seen.push({ name });
    if (name === file.name) return file;
    toast.success(`"${file.name}" added again as "${name}".`);
    return new File([file], name, { type: file.type, lastModified: file.lastModified });
  });
}

/**
 * dup-block-104: same file dobara attach na ho.
 * Duplicate ko upload se pehle hi rok deta hai aur toast dikhata hai.
 * Batch ke andar ki duplicates bhi block hoti hain.
 */
export function blockDuplicateFiles(
  incoming: File[],
  existing: Array<{ name?: string | null; path?: string | null }>
): File[] {
  const seen = [...existing];
  const fresh: File[] = [];
  for (const file of incoming) {
    if (documentAlreadyAttached(seen, file.name)) {
      toast.error(`"${file.name}" is already attached. Duplicate files are not allowed.`);
      continue;
    }
    seen.push({ name: file.name });
    fresh.push(file);
  }
  return fresh;
}
