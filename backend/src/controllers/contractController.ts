import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Contract } from "../entity/Contract";
import { ContractCommercialReview } from "../entity/ContractCommercialReview";
import { ContractProductionReview } from "../entity/ContractProductionReview";
import { ContractQualityReview } from "../entity/ContractQualityReview";
import { ContractSupplyChainReview } from "../entity/ContractSupplyChainReview";
import { Notification } from "../entity/Notification";
import { User } from "../entity/User";
import { NewTaskNotificationService } from "../services/newTaskNotificationService";
import { logRecordHistory, broadcastDeletionNotification } from "../services/recordHistoryService";
import { changedKeys, runWorkflowAfterSave } from "../services/workflow/runWorkflowAfterSave";
import { afterContractSave, checkContractSave } from "../services/workflow/contractTagCheck";
import { usesTaskEngine } from "../services/workflow/sectionCatalog";
import {
  contractWorkflowFieldSnapshot,
  loadWorkflowEntity,
} from "../services/workflow/entityWorkflowLoader";
import { DEFAULT_CONTRACT_REVIEW_TEMPLATE } from "../utils/defaultContractReviewTemplate";
import { assertContractReviewReadyForApproval } from "../services/contractReviewChecklistService";
import {
  assertContractEditable,
  resolveContractQuotationContext,
  resolveContractDisplayStatus,
} from "../services/contractQuotationLockService";
import {
  allocateNextContractNumber,
  withCollisionRetry,
} from "../utils/sequenceGenerator";
import {
  assertCanCreateContractReviewForSalesOrderItem,
  findContractForQuotationPart,
  isContractRejected,
  resolveJobCreationGatesForSalesOrder,
  resolveSalesOrderContractReviewPolicy,
} from "../services/contractSalesOrderGateService";
import { applyContractRejectionToLinkedSalesOrderItem } from "../services/contractSalesOrderItemRejectionService";
import { buildContractSectionProgress } from "../services/contractSectionProgress";
import { enrichContractsWithPartCover } from "../services/contractPartCoverEnrichment";
import { SalesOrderItem } from "../entity/SalesOrderItem";
import { SalesOrder } from "../entity/SalesOrder";

type ContractAction = "created" | "updated" | "deleted";
async function broadcastContractNotification(
  contract: any,
  action: ContractAction,
  actorId?: number
) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const notificationRepo = AppDataSource.getRepository(Notification);
    const users = await userRepo.find({ select: ["id", "fullName"] });
    if (!users.length) return;
    const actor = users.find((u) => u.id === actorId);
    const actorName = actor?.fullName || "Someone";
    const identifier = contract.contractNo || contract.customerName || "Contract";
    let message = "";
    switch (action) {
      case "created":
        message = `🔔 New contract created by ${actorName}: ${identifier}`;
        break;
      case "updated":
        message = `🔔 Contract updated by ${actorName}: ${identifier}`;
        break;
      case "deleted":
        message = `🔔 Contract deleted by ${actorName}: ${identifier}`;
        break;
    }
    const payloads = users.map((user) =>
      notificationRepo.create({
        userId: user.id,
        message,
        type: "contract",
        icon: "🔔",
        meta: { contractId: contract.id, action },
      })
    );
    await notificationRepo.save(payloads);
  } catch (err) {
    console.error("Contract notification error:", err);
  }
}

// Helper function to generate new Contract No
const getNextContractNo = async (manager?: any) => {
  return await allocateNextContractNumber(manager);
};

export const getNextContractNoHandler = async (_req: Request, res: Response) => {
  try {
    const nextNumber = await getNextContractNo();
    res.json({ ok: true, nextNumber });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error fetching next contract number" });
  }
};

/**
 * CREATE Contract
 * POST /api/contracts/create
 */
