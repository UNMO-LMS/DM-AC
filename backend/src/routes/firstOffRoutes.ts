import { Router } from "express";
import { firstOffController } from "../controllers/firstOffController";

const router = Router();

router.get("/list", firstOffController.list);
router.get("/counts", firstOffController.getCounts);
router.post("/:assignmentId/approve", firstOffController.approve);
router.post("/:assignmentId/reject", firstOffController.reject);
router.post("/:assignmentId/request", firstOffController.requestInspection);

export default router;
