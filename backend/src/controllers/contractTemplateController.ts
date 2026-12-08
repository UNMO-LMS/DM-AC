import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";
import { User } from "../entity/User";
import { DEFAULT_CONTRACT_REVIEW_TEMPLATE } from "../utils/defaultContractReviewTemplate";

export const getActiveTemplate = async (req: Request, res: Response) => {
  try {
    const rows = await AppDataSource.query(
      `SELECT * FROM contract_review_templates WHERE is_active = TRUE ORDER BY id DESC LIMIT 1`
    );
    if (!rows || rows.length === 0) {
      return res.json({
        id: null,
        version: 0,
        schema: DEFAULT_CONTRACT_REVIEW_TEMPLATE,
      });
    }
    const template = rows[0];
    res.json({
      id: template.id,
      version: template.version,
      schema: typeof template.schema_json === "string" ? JSON.parse(template.schema_json) : template.schema_json,
    });
  } catch (err: any) {
    console.error("Error fetching active template:", err);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const getTemplateByVersion = async (req: Request, res: Response) => {
  try {
    const version = parseInt(req.params.version, 10);
    if (isNaN(version)) {
      return res.status(400).json({ message: "Invalid version number" });
    }
    const rows = await AppDataSource.query(
      `SELECT * FROM contract_review_templates WHERE version = ? LIMIT 1`,
      [version]
    );
    if (!rows || rows.length === 0) {
      return res.status(404).json({ message: "Template version not found" });
    }
    const template = rows[0];
    res.json({
      id: template.id,
      version: template.version,
      schema: typeof template.schema_json === "string" ? JSON.parse(template.schema_json) : template.schema_json,
    });
  } catch (err: any) {
    console.error("Error fetching template by version:", err);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const createTemplate = async (req: Request, res: Response) => {
  try {
    const { schema, applyToIncomplete } = req.body;
    if (!schema) {
      return res.status(400).json({ message: "Schema is required" });
    }

    // Get current version to increment
    const rows = await AppDataSource.query(
      `SELECT version FROM contract_review_templates ORDER BY id DESC LIMIT 1`
    );
    const nextVersion = (rows.length > 0 ? rows[0].version : 0) + 1;

    // Get current user email for created_by
    const userId = (req as any).userId;
    let createdBy = "system";
    if (userId) {
      const user = await AppDataSource.getRepository(User).findOne({ where: { id: userId } });
      if (user && user.email) {
        createdBy = user.email;
      }
    }

    // Use a transaction
    await AppDataSource.transaction(async (transactionalEntityManager) => {
      // Deactivate all previous templates
      await transactionalEntityManager.query(`UPDATE contract_review_templates SET is_active = FALSE`);

      // Insert new template
      await transactionalEntityManager.query(
        `INSERT INTO contract_review_templates (version, schema_json, is_active, created_by)
         VALUES (?, ?, ?, ?)`,
        [nextVersion, JSON.stringify(schema), true, createdBy]
      );

      if (applyToIncomplete) {
        // Find all incomplete contracts and apply the new schema
        await transactionalEntityManager.query(
          `UPDATE contracts SET cr_custom_schema = ? WHERE is_completed = 0 OR is_completed IS NULL`,
          [JSON.stringify(schema)]
        );
      }
    });

    res.status(201).json({
      message: "Template created successfully",
      version: nextVersion,
    });
  } catch (err: any) {
    console.error("Error creating template:", err);
    res.status(500).json({ message: "Internal server error" });
  }
};
