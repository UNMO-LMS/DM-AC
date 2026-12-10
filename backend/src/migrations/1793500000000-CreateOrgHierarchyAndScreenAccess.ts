import { MigrationInterface, QueryRunner, Table, TableColumn, TableIndex, TableForeignKey } from "typeorm";

export class CreateOrgHierarchyAndScreenAccess1793500000000 implements MigrationInterface {
  name = "CreateOrgHierarchyAndScreenAccess1793500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasOrgRoles = await queryRunner.hasTable("org_roles");
    if (!hasOrgRoles) {
      await queryRunner.createTable(
        new Table({
          name: "org_roles",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "name", type: "varchar", length: "120" },
            { name: "is_director_tier", type: "boolean", default: false },
            { name: "access_tier", type: "varchar", length: "20", default: "'admin'" },
            { name: "sort_order", type: "int", default: 0 },
            { name: "is_active", type: "boolean", default: true },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "org_roles",
        new TableIndex({ name: "UQ_org_roles_name", columnNames: ["name"], isUnique: true })
      );
    }

    const hasRules = await queryRunner.hasTable("screen_access_rules");
    if (!hasRules) {
      await queryRunner.createTable(
        new Table({
          name: "screen_access_rules",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "screen_key", type: "varchar", length: "100" },
            { name: "allowed_role_ids", type: "text" },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "screen_access_rules",
        new TableIndex({ name: "UQ_screen_access_rules_key", columnNames: ["screen_key"], isUnique: true })
      );
    }

    const hasOverrides = await queryRunner.hasTable("user_screen_overrides");
    if (!hasOverrides) {
      await queryRunner.createTable(
        new Table({
          name: "user_screen_overrides",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "user_id", type: "int" },
            { name: "screen_key", type: "varchar", length: "100" },
            { name: "access", type: "varchar", length: "20" },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "user_screen_overrides",
        new TableIndex({
          name: "UQ_user_screen_overrides_user_screen",
          columnNames: ["user_id", "screen_key"],
          isUnique: true,
        })
      );
    }

    const usersTable = await queryRunner.getTable("users");
    if (usersTable && !usersTable.findColumnByName("org_role_id")) {
      await queryRunner.addColumn(
        "users",
        new TableColumn({ name: "org_role_id", type: "int", isNullable: true })
      );
      try {
        await queryRunner.createForeignKey(
          "users",
          new TableForeignKey({
            name: "FK_users_org_role_id",
            columnNames: ["org_role_id"],
            referencedTableName: "org_roles",
            referencedColumnNames: ["id"],
            onDelete: "SET NULL",
          })
        );
      } catch {
        /* FK optional on some hosts */
      }
    }

    // Seed org roles (idempotent)
    const seed = [
      ["Director", 1, "director", 10],
      ["General Manager", 0, "admin", 20],
      ["Quality Manager", 0, "admin", 30],
      ["Business Development Manager", 0, "admin", 40],
      ["Production Manager", 0, "admin", 50],
      ["Accounts and Admin", 0, "admin", 60],
      ["Manufacturing Manager", 0, "admin", 70],
      ["Turner", 0, "machinist", 80],
      ["Wire Operator", 0, "machinist", 90],
      ["Operator", 0, "machinist", 100],
      ["Miller", 0, "machinist", 110],
      ["Head of Testing & Assembly", 0, "machinist", 120],
    ] as const;

    for (const [name, isDir, tier, sort] of seed) {
      await queryRunner.query(
        `INSERT INTO org_roles (name, is_director_tier, access_tier, sort_order, is_active)
         SELECT ?, ?, ?, ?, 1 FROM DUAL
         WHERE NOT EXISTS (SELECT 1 FROM org_roles WHERE name = ?)`,
        [name, isDir, tier, sort, name]
      );
    }

    // Backfill org_role_id from designation / legacy role
    await queryRunner.query(`
      UPDATE users u
      INNER JOIN org_roles r ON LOWER(TRIM(u.designation)) COLLATE utf8mb4_general_ci = LOWER(TRIM(r.name)) COLLATE utf8mb4_general_ci
      SET u.org_role_id = r.id
      WHERE u.org_role_id IS NULL AND u.designation IS NOT NULL AND TRIM(u.designation) <> ''
    `);

    await queryRunner.query(`
      UPDATE users u
      INNER JOIN org_roles r ON r.access_tier COLLATE utf8mb4_general_ci = u.role COLLATE utf8mb4_general_ci AND r.name = CASE u.role
        WHEN 'director' THEN 'Director'
        WHEN 'machinist' THEN 'Operator'
        WHEN 'admin' THEN 'Accounts and Admin'
        ELSE NULL END
      SET u.org_role_id = r.id
      WHERE u.org_role_id IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const usersTable = await queryRunner.getTable("users");
    if (usersTable?.findColumnByName("org_role_id")) {
      const fk = usersTable.foreignKeys.find((f) => f.columnNames.includes("org_role_id"));
      if (fk) await queryRunner.dropForeignKey("users", fk);
      await queryRunner.dropColumn("users", "org_role_id");
    }
    await queryRunner.dropTable("user_screen_overrides", true);
    await queryRunner.dropTable("screen_access_rules", true);
    await queryRunner.dropTable("org_roles", true);
  }
}
