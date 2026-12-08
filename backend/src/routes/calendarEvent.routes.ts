import { Router } from "express";
import { CalendarEventController } from "../controllers/calendarEvent.controller";

const router = Router();

router.post("/create", CalendarEventController.create);
router.get("/all", CalendarEventController.getAll);
router.get("/list", CalendarEventController.getAll); // alias for frontend
router.get("/search", CalendarEventController.search);
router.get("/:id", CalendarEventController.getOne);
router.put("/update/:id", CalendarEventController.update);
router.delete("/delete/:id", CalendarEventController.delete);
router.post("/test-email", CalendarEventController.testEmail);
router.post("/send-daily-summary", CalendarEventController.sendDailySummary);

export default router;
