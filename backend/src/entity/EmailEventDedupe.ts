import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  Unique,
} from "typeorm";

/**
 * Short-window cooldown claims for event-driven emails.
 * Unique on (type_key, recipient_email, fingerprint_hash, window_bucket).
 */
@Entity("email_event_dedupe")
@Unique("UQ_email_event_dedupe_claim", [
  "typeKey",
  "recipientEmail",
  "fingerprintHash",
  "windowBucket",
])
@Index("IDX_email_event_dedupe_created_at", ["createdAt"])
export class EmailEventDedupe {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ name: "type_key", type: "varchar", length: 64 })
  typeKey!: string;

  @Column({ name: "recipient_email", type: "varchar", length: 255 })
  recipientEmail!: string;

  @Column({ name: "fingerprint_hash", type: "varchar", length: 64 })
  fingerprintHash!: string;

  @Column({ name: "window_bucket", type: "bigint" })
  windowBucket!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
