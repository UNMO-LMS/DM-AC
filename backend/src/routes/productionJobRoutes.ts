import { Router } from "express";
import { productionJobController } from "../controllers/productionJobController";

const router = Router();

router.get("/all", productionJobController.listAll);
router.get("/:jobId", productionJobController.getById);
router.put("/:jobId", productionJobController.update);

export default router;

