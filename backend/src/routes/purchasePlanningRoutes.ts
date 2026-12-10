import { Router } from "express";
import {
  getPurchaseRecommendations,
  getRecommendationsByMaterialType,
  getItemPurchaseHistory,
  getItemPurchasePlanningDetails,
  getPredictiveBatchingInsights,
  getDemandAggregation,
} from "../controllers/purchasePlanningController";

const router = Router();

router.get("/recommendations", getPurchaseRecommendations);
router.get("/demand-aggregation", getDemandAggregation);
router.get("/recommendations/by-material-type", getRecommendationsByMaterialType);
router.get("/predictive-insights", getPredictiveBatchingInsights);
router.get("/item/:itemId/details", getItemPurchasePlanningDetails);
router.get("/item/:itemId/history", getItemPurchaseHistory);

export default router;

