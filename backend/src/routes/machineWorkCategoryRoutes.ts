import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { requireRole } from "../middlewares/requireRole";
import { machineWorkCategoryController } from "../controllers/machineWorkCategoryController";

const router = Router();
const adminDirector = requireRole(["admin", "director"]);

router.get("/", requireAuth, adminDirector, machineWorkCategoryController.list);
router.post("/", requireAuth, adminDirector, machineWorkCategoryController.create);
router.put("/:id", requireAuth, adminDirector, machineWorkCategoryController.rename);
router.delete("/:id", requireAuth, adminDirector, machineWorkCategoryController.remove);
router.put("/machines/:machineId/category", requireAuth, adminDirector, machineWorkCategoryController.assignMachine);

export default router;
