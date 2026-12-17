import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Vendor } from "../entity/Vendor";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { PurchaseOrder } from "../entity/PurchaseOrder";
import { QuotationItem } from "../entity/QuotationItem";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrderItemJob } from "../entity/SalesOrderItemJob";
import { Item } from "../entity/Item";
import { Like, In } from "typeorm";
import { logRecordHistory, broadcastDeletionNotification } from "../services/recordHistoryService";
import { vendorNdaFieldsForManualVendorCreate } from "../services/vendorNdaInsertDefaults.service";
import { syncVendorProfileToSubcontractorMachine } from "../services/subcontractorMachineSync";
import { changedKeys, runWorkflowAfterSave } from "../services/workflow/runWorkflowAfterSave";
import { vendorWorkflowFieldSnapshot } from "../services/workflow/entityWorkflowLoader";
import { pushAmpraCoreVendorNameToXero } from "../services/xeroMasterData.service";
import { AccountingEntityMap } from "../entity/AccountingEntityMap";
import { VendorTagAssignment } from "../entity/VendorTagAssignment";
import csv from "csv-parser";
import { Readable } from "stream";
import { sortBySearchRelevance } from "../utils/searchRelevance";
import {
    INVALID_PHONE_MESSAGE,
    findInvalidPocPhone,
    isValidPhoneNumber,
} from "../utils/phoneValidation";

async function xeroLinkedVendorIdSet(vendorIds: number[]): Promise<Set<number>> {
    const linked = new Set<number>();
    if (!vendorIds.length) return linked;

    const mapRepo = AppDataSource.getRepository(AccountingEntityMap);
    const maps = await mapRepo.find({
        where: { provider: "xero", entityType: "vendor", mrpId: In(vendorIds) },
        select: ["mrpId"],
    });
    for (const m of maps) linked.add(m.mrpId);

    const vendorRepo = AppDataSource.getRepository(Vendor);
    const coded = await vendorRepo
        .createQueryBuilder("v")
        .select(["v.id", "v.vendorCode"])
        .where("v.id IN (:...ids)", { ids: vendorIds })
        .andWhere("LOWER(v.vendorCode) LIKE :pfx", { pfx: "xero-%" })
        .getMany();
    for (const v of coded) linked.add(v.id);

    return linked;
}

function withXeroLinkedFlag<T extends { id: number; vendorCode?: string | null }>(
    vendor: T,
    linkedIds: Set<number>
): T & { xeroLinked: boolean } {
    const byCode = String(vendor.vendorCode || "").trim().toLowerCase().startsWith("xero-");
    return { ...vendor, xeroLinked: linkedIds.has(vendor.id) || byCode };
}

export const getAllVendors = async (req: Request, res: Response) => {
    try {
        const vendorRepo = AppDataSource.getRepository(Vendor);
        const vendors = await vendorRepo.find({
            order: { vendorName: "ASC" }
        });
        
        if (!vendors.length) {
            return res.json({ ok: true, vendors: [] });
        }
        
        const linked = await xeroLinkedVendorIdSet(vendors.map((v) => v.id));

        const assignmentRepo = AppDataSource.getRepository(VendorTagAssignment);
        const assignments = await assignmentRepo.find({
            where: { vendorId: In(vendors.map(v => v.id)) },
            relations: ["tag"]
        });
        
        const tagsByVendorId = new Map<number, any[]>();
        for (const a of assignments) {
            if (a.tag) {
                const arr = tagsByVendorId.get(a.vendorId) || [];
                arr.push(a.tag);
                tagsByVendorId.set(a.vendorId, arr);
            }
        }

        res.json({
            ok: true,
            vendors: vendors.map((v) => ({
                ...withXeroLinkedFlag(v, linked),
                vendorTags: tagsByVendorId.get(v.id) || []
            })),
        });
    } catch (error) {
        console.error("Error fetching vendors:", error);
        res.status(500).json({
            ok: false,
            message: "Failed to fetch vendors"
        });
    }
};

