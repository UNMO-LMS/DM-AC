/** Normalize common typos and OCR-style mistakes before intent detection. */
export function normalizeAiMessage(message: string): string {
  let m = message.trim();

  const replacements: Array<[RegExp, string]> = [
    [/quoattion/gi, "quotation"],
    [/quotattion/gi, "quotation"],
    [/qoutation/gi, "quotation"],
    [/quotaton/gi, "quotation"],
    [/sales\s+ordd+r/gi, "sales order"],
    [/sales\s+orde+r/gi, "sales order"],
    [/sales\s+ordr/gi, "sales order"],
    [/attchemnts/gi, "attachments"],
    [/attachemnts/gi, "attachments"],
    [/attachement/gi, "attachment"],
    [/deliverable\s+timline/gi, "deliverable timeline"],
    [/\bs[\s.]?0\b/gi, "so"],
    [/\bs0(?=[-\s#]?\d)/gi, "so"],
    [/purchase\s+ordd+r/gi, "purchase order"],
    [/purchase\s+ordr/gi, "purchase order"],
    [/vendr\b/gi, "vendor"],
    [/custmer/gi, "customer"],
    [/\bp\.?\s*o\.?\b/gi, "po"],
  ];

  for (const [pattern, replacement] of replacements) {
    m = m.replace(pattern, replacement);
  }

  return m;
}
