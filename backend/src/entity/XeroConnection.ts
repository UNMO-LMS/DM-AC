import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity({ name: "xero_connections" })
export class XeroConnection {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: "tenant_id", length: 255, unique: true })
  tenantId!: string;

  @Column({ name: "tenant_name", length: 255, nullable: true })
  tenantName!: string | null;

  @Column({ name: "refresh_token", type: "text" })
  refreshToken!: string;

  /** Watermark for inbound PO polling (If-Modified-Since). Advanced only after a successful poll. */
  @Column({ name: "po_inbound_last_synced_at", type: "datetime", nullable: true })
  poInboundLastSyncedAt!: Date | null;

  /** Watermark for inbound invoice → sales-order polling. */
  @Column({ name: "invoice_inbound_last_synced_at", type: "datetime", nullable: true })
  invoiceInboundLastSyncedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "datetime" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime" })
  updatedAt!: Date;
}