export async function ensureVendorActive(vendorId?: number | null): Promise<void> {
    if (!vendorId) return;
    try {
        const vendorRepo = AppDataSource.getRepository(Vendor);
        const vendor = await vendorRepo.findOne({ where: { id: Number(vendorId) } });
        if (vendor && vendor.status !== "Active") {
            vendor.status = "Active";
            await vendorRepo.save(vendor);
            console.log(`[VendorStatus] Vendor #${vendorId} (${vendor.vendorName}) auto-activated on document linkage.`);
        }
    } catch (err) {
        console.error("[VendorStatus] Failed to auto-activate vendor:", err);
    }
}

export const searchVendors = async (req: Request, res: Response) => {
    try {
        const rawTerm = (req.query.name ?? req.query.q ?? "").toString();
        const term = rawTerm.trim();
        if (!term) {
            return res.status(400).json({ ok: false, message: "Query parameter 'name' or 'q' is required" });
        }

        const lowerQ = term.toLowerCase();
        const vendorRepo = AppDataSource.getRepository(Vendor);
        const vendors = await vendorRepo
            .createQueryBuilder("v")
            .where(
                "(LOWER(v.vendorName) LIKE :term OR LOWER(v.vendorCode) LIKE :term OR LOWER(COALESCE(v.speciality, '')) LIKE :term OR LOWER(COALESCE(v.emailAddress, '')) LIKE :term)",
                { term: `%${lowerQ}%` }
            )
            .addOrderBy(
                `CASE
                    WHEN LOWER(v.vendorName) = :lowerQ THEN 1
                    WHEN LOWER(v.vendorName) LIKE :startsWith THEN 2
                    WHEN LOWER(v.vendorName) LIKE :wordStarts THEN 3
                    WHEN LOWER(COALESCE(v.vendorCode, '')) = :lowerQ THEN 4
                    WHEN LOWER(COALESCE(v.vendorCode, '')) LIKE :startsWith THEN 5
                    WHEN LOWER(v.vendorName) LIKE :term THEN 6
                    ELSE 7
                END`,
                "ASC"
            )
            .addOrderBy("v.vendorName", "ASC")
            .setParameters({
                lowerQ,
                startsWith: `${lowerQ}%`,
                wordStarts: `% ${lowerQ}%`,
                term: `%${lowerQ}%`,
            })
            .take(50)
            .getMany();

        if (!vendors.length) {
            return res.json({ ok: true, vendors: [] });
        }

        const rankedVendors = sortBySearchRelevance(vendors, term, (v) => [
            { text: v.vendorName, weight: 1.0 },
            { text: v.vendorCode, weight: 0.9 },
            { text: v.speciality, weight: 0.7 },
            { text: v.emailAddress, weight: 0.5 },
        ]);

        const assignmentRepo = AppDataSource.getRepository(VendorTagAssignment);
        const assignments = await assignmentRepo.find({
            where: { vendorId: In(rankedVendors.map(v => v.id)) },
            relations: ["tag"]
        });
        
        const tagsByVendorId = new Map<number, any[]>();
        for (const a of assignments) {
            if (a.tag) {
                const arr = tagsByVendorId.get(a.vendorId) || [];
                arr.push(a.tag);
                tagsByVendorId.set(a.vendorId, arr);
            }
        }

        res.json({ 
            ok: true, 
            vendors: rankedVendors.map(v => ({
                ...v,
                vendorTags: tagsByVendorId.get(v.id) || []
            }))
        });
    } catch (error) {
        console.error("Error searching vendors:", error);
        res.json({ ok: true, vendors: [] });
    }
};

export const getVendorById = async (req: Request, res: Response) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
            return res.status(400).json({ ok: false, message: "Invalid ID" });
        }

        const vendorRepo = AppDataSource.getRepository(Vendor);
        const vendor = await vendorRepo.findOne({ where: { id } });

        if (!vendor) {
            return res.status(404).json({ ok: false, message: "Vendor not found" });
        }

        const linked = await xeroLinkedVendorIdSet([vendor.id]);
        
        const assignmentRepo = AppDataSource.getRepository(VendorTagAssignment);
        const assignments = await assignmentRepo.find({
            where: { vendorId: vendor.id },
            relations: ["tag"]
        });
        const vendorTags = assignments.map(a => a.tag).filter(Boolean);

        res.json({ ok: true, vendor: { ...withXeroLinkedFlag(vendor, linked), vendorTags } });
    } catch (error) {
        console.error("Error fetching vendor:", error);
        res.status(500).json({ ok: false, message: "Failed to fetch vendor" });
    }
};

