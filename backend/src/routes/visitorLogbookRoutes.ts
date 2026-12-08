import { Router } from "express";
import { optionalAuth, requireAuth } from "../middlewares/requireAuth";
import { requireRole } from "../middlewares/requireRole";
import * as visitorLogbookController from "../controllers/visitorLogbookController";

const router = Router();

router.post("/", visitorLogbookController.createEntry);
router.get("/today", visitorLogbookController.listToday);
router.get("/entry/:id", optionalAuth, visitorLogbookController.getEntry);
router.get(
  "/records",
  requireAuth,
  requireRole(["director", "admin"]),
  visitorLogbookController.listRecords
);

export default router;
