import { Router } from "express";
import { handleWebhookGet, handleWebhookPost } from "../controllers/quickbooksWebhook.controller";

const router = Router();

router.get("/webhook", handleWebhookGet);
router.post("/webhook", handleWebhookPost);

export default router;
