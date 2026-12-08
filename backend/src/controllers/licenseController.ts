import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { AppLicense } from "../entity/AppLicense";

function normalizeKey(raw: unknown): string {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-");
}

function publicLicense(license: AppLicense) {
  return {
    licenseKey: license.licenseKey,
    companyName: license.companyName,
    companySlug: license.companySlug,
    brandKey: license.brandKey,
    apiBaseUrl: license.apiBaseUrl.replace(/\/$/, ""),
  };
}

export const activateLicense = async (req: Request, res: Response) => {
  try {
    const licenseKey = normalizeKey(req.body?.licenseKey);
    if (!licenseKey) {
      return res.status(400).json({ ok: false, message: "License key is required" });
    }

    const repo = AppDataSource.getRepository(AppLicense);
    const license = await repo.findOne({ where: { licenseKey } });
    if (!license || !license.isActive) {
      return res.status(404).json({ ok: false, message: "Invalid or inactive license key" });
    }

    const now = new Date();
    if (!license.activatedAt) license.activatedAt = now;
    license.lastValidatedAt = now;
    await repo.save(license);

    return res.json({
      ok: true,
      message: "License verified",
      license: publicLicense(license),
    });
  } catch (err) {
    console.error("Activate license error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};

export const revalidateLicense = async (req: Request, res: Response) => {
  try {
    const licenseKey = normalizeKey(req.body?.licenseKey || req.query?.licenseKey);
    if (!licenseKey) {
      return res.status(400).json({ ok: false, message: "License key is required" });
    }

    const repo = AppDataSource.getRepository(AppLicense);
    const license = await repo.findOne({ where: { licenseKey } });
    if (!license) {
      return res.status(404).json({ ok: false, valid: false, message: "License not found" });
    }
    if (!license.isActive) {
      return res.status(403).json({ ok: false, valid: false, message: "License revoked" });
    }

    license.lastValidatedAt = new Date();
    await repo.save(license);

    return res.json({
      ok: true,
      valid: true,
      license: publicLicense(license),
    });
  } catch (err) {
    console.error("Revalidate license error:", err);
    return res.status(500).json({ ok: false, valid: false, message: "Server error" });
  }
};
