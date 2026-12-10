import { Router } from "express";
import { activateLicense, revalidateLicense } from "../controllers/licenseController";

const router = Router();

router.post("/activate", activateLicense);
router.post("/revalidate", revalidateLicense);
router.get("/revalidate", revalidateLicense);

export default router;