function generateVendorCode(vendorName: string): string {
    const base = vendorName
        .replace(/[^a-zA-Z0-9]/g, "")
        .toUpperCase()
        .slice(0, 18) || "V";
    return base.length > 0 ? base : "V";
}

function serializeAttachments(value: unknown): string | null | undefined {
    if (value === undefined) return undefined;
    if (Array.isArray(value)) {
        return value.length > 0 ? JSON.stringify(value) : null;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        return trimmed || null;
    }
    return null;
}

function formatSavedAddress(addr: any): string {
    if (!addr || typeof addr !== "object") return "";
    return [addr.addressName, addr.address1, addr.address2]
        .map((part) => String(part ?? "").trim())
        .filter(Boolean)
        .join(", ");
}

export const addVendor = async (req: Request, res: Response) => {
    try {
        const { vendorName, vendorCode: providedCode, ...otherFields } = req.body;

        if (!vendorName || !vendorName.toString().trim()) {
            return res.status(400).json({ ok: false, message: "Vendor name is required" });
        }

        const trimmedName = vendorName.toString().trim();
        const vendorRepo = AppDataSource.getRepository(Vendor);

        // Block duplicate vendor names (case-insensitive); duplicate emails remain allowed (#75).
        const existingByName = await vendorRepo
            .createQueryBuilder("v")
            .where("LOWER(TRIM(v.vendorName)) = LOWER(:name)", { name: trimmedName })
            .getOne();
        if (existingByName) {
            return res.status(400).json({
                ok: false,
                message: "A vendor with this name already exists.",
            });
        }

        let vendorCode = (providedCode || "").toString().trim();
        if (!vendorCode) {
            vendorCode = generateVendorCode(vendorName);
            let suffix = 1;
            while (await vendorRepo.findOne({ where: { vendorCode } })) {
                const base = vendorCode.slice(0, 16);
                vendorCode = `${base}${suffix}`.slice(0, 20);
                suffix++;
            }
        } else {
            const existing = await vendorRepo.findOne({ where: { vendorCode } });
            if (existing) {
                return res.status(400).json({ ok: false, message: "Vendor code already exists" });
            }
        }

        const {
            pointsOfContact: pocs,
            savedAddresses: rawSavedAddresses,
            phoneNumbers: rawPhoneNumbers,
            attachments,
            ...rest
        } = otherFields as Record<string, unknown>;
        if (rest.phoneNo !== undefined && String(rest.phoneNo ?? "").trim() !== "" && !isValidPhoneNumber(rest.phoneNo)) {
            return res.status(400).json({ ok: false, message: INVALID_PHONE_MESSAGE });
        }
        const invalidPocPhone = findInvalidPocPhone(pocs);
        if (invalidPocPhone) {
            return res.status(400).json({
                ok: false,
                message: `Point of contact phone number is invalid. ${INVALID_PHONE_MESSAGE}`,
            });
        }
        const pointsOfContactStr =
            Array.isArray(pocs) && pocs.length > 0 ? JSON.stringify(pocs) : undefined;
        const attachmentsStr = serializeAttachments(attachments);

        let savedAddressesStr: string | undefined;
        if (Array.isArray(rawSavedAddresses) && rawSavedAddresses.length > 0) {
            savedAddressesStr = JSON.stringify(rawSavedAddresses);
            const primaryBilling = rawSavedAddresses.find((a: any) => Boolean(a?.primaryBilling));
            const formattedBilling = formatSavedAddress(primaryBilling);
            if (formattedBilling && !String(rest.billingAddress ?? "").trim()) {
                rest.billingAddress = formattedBilling;
            }
            const primaryShipping = rawSavedAddresses.find((a: any) => Boolean(a?.primaryShipping));
            const formattedShipping = formatSavedAddress(primaryShipping);
            if (formattedShipping && !String(rest.shippingAddress ?? "").trim()) {
                rest.shippingAddress = formattedShipping;
            }
        }

        let phoneNumbersStr: string | undefined;
        if (Array.isArray(rawPhoneNumbers) && rawPhoneNumbers.length > 0) {
            phoneNumbersStr = JSON.stringify(rawPhoneNumbers);
            const primaryPhone =
                rawPhoneNumbers.find((p: any) => Boolean(p?.isPrimary) && String(p?.number ?? "").trim()) ||
                rawPhoneNumbers.find((p: any) => String(p?.number ?? "").trim());
            if (primaryPhone && !String(rest.phoneNo ?? "").trim()) {
                rest.phoneNo = String(primaryPhone.number).trim();
            }
        }

        const vendor = vendorRepo.create({
            vendorName: vendorName.toString().trim(),
            vendorCode,
            ...rest,
            ...(pointsOfContactStr != null && { pointsOfContact: pointsOfContactStr }),
            ...(savedAddressesStr != null && { savedAddresses: savedAddressesStr }),
            ...(phoneNumbersStr != null && { phoneNumbers: phoneNumbersStr }),
            ...(attachmentsStr !== undefined && { attachments: attachmentsStr }),
            ...vendorNdaFieldsForManualVendorCreate(),
        });

        await vendorRepo.save(vendor);
        
        try {
            await syncVendorProfileToSubcontractorMachine(vendor);
        } catch (syncErr) {
            console.warn("[Vendors] subcontractor image sync skipped:", syncErr);
        }

        const userId = (req as any).userId || null;
        await logRecordHistory({
            recordType: "vendor",
            recordId: vendor.id,
            action: "created",
            userId
        });

        let workflowViolations: string[] = [];
        let workflowTransitions: string[] = [];
        try {
            const wf = await runWorkflowAfterSave({
                entityType: "vendor",
                entityId: vendor.id,
                changedFields: changedKeys(null, vendorWorkflowFieldSnapshot(vendor as unknown as Record<string, unknown>)),
                userId,
                userRole: (req as any).userRole,
            });
            workflowViolations = wf.violations;
            workflowTransitions = wf.transitions || [];
        } catch (wfErr) {
            console.warn("[Workflow] vendor create failed", wfErr);
        }

        res.json({ ok: true, vendor, workflowViolations, workflowTransitions });
    } catch (error) {
        console.error("Error adding vendor:", error);
        res.status(500).json({ ok: false, message: "Failed to add vendor" });
    }
};

