import { EntityManager } from "typeorm";
import { Customer } from "../entity/Customer";
import { CustomerFreeIssueSequence } from "../entity/CustomerFreeIssueSequence";
import { parseCustomerKeywords } from "./customerKeywordLinkService";

function normalizeTag(value: string | null | undefined): string {
    return String(value || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 16);
}

function firstCustomerKeyword(value: string | null | undefined): string {
    const keyword = parseCustomerKeywords(value)[0];
    return normalizeTag(keyword) || "CUST";
}

async function resolveAvailableTag(
    manager: EntityManager,
    customer: Customer,
    preferred: string
): Promise<string> {
    const customers = await manager.getRepository(Customer).find({
        select: ["id", "industry", "freeIssueTag"],
    });
    const used = new Set(
        customers
            .filter((candidate) => candidate.id !== customer.id)
            .flatMap((candidate) => [firstCustomerKeyword(candidate.industry), normalizeTag(candidate.freeIssueTag)])
            .filter(Boolean)
    );

    if (!used.has(preferred)) return preferred;
    let suffix = 2;
    while (used.has(`${preferred}${suffix}`)) suffix += 1;
    return `${preferred}${suffix}`;
}

export async function getOrCreateFreeIssueCustomerTag(
    manager: EntityManager,
    customerId: number,
    fallbackName?: string | null
): Promise<string> {
    const customer = await manager.findOne(Customer, {
        where: { id: customerId },
        lock: { mode: "pessimistic_write" },
    });
    if (!customer) throw new Error(`Customer ${customerId} not found`);

    const preferred = firstCustomerKeyword(customer.industry);
    const tag = await resolveAvailableTag(manager, customer, preferred);
    customer.freeIssueTag = tag;
    await manager.save(Customer, customer);
    return tag;
}

/** Must be called inside the receipt transaction. */
export async function generateCustomerFreeIssueGrnNumber(
    manager: EntityManager,
    customerId: number,
    fallbackName?: string | null
): Promise<string> {
    const tag = await getOrCreateFreeIssueCustomerTag(manager, customerId, fallbackName);
    const sequenceRepo = manager.getRepository(CustomerFreeIssueSequence);

    // INSERT IGNORE makes initialization idempotent; the following locked read
    // serializes increments for this customer.
    await manager.query(
        "INSERT IGNORE INTO customer_free_issue_sequences (customer_id, tag, next_sequence) VALUES (?, ?, 1)",
        [customerId, tag]
    );

    const sequence = await sequenceRepo.findOne({
        where: { customerId },
        lock: { mode: "pessimistic_write" },
    });
    if (!sequence) throw new Error(`Free-issue sequence for customer ${customerId} could not be initialized`);

    sequence.tag = tag;
    const current = Math.max(1, Number(sequence.nextSequence || 1));
    sequence.nextSequence = current + 1;
    await sequenceRepo.save(sequence);

    return `GRN-FREE-${tag}-${String(current).padStart(3, "0")}`;
}