export const createContract = async (req: Request, res: Response) => {
  try {
    // Get all data from the request, including nested review objects
    const {
      customerName,
      partNo,
      orderNo,
      date,
      supplementaryInfo,
      finalApprovalDate,
      approvedBy,
      cancellation,
      fulcrum,
      status,
      attachments,
      commercial,
      production,
      quality,
      supplyChain,
    } = req.body;

    const contractRepo = AppDataSource.getRepository(Contract);

    if (!customerName) {
      return res
        .status(400)
        .json({ ok: false, message: "Customer Name is required" });
    }

    const createQuotationId = req.body.quotationId ?? req.body.quotation_id ?? null;
    const createSalesOrderId = req.body.salesOrderId ?? req.body.sales_order_id ?? null;
    const createSalesOrderItemId =
      req.body.salesOrderItemId ?? req.body.sales_order_item_id ?? null;
    const hasCustomerPo = req.body.has_customer_po === "Yes" ? "Yes" : "No";
    const customerRfq =
      hasCustomerPo === "Yes" && req.body.customer_rfq != null
        ? String(req.body.customer_rfq).trim() || null
        : null;

    let resolvedSalesOrderId: number | null =
      createSalesOrderId != null && Number.isFinite(Number(createSalesOrderId))
        ? Number(createSalesOrderId)
        : null;
    let resolvedSalesOrderItemId: number | null =
      createSalesOrderItemId != null && Number.isFinite(Number(createSalesOrderItemId))
        ? Number(createSalesOrderItemId)
        : null;

    if (resolvedSalesOrderItemId) {
      try {
        await assertCanCreateContractReviewForSalesOrderItem(resolvedSalesOrderItemId);
      } catch (err: any) {
        return res.status(err?.status || 422).json({
          ok: false,
          message: err?.message || "Cannot create contract review for this line.",
          contractId: err?.contractId,
        });
      }
      const soItem = await AppDataSource.getRepository(SalesOrderItem).findOne({
        where: { id: resolvedSalesOrderItemId },
        relations: ["salesOrder"],
      });
      if (!soItem) {
        return res.status(404).json({ ok: false, message: "Sales order line not found." });
      }
      resolvedSalesOrderId = soItem.salesOrder?.id ?? resolvedSalesOrderId;
    }

    if (hasCustomerPo !== "Yes" && createQuotationId && !resolvedSalesOrderItemId) {
      const qCtx = await resolveContractQuotationContext({
        quotationId: Number(createQuotationId),
        orderNo: orderNo ?? null,
      });
      if (qCtx.isReadOnly) {
        return res.status(403).json({
          ok: false,
          message:
            "Cannot create a contract review for a rejected quotation.",
        });
      }
      const partTrimmed = String(partNo || "").trim();
      if (partTrimmed) {
        const existing = await findContractForQuotationPart(Number(createQuotationId), partTrimmed);
        if (existing && !isContractRejected(existing)) {
          return res.status(409).json({
            ok: false,
            message: `An active contract review already exists for this quotation line (${existing.contractNo}).`,
            contractId: existing.id,
          });
        }
      }
    }

    // 1. Create the Main Contract
    let activeSchema = null;
    try {
      const rows = await AppDataSource.query(
        `SELECT schema_json FROM contract_review_templates WHERE is_active = TRUE ORDER BY id DESC LIMIT 1`
      );
      if (rows && rows.length > 0) {
        activeSchema = typeof rows[0].schema_json === "string" ? JSON.parse(rows[0].schema_json) : rows[0].schema_json;
      }
    } catch (err) {
      console.warn("Failed to fetch active contract template for custom schema fallback", err);
    }
    if (!activeSchema) {
      activeSchema = DEFAULT_CONTRACT_REVIEW_TEMPLATE;
    }

    try {
      assertContractReviewReadyForApproval({
        ...req.body,
        cr_custom_schema: req.body.cr_custom_schema || activeSchema,
        commercial,
        production,
        quality,
        supplyChain,
      });
    } catch (approvalErr: any) {
      return res.status(approvalErr?.status || 400).json({
        ok: false,
        message: approvalErr?.message || "Contract cannot be approved yet.",
      });
    }

    let newContract!: Contract;
    await withCollisionRetry(async () => {
      const contractNo = await getNextContractNo();
      newContract = contractRepo.create({
        contractNo,
        customerName,
        partNo,
        orderNo,
        date,
        supplementaryInfo,
        finalApprovalDate,
        approvedBy,
        cancellation,
        status: status || "Pending",
        attachments: attachments || [],
        cr_template_version_id: req.body.cr_template_version_id,
        commercial_dynamic_responses: req.body.commercial_dynamic_responses,
        production_dynamic_responses: req.body.production_dynamic_responses,
        quality_dynamic_responses: req.body.quality_dynamic_responses,
        supply_chain_dynamic_responses: req.body.supply_chain_dynamic_responses,
        cr_custom_schema: req.body.cr_custom_schema || activeSchema,
        is_completed: req.body.is_completed || false,
        quotationId:
          hasCustomerPo === "Yes"
            ? null
            : resolvedSalesOrderItemId
              ? null
              : createQuotationId
                ? Number(createQuotationId)
                : null,
        salesOrderId: resolvedSalesOrderId,
        salesOrderItemId: resolvedSalesOrderItemId,
        has_customer_po: hasCustomerPo,
        customer_rfq: customerRfq,
        sectionWorkflowStates: req.body.sectionWorkflowStates ?? req.body.section_workflow_states ?? null,
      });

      await contractRepo.save(newContract);
    });
    const contractId = newContract!.id;

    // 2. Save all review tables
    if (commercial) {
      await AppDataSource.getRepository(ContractCommercialReview).save({
        ...commercial,
        contractId,
      });
    }
    if (production) {
      await AppDataSource.getRepository(ContractProductionReview).save({
        ...production,
        contractId,
      });
    }
    if (quality) {
      await AppDataSource.getRepository(ContractQualityReview).save({
        ...quality,
        contractId,
      });
    }
    if (supplyChain) {
      await AppDataSource.getRepository(ContractSupplyChainReview).save({
        ...supplyChain,
        contractId,
      });
    }

    const userId = (req as any).userId || null;
    try {
      await broadcastContractNotification(newContract, "created", userId);

      // ✅ New Task Created Email Notification — include linkages and rich description
      const creator = userId ? await AppDataSource.getRepository(User).findOne({ where: { id: userId } }) : null;

      const relatedReferences: Array<{ type: string; label: string }> = [
        { type: "Contract Review", label: newContract.contractNo },
      ];

      const descParts: string[] = [];
      if (newContract.customerName) descParts.push(`Customer: ${newContract.customerName}`);
      if (newContract.partNo) descParts.push(`Part No: ${newContract.partNo}`);
      if (newContract.supplementaryInfo) descParts.push(`Info: ${newContract.supplementaryInfo}`);

      const richDescription = descParts.length > 0 ? descParts.join(" • ") : "Contract Review Created.";

      NewTaskNotificationService.scheduleNewTaskNotification({
        taskTitle: `New Contract Review (${newContract.contractNo})`,
        headerTitleLine1: "NEW CONTRACT REVIEW",
        headerTitleLine2: "CREATED",
        headerSubtitle: "Summary of new contract review logged in MRP system.",
        priority: "N/A",
        department: "Contract Review",
        createdBy: creator?.fullName || "Someone",
        assignedTo: "All Employees",
        dueDate: newContract.date || "N/A",
        status: newContract.status || "Pending",
        description: richDescription,
        relatedReferences,
      });
    } catch (notifyErr) {
      console.error("[ContractReview] Error sending notifications/emails:", notifyErr);
    }

    // 3. Send success response
    let workflowViolations: string[] = [];
    let workflowTransitions: string[] = [];
    try {
      const wf = usesTaskEngine("contract")
        ? await afterContractSave({
            id: contractId,
            label: `Contract Review ${newContract.contractNo || contractId}`,
            userId,
            userRole: (req as any).userRole,
          })
        : await runWorkflowAfterSave({
            entityType: "contract",
            entityId: contractId,
            changedFields: changedKeys(null, contractWorkflowFieldSnapshot((await loadWorkflowEntity("contract", contractId)) || {})),
            userId,
            userRole: (req as any).userRole,
          });
      workflowViolations = wf.violations;
      workflowTransitions = wf.transitions || [];
    } catch (wfErr) {
      console.warn("[Workflow] contract create failed", wfErr);
    }

    const savedContract = await contractRepo.findOneBy({ id: contractId });
    if (savedContract) {
      try {
        await applyContractRejectionToLinkedSalesOrderItem(savedContract);
      } catch (rejErr) {
        console.warn("[Contract] apply rejection to SO line failed", rejErr);
      }
    }

    return res.status(201).json({
      ok: true,
      message: "Contract created successfully",
      contractId: newContract.id,
      contractNo: newContract.contractNo,
      workflowViolations,
      workflowTransitions,
    });
  } catch (error) {
    console.error("Error saving contract:", error);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

/**
 * GET All Contracts
 * GET /api/contracts/all
 */
export const getAllContracts = async (req: Request, res: Response) => {
  try {
    const { search } = req.query;
    const repo = AppDataSource.getRepository(Contract);
    let contracts: Contract[];

    if (search) {
      const s = `%${search}%`;
      contracts = await repo.createQueryBuilder("c")
        .where("(c.contractNo LIKE :s OR c.customerName LIKE :s OR c.partNo LIKE :s OR c.orderNo LIKE :s)", { s })
        .orderBy("c.id", "DESC")
        .getMany();
    } else {
      contracts = await repo.find({
        order: { id: "DESC" },
      });
    }

    contracts = await enrichContractsWithPartCover(contracts);

    // Attach review records (and productionReview for backwards compatibility) in parallel batches
    const contractIds = contracts.map(c => c.id);
    if (contractIds.length > 0) {
      const [commercialReviews, productionReviews, qualityReviews, supplyChainReviews] =
        await Promise.all([
          AppDataSource.getRepository(ContractCommercialReview)
            .createQueryBuilder("cr")
            .where("cr.contractId IN (:...ids)", { ids: contractIds })
            .getMany(),
          AppDataSource.getRepository(ContractProductionReview)
            .createQueryBuilder("pr")
            .where("pr.contractId IN (:...ids)", { ids: contractIds })
            .getMany(),
          AppDataSource.getRepository(ContractQualityReview)
            .createQueryBuilder("qr")
            .where("qr.contractId IN (:...ids)", { ids: contractIds })
            .getMany(),
          AppDataSource.getRepository(ContractSupplyChainReview)
            .createQueryBuilder("sr")
            .where("sr.contractId IN (:...ids)", { ids: contractIds })
            .getMany(),
        ]);

      const crMap = new Map<number, ContractCommercialReview>();
      for (const cr of commercialReviews) crMap.set(cr.contractId, cr);

      const prMap = new Map<number, ContractProductionReview>();
      for (const pr of productionReviews) prMap.set(pr.contractId, pr);

      const qrMap = new Map<number, ContractQualityReview>();
      for (const qr of qualityReviews) qrMap.set(qr.contractId, qr);

      const srMap = new Map<number, ContractSupplyChainReview>();
      for (const sr of supplyChainReviews) srMap.set(sr.contractId, sr);

      const resultContracts = await Promise.all(
        contracts.map(async (c) => {
          const plan: any = { ...c };
          const commercialReview = crMap.get(c.id);
          const productionReview = prMap.get(c.id);
          const qualityReview = qrMap.get(c.id);
          const supplyChainReview = srMap.get(c.id);
          if (productionReview) {
            plan.productionReview = productionReview;
          }
          const displayStatus = await resolveContractDisplayStatus(c);
          plan.status = displayStatus;
          plan.quotationContext = await resolveContractQuotationContext(c);
          plan.sectionProgress = buildContractSectionProgress(
            { ...c, status: displayStatus },
            {
              commercial: commercialReview,
              production: productionReview,
              quality: qualityReview,
              supplyChain: supplyChainReview,
            }
          );
          return plan;
        })
      );
      res.json({ ok: true, contracts: resultContracts });
      return;
    }

    const enriched = await Promise.all(
      contracts.map(async (c) => ({
        ...c,
        status: await resolveContractDisplayStatus(c),
        quotationContext: await resolveContractQuotationContext(c),
      }))
    );
    res.json({ ok: true, contracts: enriched });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error fetching contracts" });
  }
};

/**
 * GET /api/contracts/by-quotation/:quotationId
 */
export const getContractsBySalesOrder = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.salesOrderId);
    if (!Number.isFinite(salesOrderId)) {
      return res.status(400).json({ ok: false, message: "Invalid sales order id" });
    }
    const contractRepo = AppDataSource.getRepository(Contract);
    const contracts = await contractRepo.find({
      where: { salesOrderId },
      order: { id: "ASC" },
    });
    const order = await AppDataSource.getRepository(SalesOrder).findOne({
      where: { id: salesOrderId },
    });
    if (order?.quotation_id) {
      const legacy = await contractRepo.find({
        where: { quotationId: Number(order.quotation_id) },
        order: { id: "ASC" },
      });
      const seen = new Set(contracts.map((c) => c.id));
      for (const c of legacy) {
        if (!seen.has(c.id)) contracts.push(c);
      }
    }
    const enriched = await Promise.all(
      contracts.map(async (c) => ({
        ...c,
        status: await resolveContractDisplayStatus(c),
        quotationContext: await resolveContractQuotationContext(c),
      }))
    );
    return res.json({ ok: true, contracts: enriched });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Error fetching contract reviews" });
  }
};

