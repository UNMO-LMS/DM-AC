import { AppDataSource } from "../config/data-source";
import { Quotation } from "../entity/Quotation";
import { QuotationItem } from "../entity/QuotationItem";
import { QuotationComment } from "../entity/QuotationComment";
import { User } from "../entity/User";
import { allocateNextQuotationNumber, withCollisionRetry } from "../utils/sequenceGenerator";
import { resolveActorName } from "./recordHistoryService";

const ADDITIONAL_COST_SENTINEL = "__ADDITIONAL_COST__";

export type CreateFollowUpQuotationResult = {
  quotation: Quotation;
  items: QuotationItem[];
  sourceQuotationId: number;
  sourceQuotationNumber: string;
  movedItemTitles: string[];
};

/**
 * Clone selected pending (not-yet-won / not-on-SO) lines into a new Draft quotation
 * with the same customer, commercial terms, qty, and prices. Leaves a note on the source quote.
 */
export async function createFollowUpQuotationFromRemainingItems(opts: {
  sourceQuotationId: number;
  quotationItemIds: number[];
  actorUserId?: number | null;
}): Promise<CreateFollowUpQuotationResult> {
  const { sourceQuotationId, actorUserId } = opts;
  const ids = [...new Set((opts.quotationItemIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0))];
  if (!ids.length) {
    throw Object.assign(new Error("Select at least one pending item."), { status: 400 });
  }

  const source = await AppDataSource.getRepository(Quotation).findOne({
    where: { id: sourceQuotationId },
    relations: ["customer", "items"],
  });
  if (!source) {
    throw Object.assign(new Error("Quotation not found"), { status: 404 });
  }

  const sourceItems = (source.items || []).filter((it) => ids.includes(Number(it.id)));
  if (sourceItems.length !== ids.length) {
    throw Object.assign(new Error("One or more selected items were not found on this quotation."), {
      status: 400,
    });
  }

  for (const it of sourceItems) {
    if (String(it.item_subtitle || "") === ADDITIONAL_COST_SENTINEL) {
      throw Object.assign(new Error("Additional cost lines cannot be moved to a follow-up quotation."), {
        status: 400,
      });
    }
    if (it.isWon !== false) {
      throw Object.assign(
        new Error(
          `"${it.item_title || "Item"}" is already won. Only pending items can be moved to a new quotation.`
        ),
        { status: 400 }
      );
    }
  }

  const actorName = await resolveActorName(actorUserId ?? null, source.sales_person);
  let authorName = actorName || "System";
  if (actorUserId) {
    const user = await AppDataSource.getRepository(User).findOne({ where: { id: actorUserId } });
    if (user?.fullName || user?.email) authorName = user.fullName || user.email || authorName;
  }

  const lineSubtotal = sourceItems.reduce((sum, it) => sum + Number(it.total ?? Number(it.quantity || 0) * Number(it.price || 0)), 0);
  const includeTax = Boolean(source.include_tax);
  const taxRate = 0.2;
  const taxAmount = includeTax ? Math.round(lineSubtotal * taxRate * 100) / 100 : 0;
  const totalAmount = includeTax ? lineSubtotal + taxAmount : lineSubtotal;

  const newQuotation = await withCollisionRetry(async () => {
    return AppDataSource.manager.transaction(async (tx) => {
      const qRepo = tx.getRepository(Quotation);
      const itemRepo = tx.getRepository(QuotationItem);
      const commentRepo = tx.getRepository(QuotationComment);

      const allocatedNumber = await allocateNextQuotationNumber({
        manager: tx,
        requestedNumber: null,
        isCustom: false,
      });

      const created = qRepo.create({
        quotation_number: allocatedNumber,
        customer: source.customer,
        customer_id: source.customer_id,
        customer_name: source.customer_name,
        customer_phone: source.customer_phone,
        customer_email: source.customer_email,
        customer_contact: source.customer_contact,
        customer_address: source.customer_address,
        shipping_method: source.shipping_method,
        payment_terms: source.payment_terms,
        customer_notes: source.customer_notes,
        customer_po: source.customer_po,
        status: "Draft",
        auto_status_enabled: true,
        priority: source.priority,
        currency_code: source.currency_code,
        customer_tier: source.customer_tier,
        sales_person: source.sales_person,
        lead_time: source.lead_time,
        last_modified_by: actorName || source.sales_person || null,
        expiration_date: source.expiration_date,
        quoted_date: new Date().toISOString().slice(0, 10),
        low_priority_date: source.low_priority_date,
        moderate_priority_date: source.moderate_priority_date,
        high_priority_date: source.high_priority_date,
        quotation_type: source.quotation_type,
        subtotal: lineSubtotal,
        include_tax: includeTax,
        markup_percent: Number(source.markup_percent || 0),
        tax_amount: taxAmount,
        total_amount: totalAmount,
        shipping_cost: 0,
        certifications_charge: 0,
        certifications_title: null,
        discount: 0,
        discount_type: source.discount_type || "amount",
        discount_value: 0,
        attachments: null,
        rfq_id: source.rfq_id,
        sales_order_id: null,
        // Duplicating / follow-up copies the formula-pricing flag (never upgrades silently).
        use_material_formula_pricing: Boolean(source.use_material_formula_pricing),
      });

      const savedQuote: Quotation = await qRepo.save(created);

      const clonedItems: QuotationItem[] = [];
      for (const src of sourceItems) {
        const row = itemRepo.create({
          quotation: savedQuote,
          item_title: src.item_title,
          item_subtitle: src.item_subtitle,
          itemId: src.itemId,
          quantity: src.quantity,
          price: src.price,
          total: src.total,
          markup_pct: src.markup_pct,
          notes: src.notes,
          documents: src.documents ? JSON.parse(JSON.stringify(src.documents)) : null,
          price_tiers: src.price_tiers ? JSON.parse(JSON.stringify(src.price_tiers)) : null,
          temp_bom: src.temp_bom ? JSON.parse(JSON.stringify(src.temp_bom)) : null,
          is_subcontracted: src.is_subcontracted,
          vendor_id: src.vendor_id,
          subcontract_document: src.subcontract_document,
          lead_time: src.lead_time,
          pricing_mode: src.pricing_mode,
          free_issue: src.free_issue,
          free_issue_eta: src.free_issue_eta,
          free_issue_components: src.free_issue_components,
          isWon: true,
        });
        const savedItem: QuotationItem = await itemRepo.save(row);
        clonedItems.push(savedItem);
      }

      const titles = sourceItems.map((it) => it.item_title || "Item");
      const titleList = titles.map((t) => `• ${t}`).join("\n");

      // Mark moved lines as won on the source quote so they leave the Pending list
      // (they were commercially accepted via the follow-up quotation, not the completed SO).
      for (const src of sourceItems) {
        const stamp = `\n[Follow-up] Moved to new quotation ${savedQuote.quotation_number}`;
        const prev = String(src.notes || "").trim();
        src.isWon = true;
        if (!prev.includes(savedQuote.quotation_number)) {
          src.notes = prev ? `${prev}${stamp}` : stamp.trim();
        }
        await itemRepo.save(src);
      }

      const sourceNote = commentRepo.create({
        quotation: source,
        comment:
          `Follow-up quotation ${savedQuote.quotation_number} was created for the remaining won item(s):\n${titleList}\n\n` +
          `Customer, quantities, and prices were copied from ${source.quotation_number}.`,
        created_by: authorName,
        attachment_path: null,
      });
      await commentRepo.save(sourceNote);

      const followUpNote = commentRepo.create({
        quotation: savedQuote,
        comment: `Created from remaining items on quotation ${source.quotation_number}.\n${titleList}`,
        created_by: authorName,
        attachment_path: null,
      });
      await commentRepo.save(followUpNote);

      // If source has no pending product lines left, promote Partially Won → Won when appropriate
      const remainingPending = await itemRepo
        .createQueryBuilder("qi")
        .where("qi.quotation_id = :qid", { qid: source.id })
        .andWhere("(qi.item_subtitle IS NULL OR qi.item_subtitle != :sentinel)", {
          sentinel: ADDITIONAL_COST_SENTINEL,
        })
        .andWhere("qi.isWon = :won", { won: false })
        .getCount();

      if (remainingPending === 0) {
        const st = String(source.status || "").toLowerCase().trim();
        if (st === "partially won") {
          source.status = "Won";
          source.auto_status_enabled = false;
          source.last_modified_by = actorName || source.last_modified_by;
          await qRepo.save(source);
        }
      }

      return { quotation: savedQuote, items: clonedItems, titles };
    });
  });

  return {
    quotation: newQuotation.quotation,
    items: newQuotation.items,
    sourceQuotationId: source.id,
    sourceQuotationNumber: source.quotation_number,
    movedItemTitles: newQuotation.titles,
  };
}
