import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { Tag } from "../entity/Tag";
import { VendorTagAssignment } from "../entity/VendorTagAssignment";
import { ItemTag } from "../entity/ItemTag";
import { BOM } from "../entity/BOM";
import { In } from "typeorm";

async function syncTagsFromItemTags(): Promise<void> {
  try {
    const tagRepo = AppDataSource.getRepository(Tag);
    const itemTagRepo = AppDataSource.getRepository(ItemTag);
    const rows = await itemTagRepo
      .createQueryBuilder("it")
      .select("DISTINCT it.tag_name", "tagName")
      .where("it.tag_name IS NOT NULL")
      .andWhere("TRIM(it.tag_name) != ''")
      .getRawMany<{ tagName: string }>();

    for (const row of rows) {
      const label = String(row.tagName || "").trim();
      if (!label) continue;
      const existing = await tagRepo.findOne({ where: { label } });
      if (!existing) {
        await tagRepo.save(tagRepo.create({ label, color: "#A00000" }));
      }
    }
  } catch (err) {
    console.warn("[tags] Could not sync from item_tags:", (err as Error)?.message);
  }
}

export const listTags = async (_req: Request, res: Response) => {
  try {
    await syncTagsFromItemTags();
    const tagRepo = AppDataSource.getRepository(Tag);
    const tags = await tagRepo.find({ order: { label: "ASC" } });
    res.json({ ok: true, tags });
  } catch (error: any) {
    console.error("Error listing tags:", error);
    if (String(error?.message || "").includes("doesn't exist")) {
      return res.json({ ok: true, tags: [] });
    }
    res.status(500).json({ ok: false, message: "Failed to list tags" });
  }
};

export const createTag = async (req: Request, res: Response) => {
  try {
    const label = String(req.body.label || "").trim().toUpperCase().slice(0, 3);
    if (label.length !== 3) {
      return res.status(400).json({ ok: false, message: "Vendor tags must be 3 characters, for example WOO or GRA." });
    }

    const tagRepo = AppDataSource.getRepository(Tag);
    const existing = await tagRepo.findOne({ where: { label } });
    if (existing) {
      return res.json({ ok: true, tag: existing });
    }

    const color = String(req.body.color || "#A00000").trim() || "#A00000";
    const tag = await tagRepo.save(tagRepo.create({ label, color }));
    res.status(201).json({ ok: true, tag });
  } catch (error) {
    console.error("Error creating tag:", error);
    res.status(500).json({ ok: false, message: "Failed to create tag" });
  }
};

export const getVendorTags = async (req: Request, res: Response) => {
  try {
    const vendorId = Number(req.params.vendorId);
    if (!vendorId) {
      return res.status(400).json({ ok: false, message: "Invalid vendor id" });
    }

    const assignmentRepo = AppDataSource.getRepository(VendorTagAssignment);
    const assignments = await assignmentRepo.find({
      where: { vendorId },
      relations: ["tag"],
    });

    const tags = assignments.map((a) => a.tag).filter(Boolean);
    res.json({ ok: true, tags });
  } catch (error: any) {
    console.error("Error fetching vendor tags:", error);
    // Graceful fallback when tag tables are not migrated yet.
    if (String(error?.message || "").includes("doesn't exist")) {
      return res.json({ ok: true, tags: [] });
    }
    res.status(500).json({ ok: false, message: "Failed to fetch vendor tags" });
  }
};

export const setVendorTags = async (req: Request, res: Response) => {
  try {
    const vendorId = Number(req.params.vendorId);
    if (!vendorId) {
      return res.status(400).json({ ok: false, message: "Invalid vendor id" });
    }

    const tagIds = Array.isArray(req.body.tagIds)
      ? req.body.tagIds.map((id: unknown) => Number(id)).filter((id: number) => id > 0)
      : [];

    const assignmentRepo = AppDataSource.getRepository(VendorTagAssignment);
    const tagRepo = AppDataSource.getRepository(Tag);

    await assignmentRepo.delete({ vendorId });

    if (tagIds.length) {
      const tags = await tagRepo.find({ where: { id: In(tagIds) } });
      const entities = tags.map((tag) =>
        assignmentRepo.create({ vendorId, tagId: tag.id })
      );
      if (entities.length) {
        await assignmentRepo.save(entities);
      }
    }

    const saved = await assignmentRepo.find({
      where: { vendorId },
      relations: ["tag"],
    });

    res.json({ ok: true, tags: saved.map((s) => s.tag) });
  } catch (error) {
    console.error("Error setting vendor tags:", error);
    res.status(500).json({ ok: false, message: "Failed to set vendor tags" });
  }
};

function tagMatchesItemText(tagLabel: string, itemName: string, itemCode: string): boolean {
  const needle = tagLabel.trim().toUpperCase().slice(0, 3);
  if (needle.length !== 3) return false;
  const name = itemName.trim().toUpperCase();
  const code = itemCode.trim().toUpperCase();
  return name.startsWith(needle) || code.startsWith(needle);
}

/** Vendors whose 3-letter tag is a prefix of any BOM component (one match is enough). */
export const getSuggestedVendors = async (req: Request, res: Response) => {
  try {
    const itemId = Number(req.query.itemId);
    if (!itemId) {
      return res.json({ ok: true, vendors: [] });
    }

    const bomRows = await AppDataSource.getRepository(BOM).find({
      where: { parentItemId: itemId },
      relations: ["componentItem"],
    });
    const components = bomRows
      .map((row) => ({
        name: String(row.componentItem?.itemName || "").trim(),
        code: String(row.componentItem?.itemId || "").trim(),
      }))
      .filter((component) => component.name || component.code);
    const componentNames = components.map((component) => component.name || component.code);
    if (!components.length) {
      return res.json({ ok: true, vendors: [], components: [] });
    }

    const rows = await AppDataSource.getRepository(VendorTagAssignment).find({
      relations: ["vendor", "tag"],
    });

    const byVendor = new Map<number, { id: number; name: string; matchedTags: string[]; matchCount: number }>();
    for (const row of rows) {
      const vendor = row.vendor;
      const tagLabel = String(row.tag?.label || "").trim();
      if (!vendor || !tagLabel) continue;
      const matchedComponents = components.filter((component) =>
        tagMatchesItemText(tagLabel, component.name, component.code)
      );
      if (!matchedComponents.length) continue;

      const existing = byVendor.get(vendor.id) || {
        id: vendor.id,
        name: vendor.vendorName,
        matchedTags: [],
        matchCount: 0,
      };
      for (const component of matchedComponents) {
        const label = component.name || component.code;
        const note = `${tagLabel.toUpperCase()} · ${label}`;
        if (!existing.matchedTags.includes(note)) {
          existing.matchedTags.push(note);
          existing.matchCount += 1;
        }
      }
      byVendor.set(vendor.id, existing);
    }

    const vendors = Array.from(byVendor.values()).sort((a, b) => b.matchCount - a.matchCount || a.name.localeCompare(b.name));
    res.json({ ok: true, vendors, components: componentNames });
  } catch (error) {
    console.error("Error fetching suggested vendors:", error);
    res.status(500).json({ ok: false, message: "Failed to fetch suggested vendors" });
  }
};
