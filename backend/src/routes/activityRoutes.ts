import { Router } from "express";
import { optionalAuth, requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, checkRouteAccess } from "../middlewares/requireRole";
import { postDisconnect, postHeartbeat } from "../controllers/activityController";

const router = Router();

router.post("/heartbeat", requireAuth, attachUserRole, checkRouteAccess, postHeartbeat);
router.post("/disconnect", optionalAuth, postDisconnect);

export default router;
