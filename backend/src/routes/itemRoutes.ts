import { Router } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import {
  createItem,
  getAllItems,
  getItemById,
  getItemCustomers,
  updateItem,
  deleteItem,
  getItemsSummary,
  getItemInventory,
  getExpectedSupply,
  getItemOrderStatus,
  getAllItemsWithInventory,
  checkItemNameExists,
  searchQuotableItems,
  convertTempBomToItems,
  getItemSalesOrders,
  getItemPurchaseOrders,
  getItemHistory,
  getFinishedGoodsLots,
  deleteItemAttachment,
  appendItemAttachments,
  getItemAttachmentRaw,
  getItemQuotations,
  addItemCertification,
  deleteItemCertification,
  getItemCertificationRaw,
  getConsolidatedCertifications,
  updateItemCertificationNotes,
  adjustInventory,
  getManufacturingTravelerPdf,
} from "../controllers/itemController";
import {
  listItemCadModels,
  uploadItemCadModelFile,
  replaceItemCadModelFile,
  getItemCadModelRawById,
  getItemCadModelThumbnail,
  uploadItemCadModelThumbnail,
  deleteItemCadModelById,
  patchItemCadModel,
  getItemsCadSummary,
  listCadModelMeasurements,
  createCadModelMeasurement,
  getCadModelDimensions,
  reparseCadModelDimensions,
  upsertCadModelDimension,
} from "../controllers/cadModelController";
import { getItemVendors, addItemVendor, updateItemVendor, deleteItemVendor } from "../controllers/itemVendorController";
import {
  handleAddRawMaterialSize,
  handleCheckMaterialGroup,
  handleCheckMaterialSize,
  handleCreateRawMaterialGroup,
  handleGetItemGroupContext,
  handleUpdateRawMaterialSizeDimensions,
  handleDeleteV2GroupSize,
  handleDeleteV2GroupParent,
  handleGetV2GroupSizeDeletable,
  handleListGroupSizes,
  handleListMaterialGroupParents,
  handleListRawMaterialParentsByGrade,
  handleSearchMaterialGroupParents,
  handleSearchMaterialGrades,
  handleSearchStandaloneV2Catalog,
  handleSearchToolingGroupParents,
} from "../controllers/inventoryV2GroupController";
import {
  ensureLegacyMigrated,
  listCadModelsForItem,
  deleteCadModel,
} from "../services/cadModelService";
import { getUploadsRoot } from "../utils/uploadsPath";
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(getUploadsRoot(), "items and inventory");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/\s+/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  cb(null, true);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 50 * 1024 * 1024 } });

const MAX_UPLOAD_MB = Number(process.env.UPLOAD_MAX_MB || 200);
const cadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const uploadPath = path.join(getUploadsRoot(), "items-cad");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const cleanName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, `${uniqueSuffix}-${cleanName}`);
  },
});

const cadThumbStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const uploadPath = path.join(getUploadsRoot(), "items-cad/thumbs");
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, _file, cb) => {
    const modelId = req.params.modelId || "thumb";
    cb(null, `${modelId}-${Date.now()}.png`);
  },
});

const cadFileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".step" || ext === ".stp") {
    cb(null, true);
  } else {
    cb(new Error("Only STEP files (.step, .stp) are allowed"));
  }
};

const cadThumbFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".png" || file.mimetype === "image/png") {
    cb(null, true);
  } else {
    cb(new Error("Only PNG thumbnails are allowed"));
  }
};

const cadUpload = multer({
  storage: cadStorage,
  fileFilter: cadFileFilter,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

const cadThumbUpload = multer({
  storage: cadThumbStorage,
  fileFilter: cadThumbFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const cadUploadMiddleware = (req: any, res: any, next: any) => {
  cadUpload.single("file")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ ok: false, message: err.message || "Upload failed" });
    }
    next();
  });
};

const router = Router();

