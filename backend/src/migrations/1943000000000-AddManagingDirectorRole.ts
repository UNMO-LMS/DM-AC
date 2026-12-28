import { MigrationInterface, QueryRunner } from "typeorm";

export class AddManagingDirectorRole1943000000000 implements MigrationInterface {
  name = "AddManagingDirectorRole1943000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasOrgRoles = await queryRunner.hasTable("org_roles");
    if (!hasOrgRoles) return;

    await queryRunner.query(
      `INSERT INTO org_roles (name, is_director_tier, access_tier, sort_order, is_active)
       SELECT 'Managing Director', 1, 'director', 5, 1 FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM org_roles WHERE name = 'Managing Director')`
    );

    const [mdRow] = await queryRunner.query(
      `SELECT id FROM org_roles WHERE name = 'Managing Director' LIMIT 1`
    );
    const mdRoleId = Number(mdRow?.id);
    if (!mdRoleId) return;

    const [dirRow] = await queryRunner.query(
      `SELECT id FROM org_roles WHERE name = 'Director' LIMIT 1`
    );
    const dirRoleId = Number(dirRow?.id);

    if (dirRoleId && (await queryRunner.hasTable("screen_access_rules"))) {
      const rules: Array<{ id: number; allowed_role_ids: string }> = await queryRunner.query(
        `SELECT id, allowed_role_ids FROM screen_access_rules`
      );
      for (const rule of rules) {
        let ids: number[] = [];
        try {
          const parsed = JSON.parse(rule.allowed_role_ids || "[]");
          if (Array.isArray(parsed)) ids = parsed.map(Number).filter((n) => n > 0);
        } catch {
          ids = [];
        }
        if (ids.includes(dirRoleId) && !ids.includes(mdRoleId)) {
          ids.push(mdRoleId);
          await queryRunner.query(
            `UPDATE screen_access_rules SET allowed_role_ids = ? WHERE id = ?`,
            [JSON.stringify(ids), rule.id]
          );
        }
      }
    }

    await queryRunner.query(
      `UPDATE users
       SET role = 'director',
           designation = 'Managing Director',
           org_role_id = ?
       WHERE LOWER(TRIM(email)) = LOWER('stuarts@strategic-innovations.co.uk')`,
      [mdRoleId]
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const [dirRow] = await queryRunner.query(
      `SELECT id FROM org_roles WHERE name = 'Director' LIMIT 1`
    );
    const dirRoleId = Number(dirRow?.id) || null;

    await queryRunner.query(
      `UPDATE users
       SET designation = 'Director',
           org_role_id = ?
       WHERE LOWER(TRIM(email)) = LOWER('stuarts@strategic-innovations.co.uk')
         AND designation = 'Managing Director'`,
      [dirRoleId]
    );
  }
}
