import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("vendor_nda_submissions")
@Index(["vendorId", "createdAt"])
export class VendorNdaSubmission {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ name: "request_id", type: "bigint" })
  requestId!: string;

  @Column({ name: "vendor_id", type: "int" })
  vendorId!: number;

  @Column({ name: "document_version_id", type: "int" })
  documentVersionId!: number;

  @Column({ name: "answers_json", type: "json" })
  answersJson!: Record<string, unknown>;

  @Column({ name: "signature_storage_key", type: "varchar", length: 512, nullable: true })
  signatureStorageKey!: string | null;

  @Column({ name: "signer_ip", type: "varchar", length: 64, nullable: true })
  signerIp!: string | null;

  @Column({ name: "submitted_at", type: "datetime" })
  submittedAt!: Date;

  @Column({ type: "varchar", length: 32, nullable: true })
  decision!: "pending" | "accepted" | "rejected" | null;

  @Column({ name: "rejected_reason", type: "text", nullable: true })
  rejectedReason!: string | null;

  @Column({ name: "decided_by_user_id", type: "int", nullable: true })
  decidedByUserId!: number | null;

  @Column({ name: "decided_at", type: "datetime", nullable: true })
  decidedAt!: Date | null;

  @Column({ name: "signed_pdf_storage_key", type: "varchar", length: 512, nullable: true })
  signedPdfStorageKey!: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}