router.get("/summary", getItemsSummary);
router.get("/cad-summary", getItemsCadSummary);
router.get("/check-name", checkItemNameExists);
router.get("/v2/groups/check-group", handleCheckMaterialGroup);
router.get("/v2/groups/grades", handleSearchMaterialGrades);
router.get("/v2/groups/tooling/parents/search", handleSearchToolingGroupParents);
router.get("/v2/groups/standalone/search", handleSearchStandaloneV2Catalog);
router.get("/v2/groups/parents/search", handleSearchMaterialGroupParents);
router.get("/v2/groups/parents", handleListMaterialGroupParents);
router.get("/v2/groups/parents/by-grade", handleListRawMaterialParentsByGrade);
router.get("/v2/groups/check-size", handleCheckMaterialSize);
router.post("/v2/groups", handleCreateRawMaterialGroup);
router.get("/v2/groups/:parentId/sizes", handleListGroupSizes);
router.post("/v2/groups/:parentId/sizes", handleAddRawMaterialSize);
router.patch("/v2/groups/sizes/:sizeId/dimensions", handleUpdateRawMaterialSizeDimensions);
router.delete("/v2/groups/sizes/:sizeId", handleDeleteV2GroupSize);
router.get("/v2/groups/sizes/:sizeId/deletable", handleGetV2GroupSizeDeletable);
router.delete("/v2/groups/:parentId", handleDeleteV2GroupParent);
router.get("/v2/groups/context/:itemId", handleGetItemGroupContext);
router.get("/search", searchQuotableItems);
router.get("/all-with-inventory", getAllItemsWithInventory);
router.post("/convert-temp-bom", convertTempBomToItems);
router.get("/inventory/:itemId", getItemInventory);
router.get("/expected-supply/:itemId", getExpectedSupply);
router.get("/:itemId/order-status", getItemOrderStatus);
router.get("/:itemId/sales-orders", getItemSalesOrders);
router.get("/:itemId/purchase-orders", getItemPurchaseOrders);
router.get("/:itemId/quotations", getItemQuotations);
router.get("/:itemId/manufacturing-traveler/pdf", getManufacturingTravelerPdf);
router.get("/:itemId/finished-goods-lots", getFinishedGoodsLots);
router.get("/:itemId/history", getItemHistory);
router.get("/:itemId/vendors", getItemVendors);
router.post("/:itemId/vendors", addItemVendor);
router.put("/:itemId/vendors/:vendorId", updateItemVendor);
router.delete("/:itemId/vendors/:vendorId", deleteItemVendor);

router.post("/:itemId/inventory/adjust", adjustInventory);

router.get("/:id/cad-models", listItemCadModels);
router.post("/:id/cad-models", cadUploadMiddleware, uploadItemCadModelFile);
router.get("/:id/cad-models/:modelId/raw", getItemCadModelRawById);
router.get("/:id/cad-models/:modelId/thumbnail", getItemCadModelThumbnail);
router.post("/:id/cad-models/:modelId/thumbnail", cadThumbUpload.single("thumbnail"), uploadItemCadModelThumbnail);
router.put("/:id/cad-models/:modelId", cadUploadMiddleware, replaceItemCadModelFile);
router.patch("/:id/cad-models/:modelId", patchItemCadModel);
router.delete("/:id/cad-models/:modelId", deleteItemCadModelById);
router.get("/:id/cad-models/:modelId/measurements", listCadModelMeasurements);
router.post("/:id/cad-models/:modelId/measurements", createCadModelMeasurement);
router.get("/:id/cad-models/:modelId/dimensions", getCadModelDimensions);
router.post("/:id/cad-models/:modelId/dimensions/reparse", reparseCadModelDimensions);
router.put("/:id/cad-models/:modelId/dimensions", upsertCadModelDimension);

// Legacy singular routes (append / first model)
router.post("/:id/cad-model", cadUploadMiddleware, uploadItemCadModelFile);
router.get("/:id/cad-model/raw", async (req, res) => {
  const modelId = req.query.modelId;
  const itemId = Number(req.params.id);
  if (Number.isNaN(itemId)) return res.status(400).json({ ok: false, message: "Invalid item id" });
  await ensureLegacyMigrated(itemId);
  const models = await listCadModelsForItem(itemId);
  if (!models.length) return res.status(404).json({ ok: false, message: "No CAD model on this item" });
  const resolvedModelId = modelId ? String(modelId) : String(models[0].id);
  return getItemCadModelRawById(
    { ...req, params: { ...req.params, id: String(itemId), modelId: resolvedModelId } } as any,
    res
  );
});
router.delete("/:id/cad-model", async (req, res) => {
  const modelId = req.query.modelId;
  const itemId = Number(req.params.id);
  if (Number.isNaN(itemId)) return res.status(400).json({ ok: false, message: "Invalid item id" });
  await ensureLegacyMigrated(itemId);
  if (modelId) {
    return deleteItemCadModelById(
      { ...req, params: { ...req.params, id: String(itemId), modelId: String(modelId) } } as any,
      res
    );
  }
  const models = await listCadModelsForItem(itemId);
  for (const m of models) {
    await deleteCadModel(itemId, m.id);
  }
  return res.json({ ok: true, cadModels: [] });
});

router.get("/:id/customers", getItemCustomers);
router.get("/:id", getItemById);
router.get("/", getAllItems);
router.post("/", upload.array("files"), createItem);
router.put("/:id", upload.array("files"), updateItem);
router.get("/:id/certifications/raw", getItemCertificationRaw);
router.get("/:id/consolidated-certifications", getConsolidatedCertifications);
router.post("/:id/certifications", upload.single("file"), addItemCertification);
router.put("/:id/certifications/:index/notes", updateItemCertificationNotes);
router.delete("/:id/certifications", deleteItemCertification);
router.get("/:id/attachments/raw", getItemAttachmentRaw);
router.post("/:id/attachments", appendItemAttachments);
router.delete("/:id/attachments", deleteItemAttachment);
router.delete("/:id", deleteItem);

export default router;
