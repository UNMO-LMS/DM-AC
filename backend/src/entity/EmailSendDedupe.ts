import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  Unique,
} from "typeorm";

/**
 * Send-once claims for list/digest emails.
 * Unique on (type_key, local_date Europe/London, recipient_email).
 */
@Entity("email_send_dedupe")
@Unique("UQ_email_send_dedupe_type_date_recipient", ["typeKey", "localDate", "recipientEmail"])
@Index(["typeKey", "localDate"])
export class EmailSendDedupe {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ name: "type_key", type: "varchar", length: 64 })
  typeKey!: string;

  /** Calendar date in Europe/London, YYYY-MM-DD */
  @Column({ name: "local_date", type: "date" })
  localDate!: string;

  @Column({ name: "recipient_email", type: "varchar", length: 255 })
  recipientEmail!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
