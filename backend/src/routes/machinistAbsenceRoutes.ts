import { Router } from "express";
import { machinistAbsenceController } from "../controllers/machinistAbsenceController";

const router = Router();

router.get("/", machinistAbsenceController.list);
router.post("/", machinistAbsenceController.create);
router.post("/:id/review", machinistAbsenceController.review);
router.put("/:id", machinistAbsenceController.update);
router.delete("/:id", machinistAbsenceController.remove);

export default router;
