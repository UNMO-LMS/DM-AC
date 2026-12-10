import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

/** Which org roles may open a given screen (fail closed when no row). */
@Entity("screen_access_rules")
@Index(["screenKey"], { unique: true })
export class ScreenAccessRule {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "screen_key", type: "varchar", length: 100 })
  screenKey!: string;

  /** JSON array of org_roles.id values */
  @Column({ name: "allowed_role_ids", type: "text" })
  allowedRoleIdsJson!: string;

  get allowedRoleIds(): number[] {
    try {
      const parsed = JSON.parse(this.allowedRoleIdsJson || "[]");
      return Array.isArray(parsed) ? parsed.map(Number).filter((n) => n > 0) : [];
    } catch {
      return [];
    }
  }

  setAllowedRoleIds(ids: number[]) {
    this.allowedRoleIdsJson = JSON.stringify([...new Set(ids.map(Number).filter((n) => n > 0))]);
  }

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
