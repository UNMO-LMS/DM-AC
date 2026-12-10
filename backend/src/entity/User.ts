import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from "typeorm";

@Entity("users")
export class User {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 120 })
  fullName!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  passwordHash!: string;

  // ✅ NEW PROFILE FIELDS
  @Column({ nullable: true })
  phone!: string;

  @Column({ nullable: true })
  gender!: string;

  @Column({ nullable: true })
  country!: string;

  @Column({ nullable: true })
  designation!: string;

  @Column({ type: "longtext", nullable: true })
  profileImage!: string; // base64-encoded image

  /** Optional preset avatar id (e.g. preset_1..preset_8). If set, profileImage should be null. */
  @Column({ name: "avatar_preset_id", type: "varchar", length: 64, nullable: true })
  avatarPresetId!: string | null;

  @Column({ name: "approval_status", type: "varchar", length: 20, default: "approved" })
  approvalStatus!: "pending" | "approved" | "rejected" | "blocked";

  @Column({ name: "approval_token", type: "varchar", length: 255, nullable: true })
  approvalToken!: string | null;

  @Column({ name: "approved_at", type: "datetime", nullable: true })
  approvedAt!: Date | null;

  @Column({ name: "rejected_at", type: "datetime", nullable: true })
  rejectedAt!: Date | null;

  @Column({ name: "blocked_at", type: "datetime", nullable: true })
  blockedAt!: Date | null;

  // existing password reset fields
  @Column({ type: "varchar", length: 255, nullable: true })
  resetToken!: string | null;

  @Column({ type: "datetime", nullable: true })
  resetTokenExpiresAt!: Date | null;

  @Column({ name: "auto_status_change", type: "boolean", default: true })
  autoStatusChange!: boolean;

  @Column({ name: "last_seen_at", type: "datetime", nullable: true })
  lastSeenAt!: Date | null;

  @Column({ type: "varchar", length: 20, default: "admin" })
  role!: "director" | "admin" | "accountant" | "machinist";

  /**
   * Dynamic job title from org_roles.
   * Hierarchy manager link is `managerId` (reports-to) — do not add a second manager column.
   */
  @Column({ name: "org_role_id", type: "int", nullable: true })
  orgRoleId!: number | null;

  @Column({ name: "pin_hash", type: "varchar", length: 255, nullable: true })
  pinHash!: string | null;

  /** When set, this admin/director is approved to use the machinist portal (dual role). */
  @Column({ name: "also_machinist_approved_at", type: "datetime", nullable: true })
  alsoMachinistApprovedAt!: Date | null;

  @Column({ name: "must_change_password", type: "boolean", default: false })
  mustChangePassword!: boolean;

  /**
   * Incremented to invalidate all outstanding JWTs (password reset / logout other devices).
   * Included in auth_token payload as `sv`.
   */
  @Column({ name: "session_version", type: "int", default: 0 })
  sessionVersion!: number;

  @Column({ nullable: true })
  department!: string;

  @Column({ nullable: true })
  team!: string;

  @Column({ name: "manager_id", nullable: true })
  managerId!: number | null;

  @Column({ name: "manager_name", nullable: true })
  managerName!: string | null;

  @Column({ nullable: true })
  location!: string;

  @Column({ name: "shift_label", nullable: true })
  shiftLabel!: string;

  /** Contracted hours per week (default 38). */
  @Column({ name: "weekly_contracted_hours", type: "decimal", precision: 6, scale: 2, default: 38 })
  weeklyContractedHours!: number;

  /** Unpaid break allowance in minutes (deducted once on first clock-out of the UK day). */
  @Column({ name: "break_minutes", type: "int", default: 0 })
  breakMinutes!: number;

  /** Annual holiday entitlement in days (default 33). */
  @Column({ name: "holiday_entitlement", type: "int", default: 33 })
  holidayEntitlement!: number;

  @Column({ name: "manager_notes", type: "text", nullable: true })
  managerNotes!: string;

  @Column({ name: "emergency_contact_name", nullable: true })
  emergencyContactName!: string;

  @Column({ name: "emergency_contact_phone", nullable: true })
  emergencyContactPhone!: string;

  @Column({ name: "reporting_manager_name", nullable: true })
  reportingManagerName!: string;

  @Column({ name: "reporting_manager_phone", nullable: true })
  reportingManagerPhone!: string;

  @Column({ type: "text", nullable: true })
  skills!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @DeleteDateColumn({ name: "deleted_at", type: "datetime", nullable: true })
  deletedAt!: Date | null;

  @Column({ name: "deletion_requested_at", type: "datetime", nullable: true })
  deletionRequestedAt!: Date | null;

  @Column({ name: "deletion_requested_by", type: "int", nullable: true })
  deletionRequestedBy!: number | null;
}
