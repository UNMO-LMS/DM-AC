import { Router } from "express";
import { getEmailSettings, updateEmailSetting } from "../controllers/emailSettings.controller";
import {
  getEmailLogRecent,
  getEmailPolicy,
  getEmailPolicyAudit,
  getImportPreview,
  postImportConfirm,
  postRunDigest,
  postTestEmail,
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
router.get("/policy/audit", getEmailPolicyAudit);
router.post("/policy/test-send", postTestEmail);
router.post("/policy/run-digest", postRunDigest);

export default router;
