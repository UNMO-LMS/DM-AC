import { cadService } from "../api/cadService";
import type { CadModel } from "../types/cad.types";
import { createCadViewer } from "./loadCadViewer";

/** Offscreen STEP parse → PNG thumb upload (mirrors legacy item-detail flow). */
export async function generateAndUploadCadThumbnail(
  itemId: number | string,
  model: Pick<CadModel, "id" | "rawUrl" | "thumbnailUrl">
): Promise<CadModel | null> {
  if (model.thumbnailUrl || !model.rawUrl) return null;

  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-9999px;top:0;width:200px;height:200px;opacity:0;pointer-events:none;";
  document.body.appendChild(host);

  let viewer: Awaited<ReturnType<typeof createCadViewer>>["viewer"] | null = null;
  try {
    const created = await createCadViewer(host);
    viewer = created.viewer;
    await viewer.loadFromUrl(model.rawUrl, {});
    const blob = await viewer.captureThumbnail(200, 200);
    if (!blob) return null;
    const res = await cadService.uploadThumbnail(itemId, model.id, blob);
    return res.cadModel ?? null;
  } catch (err) {
    console.warn("CAD thumbnail generation failed:", err);
    return null;
  } finally {
    viewer?.dispose();
    host.remove();
  }
}
