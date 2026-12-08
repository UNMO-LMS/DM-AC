import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, checkRouteAccess, requireRole } from "../middlewares/requireRole";
import {
  getEmployeeActivityFeed,
  getEmployeeAttendanceCalendar,
  getEmployeeAnalytics,
  getEmployeeDetail,
  getEmployeeHover,
  getEmployeeSideInfo,
  getEmployeeWorkflowTagsHandler,
  exportClockHistoryCsv,
} from "../controllers/employeeDetailController";
import { getEmployeeUsage } from "../controllers/activityController";
import { getAttendanceOverview, getAttendanceEmployeeDetail, getAttendanceEmailPreview } from "../controllers/attendanceController";

const router = Router();

router.get("/attendance/overview", requireAuth, attachUserRole, checkRouteAccess, getAttendanceOverview);
router.get("/attendance/email-preview", requireAuth, attachUserRole, checkRouteAccess, getAttendanceEmailPreview);
router.get(
  "/attendance/:userId/detail",
  requireAuth,
  attachUserRole,
  checkRouteAccess,
  getAttendanceEmployeeDetail
);

// Any logged-in user may request their own data. Admin/director may request any employee.
router.get("/hover", requireAuth, attachUserRole, checkRouteAccess, getEmployeeHover);
router.get("/:id/hover", requireAuth, attachUserRole, checkRouteAccess, getEmployeeHover);
router.get("/:id/detail", requireAuth, attachUserRole, checkRouteAccess, getEmployeeDetail);
router.get("/:id/analytics", requireAuth, attachUserRole, checkRouteAccess, getEmployeeAnalytics);
router.get("/:id/activity-feed", requireAuth, attachUserRole, checkRouteAccess, getEmployeeActivityFeed);
router.get(
  "/:id/attendance-calendar",
  requireAuth,
  attachUserRole,
  checkRouteAccess,
  getEmployeeAttendanceCalendar
);
router.get("/:id/workflow-tags", requireAuth, attachUserRole, checkRouteAccess, getEmployeeWorkflowTagsHandler);
router.get("/:id/side-info", requireAuth, attachUserRole, checkRouteAccess, getEmployeeSideInfo);
router.get("/:id/usage", requireAuth, attachUserRole, checkRouteAccess, getEmployeeUsage);
router.get("/:id/export-clock-history", requireAuth, attachUserRole, checkRouteAccess, exportClockHistoryCsv);

// Future: PATCH endpoints for editable sections (admin/director)
router.patch(
  "/:id/side-info",
  requireAuth,
  attachUserRole,
  checkRouteAccess,
  requireRole(["admin", "director"]),
  getEmployeeSideInfo
);

export default router;

