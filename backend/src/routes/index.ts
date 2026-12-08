import { Router } from "express";
import userRoutes from "./userRoutes";
import kioskRoutes from "./kioskRoutes";

const router = Router();

router.use("/auth", userRoutes); // /api/auth/*
router.use("/kiosk", kioskRoutes); // /api/kiosk/*

export default router;
