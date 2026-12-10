import { Router } from "express";
import { machinistPortalController } from "../controllers/machinistPortalController";
import { machinistAbsenceController } from "../controllers/machinistAbsenceController";
import { requireMachinist } from "../middlewares/requireMachinist";

const router = Router();
const machinistAuth = [requireMachinist];

router.get("/jobs", ...machinistAuth, machinistPortalController.getJobs);
router.get("/assignments/:id", ...machinistAuth, machinistPortalController.getAssignmentById);
router.get(
  "/assignments/:id/switch-to-next-operation/context",
  ...machinistAuth,
  machinistPortalController.getSwitchToNextOperationContext
);
router.post(
  "/assignments/:id/switch-to-next-operation",
  ...machinistAuth,
  machinistPortalController.switchToNextOperation
);
router.get(
  "/assignments/:id/attachments/:attachmentId/raw",
  ...machinistAuth,
  machinistPortalController.getAssignmentAttachmentRaw
);
router.get(
  "/assignments/:id/item-files/raw",
  ...machinistAuth,
  machinistPortalController.getAssignmentCatalogFileRaw
);
router.get(
  "/assignments/:id/cad-models/:modelId/raw",
  ...machinistAuth,
  machinistPortalController.getAssignmentCadModelRaw
);
router.get("/machines", ...machinistAuth, machinistPortalController.getMyMachines);
router.get("/machines/available", ...machinistAuth, machinistPortalController.getAvailableMachines);
router.get("/assignments/:id/request-resources-check", ...machinistAuth, machinistPortalController.requestResourcesCheck);
router.post("/assignments/:id/request-resources", ...machinistAuth, machinistPortalController.requestResources);
router.post("/machines", ...machinistAuth, machinistPortalController.addMachine);
router.post(
  "/assignments/:id/handoff",
  ...machinistAuth,
  machinistPortalController.handoffAssignment
);
router.post(
  "/assignments/:id/report-issue",
  ...machinistAuth,
  machinistPortalController.reportIssue
);
router.post(
  "/assignments/:id/resolve-issue",
  ...machinistAuth,
  machinistPortalController.resolveIssue
);
router.get(
  "/assignments/:id/reportable-tools",
  ...machinistAuth,
  machinistPortalController.getReportableTools
);
router.get(
  "/assignments/:id/check-tool-stock",
  ...machinistAuth,
  machinistPortalController.checkToolStock
);
router.post(
  "/assignments/:id/report-tool-breakage",
  ...machinistAuth,
  machinistPortalController.reportToolBreakage
);
router.post(
  "/assignments/:id/request-tool-resolution",
  ...machinistAuth,
  machinistPortalController.requestToolBreakageResolution
);
router.post(
  "/assignments/:id/resolve-tool-block",
  ...machinistAuth,
  machinistPortalController.resolveToolBreakageBlock
);
router.post(
  "/assignments/:id/request-customer-tool",
  ...machinistAuth,
  machinistPortalController.requestCustomerReplacement
);
router.post(
  "/assignments/:id/receive-customer-tool",
  ...machinistAuth,
  machinistPortalController.receiveCustomerReplacement
);
router.get(
  "/assignments/:id/pending-reusable",
  ...machinistAuth,
  machinistPortalController.getPendingReusable
);
router.post(
  "/assignments/:id/component-condition/reusable",
  ...machinistAuth,
  machinistPortalController.submitReusableComponentCondition
);
router.post(
  "/assignments/:id/component-condition/return-all-reusable",
  ...machinistAuth,
  machinistPortalController.returnAllReusableEligible
);

router.get("/my-teams", ...machinistAuth, machinistPortalController.getMyWorkflowTeams);

router.get("/absences", ...machinistAuth, machinistAbsenceController.list);
router.post("/absences", ...machinistAuth, machinistAbsenceController.create);
router.put("/absences/:id", ...machinistAuth, machinistAbsenceController.update);
router.delete("/absences/:id", ...machinistAuth, machinistAbsenceController.remove);

export default router;
