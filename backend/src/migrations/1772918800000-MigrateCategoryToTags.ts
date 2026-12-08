import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrateCategoryToTags1772918800000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Get all items that have a category
        const itemsWithCategory = await queryRunner.query(
            `SELECT id, item_category FROM items WHERE item_category IS NOT NULL`
        );

        for (const item of itemsWithCategory) {
            let tagName = "";
            if (item.item_category === "Raw Material") {
                tagName = "Material";
            } else if (item.item_category === "Consumable Tool" || item.item_category === "Asset Tool") {
                tagName = "Tools";
            }

            if (tagName) {
                // Check if the tag already exists for this item to avoid duplicates
                const existingTags = await queryRunner.query(
                    `SELECT id FROM item_tags WHERE item_id = ? AND tag_name = ?`,
                    [item.id, tagName]
                );

                if (existingTags.length === 0) {
                    await queryRunner.query(
                        `INSERT INTO item_tags (item_id, tag_name, created_at) VALUES (?, ?, NOW())`,
                        [item.id, tagName]
                    );
                }
            }
        }

        // 2. Drop the item_category column
        // Note: Using a separate query for dropping column to handle potential issues
        await queryRunner.query(`ALTER TABLE items DROP COLUMN item_category`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Re-add the column as an enum
        await queryRunner.query(
            `ALTER TABLE items ADD COLUMN item_category ENUM('Raw Material', 'Consumable Tool', 'Asset Tool') NULL`
        );

        // Reverse the mapping (this is approximate since we merged Consumable/Asset into Tools)
        const tags = await queryRunner.query(
            `SELECT item_id, tag_name FROM item_tags WHERE tag_name IN ('Material', 'Tools')`
        );

        for (const tag of tags) {
            let category = "";
            if (tag.tag_name === "Material") {
                category = "Raw Material";
            } else if (tag.tag_name === "Tools") {
                category = "Consumable Tool"; // Defaults back to Consumable
            }

            if (category) {
                await queryRunner.query(
                    `UPDATE items SET item_category = ? WHERE id = ?`,
                    [category, tag.item_id]
                );
            }
        }
    }
}
