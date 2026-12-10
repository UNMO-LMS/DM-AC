import express from "express";
import {
  addQuotationItem,
  getQuotationItems,
  replaceQuotationItems,
} from "../controllers/quotationItemController";

const router = express.Router();



router.post("/add", addQuotationItem);

// GET → Get all items for a quotation
router.get("/:quotation_id", getQuotationItems);
router.put("/:quotation_id/bulk", replaceQuotationItems);

export default router;
