import express from "express";
import {
  addSalesOrderItem,
  getSalesOrderItems,
} from "../controllers/salesOrderItemController";

const router = express.Router();

// ADD ITEM TO SALES ORDER
router.post("/add", addSalesOrderItem);

// GET ITEMS BY SALES ORDER ID
router.get("/:sales_order_id", getSalesOrderItems);

export default router;
