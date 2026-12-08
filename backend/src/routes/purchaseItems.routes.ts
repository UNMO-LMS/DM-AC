import { Router } from "express";
import { purchaseItemController } from "../controllers/purchaseItem.controller";

const router = Router();

router.post("/add", purchaseItemController.add);
router.delete("/:id", purchaseItemController.delete);

export default router;

