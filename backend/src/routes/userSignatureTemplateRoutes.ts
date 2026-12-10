import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import {
  createUserSignatureTemplate,
  deleteUserSignatureTemplate,
  getUserSignatureTemplatePayload,
  listUserSignatureTemplates,
} from "../controllers/userSignatureTemplateController";

const router = Router();

router.get("/", requireAuth, listUserSignatureTemplates);
router.post("/", requireAuth, createUserSignatureTemplate);
router.get("/:id/payload", requireAuth, getUserSignatureTemplatePayload);
router.delete("/:id", requireAuth, deleteUserSignatureTemplate);

export default router;
