import { Router } from "express";
import {
  createContract,
  getAllContracts,
  getContractById,
  deleteContract,
  updateContract,
  getNextContractNoHandler,
  updateContractSchema,
  getContractsByQuotation,
  getContractsBySalesOrder,
  getJobCreationGatesForSalesOrderHandler,
} from "../controllers/contractController";

const router = Router();

router.put("/:id", updateContract);
router.put("/:id/schema", updateContractSchema);

router.post("/create", createContract);
router.get("/next-number", getNextContractNoHandler);
router.get("/all", getAllContracts);
router.get("/by-quotation/:quotationId", getContractsByQuotation);
router.get("/by-sales-order/:salesOrderId", getContractsBySalesOrder);
router.get("/job-gates/sales-order/:salesOrderId", getJobCreationGatesForSalesOrderHandler);
router.get("/:id", getContractById);
router.delete("/:id", deleteContract);

export default router;
