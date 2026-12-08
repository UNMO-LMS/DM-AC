import express from "express";
import { bomController } from "../controllers/bomController";

const router = express.Router();

router.get("/item/:itemId", bomController.getBOMByItem);
router.post("/", bomController.createBOM);
router.put("/:id", bomController.updateBOM);
router.delete("/:id", bomController.deleteBOM);
router.post("/explode", bomController.explodeBOM);
router.post("/suggestion", bomController.postBomSuggestion);

export default router;

