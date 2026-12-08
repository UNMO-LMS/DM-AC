import { Router } from "express";
import {
  createTag,
  getSuggestedVendors,
  getVendorTags,
  listTags,
  setVendorTags,
} from "../controllers/tagController";

const router = Router();

router.get("/", listTags);
router.post("/", createTag);
router.get("/suggested-vendors", getSuggestedVendors);
router.get("/vendors/:vendorId", getVendorTags);
router.put("/vendors/:vendorId", setVendorTags);

export default router;
