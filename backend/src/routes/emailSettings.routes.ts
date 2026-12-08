import { Router } from "express";
import { getEmailSettings, updateEmailSetting } from "../controllers/emailSettings.controller";
import {
  getEmailLogRecent,
  getEmailPolicy,
  getImportPreview,
  postImportConfirm,
  putEmailPolicy,
} from "../controllers/emailPolicy.controller";

const router = Router();

router.get("/", getEmailSettings);
router.put("/", updateEmailSetting);

router.get("/policy", getEmailPolicy);
router.put("/policy", putEmailPolicy);
router.get("/policy/import-preview", getImportPreview);
router.post("/policy/import-confirm", postImportConfirm);
router.get("/policy/log", getEmailLogRecent);

export default router;
