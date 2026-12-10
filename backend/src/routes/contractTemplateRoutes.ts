import { Router } from "express";
import { getActiveTemplate, getTemplateByVersion, createTemplate } from "../controllers/contractTemplateController";
import { requireAuth } from "../middlewares/requireAuth";
import { attachUserRole, requireRole, checkRouteAccess } from "../middlewares/requireRole";

const router = Router();

router.use(requireAuth);
router.use(attachUserRole);

router.get("/active", getActiveTemplate);
router.get("/:version", getTemplateByVersion);
router.post("/", requireRole(["admin", "director"]), checkRouteAccess, createTemplate);

export default router;
