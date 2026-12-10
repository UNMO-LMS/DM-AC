import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

/** Append-only security events: role changes, kiosk unlock, logout-all, etc. */
@Entity("security_audit_logs")
@Index(["action", "createdAt"])
@Index(["targetUserId", "createdAt"])
@Index(["actorUserId", "createdAt"])
export class SecurityAuditLog {
  @PrimaryColumn({ type: "varchar", length: 36 })
  id!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @Column({ type: "varchar", length: 64 })
  action!: string;

  @Column({ name: "actor_user_id", type: "int", nullable: true })
  actorUserId!: number | null;

  @Column({ name: "target_user_id", type: "int", nullable: true })
  targetUserId!: number | null;

  @Column({ type: "varchar", length: 512 })
  message!: string;

  @Column({ type: "json", nullable: true })
  meta!: Record<string, unknown> | null;

  @Column({ name: "ip_address", type: "varchar", length: 64, nullable: true })
  ipAddress!: string | null;

  @Column({ name: "user_agent", type: "varchar", length: 512, nullable: true })
  userAgent!: string | null;
}
