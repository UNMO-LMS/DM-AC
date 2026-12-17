import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

export type VendorNdaDeliveryStatus = "sent" | "failed" | "unknown";

@Entity("vendor_nda_requests")
@Index(["vendorId", "createdAt"])
export class VendorNdaRequest {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ name: "vendor_id", type: "int" })
  vendorId!: number;

  @Column({ name: "document_version_id", type: "int" })
  documentVersionId!: number;

  /** SHA-256 hex of raw token — never store plaintext. */
  @Column({ name: "token_hash", type: "varchar", length: 64, unique: true })
  tokenHash!: string;

  @Column({ name: "sent_to_email", type: "varchar", length: 255 })
  sentToEmail!: string;

  @Column({ name: "personal_message", type: "text", nullable: true })
  personalMessage!: string | null;

  @Column({ name: "sent_by_user_id", type: "int", nullable: true })
  sentByUserId!: number | null;

  @Column({ name: "expires_at", type: "datetime" })
  expiresAt!: Date;

  @Column({
    name: "delivery_status",
    type: "varchar",
    length: 32,
    default: "unknown",
  })
  deliveryStatus!: VendorNdaDeliveryStatus;

  @Column({ name: "provider_message_id", type: "varchar", length: 255, nullable: true })
  providerMessageId!: string | null;

  @Column({ name: "reminder_sent_at", type: "datetime", nullable: true })
  reminderSentAt!: Date | null;

  @Column({ name: "opened_at", type: "datetime", nullable: true })
  openedAt!: Date | null;

  @Column({ name: "consumed_at", type: "datetime", nullable: true })
  consumedAt!: Date | null;

  /** Partial answers while the vendor completes the multi-step form (cleared on final submit). */
  @Column({ name: "draft_answers_json", type: "json", nullable: true })
  draftAnswersJson!: Record<string, unknown> | null;

  @Column({ name: "draft_updated_at", type: "datetime", nullable: true })
  draftUpdatedAt!: Date | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}