export const getContractsByQuotation = async (req: Request, res: Response) => {
  try {
    const quotationId = Number(req.params.quotationId);
    if (!Number.isFinite(quotationId)) {
      return res.status(400).json({ ok: false, message: "Invalid quotation id" });
    }
    const contracts = await AppDataSource.getRepository(Contract).find({
      where: { quotationId },
      order: { id: "ASC" },
    });
    const enriched = await Promise.all(
      contracts.map(async (c) => ({
        ...c,
        status: await resolveContractDisplayStatus(c),
        quotationContext: await resolveContractQuotationContext(c),
      }))
    );
    return res.json({ ok: true, contracts: enriched });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Error fetching contract reviews" });
  }
};

/** GET /api/contracts/job-gates/sales-order/:salesOrderId */
export const getJobCreationGatesForSalesOrderHandler = async (req: Request, res: Response) => {
  try {
    const salesOrderId = Number(req.params.salesOrderId);
    if (!Number.isFinite(salesOrderId)) {
      return res.status(400).json({ ok: false, message: "Invalid sales order id" });
    }
    const result = await resolveSalesOrderContractReviewPolicy(salesOrderId);
    return res.json({
      ok: true,
      gates: result.gates,
      policy: {
        applies: result.applies,
        soEditable: result.soEditable,
        lockReason: result.lockReason,
        allLinesRejected: result.allLinesRejected,
        anyLineApproved: result.anyLineApproved,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: "Error resolving job gates" });
  }
};

/**
 * GET Contract by ID (for Task 2: Edit)
 * GET /api/contracts/:id
 */
export const getContractById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const contract = await AppDataSource.getRepository(Contract).findOne({
      where: { id },
    });

    if (!contract)
      return res.status(404).json({ ok: false, message: "Not found" });

    // Fetch all related reviews
    const reviews = {
      commercial:
        (await AppDataSource.getRepository(ContractCommercialReview).findOne({
          where: { contractId: id },
        })) || {},
      production:
        (await AppDataSource.getRepository(ContractProductionReview).findOne({
          where: { contractId: id },
        })) || {},
      quality:
        (await AppDataSource.getRepository(ContractQualityReview).findOne({
          where: { contractId: id },
        })) || {},
      supplyChain:
        (await AppDataSource.getRepository(ContractSupplyChainReview).findOne({
          where: { contractId: id },
        })) || {},
    };

    const quotationContext = await resolveContractQuotationContext(contract);

    return res.json({
      ok: true,
      contract: {
        ...contract,
        quotationContext,
      },
      reviews,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Error fetching contract" });
  }
};

/**
 * UPDATE Contract (Task 4)
 * PUT /api/contracts/:id
 */
export const updateContract = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const {
      customerName,
      partNo,
      orderNo,
      date,
      supplementaryInfo,
      finalApprovalDate,
      approvedBy,
      cancellation,
      fulcrum,
      status,
      attachments,
      commercial,
      production,
      quality,
      supplyChain,
    } = req.body;

    const contractRepo = AppDataSource.getRepository(Contract);
    let contract = await contractRepo.findOneBy({ id });
    if (!contract) {
      return res.status(404).json({ ok: false, message: "Contract not found" });
    }

    try {
      await assertContractEditable(id);
    } catch (lockErr: any) {
      return res.status(lockErr?.status || 403).json({ ok: false, message: lockErr.message });
    }

    const workflowBefore = contractWorkflowFieldSnapshot(
      (await loadWorkflowEntity("contract", id)) || {}
    );

    const tagCheck = await checkContractSave(id, req.body || {}, (req as any).userId || null);
    if (tagCheck.lock) {
      return res.status(403).json({ ok: false, code: "TAG_LOCKED", message: tagCheck.lock });
    }

    const schemaForApproval =
      req.body.cr_custom_schema !== undefined ? req.body.cr_custom_schema : contract.cr_custom_schema;

    try {
      assertContractReviewReadyForApproval({
        ...req.body,
        cr_custom_schema: schemaForApproval,
        commercial,
        production,
        quality,
        supplyChain,
      });
    } catch (approvalErr: any) {
      return res.status(approvalErr?.status || 400).json({
        ok: false,
        message: approvalErr?.message || "Contract cannot be approved yet.",
      });
    }

    // 1. Update main contract fields
    contractRepo.merge(contract, {
      customerName,
      partNo,
      orderNo,
      date,
      supplementaryInfo,
      finalApprovalDate,
      approvedBy,
      cancellation,
      status,
      attachments: attachments || contract.attachments || [],
      cr_template_version_id: req.body.cr_template_version_id !== undefined ? req.body.cr_template_version_id : contract.cr_template_version_id,
      commercial_dynamic_responses: req.body.commercial_dynamic_responses !== undefined ? req.body.commercial_dynamic_responses : contract.commercial_dynamic_responses,
      production_dynamic_responses: req.body.production_dynamic_responses !== undefined ? req.body.production_dynamic_responses : contract.production_dynamic_responses,
      quality_dynamic_responses: req.body.quality_dynamic_responses !== undefined ? req.body.quality_dynamic_responses : contract.quality_dynamic_responses,
      supply_chain_dynamic_responses: req.body.supply_chain_dynamic_responses !== undefined ? req.body.supply_chain_dynamic_responses : contract.supply_chain_dynamic_responses,
      cr_custom_schema: req.body.cr_custom_schema !== undefined ? req.body.cr_custom_schema : contract.cr_custom_schema,
      is_completed: req.body.is_completed !== undefined ? req.body.is_completed : contract.is_completed,
      has_customer_po:
        req.body.has_customer_po === "Yes" || req.body.has_customer_po === "No"
          ? req.body.has_customer_po
          : contract.has_customer_po,
      customer_rfq:
        req.body.has_customer_po === "Yes"
          ? req.body.customer_rfq != null
            ? String(req.body.customer_rfq).trim() || null
            : null
          : req.body.has_customer_po === "No"
            ? null
            : contract.customer_rfq,
      quotationId: (() => {
        const hasPo =
          req.body.has_customer_po === "Yes"
            ? "Yes"
            : req.body.has_customer_po === "No"
              ? "No"
              : contract.has_customer_po || "No";
        if (hasPo === "Yes") return null;
        if (req.body.quotationId !== undefined) return req.body.quotationId ?? req.body.quotation_id ?? null;
        return contract.quotationId;
      })(),
      sectionWorkflowStates:
        req.body.sectionWorkflowStates !== undefined
          ? req.body.sectionWorkflowStates ?? req.body.section_workflow_states
          : contract.sectionWorkflowStates,
    });
    await contractRepo.save(contract);

    // 2. Helper function to update or create a review
    const updateReview = async (repo: any, data: any) => {
      if (!data) return; // Don't update if no data was sent
      let review = await repo.findOneBy({ contractId: id });

      if (data.isCompleted === "Yes") {
        if (!review || review.isCompleted !== "Yes") {
          data.completedAt = new Date();
        }
      } else if (data.isCompleted === "No") {
        data.completedAt = null;
      }

      if (!review) {
        // If no review exists, create one
        review = repo.create({ contractId: id, ...data });
      } else {
        // Otherwise, merge the changes
        repo.merge(review, data);
      }
      await repo.save(review);
    };

    // 3. Update all review tables
    await updateReview(
      AppDataSource.getRepository(ContractCommercialReview),
      commercial
    );
    await updateReview(
      AppDataSource.getRepository(ContractProductionReview),
      production
    );
    await updateReview(
      AppDataSource.getRepository(ContractQualityReview),
      quality
    );
    await updateReview(
      AppDataSource.getRepository(ContractSupplyChainReview),
      supplyChain
    );

    const userId = (req as any).userId || null;
    await broadcastContractNotification(contract, "updated", userId);

    let workflowViolations: string[] = [];
    let workflowTransitions: string[] = [];
    try {
      const wf = usesTaskEngine("contract")
        ? await afterContractSave({
            id,
            label: `Contract Review ${contract.contractNo || id}`,
            userId,
            userRole: (req as any).userRole,
            check: tagCheck,
          })
        : await runWorkflowAfterSave({
            entityType: "contract",
            entityId: id,
            changedFields: changedKeys(workflowBefore, contractWorkflowFieldSnapshot((await loadWorkflowEntity("contract", id)) || {})),
            userId,
            userRole: (req as any).userRole,
          });
      workflowViolations = wf.violations;
      workflowTransitions = wf.transitions || [];
    } catch (wfErr) {
      console.warn("[Workflow] contract update failed", wfErr);
    }

    const updatedContract = await contractRepo.findOneBy({ id });
    if (updatedContract) {
      try {
        await applyContractRejectionToLinkedSalesOrderItem(updatedContract);
      } catch (rejErr) {
        console.warn("[Contract] apply rejection to SO line failed", rejErr);
      }
    }

    return res.json({
      ok: true,
      message: "Contract updated",
      contract: updatedContract,
      workflowViolations,
      workflowTransitions,
    });
  } catch (err) {
    console.error("Update failed:", err);
    return res.status(500).json({ ok: false, message: "Update failed" });
  }
};

