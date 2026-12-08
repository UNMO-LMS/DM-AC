import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { OrgRole } from "../entity/OrgRole";
import { ScreenAccessRule } from "../entity/ScreenAccessRule";
import { OrgTreeService } from "../services/orgTreeService";
import { SCREEN_REGISTRY } from "../config/screenRegistry";

export async function getMyTeam(req: Request, res: Response) {
  try {
    const userId = Number((req as any).userId);
    if (!userId) return res.status(401).json({ ok: false, message: "Not logged in" });
    const data = await OrgTreeService.getMyTeam(userId);
    return res.json({ ok: true, ...data });
  } catch (err: any) {
    console.error("[OrgTree] my-team error:", err);
    const status = err?.message === "User not found" ? 404 : 500;
    return res.status(status).json({ ok: false, message: err.message || "Failed to load team" });
  }
}

export async function getOrgTree(_req: Request, res: Response) {
  try {
    const data = await OrgTreeService.getTree();
    return res.json({ ok: true, ...data });
  } catch (err: any) {
    console.error("[OrgTree] get error:", err);
    return res.status(500).json({ ok: false, message: err.message || "Failed to load hierarchy" });
  }
}

export async function moveOrgEmployee(req: Request, res: Response) {
  try {
    const employeeId = Number(req.params.id);
    const raw = req.body?.reportsToUserId;
    const reportsToUserId =
      raw === null || raw === undefined || raw === "" ? null : Number(raw);
    if (!employeeId || Number.isNaN(employeeId)) {
      return res.status(400).json({ ok: false, message: "Invalid employee id" });
    }
    if (reportsToUserId != null && Number.isNaN(reportsToUserId)) {
      return res.status(400).json({ ok: false, message: "Invalid reportsToUserId" });
    }
    const result = await OrgTreeService.moveEmployee(employeeId, reportsToUserId);
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    const msg = err?.message || "Failed to move employee";
    const status =
      msg.includes("cycle") || msg.includes("Directors") || msg.includes("not found") ? 400 : 500;
    console.error("[OrgTree] move error:", err);
    return res.status(status).json({ ok: false, message: msg });
  }
}

export async function listOrgRoles(_req: Request, res: Response) {
  try {
    const roles = await AppDataSource.getRepository(OrgRole).find({
      where: { isActive: true },
      order: { sortOrder: "ASC", name: "ASC" },
    });
    return res.json({
      ok: true,
      roles: roles.map((r) => ({
        id: r.id,
        name: r.name,
        isDirectorTier: r.isDirectorTier,
        accessTier: r.accessTier,
        sortOrder: r.sortOrder,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err.message || "Failed to list roles" });
  }
}

export async function createOrgRole(req: Request, res: Response) {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ ok: false, message: "Name is required" });
    const repo = AppDataSource.getRepository(OrgRole);
    const existing = await repo.findOne({ where: { name } });
    if (existing) return res.status(400).json({ ok: false, message: "Role name already exists" });

    const role = repo.create({
      name,
      isDirectorTier: Boolean(req.body?.isDirectorTier),
      accessTier: (req.body?.accessTier as any) || "admin",
      sortOrder: Number(req.body?.sortOrder) || 999,
      isActive: true,
    });
    await repo.save(role);
    return res.json({ ok: true, role });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err.message || "Failed to create role" });
  }
}

export async function getScreenRegistry(_req: Request, res: Response) {
  return res.json({ ok: true, screens: SCREEN_REGISTRY });
}

export async function getScreenAccessRules(_req: Request, res: Response) {
  try {
    const rules = await AppDataSource.getRepository(ScreenAccessRule).find();
    return res.json({
      ok: true,
      screens: SCREEN_REGISTRY,
      rules: rules.map((r) => ({
        id: r.id,
        screenKey: r.screenKey,
        allowedRoleIds: r.allowedRoleIds,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err.message || "Failed to load rules" });
  }
}

export async function updateScreenAccessRule(req: Request, res: Response) {
  try {
    const screenKey = String(req.params.screenKey || "").trim();
    if (!SCREEN_REGISTRY.some((s) => s.key === screenKey)) {
      return res.status(400).json({ ok: false, message: "Unknown screen key" });
    }
    const allowedRoleIds = Array.isArray(req.body?.allowedRoleIds)
      ? req.body.allowedRoleIds.map(Number).filter((n: number) => n > 0)
      : [];
    const repo = AppDataSource.getRepository(ScreenAccessRule);
    let rule = await repo.findOne({ where: { screenKey } });
    if (!rule) {
      rule = repo.create({ screenKey, allowedRoleIdsJson: "[]" });
    }
    rule.setAllowedRoleIds(allowedRoleIds);
    await repo.save(rule);
    return res.json({
      ok: true,
      rule: { id: rule.id, screenKey: rule.screenKey, allowedRoleIds: rule.allowedRoleIds },
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, message: err.message || "Failed to update rule" });
  }
}
