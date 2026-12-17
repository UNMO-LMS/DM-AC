import express from "express";
import multer from "multer";
import { vendorNdaPublicRateLimit } from "../middlewares/vendorNdaRateLimit";
import {
  publicGetVendorNdaAttachmentHandler,
  publicGetVendorNdaHandler,
  publicPostVendorNdaAttachmentHandler,
  publicPostVendorNdaHandler,
  publicPutVendorNdaDraftHandler,
} from "../controllers/publicVendorNda.controller";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

router.use(vendorNdaPublicRateLimit);
router.get("/:token", publicGetVendorNdaHandler);
router.put("/:token/draft", publicPutVendorNdaDraftHandler);
router.get("/:token/attachments", publicGetVendorNdaAttachmentHandler);
router.post("/:token/attachments", upload.single("file"), publicPostVendorNdaAttachmentHandler);
router.post("/:token", publicPostVendorNdaHandler);

export default router;
