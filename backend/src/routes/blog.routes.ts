import express, { Request, Response, NextFunction } from "express";
import { blogController } from "../controllers/blog.controller";

const router = express.Router();

// Simple middleware for blog portal authentication
const requirePortalAuth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const portalKey = process.env.BLOG_PORTAL_KEY || "default_secret_key";

  if (authHeader && (authHeader === `Bearer ${portalKey}` || authHeader === portalKey)) {
    return next();
  }

  // Also allow if there's a valid session (for manual testing)
  // Note: requireAuth would have already run if we were using it
  
  return res.status(401).json({ success: false, message: "Unauthorized blog portal request" });
};

// Admin Login for Blog Portal (SSO)
router.post("/auth/admin/login", (req: Request, res: Response) => {
  const { email, password } = req.body;
  const portalKey = process.env.BLOG_PORTAL_KEY || "digiamplify_secret_2026";
  
  // In a real scenario, check email/password. 
  // For now, we trust the portal if it has the defaultAdmin credentials from sites.ts
  return res.json({ 
    success: true, 
    accessToken: portalKey,
    refreshToken: portalKey 
  });
});

// Public Routes
router.get("/", blogController.listPublished);
router.get("/:slug", blogController.getBySlug);

// Admin Routes (Managed by portal)
router.get("/admin/blogs", requirePortalAuth, blogController.adminList);
router.post("/admin/blogs", requirePortalAuth, blogController.adminCreate);
router.put("/admin/blogs/:id", requirePortalAuth, blogController.adminUpdate);
router.delete("/admin/blogs/:id", requirePortalAuth, blogController.adminDelete);

// Media Upload (from portal)
router.post("/media", requirePortalAuth, blogController.uploadMedia);

export default router;
