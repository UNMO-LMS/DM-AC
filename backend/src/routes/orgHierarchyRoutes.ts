import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, checkRouteAccess, requireRole } from "../middlewares/requireRole";
import * as ctrl from "../controllers/orgHierarchyController";
import * as teamOps from "../controllers/teamOpsController";

const router = Router();
const apiAuth = [requireAuth, attachUserRole, checkRouteAccess];

/** All signed-in roles — Team Space */
router.get("/my-team", ...apiAuth, ctrl.getMyTeam);

/** Phase 2 team ops — all signed-in roles (scoped by manager relationship in service) */
router.get("/team-ops/approvals", ...apiAuth, teamOps.getTeamApprovals);
router.get("/team-ops/leave-records", ...apiAuth, teamOps.getTeamLeaveRecords);
router.get("/team-ops/weekly-hours", ...apiAuth, teamOps.getTeamWeeklyHours);
router.get("/team-ops/overtime-history", ...apiAuth, teamOps.getOvertimeHistory);
router.get("/team-ops/overtime-history.csv", ...apiAuth, teamOps.downloadOvertimeCsv);
router.post("/team-ops/overtime/:id/review", ...apiAuth, teamOps.reviewOvertime);
router.post("/team-ops/machine-assignments/:id/review", ...apiAuth, teamOps.reviewMachineAssignment);
router.post("/team-ops/tool-resolutions/:id/review", ...apiAuth, teamOps.reviewToolResolutionApproval);
router.post(
  "/team-ops/operation-time/:assignmentId/:appealId/review",
  ...apiAuth,
  teamOps.reviewOperationTimeApproval
);
router.get("/team-ops/payslips", ...apiAuth, teamOps.listTeamPayslips);
router.post(
  "/team-ops/payslips",
  ...apiAuth,
  teamOps.payslipUpload.single("file"),
  teamOps.createTeamPayslip
);

router.get("/tree", ...apiAuth, requireRole(["admin", "director"]), ctrl.getOrgTree);
router.patch("/users/:id/reports-to", ...apiAuth, requireRole(["admin", "director"]), ctrl.moveOrgEmployee);

router.get("/roles", ...apiAuth, requireRole(["admin", "director"]), ctrl.listOrgRoles);
router.post("/roles", ...apiAuth, requireRole(["director"]), ctrl.createOrgRole);

router.get("/screens", ...apiAuth, requireRole(["director"]), ctrl.getScreenRegistry);
router.get("/screen-access", ...apiAuth, requireRole(["director"]), ctrl.getScreenAccessRules);
router.put("/screen-access/:screenKey", ...apiAuth, requireRole(["director"]), ctrl.updateScreenAccessRule);

export default router;
