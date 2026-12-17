import { Entity, PrimaryColumn, Column, UpdateDateColumn } from "typeorm";

@Entity("email_policy")
export class EmailPolicy {
  @PrimaryColumn({ type: "tinyint", default: 1 })
  id!: number;

  @Column({ name: "emails_enabled", type: "tinyint", width: 1, default: 1 })
  emailsEnabled!: boolean;

  @Column({ name: "sandbox_redirect_enabled", type: "tinyint", width: 1, default: 0 })
  sandboxRedirectEnabled!: boolean;

  @Column({ name: "sandbox_redirect_email", type: "varchar", length: 255, nullable: true })
  sandboxRedirectEmail!: string | null;

  @Column({ name: "seeded_at", type: "datetime", nullable: true })
  seededAt!: Date | null;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @Column({ name: "updated_by_user_id", type: "int", nullable: true })
  updatedByUserId!: number | null;
}
