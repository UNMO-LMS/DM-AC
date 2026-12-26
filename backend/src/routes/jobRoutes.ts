import { Router } from "express";
import { getJobReportPdf, jobController } from "../controllers/jobController";
import { stockJobController } from "../controllers/stockJobController";
import { getJobCadModels } from "../controllers/jobCadController";
import {
  getJobUnifiedAttachments,
  setJobPrimaryAttachment,
} from "../controllers/jobAttachmentController";
import {
  getJobFinalDimensionalReportPdf,
  listJobFinalDimensionalReports,
} from "../controllers/jobDimensionalReportController";
import { requireAuth } from "../middlewares/requireAuth";
import { requireRole } from "../middlewares/requireRole";
import jobDimensionalInspectionRoutes from "./jobDimensionalInspectionRoutes";
import { jobNcrController } from "../controllers/jobNcrController";

const router = Router();

router.use("/:jobId/dimensional-inspection", jobDimensionalInspectionRoutes);

router.get("/all", jobController.listAll);
router.get("/stock/assembly-search", stockJobController.searchAssemblies);
router.get("/stock/cost-preview", stockJobController.costPreview);
router.post("/stock", requireAuth, stockJobController.create);
router.get("/report.pdf", getJobReportPdf);
router.patch("/reorder", requireAuth, requireRole(["director"]), jobController.reorder);
router.post("/:jobId/prepare-manufacturing-despite-stock", jobController.prepareManufacturingDespiteStock);
router.get("/:jobId/cad-models", getJobCadModels);
router.get("/:jobId/attachments", requireAuth, getJobUnifiedAttachments);
router.patch("/:jobId/primary-attachment", requireAuth, setJobPrimaryAttachment);
router.get("/:jobId/dimensional-reports", requireAuth, listJobFinalDimensionalReports);
router.get("/:jobId/dimensional-reports/:versionId/pdf", requireAuth, getJobFinalDimensionalReportPdf);
router.get("/:jobId/traveler/pdf", jobController.getTravelerPdf);
router.get("/:jobId/traveler", jobController.getTraveler);
router.get("/:jobId/ncrs", requireAuth, jobNcrController.list);
router.post("/:jobId/ncrs", requireAuth, jobNcrController.create);
router.get("/:jobId/ncrs/:ncrId", requireAuth, jobNcrController.getOne);
router.patch("/:jobId/ncrs/:ncrId", requireAuth, jobNcrController.update);
router.get("/:jobId", jobController.getById);
router.get("/:jobId/component-availability", jobController.checkComponentAvailability);
router.post("/:jobId/tool-condition", requireAuth, jobController.submitToolCondition);
router.get("/:jobId/component-replacement-check", jobController.checkComponentReplacement);
router.post("/:jobId/component-condition", requireAuth, jobController.submitComponentCondition);
router.get("/:jobId/pending-reusable", requireAuth, jobController.getPendingReusable);
router.post(
  "/:jobId/component-condition/return-all-reusable",
  requireAuth,
  jobController.returnAllReusableEligible
);
router.post("/:jobId/component-condition/replacement-decision", requireAuth, jobController.recordReplacementDecision);
router.get("/:jobId/free-issue-allocation-tracker", jobController.getFreeIssueAllocationTracker);
router.post("/:jobId/allocate-free-issue-replacement", requireAuth, jobController.allocateFreeIssueReplacement);
router.put("/:jobId", jobController.update);
router.patch("/:jobId", jobController.update);
router.delete("/:jobId", jobController.remove);
router.post("/:jobId/convert-to-production", jobController.convertToProduction);
router.put("/:jobId/toggle-resource-allocation", jobController.toggleResourceAllocation);
router.put("/:jobId/toggle-subcontract", requireAuth, jobController.toggleSubcontract);
router.post("/:jobId/subcontract-operations", requireAuth, jobController.subcontractOperations);
router.get("/:jobId/allocation-options/:itemId", jobController.getAllocationOptions);
router.post("/:jobId/allocate-manual", jobController.saveManualAllocations);
router.post("/:jobId/allocate-warehouse-fifo", jobController.warehouseFifoAllocate);
router.post("/:jobId/complete-reservation", jobController.completeJobReservation);
router.post(
  "/:jobId/force-complete-skipped-operations",
  requireAuth,
  jobController.forceCompleteWithSkippedOperations
);

export default router;