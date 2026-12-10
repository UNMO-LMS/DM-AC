import express from "express";
import multer from "multer";
import {
  addCustomer,
  deleteCustomer,
  getAllCustomers,
  getCustomerById,
  getCustomerItems,
  updateCustomer,
  searchCustomers,
  getDashboardStats,
  bulkActionCustomers,
  importCustomers,
} from "../controllers/customerController";

const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

router.get("/search", searchCustomers);
router.get("/dashboard-stats", getDashboardStats);

// POST → /api/customers/add
router.post("/add", addCustomer);
router.post("/bulk-action", bulkActionCustomers);
router.post("/import", upload.single("file"), importCustomers);
router.get("/", getAllCustomers);
router.get("/:id/items", getCustomerItems);
router.get("/:id", getCustomerById);
router.put("/update/:id", updateCustomer);
router.delete("/:id", deleteCustomer);

export default router;
