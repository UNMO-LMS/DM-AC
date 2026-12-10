import { Router } from "express";
import { dashboardController } from "../controllers/dashboardController";
import { getExecutiveDashboardReportPdf } from "../controllers/executiveDashboardReportController";

const router = Router();

router.get("/report.pdf", getExecutiveDashboardReportPdf);
router.get("/overview", (req, res) => dashboardController.getOverview(req, res));
router.get("/search", (req, res) => dashboardController.search(req, res));
router.get("/feedback-submissions", (req, res) => dashboardController.getFeedbackSubmissions(req, res));

export default router;
