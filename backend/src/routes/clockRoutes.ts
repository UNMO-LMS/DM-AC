import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, checkRouteAccess } from "../middlewares/requireRole";
import * as clockController from "../controllers/clockController";

const router = Router();
const apiAuth = [requireAuth, attachUserRole, checkRouteAccess];

router.post("/clock-in", ...apiAuth, clockController.clockIn);
router.post("/clock-out", ...apiAuth, clockController.clockOut);
router.post("/machine-check", ...apiAuth, clockController.machineCheck);
router.get("/records", ...apiAuth, clockController.listRecords);

// Directors/admins: any employee. Line managers: their direct reports only.
router.post("/sessions", ...apiAuth, clockController.createSession);
router.put("/sessions/:id", ...apiAuth, clockController.updateSession);
router.delete("/sessions/:id", ...apiAuth, clockController.deleteSession);

router.get("/my-records", ...apiAuth, clockController.getMyRecords);
router.get("/status", ...apiAuth, clockController.getClockStatus);

export default router;
