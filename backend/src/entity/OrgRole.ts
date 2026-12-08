import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

/**
 * Dynamic org job title / role row (like Tags).
 * Access to screens is configured via ScreenAccessRule — do not hardcode role names in app logic.
 */
@Entity("org_roles")
export class OrgRole {
  @PrimaryGeneratedColumn()
  id!: number;

  @Index({ unique: true })
  @Column({ type: "varchar", length: 120 })
  name!: string;

  /** Directors sit above the working tree and are never approval targets. */
  @Column({ name: "is_director_tier", type: "boolean", default: false })
  isDirectorTier!: boolean;

  /**
   * Temporary bridge while screenAccessGuard rolls out.
   * Maps this title onto the legacy access string used by requireRole.
   */
  @Column({ name: "access_tier", type: "varchar", length: 20, default: "admin" })
  accessTier!: "director" | "admin" | "accountant" | "machinist";

  @Column({ name: "sort_order", type: "int", default: 0 })
  sortOrder!: number;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