export const updateVendor = async (req: Request, res: Response) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
            return res.status(400).json({ ok: false, message: "Invalid ID" });
        }

        const vendorRepo = AppDataSource.getRepository(Vendor);
        const vendor = await vendorRepo.findOne({ where: { id } });

        if (!vendor) {
            return res.status(404).json({ ok: false, message: "Vendor not found" });
        }

        const workflowBefore = vendorWorkflowFieldSnapshot(vendor as unknown as Record<string, unknown>);
        const previousName = String(vendor.vendorName || "").trim();

        const body = { ...req.body };
        if (body.phoneNo !== undefined && String(body.phoneNo ?? "").trim() !== "" && !isValidPhoneNumber(body.phoneNo)) {
            return res.status(400).json({ ok: false, message: INVALID_PHONE_MESSAGE });
        }
        if (body.pointsOfContact !== undefined) {
            const invalidPocPhone = findInvalidPocPhone(body.pointsOfContact);
            if (invalidPocPhone) {
                return res.status(400).json({
                    ok: false,
                    message: `Point of contact phone number is invalid. ${INVALID_PHONE_MESSAGE}`,
                });
            }
        }
        if (body.vendorName !== undefined) {
            const trimmedUpdatedName = String(body.vendorName || "").trim();
            if (!trimmedUpdatedName) {
                return res.status(400).json({ ok: false, message: "Vendor name is required" });
            }
            const duplicateByName = await vendorRepo
                .createQueryBuilder("v")
                .where("LOWER(TRIM(v.vendorName)) = LOWER(:name)", { name: trimmedUpdatedName })
                .andWhere("v.id != :id", { id })
                .getOne();
            if (duplicateByName) {
                return res.status(400).json({
                    ok: false,
                    message: "A vendor with this name already exists.",
                });
            }
            body.vendorName = trimmedUpdatedName;
        }
        if (body.pointsOfContact !== undefined) {
            body.pointsOfContact =
                Array.isArray(body.pointsOfContact) && body.pointsOfContact.length > 0
                    ? JSON.stringify(body.pointsOfContact)
                    : null;
        }
        if (body.savedAddresses !== undefined) {
            if (Array.isArray(body.savedAddresses) && body.savedAddresses.length > 0) {
                const primaryBilling = body.savedAddresses.find((a: any) => Boolean(a?.primaryBilling));
                const formattedBilling = formatSavedAddress(primaryBilling);
                if (formattedBilling && body.billingAddress === undefined) {
                    body.billingAddress = formattedBilling;
                }
                const primaryShipping = body.savedAddresses.find((a: any) => Boolean(a?.primaryShipping));
                const formattedShipping = formatSavedAddress(primaryShipping);
                if (formattedShipping && body.shippingAddress === undefined) {
                    body.shippingAddress = formattedShipping;
                }
                body.savedAddresses = JSON.stringify(body.savedAddresses);
            } else {
                body.savedAddresses = null;
            }
        }
        if (body.phoneNumbers !== undefined) {
            if (Array.isArray(body.phoneNumbers) && body.phoneNumbers.length > 0) {
                const primaryPhone =
                    body.phoneNumbers.find((p: any) => Boolean(p?.isPrimary) && String(p?.number ?? "").trim()) ||
                    body.phoneNumbers.find((p: any) => String(p?.number ?? "").trim());
                if (primaryPhone && body.phoneNo === undefined) {
                    body.phoneNo = String(primaryPhone.number).trim();
                }
                body.phoneNumbers = JSON.stringify(body.phoneNumbers);
            } else {
                body.phoneNumbers = null;
            }
        }
        if (body.attachments !== undefined) {
            body.attachments = serializeAttachments(body.attachments);
        }

        vendorRepo.merge(vendor, body);
        await vendorRepo.save(vendor);

        const newName = String(vendor.vendorName || "").trim();
        if (newName && newName !== previousName) {
            try {
                const xeroName = await pushAmpraCoreVendorNameToXero(vendor.id);
                if (!xeroName.ok && xeroName.error) {
                    console.warn("[Vendors] Xero name sync failed:", xeroName.error);
                }
            } catch (xeroErr) {
                console.warn("[Vendors] Xero name sync skipped:", xeroErr);
            }
        }

        try {
            await syncVendorProfileToSubcontractorMachine(vendor);
        } catch (syncErr) {
            console.warn("[Vendors] subcontractor image sync skipped:", syncErr);
        }
        
        const userId = (req as any).userId || null;
        const isInitialCreate = Boolean(req.body?.isInitialCreate);
        if (!isInitialCreate) {
            await logRecordHistory({
                recordType: "vendor",
                recordId: vendor.id,
                action: "updated",
                userId
            });
        }

        let workflowViolations: string[] = [];
        let workflowTransitions: string[] = [];
        try {
            const wf = await runWorkflowAfterSave({
                entityType: "vendor",
                entityId: vendor.id,
                changedFields: changedKeys(workflowBefore, vendorWorkflowFieldSnapshot(vendor as unknown as Record<string, unknown>)),
                userId,
                userRole: (req as any).userRole,
            });
            workflowViolations = wf.violations;
            workflowTransitions = wf.transitions || [];
        } catch (wfErr) {
            console.warn("[Workflow] vendor update failed", wfErr);
        }

        res.json({ ok: true, vendor, workflowViolations, workflowTransitions });
    } catch (error) {
        console.error("Error updating vendor:", error);
        res.status(500).json({ ok: false, message: "Failed to update vendor" });
    }
};

