import { Router } from "express";
import { inventoryController } from "../controllers/inventoryController";

const router = Router();

router.get("/check-availability", inventoryController.checkAvailability);
router.get("/available/:itemId", inventoryController.getAvailableStock);

export default router;
