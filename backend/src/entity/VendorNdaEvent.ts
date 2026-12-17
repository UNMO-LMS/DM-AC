import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from "typeorm";

@Entity("vendor_nda_events")
@Index(["vendorId", "createdAt"])
export class VendorNdaEvent {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ name: "vendor_id", type: "int" })
  vendorId!: number;

  @Column({ name: "request_id", type: "bigint", nullable: true })
  requestId!: string | null;

  @Column({ name: "submission_id", type: "bigint", nullable: true })
  submissionId!: string | null;

  @Column({ name: "event_type", type: "varchar", length: 64 })
  eventType!: string;

  @Column({ name: "actor_user_id", type: "int", nullable: true })
  actorUserId!: number | null;

  @Column({ name: "meta_json", type: "json", nullable: true })
  metaJson!: Record<string, unknown> | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}