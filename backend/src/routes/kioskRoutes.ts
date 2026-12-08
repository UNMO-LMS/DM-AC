import { Router } from "express";
import * as kioskController from "../controllers/kioskController";

const router = Router();

/** Public: deliberate tablet unlock (sets kiosk_token only). */
router.post("/unlock", kioskController.unlockKiosk);
/** Public: read whether this browser is in kiosk mode. */
router.get("/status", kioskController.kioskStatus);
/** Public: clear kiosk_token (does not log out normal auth_token). */
router.post("/lock", kioskController.lockKiosk);
/** Renew kiosk_token while tablet stays unlocked. */
router.post("/refresh", kioskController.refreshKiosk);

export default router;
