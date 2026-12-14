import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

export type EmailLogStatus = "sent" | "skipped" | "failed" | "already_sent";

@Entity("email_log")
@Index(["typeKey", "createdAt"])
@Index(["createdAt"])
export class EmailLog {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ name: "type_key", type: "varchar", length: 64 })
  typeKey!: string;

  @Column({ name: "recipients_json", type: "json" })
  recipientsJson!: { to: string[]; cc: string[]; bcc?: string[] };

  @Column({ type: "enum", enum: ["sent", "skipped", "failed", "already_sent"] })
  status!: EmailLogStatus;

  @Column({ name: "skip_reason", type: "varchar", length: 255, nullable: true })
  skipReason!: string | null;

  @Column({ type: "varchar", length: 512, nullable: true })
  subject!: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
