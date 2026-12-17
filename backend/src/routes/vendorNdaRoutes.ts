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

const router = express.Router();
const ndaAdmin = requireRole(["admin", "director"]);

router.get("/:id/nda/history", ndaAdmin, getVendorNdaHistoryHandler);
router.post("/:id/nda/send", ndaAdmin, postSendVendorNda);
router.post("/:id/nda/resend", ndaAdmin, postResendVendorNda);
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
router.post("/:id/nda/submissions/:submissionId/accept", ndaAdmin, postAcceptVendorNdaSubmission);
router.post("/:id/nda/submissions/:submissionId/reject", ndaAdmin, postRejectVendorNdaSubmission);

export default router;