import express from "express";
import multer from "multer";
import {
  addVendor,
  deleteVendor,
  getAllVendors,
  getVendorById,
  importVendors,
  searchVendors,
  updateVendor,
} from "../controllers/vendorController";

const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

router.get("/search", searchVendors);
router.post("/add", addVendor);
router.post("/import", upload.single("file"), importVendors);
router.get("/", getAllVendors);
router.get("/:id", getVendorById);
router.put("/:id", updateVendor);
router.delete("/:id", deleteVendor);

export default router;