/**
 * DELETE Contract (Task 3)
 * DELETE /api/contracts/:id
 */
export const deleteContract = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const contractRepo = AppDataSource.getRepository(Contract);
    const contract = await contractRepo.findOneBy({ id });

    if (!contract) {
      return res.status(404).json({ ok: false, message: "Not found" });
    }

    // ON DELETE CASCADE in your SQL will automatically delete all review tables.
    // We only need to delete the main contract.
    await contractRepo.remove(contract);
    try {
      const { deleteRecordTasks } = await import("../services/workflow/workflowTaskEngine");
      await deleteRecordTasks("contract", id);
    } catch (wfErr) {
      console.warn("[Contract] workflow task cleanup failed", wfErr);
    }

    const userId = (req as any).userId || null;
    await broadcastContractNotification(contract, "deleted", userId);
    await logRecordHistory({
      recordType: "contract-review",
      recordId: id,
      action: "deleted",
      userId,
      summary: `Deleted Contract Review ${contract.contractNo || `#${contract.id}`}`,
    });
    await broadcastDeletionNotification({
      entityName: "Contract Review",
      identifier: contract.contractNo || `#${contract.id}`,
      userId,
      meta: { contractId: contract.id },
    });

    res.json({ ok: true, message: "Contract deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Delete failed" });
  }
};

/**
 * UPDATE Contract Schema Independently
 * PUT /api/contracts/:id/schema
 */
export const updateContractSchema = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { schema } = req.body;

    if (!schema) {
      return res.status(400).json({ ok: false, message: "Schema is required" });
    }

    const contractRepo = AppDataSource.getRepository(Contract);
    const contract = await contractRepo.findOne({ where: { id: parseInt(id) } });

    if (!contract) {
      return res.status(404).json({ ok: false, message: "Contract not found" });
    }

    if (contract.is_completed) {
      return res.status(400).json({ ok: false, message: "Cannot modify schema of a completed contract" });
    }

    contract.cr_custom_schema = schema;
    await contractRepo.save(contract);

    return res.json({ ok: true, message: "Contract custom schema updated successfully" });
  } catch (err) {
    console.error("Error updating contract schema:", err);
    res.status(500).json({ ok: false, message: "Internal server error" });
  }
};