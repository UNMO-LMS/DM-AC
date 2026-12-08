import { AppDataSource } from "../config/data-source";
import { UserSignatureTemplate } from "../entity/UserSignatureTemplate";
import {
  parseShipmentSignatureBody,
  type ParsedShipmentSignature,
} from "../utils/shipmentSignatureValidation";

export async function resolveShipmentSignatureFromRequest(
  body: Record<string, unknown>,
  userId: number | null
): Promise<{ ok: true; signature: ParsedShipmentSignature } | { ok: false; message: string }> {
  const templateId = Number(body.signatureTemplateId ?? body.signature_template_id);
  if (Number.isFinite(templateId) && templateId > 0 && userId) {
    const row = await AppDataSource.getRepository(UserSignatureTemplate).findOne({
      where: { id: templateId, userId },
    });
    if (!row) {
      return { ok: false, message: "Saved signature template not found." };
    }
    if (row.kind === "typed") {
      return {
        ok: true,
        signature: {
          kind: "typed",
          payload: row.payload,
          displayName: row.payload,
        },
      };
    }
    return {
      ok: true,
      signature: {
        kind: "drawn",
        payload: row.payload,
        displayName: row.label || "Signed",
      },
    };
  }

  const parsed = parseShipmentSignatureBody(body.signature);
  if (!parsed.ok) return parsed;
  return parsed;
}