export const importVendors = async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No file uploaded" });
        }

        const vendorRepo = AppDataSource.getRepository(Vendor);
        const notificationRepo = AppDataSource.getRepository(Notification);

        const results: any[] = [];
        const stream = Readable.from(req.file.buffer);

        const pick = (row: Record<string, any>, keys: string[]) => {
            const entries = Object.entries(row || {});
            for (const key of keys) {
                const exact = row[key];
                if (exact != null && String(exact).trim() !== "") return String(exact).trim();
            }
            const normalized = new Map(
                entries.map(([k, v]) => [String(k).toLowerCase().replace(/[_\s]+/g, " ").trim(), v])
            );
            for (const key of keys) {
                const v = normalized.get(key.toLowerCase().replace(/[_\s]+/g, " ").trim());
                if (v != null && String(v).trim() !== "") return String(v).trim();
            }
            return "";
        };

        stream
            .pipe(csv({ mapHeaders: ({ header }) => String(header || "").trim() }))
            .on("data", (data) => results.push(data))
            .on("end", async () => {
                try {
                    let successCount = 0;
                    const errors: string[] = [];

                    for (let i = 0; i < results.length; i++) {
                        const row = results[i];
                        const rowNum = i + 1;
                        const name = pick(row, [
                            "Vendor Name",
                            "Name",
                            "vendorName",
                            "vendor name",
                            "Company",
                            "Supplier Name",
                        ]);

                        if (!name) {
                            errors.push(`Row ${rowNum}: Missing Vendor Name`);
                            continue;
                        }

                        try {
                            const rawPhone = pick(row, ["Phone", "Phone Number", "Contact Number", "phoneNo", "phone"]);
                            if (rawPhone && !isValidPhoneNumber(rawPhone)) {
                                errors.push(`Row ${rowNum} (${name}): Invalid phone number "${rawPhone}". ${INVALID_PHONE_MESSAGE}`);
                                continue;
                            }

                            const newVendor = new Vendor();
                            newVendor.vendorName = name;
                            newVendor.vendorCode = `VEND-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
                            newVendor.speciality = pick(row, ["Speciality", "Specialty", "speciality", "Industry"]) || null;
                            newVendor.phoneNo = rawPhone || "";
                            newVendor.emailAddress = pick(row, ["Email", "emailAddress", "email"]) || null;
                            newVendor.paymentTerms = pick(row, ["Payment Terms", "paymentTerms", "Payment Details"]) || null;
                            newVendor.shippingMethod = pick(row, ["Shipping Method", "shippingMethod", "Shipping Details"]) || null;
                            newVendor.billingAddress = pick(row, ["Billing Address", "billingAddress", "Address"]) || null;
                            newVendor.shippingAddress = pick(row, ["Shipping Address", "shippingAddress"]) || null;
                            newVendor.address = pick(row, ["Address", "Billing Address", "billingAddress"]) || null;
                            newVendor.pointOfContact = pick(row, ["Point of Contact", "Contact", "pointOfContact"]) || null;
                            const lead = pick(row, ["Lead Time", "Lead Time Days", "lead_time_days"]);
                            newVendor.lead_time_days = lead && Number.isFinite(Number(lead)) ? Number(lead) : null;
                            newVendor.status = "Pending";
                            Object.assign(newVendor, vendorNdaFieldsForManualVendorCreate());

                            await vendorRepo.save(newVendor);
                            successCount++;
                        } catch (rowErr: any) {
                            errors.push(`Row ${rowNum} (${name}): ${rowErr.message || "Failed to save"}`);
                        }
                    }

                    if (successCount > 0) {
                        const actorId = (req as any).userId ? Number((req as any).userId) : undefined;
                        const users = await AppDataSource.getRepository(User).find({ select: ["id"] });
                        if (users.length) {
                            const payloads = users.map((user) =>
                                notificationRepo.create({
                                    userId: user.id,
                                    type: "vendor",
                                    message: `Bulk Import: ${successCount} vendors imported`,
                                    icon: "📥",
                                    meta: { action: "imported", count: successCount, importedBy: actorId },
                                })
                            );
                            await notificationRepo.save(payloads);
                        }
                    }

                    let message = `Successfully imported ${successCount} vendors as Pending.`;
                    if (errors.length > 0) {
                        message += ` Skipped ${errors.length} rows due to errors.`;
                    }

                    res.json({
                        success: true,
                        count: successCount,
                        message,
                        errors: errors.slice(0, 10),
                    });
                } catch (err) {
                    console.error("Error saving imported vendors:", err);
                    res.status(500).json({ success: false, message: "Failed to save vendors" });
                }
            })
            .on("error", (err) => {
                console.error("CSV parsing error:", err);
                res.status(500).json({ success: false, message: "Error parsing CSV file" });
            });
    } catch (error) {
        console.error("Import error:", error);
        res.status(500).json({ success: false, message: "Internal server error during import" });
    }
};

export const deleteVendor = async (req: Request, res: Response) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
            return res.status(400).json({ ok: false, message: "Invalid ID" });
        }

        const vendorRepo = AppDataSource.getRepository(Vendor);
        const poRepo = AppDataSource.getRepository(PurchaseOrder);
        const quotationItemRepo = AppDataSource.getRepository(QuotationItem);
        const salesOrderItemRepo = AppDataSource.getRepository(SalesOrderItem);
        const jobRepo = AppDataSource.getRepository(SalesOrderItemJob);
        const itemRepo = AppDataSource.getRepository(Item);

        const linkedPOs = await poRepo.count({ where: { vendorId: id } });
        const linkedQuotationItems = await quotationItemRepo.count({ where: { vendor_id: id } });
        const linkedSalesOrderItems = await salesOrderItemRepo.count({ where: { vendor_id: id } });
        const linkedJobs = await jobRepo.count({ where: { vendor_id: id } });
        const linkedItems = await itemRepo.count({ where: { vendorId: id } });

        const linkedParts: string[] = [];
        if (linkedPOs > 0) {
            linkedParts.push(`${linkedPOs} purchase order${linkedPOs === 1 ? "" : "s"}`);
        }
        if (linkedQuotationItems > 0) {
            linkedParts.push(`${linkedQuotationItems} quotation line${linkedQuotationItems === 1 ? "" : "s"}`);
        }
        if (linkedSalesOrderItems > 0) {
            linkedParts.push(`${linkedSalesOrderItems} sales order line${linkedSalesOrderItems === 1 ? "" : "s"}`);
        }
        if (linkedJobs > 0) {
            linkedParts.push(`${linkedJobs} job${linkedJobs === 1 ? "" : "s"}`);
        }
        if (linkedItems > 0) {
            linkedParts.push(`${linkedItems} item${linkedItems === 1 ? "" : "s"}`);
        }

        if (linkedParts.length > 0) {
            const linkedLabel =
                linkedParts.length === 1
                    ? linkedParts[0]
                    : linkedParts.length === 2
                        ? `${linkedParts[0]} and ${linkedParts[1]}`
                        : `${linkedParts.slice(0, -1).join(", ")}, and ${linkedParts[linkedParts.length - 1]}`;
            return res.status(400).json({
                ok: false,
                message: `Cannot delete vendor because it is linked to ${linkedLabel}.`,
            });
        }

        const vendor = await vendorRepo.findOne({ where: { id } });
        if (!vendor) {
            return res.status(404).json({ ok: false, message: "Vendor not found" });
        }

        await vendorRepo.remove(vendor);

        const userId = (req as any).userId ? Number((req as any).userId) : null;
        await logRecordHistory({
            recordType: "vendor",
            recordId: id,
            action: "deleted",
            userId,
            summary: `Deleted Vendor ${vendor.vendorName || `#${vendor.id}`}`,
        });
        await broadcastDeletionNotification({
            entityName: "Vendor",
            identifier: vendor.vendorName || `#${vendor.id}`,
            userId,
            meta: { vendorId: id },
        });

        res.json({ ok: true, message: "Vendor deleted" });
    } catch (error) {
        console.error("Error deleting vendor:", error);
        res.status(500).json({ ok: false, message: "Failed to delete vendor" });
    }
};
