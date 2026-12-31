import express from "express";
import { requireRole } from "../middlewares/requireRole";
import {
  getVendorNdaAttachmentHandler,
  getVendorNdaHistoryHandler,
  getVendorNdaSignedPdf,
  getVendorNdaSubmissionPdf,
  getVendorNdaSubmissionSignature,
  postAcceptVendorNdaSubmission,
  postRejectVendorNdaSubmission,
  postResendVendorNda,
  postSendVendorNda,
} from "../controllers/vendorNda.controller";

import { fromParam, guardTagAction } from "../services/workflow/tagActionGuard";

const router = express.Router();
const ndaTag = guardTagAction("vendor", "vendor_nda", fromParam("id"));
const ndaAdmin = requireRole(["admin", "director"]);

router.get("/:id/nda/history", ndaAdmin, getVendorNdaHistoryHandler);
router.post("/:id/nda/send", ndaAdmin, ndaTag, postSendVendorNda);
router.post("/:id/nda/resend", ndaAdmin, ndaTag, postResendVendorNda);
router.get("/:id/nda/attachments", ndaAdmin, getVendorNdaAttachmentHandler);
router.get("/:id/nda/signed-pdf", ndaAdmin, getVendorNdaSignedPdf);
router.get(
  "/:id/nda/submissions/:submissionId/signature.png",
  ndaAdmin,
  getVendorNdaSubmissionSignature
);
router.get(
  "/:id/nda/submissions/:submissionId/pdf",
  ndaAdmin,
  getVendorNdaSubmissionPdf
);
router.post("/:id/nda/submissions/:submissionId/accept", ndaAdmin, ndaTag, postAcceptVendorNdaSubmission);
router.post("/:id/nda/submissions/:submissionId/reject", ndaAdmin, ndaTag, postRejectVendorNdaSubmission);

export default router;